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

export interface MdmConfig extends AdapterRuntimeOptions {
  apiKey: string;
  baseUrl?: string;
  /** MDM store identifier (e.g. 'STR-...'). */
  storeId: string;
}

const MDM_STATUS_MAP: Record<string, ParcelStatus> = {
  "out-of-stock": "DRAFT",
  confirmed: "CREATED",
  preparing: "CREATED",
  packaged: "READY_TO_SHIP",
  "ready-for-dispatch": "READY_TO_SHIP",
  "received-by-mdm": "PICKED_UP",
  dispatched: "IN_TRANSIT",
  received: "AT_HUB",
  "in-transit": "IN_TRANSIT",
  "ready-for-delivery": "OUT_FOR_DELIVERY",
  "out-for-delivery": "OUT_FOR_DELIVERY",
  postponed: "DELIVERY_ATTEMPTED",
  "delivery-attempt-failed": "DELIVERY_ATTEMPTED",
  delivered: "DELIVERED",
  "delivered-partially": "DELIVERED",
  returning: "RETURN_REQUESTED",
  "return-ready": "RETURN_REQUESTED",
  returned: "RETURNED",
  lost: "CANCELLED",
};

export class MdmAdapter implements CarrierAdapter {
  readonly id = "mdm" as const;
  private readonly http: HttpClient;
  private readonly storeId: string;

  constructor(config: MdmConfig) {
    this.storeId = assertRequiredCredential(config.storeId, "storeId", this.id);
    const apiKey = assertRequiredCredential(config.apiKey, "apiKey", this.id);
    this.http = new HttpClient({
      carrier: this.id,
      baseUrl: config.baseUrl ?? "https://api.mdm.express",
      headers: {
        "x-api-key": apiKey,
      },
      timeoutMs: config.timeoutMs,
      fetch: config.fetch,
    });
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);

    const raw = await this.http.request<{
      trackingId?: string;
      orderId?: string;
    }>({
      method: "POST",
      path: "/api/v2/shipping/parcels",
      body: {
        storeId: this.storeId,
        destination: {
          cityId: input.destination.communeId
            ? String(input.destination.communeId)
            : `DZA${String(input.destination.wilayaCode).padStart(2, "0")}`,
          streetAddress: input.destination.address ?? input.destination.commune,
        },
        client: {
          fullName:
            `${input.recipient.firstName} ${input.recipient.lastName}`.trim(),
          phone: normalizeDzPhone(input.recipient.phone),
          secondaryPhone: input.recipient.phone2
            ? normalizeDzPhone(input.recipient.phone2)
            : undefined,
        },
        products: input.products.map((p) => ({
          trackingId: p.sku ?? p.name,
          displayName: p.name,
          quantity: p.quantity,
          price: p.price,
        })),
        productsPrice: input.codAmount,
        isShippingFree: Boolean(input.freeShipping),
        isStopDesk: input.deliveryType === "stopdesk",
        stopDeskId: input.destination.stopdeskId,
        fragile: Boolean(input.fragile),
        notes: input.note
          ? `Ref: ${input.orderId} - ${input.note}`
          : `Ref: ${input.orderId}`,
      },
    });

    const tracking = String(raw.trackingId ?? raw.orderId ?? "").trim();
    if (!tracking) {
      throw new CarrierError("MDM returned no tracking number", {
        carrier: this.id,
        details: raw,
      });
    }

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: "CREATED",
      rawStatus: "confirmed",
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    const raw = await this.http.request<{
      status?: string;
      statusHistory?: Array<{
        status?: string;
        timestamp?: string;
        note?: string;
      }>;
    }>({
      method: "GET",
      path: `/api/v2/shipping/parcels/${encodeURIComponent(cleanTracking)}`,
    });

    const events: TrackingEvent[] = (raw.statusHistory ?? []).map((item) => {
      const rawStatus = item.status ?? "";
      return {
        status: normalizeStatus(rawStatus, MDM_STATUS_MAP),
        rawStatus,
        timestamp: item.timestamp ?? "",
        note: item.note,
      };
    });

    const latestRaw = raw.status ?? events.at(-1)?.rawStatus ?? "";

    return {
      carrier: this.id,
      tracking,
      status: normalizeStatus(latestRaw, MDM_STATUS_MAP),
      rawStatus: latestRaw,
      events,
      raw,
    };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    const stateId = `DZA${String(query.toWilaya).padStart(2, "0")}`;
    const raw = await this.http.request<{
      fees?: { shipping?: number; stopDesk?: number; return?: number };
    }>({
      method: "POST",
      path: "/api/v2/shipping/parcels/calculate-fees",
      body: { storeId: this.storeId, stateId },
    });

    if (!raw.fees) {
      return [];
    }

    return [
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice: raw.fees.shipping ?? null,
        stopdeskPrice: raw.fees.stopDesk ?? null,
        returnFee: raw.fees.return ?? null,
        currency: "DZD",
        raw,
      },
    ];
  }

  async getStopdesks(wilayaCode?: number): Promise<Stopdesk[]> {
    if (wilayaCode !== undefined) {
      assertWilayaCode(wilayaCode, "wilayaCode");
    }

    const raw = await this.http.request<{
      data?: Array<{
        id?: string;
        name?: string;
        cityName?: string;
        address?: string;
        enabled?: boolean;
      }>;
    }>({
      method: "GET",
      path: "/api/v2/shipping/companies/offices",
      query: {
        countryId: "DZA",
        stateId:
          wilayaCode === undefined
            ? undefined
            : `DZA${String(wilayaCode).padStart(2, "0")}`,
      },
    });

    return (raw.data ?? [])
      .filter((office) => office.enabled !== false)
      .map((office) => ({
        id: office.id ?? "",
        name: office.name ?? "",
        wilayaCode: wilayaCode ?? 0,
        commune: office.cityName ?? "",
        address: office.address,
      }));
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.http.request({
        method: "GET",
        path: "/api/geo/countries/DZA/deliverable-states",
      })
    );
  }
}
