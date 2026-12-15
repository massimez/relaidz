import { CarrierError } from "../../core/errors.ts";
import { runHealthCheck } from "../../core/health.ts";
import { HttpClient } from "../../core/http.ts";
import { normalizeStatus } from "../../core/status.ts";
import type {
  AdapterRuntimeOptions,
  CarrierAdapter,
  CreateParcelInput,
  HealthCheckResult,
  Parcel,
  ParcelStatus,
  RateQuery,
  RateQuote,
  TrackingResult,
} from "../../core/types.ts";
import { normalizeDzPhone } from "../../core/validation/phone.ts";
import {
  assertRequiredCredential,
  assertTracking,
  validateParcelInput,
} from "../../core/validation/validation.ts";
import { assertWilayaCode } from "../../geo/wilayas.ts";

/** Legacy Procolis credentials (token + key). */
export interface ZrExpressLegacyConfig extends AdapterRuntimeOptions {
  baseUrl?: string;
  key: string;
  token: string;
}

/** New ZRExpress v2 credentials (apiKey + tenant). */
export interface ZrExpressV2Config extends AdapterRuntimeOptions {
  apiKey: string;
  baseUrl?: string;
  tenant: string;
}

export type ZrExpressConfig = ZrExpressLegacyConfig | ZrExpressV2Config;

function isV2Config(config: ZrExpressConfig): config is ZrExpressV2Config {
  return "apiKey" in config && "tenant" in config;
}

const ZREXPRESS_STATUS_MAP: Record<string, ParcelStatus> = {
  "en préparation": "CREATED",
  created: "CREATED",
  prêt: "READY_TO_SHIP",
  ramassé: "PICKED_UP",
  "en transit": "IN_TRANSIT",
  in_transit: "IN_TRANSIT",
  "en livraison": "OUT_FOR_DELIVERY",
  out_for_delivery: "OUT_FOR_DELIVERY",
  livré: "DELIVERED",
  delivered: "DELIVERED",
  retour: "RETURNED",
  returned: "RETURNED",
  annulé: "CANCELLED",
  cancelled: "CANCELLED",
};

export class ZrExpressAdapter implements CarrierAdapter {
  readonly id = "zrexpress" as const;
  private readonly http: HttpClient;
  private readonly isV2: boolean;

  constructor(config: ZrExpressConfig) {
    this.isV2 = isV2Config(config);
    if (isV2Config(config)) {
      const apiKey = assertRequiredCredential(config.apiKey, "apiKey", this.id);
      const tenant = assertRequiredCredential(config.tenant, "tenant", this.id);
      this.http = new HttpClient({
        carrier: this.id,
        baseUrl: config.baseUrl ?? "https://api.zrexpress.app/api/v1",
        headers: {
          "X-Api-Key": apiKey,
          "X-Tenant": tenant,
        },
        timeoutMs: config.timeoutMs,
        fetch: config.fetch,
      });
    } else {
      const token = assertRequiredCredential(config.token, "token", this.id);
      const key = assertRequiredCredential(config.key, "key", this.id);
      this.http = new HttpClient({
        carrier: this.id,
        baseUrl: config.baseUrl ?? "https://procolis.com/api_v1",
        headers: {
          token,
          key,
        },
        timeoutMs: config.timeoutMs,
        fetch: config.fetch,
      });
    }
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);

    if (this.isV2) {
      const raw = await this.http.request<{
        trackingNumber?: string;
        tracking?: string;
        labelUrl?: string;
      }>({
        method: "POST",
        path: "/parcels",
        body: {
          externalId: input.orderId,
          recipientName:
            `${input.recipient.firstName} ${input.recipient.lastName}`.trim(),
          phone: normalizeDzPhone(input.recipient.phone),
          phone2: input.recipient.phone2
            ? normalizeDzPhone(input.recipient.phone2)
            : undefined,
          address: input.destination.address ?? input.destination.commune,
          wilayaId: input.destination.wilayaCode,
          commune: input.destination.commune,
          deliveryType: input.deliveryType,
          codAmount: input.codAmount,
          products: input.products
            .map((p) => `${p.quantity}x ${p.name}`)
            .join(", "),
          note: input.note ?? "",
        },
      });

      const tracking = String(raw.trackingNumber ?? raw.tracking ?? "").trim();
      if (!tracking) {
        throw new CarrierError("ZRExpress v2 returned no tracking number", {
          carrier: this.id,
          details: raw,
        });
      }

      return {
        carrier: this.id,
        tracking,
        orderId: input.orderId,
        status: "CREATED",
        rawStatus: "created",
        labelUrl: raw.labelUrl,
        raw,
      };
    }

