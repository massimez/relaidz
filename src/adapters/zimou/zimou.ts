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
  CreateParcelInput,
  HealthCheckResult,
  LabelResult,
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

const DIGITS_RE = /^\d+$/u;

export type ZimouHomeDeliveryTier = "Express" | "Flexible";

export interface ZimouConfig extends AdapterRuntimeOptions {
  baseUrl?: string;
  /** Home delivery tier: "Express" (default, faster) or "Flexible" (economy). */
  homeDeliveryTier?: ZimouHomeDeliveryTier;
  id?: CarrierId;
  token: string;
}

const ZIMOU_STATUS_ID_MAP: Record<number, ParcelStatus> = {
  1: "CREATED", // EN PREPARATION
  2: "READY_TO_SHIP", // PRÊT À EXPÉDIER
  3: "PICKED_UP", // EXPEDIE
  4: "IN_TRANSIT", // VERS WILAYA (SAC)
  5: "AT_HUB", // CENTRE (HUB)
  6: "IN_TRANSIT", // TRANSFERT (SAC)
  7: "OUT_FOR_DELIVERY", // SORTIE EN LIVRAISON
  8: "DELIVERED", // LIVRÉ
  9: "DELIVERY_ATTEMPTED", // ÉCHEC DE LIVRAISON
  10: "DELIVERY_ATTEMPTED", // ALERT
  11: "DELIVERY_ATTEMPTED", // REPORTER (Date)
  12: "CREATED", // EN ATTENTE
  13: "DELIVERY_ATTEMPTED", // TENTATIVE ÉCHOUÉE 1
  14: "DELIVERY_ATTEMPTED", // TENTATIVE ÉCHOUÉE 2
  15: "DELIVERY_ATTEMPTED", // TENTATIVE ÉCHOUÉE 3
  16: "RETURN_REQUESTED", // RETOUR VERS CENTRE
  17: "RETURN_REQUESTED", // RETOURNEE AU CENTRE
  18: "AT_HUB", // RETOUR A RETIRER
  19: "RETURN_REQUESTED", // RETOUR VERS VENDEUR (SAC)
  20: "RETURNED", // RETOURNEE AU VENDEUR (SAC)
  21: "IN_TRANSIT", // SOCIETE PARTENAIRE
  22: "DELIVERY_ATTEMPTED", // REFUSÉ
  23: "PICKED_UP", // PICKUP
  24: "IN_TRANSIT", // En Dispatche
  25: "IN_TRANSIT", // Dispatché
  26: "CREATED", // WAREHOUSE EN PREPARATION
  28: "READY_TO_SHIP", // WAREHOUSE PRET
  29: "RETURNED", // WAREHOUSE RETOURNÉE
  30: "CANCELLED", // WAREHOUSE DEMANDE ANNULATION
  31: "CANCELLED", // WAREHOUSE ANNULÉE
  33: "READY_TO_SHIP", // PAS ENCORE RAMASSÉ
  34: "CREATED", // DROPSHIP EN PREPARATION
  35: "READY_TO_SHIP", // DROPSHIP PRET
  36: "AT_HUB", // ECHANGE A RETIRER
  37: "RETURNED", // DROPSHIPS RETOURNÉE
  39: "PICKED_UP", // ECHANGE COLLECTÉ
  40: "AT_HUB", // AU CENTRE
  41: "CANCELLED", // DROPSHIPS DEMANDE ANNULATION
  42: "CANCELLED", // DROPSHIPS ANNULÉE
  43: "CREATED", // FRET EN PREPARATION
  44: "READY_TO_SHIP", // FRET PRET
  45: "CANCELLED", // FRET DEMANDE ANNULATION
  46: "CANCELLED", // FRET ANNULÉE
  112: "IN_TRANSIT", // En localisation
  113: "OUT_FOR_DELIVERY", // Prêt pour livreur
  114: "IN_TRANSIT", // En Transit
  115: "AT_HUB", // En Hub
  116: "RETURN_REQUESTED", // Retour (Station)
};

