import {
  CarrierError,
  NotFoundError,
  ValidationError,
} from "../../core/errors.ts";
import { runHealthCheck } from "../../core/health.ts";
import { HttpClient } from "../../core/http.ts";
import { isRecord, toNullablePrice } from "../../core/parse.ts";
import { normalizeStatus } from "../../core/status.ts";
import type {
  AdapterRuntimeOptions,
  CarrierAdapter,
  CreateParcelInput,
  HealthCheckResult,
  LabelResult,
  Parcel,
  ParcelStatus,
  RateQuery,
  RateQuote,
  Stopdesk,
  TrackingEvent,
  TrackingResult,
} from "../../core/types.ts";
import { normalizeDzPhone } from "../../core/validation/phone.ts";
import {
  assertRequiredCredential,
  assertTracking,
  validateParcelInput,
} from "../../core/validation/validation.ts";
import { assertWilayaCode } from "../../geo/wilayas.ts";

export interface NoestConfig extends AdapterRuntimeOptions {
  apiToken: string;
  /**
   * NoEST places newly created orders in a Draft state until explicitly validated.
   * Defaults to true so parcels are immediately ready for pickup.
   */
  autoValidate?: boolean;
  baseUrl?: string;
  userGuid: string;
}

const NOEST_STATUS_MAP: Record<string, ParcelStatus> = {
  upload: "DRAFT",
  validation: "CREATED",
  customer_validation: "READY_TO_SHIP",
  picked_up: "PICKED_UP",
  en_transit: "IN_TRANSIT",
  vers_hub: "IN_TRANSIT",
  en_hub: "AT_HUB",
  en_livraison: "OUT_FOR_DELIVERY",
  tentative_echouee: "DELIVERY_ATTEMPTED",
  livred: "DELIVERED",
  livre: "DELIVERED",
  retour_en_cours: "RETURN_REQUESTED",
  retourne: "RETURNED",
  annule: "CANCELLED",
};

export class NoestAdapter implements CarrierAdapter {
  readonly id = "noest" as const;
  private readonly http: HttpClient;
  private readonly apiToken: string;
  private readonly userGuid: string;
  private readonly autoValidate: boolean;

  constructor(config: NoestConfig) {
    this.apiToken = assertRequiredCredential(
      config.apiToken,
      "apiToken",
      this.id
    );
    this.userGuid = assertRequiredCredential(
      config.userGuid,
      "userGuid",
      this.id
    );
    this.autoValidate = config.autoValidate ?? true;
    this.http = new HttpClient({
      carrier: this.id,
      baseUrl: config.baseUrl ?? "https://app.noest-dz.com/api/public",
      headers: {
        Authorization: `Bearer ${this.apiToken}`,
      },
      timeoutMs: config.timeoutMs,
      fetch: config.fetch,
    });
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);

    const payload = {
      api_token: this.apiToken,
      user_guid: this.userGuid,
      reference: input.orderId,
      client: `${input.recipient.firstName} ${input.recipient.lastName}`.trim(),
      phone: normalizeDzPhone(input.recipient.phone),
      phone_2: input.recipient.phone2
        ? normalizeDzPhone(input.recipient.phone2)
        : "",
      adresse: input.destination.address ?? input.destination.commune,
      wilaya_id: input.destination.wilayaCode,
      commune: input.destination.commune,
      montant: input.codAmount,
      remarque: input.note ?? "",
      produit: input.products.map((p) => `${p.quantity}x ${p.name}`).join(", "),
      type_id: input.hasExchange ? 2 : 1,
      poids: input.weightKg ?? 1,
      stop_desk: input.deliveryType === "stopdesk" ? 1 : 0,
      station_code: input.destination.stopdeskId ?? "",
    };

    const raw = await this.http.request<{
      message?: string;
      success?: boolean;
      tracking?: string;
    }>({
      method: "POST",
      path: "/create/order",
      body: payload,
    });

    if (!isRecord(raw) || raw.success === false) {
      throw new ValidationError(
        (isRecord(raw) && typeof raw.message === "string"
          ? raw.message
          : undefined) ?? "NoEST rejected parcel creation",
        this.id,
        raw
      );
    }

    const tracking = String(raw.tracking ?? "").trim();
    if (!tracking) {
      throw new CarrierError("NoEST returned no tracking number", {
        carrier: this.id,
        details: raw,
      });
    }