    const payload = {
      Colis: [
        {
          Tracking: input.orderId,
          TypeLivraison: input.deliveryType === "stopdesk" ? "1" : "0",
          TypeColis: input.hasExchange ? "1" : "0",
          Confrimee: "",
          Client:
            `${input.recipient.firstName} ${input.recipient.lastName}`.trim(),
          MobileA: normalizeDzPhone(input.recipient.phone),
          MobileB: input.recipient.phone2
            ? normalizeDzPhone(input.recipient.phone2)
            : "",
          Adresse: input.destination.address ?? input.destination.commune,
          IDWilaya: String(input.destination.wilayaCode),
          Commune: input.destination.commune,
          Total: String(input.codAmount),
          Note: input.note ?? "",
          TProduit: input.products
            .map((p) => `${p.quantity}x ${p.name}`)
            .join(", "),
          id_Externe: input.orderId,
          Source: "RelaiDz",
        },
      ],
    };

    const raw = await this.http.request<{
      Colis?: Array<{ Tracking?: string }>;
    }>({
      method: "POST",
      path: "/add_colis",
      body: payload,
    });

    const created = raw.Colis?.[0];
    const tracking = String(created?.Tracking ?? "").trim();
    if (!tracking) {
      throw new CarrierError("ZRExpress returned no tracking number", {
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
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    if (this.isV2) {
      const raw = await this.http.request<{
        status?: string;
        events?: Array<{ status?: string; timestamp?: string; note?: string }>;
      }>({
        method: "GET",
        path: `/parcels/${encodeURIComponent(cleanTracking)}/tracking`,
      });

      const events = (raw.events ?? []).map((e) => {
        const rawStatus = e.status ?? "";
        return {
          status: normalizeStatus(rawStatus, ZREXPRESS_STATUS_MAP),
          rawStatus,
          timestamp: e.timestamp ?? "",
          note: e.note,
        };
      });

      const latestRaw = raw.status ?? events.at(-1)?.rawStatus ?? "";
      return {
        carrier: this.id,
        tracking,
        status: normalizeStatus(latestRaw, ZREXPRESS_STATUS_MAP),
        rawStatus: latestRaw,
        events,
        raw,
      };
    }

    const raw = await this.http.request<{
      Colis?: Array<{ Situation?: string; DateH_Action?: string }>;
    }>({
      method: "POST",
      path: "/lire",
      body: { Colis: [{ Tracking: tracking }] },
    });

    const item = raw.Colis?.[0];
    const rawStatus = item?.Situation ?? "";

    return {
      carrier: this.id,
      tracking,
      status: normalizeStatus(rawStatus, ZREXPRESS_STATUS_MAP),
      rawStatus,
      events: item
        ? [
            {
              status: normalizeStatus(rawStatus, ZREXPRESS_STATUS_MAP),
              rawStatus,
              timestamp: item.DateH_Action ?? "",
            },
          ]
        : [],
      raw,
    };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    if (this.isV2) {
      const raw = await this.http.request<{
        homePrice?: number;
        stopdeskPrice?: number;
        returnFee?: number;
      }>({
        method: "GET",
        path: "/rates",
        query: { fromWilaya: query.fromWilaya, toWilaya: query.toWilaya },
      });

      return [
        {
          carrier: this.id,
          fromWilaya: query.fromWilaya,
          toWilaya: query.toWilaya,
          homePrice: raw.homePrice ?? null,
          stopdeskPrice: raw.stopdeskPrice ?? null,
          returnFee: raw.returnFee ?? null,
          currency: "DZD",
          raw,
        },
      ];
    }

    const raw = await this.http.request<
      Array<{
        IDWilaya: number;
        Domicile?: number;
        Stopdesk?: number;
        Annuler?: number;
      }>
    >({
      method: "POST",
      path: "/tarification",
      body: {},
    });

    const match = Array.isArray(raw)
      ? raw.find((row) => Number(row.IDWilaya) === query.toWilaya)
      : undefined;
    if (!match) {
      return [];
    }

    return [
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice: match.Domicile ?? null,
        stopdeskPrice: match.Stopdesk ?? null,
        returnFee: match.Annuler ?? null,
        currency: "DZD",
        raw: match,
      },
    ];
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.isV2
        ? this.http.request({ method: "GET", path: "/health" })
        : this.http.request({ method: "GET", path: "/token" })
    );
  }
}