const ZIMOU_STATUS_NAME_MAP: Record<string, ParcelStatus> = {
  "en preparation": "CREATED",
  "prêt à expédier": "READY_TO_SHIP",
  "en attente": "CREATED",
  "pas encore ramassé": "READY_TO_SHIP",
  expedie: "PICKED_UP",
  pickup: "PICKED_UP",
  "vers wilaya ( sac )": "IN_TRANSIT",
  "centre ( hub )": "AT_HUB",
  "transfert (sac)": "IN_TRANSIT",
  "societe partenaire": "IN_TRANSIT",
  "en dispatche": "IN_TRANSIT",
  dispatché: "IN_TRANSIT",
  "au centre": "AT_HUB",
  "en transit": "IN_TRANSIT",
  "en hub": "AT_HUB",
  "sortie en livraison": "OUT_FOR_DELIVERY",
  "prêt pour livreur": "OUT_FOR_DELIVERY",
  livré: "DELIVERED",
  "échec de livraison": "DELIVERY_ATTEMPTED",
  "reporter (date)": "DELIVERY_ATTEMPTED",
  "tentative échouée 1": "DELIVERY_ATTEMPTED",
  "tentative échouée 2": "DELIVERY_ATTEMPTED",
  "tentative échouée 3": "DELIVERY_ATTEMPTED",
  refusé: "DELIVERY_ATTEMPTED",
  "retour vers centre": "RETURN_REQUESTED",
  "retournee au centre": "RETURN_REQUESTED",
  "retour vers vendeur (sac)": "RETURN_REQUESTED",
  "retour (station)": "RETURN_REQUESTED",
  "retournee au vendeur (sac)": "RETURNED",
  "warehouse annulée": "CANCELLED",
  "dropships annulée": "CANCELLED",
  "fret annulée": "CANCELLED",
};

function mapZimouStatus(
  statusId?: number | string,
  statusName?: string
): ParcelStatus {
  if (statusId !== undefined && statusId !== "") {
    const numericId = Number(statusId);
    if (
      Number.isInteger(numericId) &&
      Object.hasOwn(ZIMOU_STATUS_ID_MAP, numericId)
    ) {
      return ZIMOU_STATUS_ID_MAP[numericId] ?? "UNKNOWN";
    }
  }
  return normalizeStatus(statusName, ZIMOU_STATUS_NAME_MAP);
}

function buildZimouNote(pkg: ZimouPackagePayload): string | undefined {
  const parts = [
    pkg.observation,
    pkg.tracking_partner_company
      ? `Via: ${pkg.tracking_partner_company}`
      : undefined,
    pkg.delivery_company_tracking_code
      ? `Partner tracking: ${pkg.delivery_company_tracking_code}`
      : undefined,
  ].filter((part): part is string => Boolean(part));

  return parts.length > 0 ? parts.join(" | ") : undefined;
}

interface ZimouPackagePayload {
  created_at?: string;
  delivery_company_tracking_code?: string;
  id?: number | string;
  message?: string;
  observation?: string;
  print_url?: string;
  status_id?: number;
  status_name?: string;
  tracking_code?: string;
  tracking_partner_company?: string;
  updated_at?: string;
}

/**
 * Adapter for Zimou Express (v3 API) — Algerian delivery router that dispatches
 * parcels to partner carriers (Yalidine, Maystro, DHD, etc.).
 */
export class ZimouAdapter implements CarrierAdapter {
  readonly id: CarrierId;
  private readonly http: HttpClient;
  private readonly homeDeliveryTier: ZimouHomeDeliveryTier;

