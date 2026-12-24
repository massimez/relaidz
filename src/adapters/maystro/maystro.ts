import { CarrierError, ValidationError } from "../../core/errors.ts";
import { runHealthCheck } from "../../core/health.ts";
import { HttpClient } from "../../core/http.ts";
import { normalizeStatus } from "../../core/status.ts";
import type {
  AdapterRuntimeOptions,
  CarrierAdapter,
  Commune,
  CreateParcelInput,
  HealthCheckResult,
  LabelResult,
  Parcel,
  ParcelStatus,
  RateQuery,
  RateQuote,
  TrackingEvent,
  TrackingResult,
} from "../../core/types.ts";
import { normalizeDzPhone } from "../../core/validation/phone.ts";
import {
  assertRequiredCredential,
  assertTracking,
  validateParcelInput,
} from "../../core/validation/validation.ts";
import { matchNamedRecord } from "../../geo/commune-match.ts";
import { assertWilayaCode } from "../../geo/wilayas.ts";

export interface MaystroConfig extends AdapterRuntimeOptions {
  apiKey: string;
  /** Backend host for fees, tracking, and cancel. Defaults to 'https://backend.maystro-delivery.com/api'. */
  backendBaseUrl?: string;
  /** Orders & locations host. Defaults to 'https://orders-management.maystro-delivery.com/api'. */
  baseUrl?: string;
}

const MAYSTRO_STATUS_MAP: Record<string, ParcelStatus> = {
  created: "CREATED",
  "4": "CREATED",
  pending: "READY_TO_SHIP",
  "5": "READY_TO_SHIP",
  "15": "PICKED_UP",
  picked_up: "PICKED_UP",
  in_transit: "IN_TRANSIT",
  "9": "IN_TRANSIT",
  at_hub: "AT_HUB",
  "8": "AT_HUB",
  out_for_delivery: "OUT_FOR_DELIVERY",
  "31": "OUT_FOR_DELIVERY",
  postponed: "DELIVERY_ATTEMPTED",
  "42": "DELIVERY_ATTEMPTED",
  delivered: "DELIVERED",
  "41": "DELIVERED",
  return_in_progress: "RETURN_REQUESTED",
  "10": "RETURN_REQUESTED",
  returned: "RETURNED",
  "52": "RETURNED",
  aborted: "CANCELLED",
  cancelled: "CANCELLED",
  "50": "CANCELLED",
};

export class MaystroAdapter implements CarrierAdapter {
  readonly id = "maystro" as const;
  private readonly ordersHttp: HttpClient;
  private readonly backendHttp: HttpClient;
  private readonly communesCache = new Map<number, Commune[]>();

  constructor(config: MaystroConfig) {
    const apiKey = assertRequiredCredential(config.apiKey, "apiKey", this.id);
    const authHeader = apiKey.startsWith("Token ") ? apiKey : `Token ${apiKey}`;
    const headers = { Authorization: authHeader };

    this.ordersHttp = new HttpClient({
      carrier: this.id,
      baseUrl:
        config.baseUrl ?? "https://orders-management.maystro-delivery.com/api",
      headers,
      timeoutMs: config.timeoutMs,
      fetch: config.fetch,
    });
    this.backendHttp = new HttpClient({
      carrier: this.id,
      baseUrl:
        config.backendBaseUrl ?? "https://backend.maystro-delivery.com/api",
      headers,
      timeoutMs: config.timeoutMs,
      fetch: config.fetch,
    });
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);
    const wilaya = assertWilayaCode(
      input.destination.wilayaCode,
      "destination.wilayaCode"
    );

    let { communeId } = input.destination;
    if (communeId === undefined) {
      const communes = await this.getCommunes(input.destination.wilayaCode);
      const found = matchNamedRecord(
        communes.map((c) => ({ ...c, arName: "" })),
        input.destination.commune
      );
      if (!found || found.id === undefined) {
        throw new ValidationError(
          `Maystro requires a numeric communeId (could not resolve commune "${input.destination.commune}" in wilaya ${input.destination.wilayaCode})`,
          this.id
        );
      }
      communeId = Number(found.id);
    }

