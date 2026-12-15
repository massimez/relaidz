import { CarrierError, ValidationError } from "../../core/errors.ts";
import { runHealthCheck } from "../../core/health.ts";
import { HttpClient } from "../../core/http.ts";
import { isRecord, toNullablePrice } from "../../core/parse.ts";
import type {
  AdapterRuntimeOptions,
  CarrierAdapter,
  Commune,
  CreateParcelInput,
  HealthCheckResult,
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
import { assertWilayaCode } from "../../geo/wilayas.ts";

export interface ElogistiaConfig extends AdapterRuntimeOptions {
  apiKey: string;
  baseUrl?: string;
  /** Required by Elogistia on order creation; defaults to 'customer@example.com'. */
  email?: string;
}

function mapElogistiaStatus(rawStatus: string): ParcelStatus {
  const s = rawStatus.trim().toLowerCase();
  if (!s) {
    return "UNKNOWN";
  }
  if (s.includes("retour") || s.includes("return")) {
    return "RETURNED";
  }
  if (s.includes("annul") || s.includes("cancel") || s.includes("supprim")) {
    return "CANCELLED";
  }
  if (
    s.includes("non livr") ||
    s.includes("echec") ||
    s.includes("échec") ||
    s.includes("tentative")
  ) {
    return "DELIVERY_ATTEMPTED";
  }
  if (s.includes("en livraison") || s.includes("livreur")) {
    return "OUT_FOR_DELIVERY";
  }
  if (s.includes("livré") || s.includes("livre") || s.includes("delivered")) {
    return "DELIVERED";
  }
  if (
    s.includes("transit") ||
    s.includes("expédi") ||
    s.includes("dispatch") ||
    s.includes("en cours")
  ) {
    return "IN_TRANSIT";
  }
  if (s.includes("attente") || s.includes("créé") || s.includes("nouveau")) {
    return "CREATED";
  }
  return "UNKNOWN";
}

export class ElogistiaAdapter implements CarrierAdapter {
  readonly id = "elogistia" as const;
  private readonly http: HttpClient;
  private readonly apiKey: string;
  private readonly email: string;

  constructor(config: ElogistiaConfig) {
    this.apiKey = assertRequiredCredential(config.apiKey, "apiKey", this.id);
    this.email = config.email ?? "customer@example.com";
    this.http = new HttpClient({
      carrier: this.id,
      baseUrl: config.baseUrl ?? "https://api.elogistia.com",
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

    const raw = await this.http.request<{
      error?: string;
      success?: string | boolean;
    }>({
      method: "POST",
      path: "/insertCommande/",
      query: {
        apiKey: this.apiKey,
        name: input.recipient.lastName,
        firstname: input.recipient.firstName,
        mail: this.email,
        phone: normalizeDzPhone(input.recipient.phone),
        address: input.destination.address ?? input.destination.commune,
        commune: input.destination.commune,
        wilaya: wilaya.name,
        product: input.products
          .map((p) => `${p.quantity}x ${p.name}`)
          .join(", "),
        price: input.codAmount,
        fraisDeLivraison: 0,
        stop_desk: input.deliveryType === "stopdesk" ? 2 : 1,
        modeDeLivraison: input.deliveryType === "stopdesk" ? 2 : 1,
        IdCommande: input.orderId,
        remarque: input.note,
      },
    });

    if (!isRecord(raw) || raw.error || raw.success === false) {
      throw new ValidationError(
        (isRecord(raw) && typeof raw.error === "string"
          ? raw.error
          : undefined) ?? "Elogistia rejected parcel creation",
        this.id,
        raw
      );
    }

    const tracking = typeof raw.success === "string" ? raw.success.trim() : "";
    if (!tracking) {
      throw new CarrierError("Elogistia returned no tracking number", {
        carrier: this.id,
        details: raw,
      });
    }

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: "CREATED",
      rawStatus: "créé",
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    const raw = await this.http.request<
      Array<{ Date?: string; Statut?: string; Log?: string }>
    >({
      method: "GET",
      path: "/getTracking/",
      query: { apiKey: this.apiKey, tracking: cleanTracking },
    });

    const rows = Array.isArray(raw) ? raw : [];
    const events: TrackingEvent[] = rows.map((row) => {
      const rawStatus = row.Statut ?? row.Log ?? "";
      return {
        status: mapElogistiaStatus(rawStatus),
        rawStatus,
        timestamp: row.Date ?? "",
        note: row.Log,
      };
    });

    const latestRaw = events.at(-1)?.rawStatus ?? "";

    return {
      carrier: this.id,
      tracking: cleanTracking,
      status: mapElogistiaStatus(latestRaw),
      rawStatus: latestRaw,
      events,
      raw,
    };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    const raw = await this.http.request<
      Array<{
        wilayaID?: string | number;
        home?: string | number | null;
        stopdesk?: string | number | null;
      }>
    >({
      method: "GET",
      path: "/getShippingCost/",
      query: { key: this.apiKey },
    });

    const match = Array.isArray(raw)
      ? raw.find((r) => Number(r.wilayaID) === query.toWilaya)
      : undefined;
    if (!match) {
      return [];
    }

    return [
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice: toNullablePrice(match.home),
        stopdeskPrice: toNullablePrice(match.stopdesk),
        currency: "DZD",
        raw: match,
      },
    ];
  }

  async getCommunes(wilayaCode: number): Promise<Commune[]> {
    assertWilayaCode(wilayaCode, "wilayaCode");
    const raw = await this.http.request<
      Array<{ Id?: string | number; Name?: string; WilayaId?: string | number }>
    >({
      method: "GET",
      path: "/getMunicipalities/",
      query: { key: this.apiKey },
    });

    return (Array.isArray(raw) ? raw : [])
      .filter((c) => Number(c.WilayaId) === wilayaCode)
      .map((c) => ({
        id: c.Id,
        name: c.Name ?? "",
        wilayaCode,
      }));
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.http.request({
        method: "GET",
        path: "/getShippingCost/",
        query: { key: this.apiKey },
      })
    );
  }
}