  constructor(config: ZimouConfig) {
    this.id = config.id ?? "zimou";
    const token = assertRequiredCredential(config.token, "token", this.id);
    this.homeDeliveryTier = config.homeDeliveryTier ?? "Express";
    this.http = new HttpClient({
      carrier: this.id,
      baseUrl: config.baseUrl ?? "https://zimou.express/api",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      timeoutMs: config.timeoutMs,
      fetch: config.fetch,
    });
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);
    assertWilayaCode(input.destination.wilayaCode, "destination.wilayaCode");

    const totalQty = input.products.reduce((sum, p) => sum + p.quantity, 0);
    const payload: Record<string, unknown> = {
      type: "ecommerce",
      name: input.products.map((p) => `${p.quantity}x ${p.name}`).join(", "),
      client_first_name: input.recipient.firstName,
      client_last_name: input.recipient.lastName,
      client_phone: normalizeDzPhone(input.recipient.phone),
      address: input.destination.address ?? input.destination.commune,
      order_id: input.orderId,
      price: String(input.codAmount),
      free_delivery: input.freeShipping ? "true" : "false",
      delivery_type:
        input.deliveryType === "stopdesk"
          ? "Point relais"
          : this.homeDeliveryTier,
      wilaya: String(input.destination.wilayaCode),
      commune: input.destination.commune,
      can_be_opened: true,
      quantity_items: totalQty,
    };

    if (input.recipient.phone2) {
      payload.client_phone2 = normalizeDzPhone(input.recipient.phone2);
    }
    if (input.note) {
      payload.observation = input.note;
    }
    if (input.weightKg !== undefined) {
      payload.weight = input.weightKg;
    }
    if (input.destination.stopdeskId !== undefined) {
      payload.office_id = input.destination.stopdeskId;
    }

    const raw = await this.http.request<
      {
        data?: ZimouPackagePayload;
        error?: number | boolean;
        message?: string;
      } & ZimouPackagePayload
    >({
      method: "POST",
      path: "/v3/packages",
      body: payload,
    });

    if (isRecord(raw) && Number(raw.error) === 1) {
      throw new ValidationError(
        typeof raw.message === "string"
          ? raw.message
          : "Zimou Express rejected parcel creation",
        this.id,
        raw
      );
    }

    const pkg: ZimouPackagePayload = raw.data ?? raw;
    const tracking = String(pkg.tracking_code ?? pkg.id ?? "").trim();
    if (!tracking) {
      throw new CarrierError("Zimou Express returned no tracking code", {
        carrier: this.id,
        details: raw,
      });
    }

    const rawStatus =
      pkg.status_name ??
      (pkg.status_id === undefined ? "EN PREPARATION" : String(pkg.status_id));

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: mapZimouStatus(pkg.status_id, pkg.status_name),
      rawStatus,
      labelUrl: pkg.print_url,
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    const { pkg, raw } = await this.fetchPackage(cleanTracking);

    const rawStatus =
      pkg.status_name ??
      (pkg.status_id === undefined ? "" : String(pkg.status_id));
    const status = mapZimouStatus(pkg.status_id, pkg.status_name);
    const note = buildZimouNote(pkg);

