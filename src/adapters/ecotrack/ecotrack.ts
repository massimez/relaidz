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
  CarrierId,
  Commune,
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
import ecotrackCarriersData from "./ecotrack-carriers.json" with {
  type: "json",
};

export type EcotrackPresetId = keyof typeof ecotrackCarriersData;

export const ECOTRACK_PRESETS: Record<
  EcotrackPresetId,
  { name: string; baseUrl: string }
> = ecotrackCarriersData;

export interface EcotrackConfig extends AdapterRuntimeOptions {
  /** When true, calls POST /api/v1/valid/order right after creation. Defaults to false. */
  autoValidate?: boolean;
  /** Carrier's Ecotrack platform URL (optional if preset is provided). */
  baseUrl?: string;
  /** Custom carrier id (e.g. 'dhd', 'anderson', 'ecotrack'). Defaults to preset or 'ecotrack'. */
  id?: CarrierId;
  /** Built-in Ecotrack white-label preset (e.g. 'dhd', 'anderson', 'conexlog'). */
  preset?: EcotrackPresetId;
  token: string;
}

const ECOTRACK_STATUS_MAP: Record<string, ParcelStatus> = {
  prete_a_expedier: "READY_TO_SHIP",
  en_ramassage: "PICKED_UP",
  en_preparation: "CREATED",
  vers_hub: "IN_TRANSIT",
  en_hub: "AT_HUB",
  vers_wilaya: "IN_TRANSIT",
  en_livraison: "OUT_FOR_DELIVERY",
  suspendu: "DELIVERY_ATTEMPTED",
  livre_non_encaisse: "DELIVERED",
  encaisse_non_paye: "DELIVERED",
  paiements_prets: "DELIVERED",
  paye_et_archive: "DELIVERED",
  retour_chez_livreur: "RETURN_REQUESTED",
  retour_transit_entrepot: "RETURN_REQUESTED",
  retour_en_traitement: "RETURN_REQUESTED",
  retour_recu: "RETURNED",
  retour_archive: "RETURNED",
  annule: "CANCELLED",
};

/**
 * Reusable adapter for Ecotrack and all white-label Ecotrack carriers (DHD, Anderson, Conexlog, etc.).
 */
export class EcotrackAdapter implements CarrierAdapter {
  readonly id: CarrierId;
  private readonly http: HttpClient;
  private readonly autoValidate: boolean;

  constructor(config: EcotrackConfig) {
    const presetInfo = config.preset
      ? ECOTRACK_PRESETS[config.preset]
      : undefined;
    const baseUrl = config.baseUrl ?? presetInfo?.baseUrl;
    if (!baseUrl) {
      throw new ValidationError(
        'EcotrackAdapter requires either "baseUrl" or a valid "preset" (e.g. "dhd", "anderson")'
      );
    }
    if (!baseUrl.startsWith("https://")) {
      throw new ValidationError(
        `EcotrackAdapter baseUrl must use https:// (received "${baseUrl}")`
      );
    }

    this.id = config.id ?? config.preset ?? "ecotrack";
    const token = assertRequiredCredential(config.token, "token", this.id);
    this.autoValidate = config.autoValidate ?? false;
    this.http = new HttpClient({
      carrier: this.id,
      baseUrl,
      headers: { Authorization: `Bearer ${token}` },
      timeoutMs: config.timeoutMs,
      fetch: config.fetch,
    });
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);

    const raw = await this.http.request<{
      error?: string | number;
      message?: string;
      success?: boolean;
      tracking?: string;
    }>({
      method: "POST",
      path: "/api/v1/create/order",
      query: {
        reference: input.orderId,
        nom_client:
          `${input.recipient.firstName} ${input.recipient.lastName}`.trim(),
        telephone: normalizeDzPhone(input.recipient.phone),
        telephone_2: input.recipient.phone2
          ? normalizeDzPhone(input.recipient.phone2)
          : undefined,
        adresse: input.destination.address ?? input.destination.commune,
        commune: input.destination.commune,
        code_wilaya: input.destination.wilayaCode,
        montant: input.codAmount,
        produit: input.products
          .map((p) => `${p.quantity}x ${p.name}`)
          .join(", "),
        remarque: input.note,
        type: input.hasExchange ? 2 : 1,
        stop_desk: input.deliveryType === "stopdesk" ? 1 : 0,
        weight: input.weightKg,
      },
    });

    if (!isRecord(raw) || raw.success === false) {
      throw new ValidationError(
        (isRecord(raw) && typeof raw.message === "string"
          ? raw.message
          : undefined) ?? "Ecotrack rejected parcel creation",
        this.id,
        raw
      );
    }

    const tracking = String(raw.tracking ?? "").trim();
    if (!tracking) {
      throw new CarrierError("Ecotrack returned no tracking number", {
        carrier: this.id,
        details: raw,
      });
    }