    const raw = await this.ordersHttp.request<
      Array<{
        id?: string | number;
        tracking?: string;
        success?: boolean;
        errors?: unknown[];
      }>
    >({
      method: "POST",
      path: "/orders/",
      body: [
        {
          external_id: input.orderId,
          customer_name:
            `${input.recipient.firstName} ${input.recipient.lastName}`.trim(),
          customer_phone: normalizeDzPhone(input.recipient.phone),
          customer_phone2: input.recipient.phone2
            ? normalizeDzPhone(input.recipient.phone2)
            : undefined,
          destination_text:
            input.destination.address ?? input.destination.commune,
          wilaya: wilaya.name,
          commune: communeId,
          total_price: Math.round(input.codAmount),
          delivery_type: input.deliveryType === "stopdesk" ? 2 : 1,
          note_to_driver: input.note,
          express: false,
          details: input.products.map((p) => ({
            product: p.sku ?? "",
            description: p.name,
            quantity: p.quantity,
          })),
        },
      ],
    });

    const created = Array.isArray(raw) ? raw[0] : undefined;
    if (created?.success === false) {
      throw new ValidationError(
        "Maystro rejected parcel creation",
        this.id,
        created.errors
      );
    }

    const tracking = String(created?.tracking ?? created?.id ?? "").trim();
    if (!tracking) {
      throw new CarrierError("Maystro returned no tracking number", {
        carrier: this.id,
        details: raw,
      });
    }

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: "CREATED",
      rawStatus: "CREATED",
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    const raw = await this.backendHttp.request<{
      status?: string | number;
      history?: Array<{
        status?: string | number;
        created_at?: string;
        comment?: string;
      }>;
    }>({
      method: "GET",
      path: `/stores/orders/${encodeURIComponent(cleanTracking)}/`,
    });

    const events: TrackingEvent[] = (raw.history ?? []).map((item) => {
      const rawStatus = String(item.status ?? "");
      return {
        status: normalizeStatus(rawStatus, MAYSTRO_STATUS_MAP),
        rawStatus,
        timestamp: item.created_at ?? "",
        note: item.comment,
      };
    });

    const latestRaw = String(raw.status ?? events.at(-1)?.rawStatus ?? "");

    return {
      carrier: this.id,
      tracking,
      status: normalizeStatus(latestRaw, MAYSTRO_STATUS_MAP),
      rawStatus: latestRaw,
      events,
      raw,
    };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    const communes = await this.getCommunes(query.toWilaya);
    const firstCommuneId = communes[0]?.id;
    if (firstCommuneId === undefined) {
      return [];
    }

    const [home, desk] = await Promise.all([
      this.backendHttp.request<{ delivery_price?: number }>({
        method: "GET",
        path: "/stores/delivery_price/",
        query: { commune: firstCommuneId, delivery_type: 1, express: false },
      }),
      this.backendHttp.request<{ delivery_price?: number }>({
        method: "GET",
        path: "/stores/delivery_price/",
        query: { commune: firstCommuneId, delivery_type: 2, express: false },
      }),
    ]);

    return [
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice: home.delivery_price ?? null,
        stopdeskPrice: desk.delivery_price ?? null,
        currency: "DZD",
        raw: { home, desk },
      },
    ];
  }

  async cancelParcel(tracking: string): Promise<boolean> {
    await this.backendHttp.request({
      method: "PATCH",
      path: `/shared/status/${encodeURIComponent(tracking)}/`,
      body: { status: 50, abort_reason: 21 },
    });
    return true;
  }

  async getLabel(tracking: string): Promise<LabelResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    const pdf = await this.backendHttp.requestBytes({
      method: "POST",
      path: "/delivery/starter/starter_bordureau/",
      body: {
        all_created: true,
        orders_ids: [cleanTracking],
      },
    });

    if (pdf.byteLength === 0) {
      throw new CarrierError(
        `Maystro returned an empty label for "${cleanTracking}"`,
        { carrier: this.id }
      );
    }

    return {
      carrier: this.id,
      tracking: cleanTracking,
      pdf,
      format: "pdf",
    };
  }

  async getCommunes(wilayaCode: number): Promise<Commune[]> {
    assertWilayaCode(wilayaCode, "wilayaCode");
    const cached = this.communesCache.get(wilayaCode);
    if (cached) {
      return cached;
    }

    const raw = await this.ordersHttp.request<
      Array<{ id?: number; name?: string; wilaya?: number }>
    >({
      method: "GET",
      path: "/base/communes/",
      query: { wilaya: wilayaCode },
    });

    const communes = (Array.isArray(raw) ? raw : []).map((c) => ({
      id: c.id,
      name: c.name ?? "",
      wilayaCode: Number(c.wilaya ?? wilayaCode),
    }));
    this.communesCache.set(wilayaCode, communes);
    return communes;
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.ordersHttp.request({ method: "GET", path: "/base/wilayas/" })
    );
  }
}