    return {
      carrier: this.id,
      tracking: pkg.tracking_code ?? cleanTracking,
      status,
      rawStatus,
      events: rawStatus
        ? [
            {
              status,
              rawStatus,
              timestamp: pkg.updated_at ?? pkg.created_at ?? "",
              note,
            },
          ]
        : [],
      raw,
    };
  }

  private async fetchPackage(
    cleanTracking: string
  ): Promise<{ pkg: ZimouPackagePayload; raw: unknown }> {
    if (DIGITS_RE.test(cleanTracking)) {
      const res = await this.http.request<
        { data?: ZimouPackagePayload; message?: string } & ZimouPackagePayload
      >({
        method: "GET",
        path: `/v3/packages/${encodeURIComponent(cleanTracking)}`,
      });
      const candidate: ZimouPackagePayload = res.data ?? res;
      if (!isRecord(candidate) || candidate.message) {
        throw new NotFoundError(
          `Zimou Express parcel "${cleanTracking}" not found`,
          this.id,
          res
        );
      }
      return { pkg: candidate, raw: res };
    }

    const res = await this.http.request<Record<string, unknown>>({
      method: "GET",
      path: "/v3/packages/status",
      query: { "packages[]": cleanTracking },
    });
    const nested = isRecord(res.data) ? res.data : res;
    const found =
      isRecord(nested) && Object.hasOwn(nested, cleanTracking)
        ? nested[cleanTracking]
        : undefined;
    if (!isRecord(found)) {
      throw new NotFoundError(
        `Zimou Express parcel "${cleanTracking}" not found`,
        this.id,
        res
      );
    }
    return { pkg: found as ZimouPackagePayload, raw: res };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    const raw = await this.http.request<
      Record<string, unknown>[] | { data?: Record<string, unknown>[] }
    >({
      method: "GET",
      path: "/v3/my/prices",
    });

    const rows = Array.isArray(raw) ? raw : (raw.data ?? []);
    const match = rows.find(
      (row) =>
        Number(row.wilaya_id ?? row.wilaya_code ?? row.id ?? 0) ===
        query.toWilaya
    );
    if (!match) {
      return [];
    }

    return [
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice: toNullablePrice(
          (match.express_price ??
            match.home_price ??
            match.delivery_price ??
            match.price) as string | number | null | undefined
        ),
        stopdeskPrice: toNullablePrice(
          (match.stopdesk_price ??
            match.point_relais_price ??
            match.desk_price) as string | number | null | undefined
        ),
        returnFee: toNullablePrice(
          (match.return_fee ?? match.retour_price) as
            | string
            | number
            | null
            | undefined
        ),
        currency: "DZD",
        raw: match,
      },
    ];
  }

  async cancelParcel(tracking: string): Promise<boolean> {
    const cleanTracking = assertTracking(tracking, this.id);
    const raw = await this.http.request<{ success?: boolean }>({
      method: "DELETE",
      path: "/v3/packages/bulk",
      body: { tracking_codes: [cleanTracking] },
    });
    return raw.success !== false;
  }

  async getLabel(tracking: string): Promise<LabelResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    let printUrl: string | undefined;

    if (DIGITS_RE.test(cleanTracking)) {
      const res = await this.http.request<
        {
          data?: ZimouPackagePayload;
        } & ZimouPackagePayload
      >({
        method: "GET",
        path: `/v3/packages/${encodeURIComponent(cleanTracking)}`,
      });
      const pkg: ZimouPackagePayload = res.data ?? res;
      printUrl = pkg.print_url;
    } else {
      const tracked = await this.trackParcel(cleanTracking);
      const rawObj = isRecord(tracked.raw) ? tracked.raw : undefined;
      const pkgData =
        rawObj && isRecord(rawObj.data)
          ? rawObj.data[cleanTracking]
          : rawObj?.[cleanTracking];
      const pkg = isRecord(pkgData)
        ? (pkgData as ZimouPackagePayload)
        : undefined;
      if (pkg?.print_url) {
        printUrl = pkg.print_url;
      } else if (pkg?.id !== undefined) {
        const res = await this.http.request<
          {
            data?: ZimouPackagePayload;
          } & ZimouPackagePayload
        >({
          method: "GET",
          path: `/v3/packages/${encodeURIComponent(String(pkg.id))}`,
        });
        const fullPkg: ZimouPackagePayload = res.data ?? res;
        printUrl = fullPkg.print_url;
      }
    }

    if (!printUrl) {
      throw new CarrierError(
        `Zimou Express returned no print_url for "${cleanTracking}"`,
        { carrier: this.id }
      );
    }

    return {
      carrier: this.id,
      tracking: cleanTracking,
      url: printUrl,
      format: "pdf_url",
    };
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.http.request({ method: "GET", path: "/v3/user" })
    );
  }
}