    if (this.autoValidate) {
      try {
        await this.http.request({
          method: "POST",
          path: "/api/v1/valid/order",
          query: { tracking },
        });
      } catch (err) {
        throw new CarrierError(
          `Ecotrack parcel "${tracking}" was created as draft but auto-validation failed`,
          { carrier: this.id, details: { tracking }, cause: err }
        );
      }
    }

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: this.autoValidate ? "CREATED" : "DRAFT",
      rawStatus: this.autoValidate ? "validated" : "prete_a_expedier",
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    interface EcotrackTrackEntry {
      activity?: Array<{
        date?: string;
        status?: string;
        reason?: string;
        location?: string;
      }>;
      status?: string;
      tracking?: string;
    }

    const raw = await this.http.request<unknown>({
      method: "GET",
      path: "/api/v1/get/tracking/info",
      query: { tracking: cleanTracking },
    });

    let entry: EcotrackTrackEntry | undefined;
    if (isRecord(raw)) {
      if (Array.isArray(raw.data)) {
        entry = (raw.data as EcotrackTrackEntry[]).find(
          (row) => row.tracking === cleanTracking
        );
      } else if ("activity" in raw || "status" in raw) {
        entry = raw as EcotrackTrackEntry;
      } else if (Object.hasOwn(raw, cleanTracking)) {
        entry = raw[cleanTracking] as EcotrackTrackEntry;
      }
    }

    if (!entry) {
      throw new NotFoundError(
        `Ecotrack parcel "${cleanTracking}" not found in tracking response`,
        this.id,
        raw
      );
    }

    const events: TrackingEvent[] = (entry.activity ?? []).map((item) => {
      const rawStatus = item.status ?? "";
      return {
        status: normalizeStatus(rawStatus, ECOTRACK_STATUS_MAP),
        rawStatus,
        timestamp: item.date ?? "",
        location: item.location,
        note: item.reason,
      };
    });

    const latestRaw = entry.status ?? events.at(-1)?.rawStatus ?? "";

    return {
      carrier: this.id,
      tracking,
      status: normalizeStatus(latestRaw, ECOTRACK_STATUS_MAP),
      rawStatus: latestRaw,
      events,
      raw,
    };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    const raw = await this.http.request<{
      livraison?: Array<{
        wilaya_id: number;
        tarif: string | number;
        tarif_stopdesk: string | number;
      }>;
    }>({
      method: "GET",
      path: "/api/v1/get/fees",
    });

    const match = raw.livraison?.find(
      (row) => Number(row.wilaya_id) === query.toWilaya
    );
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
      method: "DELETE",
      path: "/api/v1/delete/order",
      query: { tracking },
    });
    return raw.success !== false;
  }

  async getLabel(tracking: string): Promise<LabelResult> {
    const raw = await this.http.request<{ url?: string }>({
      method: "GET",
      path: "/api/v1/get/order/label",
      query: { tracking },
    });
    return {
      carrier: this.id,
      tracking,
      url: raw.url,
    };
  }

  async getCommunes(wilayaCode: number): Promise<Commune[]> {
    assertWilayaCode(wilayaCode, "wilayaCode");
    const raw = await this.http.request<
      Array<{
        nom?: string;
        wilaya_id?: number;
        has_stop_desk?: number | boolean;
      }>
    >({
      method: "GET",
      path: "/api/v1/get/communes",
      query: { wilaya_id: wilayaCode },
    });

    return (Array.isArray(raw) ? raw : []).map((c) => ({
      name: c.nom ?? "",
      wilayaCode: Number(c.wilaya_id ?? wilayaCode),
      hasStopdesk: Boolean(c.has_stop_desk),
    }));
  }

  async getStopdesks(wilayaCode?: number): Promise<Stopdesk[]> {
    if (wilayaCode !== undefined) {
      assertWilayaCode(wilayaCode, "wilayaCode");
    }

    const raw = await this.http.request<
      Array<{
        nom?: string;
        wilaya_id?: number;
        has_stop_desk?: number | boolean;
      }>
    >({
      method: "GET",
      path: "/api/v1/get/communes",
      query: wilayaCode === undefined ? undefined : { wilaya_id: wilayaCode },
    });

    return (Array.isArray(raw) ? raw : [])
      .filter((c) => Boolean(c.has_stop_desk))
      .map((c) => {
        const wCode = Number(c.wilaya_id ?? wilayaCode ?? 0);
        const commune = c.nom ?? "";
        return {
          id: `${wCode}-${commune}`,
          name: `${commune} Stopdesk`,
          wilayaCode: wCode,
          commune,
        };
      });
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.http.request({ method: "GET", path: "/api/v1/get/wilayas" })
    );
  }
}