    let status: ParcelStatus = "DRAFT";
    let rawStatus = "upload";

    // Encapsulate NoEST's 2-step handshake (create -> validate) to avoid the draft trap.
    if (this.autoValidate) {
      try {
        await this.http.request({
          method: "POST",
          path: "/valid/order",
          body: {
            api_token: this.apiToken,
            user_guid: this.userGuid,
            tracking,
          },
        });
        status = "CREATED";
        rawStatus = "validation";
      } catch (err) {
        throw new CarrierError(
          `NoEST parcel "${tracking}" was created as draft but auto-validation failed`,
          { carrier: this.id, details: { tracking }, cause: err }
        );
      }
    }

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status,
      rawStatus,
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    const raw = await this.http.request<
      Record<
        string,
        {
          activity?: Array<{
            date?: string;
            event?: string;
            status?: string;
            by?: string;
          }>;
          OrderInfo?: { status?: string };
        }
      >
    >({
      method: "POST",
      path: "/get/trackings/info",
      body: {
        api_token: this.apiToken,
        user_guid: this.userGuid,
        trackings: [cleanTracking],
      },
    });

    const entry =
      isRecord(raw) && Object.hasOwn(raw, cleanTracking)
        ? raw[cleanTracking]
        : undefined;
    if (!entry) {
      throw new NotFoundError(
        `NoEST parcel "${cleanTracking}" not found`,
        this.id,
        raw
      );
    }
    const events: TrackingEvent[] = (entry?.activity ?? []).map((item) => {
      const rawStatus = item.event ?? item.status ?? "";
      return {
        status: normalizeStatus(rawStatus, NOEST_STATUS_MAP),
        rawStatus,
        timestamp: item.date ?? "",
        location: item.by,
      };
    });

    const latestRaw =
      entry?.OrderInfo?.status ?? events.at(-1)?.rawStatus ?? "";

    return {
      carrier: this.id,
      tracking,
      status: normalizeStatus(latestRaw, NOEST_STATUS_MAP),
      rawStatus: latestRaw,
      events,
      raw,
    };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    const raw = await this.http.request<{
      tarifs?: {
        delivery?: Record<string, { tarif?: number; tarif_stopdesk?: number }>;
      };
    }>({
      method: "GET",
      path: "/fees",
    });

    const match = raw.tarifs?.delivery?.[String(query.toWilaya)];
    if (!match) {
      return [];
    }

    return [
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice: toNullablePrice(match.tarif),
        stopdeskPrice: toNullablePrice(match.tarif_stopdesk),
        currency: "DZD",
        raw: match,
      },
    ];
  }

  async cancelParcel(tracking: string): Promise<boolean> {
    const raw = await this.http.request<{ success?: boolean }>({
      method: "POST",
      path: "/delete/order",
      body: {
        api_token: this.apiToken,
        user_guid: this.userGuid,
        tracking,
      },
    });
    return raw.success !== false;
  }

  async getLabel(tracking: string): Promise<LabelResult> {
    const raw = await this.http.request<{ url?: string }>({
      method: "GET",
      path: "/get/order/label",
      query: { api_token: this.apiToken, user_guid: this.userGuid, tracking },
    });
    return {
      carrier: this.id,
      tracking,
      url: raw.url,
    };
  }

  async getStopdesks(wilayaCode?: number): Promise<Stopdesk[]> {
    if (wilayaCode !== undefined) {
      assertWilayaCode(wilayaCode, "wilayaCode");
    }

    const raw = await this.http.request<
      Record<
        string,
        {
          code?: string;
          name?: string;
          address?: string;
          commune?: string;
        }
      >
    >({
      method: "GET",
      path: "/desks",
    });

    return Object.entries(raw)
      .map(([key, desk]) => {
        const code = desk.code ?? key;
        const wCode = Number.parseInt(code, 10) || 0;
        return {
          id: code,
          name: desk.name ?? code,
          wilayaCode: wCode,
          commune: desk.commune ?? "",
          address: desk.address,
        };
      })
      .filter(
        (desk) => wilayaCode === undefined || desk.wilayaCode === wilayaCode
      );
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.http.request({ method: "GET", path: "/get/wilayas" })
    );
  }
}
