import { CarrierError, ValidationError } from "../../core/errors.ts";
import { runHealthCheck } from "../../core/health.ts";
import { HttpClient } from "../../core/http.ts";
import { isRecord } from "../../core/parse.ts";
import { normalizeStatus } from "../../core/status.ts";
import type {
  AdapterRuntimeOptions,
  CarrierAdapter,
  CarrierId,
  CreateParcelInput,
  HealthCheckResult,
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

export type YalidinePresetId =
  | "yalidine"
  | "guepex"
  | "yalitec"
  | "easy-and-speed"
  | "economiqua"
  | "we-can";

export const YALIDINE_PRESETS: Record<YalidinePresetId, string> = {
  yalidine: "https://api.yalidine.app/v1",
  guepex: "https://api.guepex.app/v1",
  yalitec: "https://api.yalitec.me/v1",
  "easy-and-speed": "https://api.easyandspeed.app/v1",
  economiqua: "https://api.economiqua.app/v1",
  "we-can": "https://api.wecanservices.me/v1",
};

export interface YalidineConfig extends AdapterRuntimeOptions {
  apiId: string;
  apiToken: string;
  baseUrl?: string;
  id?: CarrierId;
  /** Built-in platform preset ('yalidine' or 'guepex'). Defaults to 'yalidine'. */
  preset?: YalidinePresetId;
}

const YALIDINE_STATUS_MAP: Record<string, ParcelStatus> = {
  "en préparation": "CREATED",
  "pas encore expédié": "READY_TO_SHIP",
  ramassé: "PICKED_UP",
  expédié: "IN_TRANSIT",
  "vers wilaya": "IN_TRANSIT",
  "reçu à wilaya": "AT_HUB",
  centre: "AT_HUB",
  "sorti en livraison": "OUT_FOR_DELIVERY",
  "tentative échouée": "DELIVERY_ATTEMPTED",
  livré: "DELIVERED",
  "retour vers centre": "RETURN_REQUESTED",
  "retourné au vendeur": "RETURNED",
  "echèc livraison": "RETURNED",
  annulé: "CANCELLED",
};

export class YalidineAdapter implements CarrierAdapter {
  readonly id: CarrierId;
  private readonly http: HttpClient;

  constructor(config: YalidineConfig) {
    const preset = config.preset ?? "yalidine";
    this.id = config.id ?? preset;
    const apiId = assertRequiredCredential(config.apiId, "apiId", this.id);
    const apiToken = assertRequiredCredential(
      config.apiToken,
      "apiToken",
      this.id
    );
    this.http = new HttpClient({
      carrier: this.id,
      baseUrl: config.baseUrl ?? YALIDINE_PRESETS[preset],
      headers: {
        "X-API-ID": apiId,
        "X-API-TOKEN": apiToken,
      },
      timeoutMs: config.timeoutMs,
      fetch: config.fetch,
    });
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);
    const toWilaya = assertWilayaCode(
      input.destination.wilayaCode,
      "destination.wilayaCode"
    );
    const fromWilaya = input.fromWilayaCode
      ? assertWilayaCode(input.fromWilayaCode, "fromWilayaCode")
      : undefined;

    const payload = [
      {
        order_id: input.orderId,
        from_wilaya_name: fromWilaya?.name,
        firstname: input.recipient.firstName,
        familyname: input.recipient.lastName,
        contact_phone: normalizeDzPhone(input.recipient.phone),
        address: input.destination.address ?? input.destination.commune,
        to_commune_name: input.destination.commune,
        to_wilaya_name: toWilaya.name,
        product_list: input.products
          .map((p) => `${p.quantity}x ${p.name}`)
          .join(", "),
        price: input.codAmount,
        freeshipping: Boolean(input.freeShipping),
        is_stopdesk: input.deliveryType === "stopdesk",
        stopdesk_id: input.destination.stopdeskId,
        has_exchange: Boolean(input.hasExchange),
      },
    ];

    const raw = await this.http.request<
      Record<
        string,
        {
          label?: string;
          message?: string;
          success?: boolean;
          tracking?: string;
        }
      >
    >({
      method: "POST",
      path: "/parcels/",
      body: payload,
    });

    const created = isRecord(raw)
      ? (raw[input.orderId] ?? Object.values(raw)[0])
      : undefined;

    if (created?.success === false) {
      throw new ValidationError(
        created.message ?? "Yalidine rejected parcel creation",
        this.id,
        raw
      );
    }

    const tracking = String(created?.tracking ?? "").trim();
    if (!tracking) {
      throw new CarrierError("Yalidine returned no tracking number", {
        carrier: this.id,
        details: raw,
      });
    }

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: "CREATED",
      rawStatus: "En préparation",
      labelUrl: created?.label,
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    const raw = await this.http.request<{
      data?: Array<{
        date_status?: string;
        status?: string;
        reason?: string;
        center_name?: string;
      }>;
    }>({
      method: "GET",
      path: `/histories/${encodeURIComponent(cleanTracking)}`,
    });

    const events: TrackingEvent[] = (raw.data ?? []).map((item) => {
      const rawStatus = item.status ?? "";
      return {
        status: normalizeStatus(rawStatus, YALIDINE_STATUS_MAP),
        rawStatus,
        timestamp: item.date_status ?? "",
        location: item.center_name,
        note: item.reason,
      };
    });

    const latestRaw = events[0]?.rawStatus ?? "";

    return {
      carrier: this.id,
      tracking,
      status: normalizeStatus(latestRaw, YALIDINE_STATUS_MAP),
      rawStatus: latestRaw,
      events,
      raw,
    };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    const raw = await this.http.request<{
      per_commune?: Record<
        string,
        { express_home?: number; express_desk?: number }
      >;
      retour_fee?: number;
    }>({
      method: "GET",
      path: "/fees/",
      query: {
        from_wilaya_id: query.fromWilaya,
        to_wilaya_id: query.toWilaya,
      },
    });

    const firstCommune = raw.per_commune
      ? Object.values(raw.per_commune)[0]
      : undefined;
    if (!firstCommune) {
      return [];
    }

    return [
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice: firstCommune.express_home ?? null,
        stopdeskPrice: firstCommune.express_desk ?? null,
        returnFee: raw.retour_fee ?? null,
        currency: "DZD",
        raw,
      },
    ];
  }

  async cancelParcel(tracking: string): Promise<boolean> {
    const cleanTracking = assertTracking(tracking, this.id);
    await this.http.request({
      method: "DELETE",
      path: `/parcels/${encodeURIComponent(cleanTracking)}`,
    });
    return true;
  }

  async getStopdesks(wilayaCode?: number): Promise<Stopdesk[]> {
    if (wilayaCode !== undefined) {
      assertWilayaCode(wilayaCode, "wilayaCode");
    }

    const raw = await this.http.request<{
      data?: Array<{
        center_id?: number;
        name?: string;
        wilaya_id?: number;
        commune_name?: string;
        address?: string;
      }>;
    }>({
      method: "GET",
      path: "/centers/",
      query: wilayaCode === undefined ? undefined : { wilaya_id: wilayaCode },
    });

    return (raw.data ?? []).map((center) => ({
      id: center.center_id ?? "",
      name: center.name ?? "",
      wilayaCode: Number(center.wilaya_id ?? wilayaCode ?? 0),
      commune: center.commune_name ?? "",
      address: center.address,
    }));
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.http.request({
        method: "GET",
        path: "/wilayas/",
        query: { page_size: 1 },
      })
    );
  }
}
