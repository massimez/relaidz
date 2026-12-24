import {
  CarrierError,
  NotFoundError,
  NotSupportedError,
  ValidationError,
} from "../../core/errors.ts";
import { runHealthCheck } from "../../core/health.ts";
import { HttpClient } from "../../core/http.ts";
import { toNullablePrice } from "../../core/parse.ts";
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

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export type ProcolisPresetId =
  "procolis" | "abex" | "colilog" | "flash-delivery" | "leopard";

export const PROCOLIS_PRESETS: Record<ProcolisPresetId, string> = {
  procolis: "https://procolis.com/api_v1",
  abex: "https://procolis.com/api_v1",
  colilog: "https://procolis.com/api_v1",
  "flash-delivery": "https://procolis.com/api_v1",
  leopard: "https://procolis.com/api_v1",
};

/** Legacy Procolis credentials (token + key). */
export interface ZrExpressLegacyConfig extends AdapterRuntimeOptions {
  baseUrl?: string;
  id?: CarrierId;
  key: string;
  token: string;
}

/** New ZRExpress v2 credentials (apiKey + tenant). */
export interface ZrExpressV2Config extends AdapterRuntimeOptions {
  apiKey: string;
  baseUrl?: string;
  /** Optional JWT token for label endpoints if X-Api-Key alone is rejected. */
  bearerToken?: string;
  id?: CarrierId;
  tenant: string;
}

export type ZrExpressConfig = ZrExpressLegacyConfig | ZrExpressV2Config;

function isV2Config(config: ZrExpressConfig): config is ZrExpressV2Config {
  return "apiKey" in config && "tenant" in config;
}

const ZREXPRESS_STATUS_MAP: Record<string, ParcelStatus> = {
  // Legacy French & generic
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
  retour: "RETURN_REQUESTED",
  returned: "RETURNED",
  annulé: "CANCELLED",
  cancelled: "CANCELLED",

  // ZRExpress v2 (French snake_case + PascalCase lowercased without underscores)
  commande_recue: "CREATED",
  orderreceived: "CREATED",
  en_traitement: "CREATED",
  inprocessing: "CREATED",
  appel_confirmation: "CREATED",
  confirmationcall: "CREATED",
  commande_confirmee: "CREATED",
  orderconfirmed: "CREATED",
  en_preparation: "CREATED",
  inpreparation: "CREATED",
  pret_a_expedier: "READY_TO_SHIP",
  readytodispatch: "READY_TO_SHIP",
  confirme_au_bureau: "AT_HUB",
  confirmedatbranch: "AT_HUB",
  dispatch: "IN_TRANSIT",
  dispatched: "IN_TRANSIT",
  vers_wilaya: "IN_TRANSIT",
  interwilayatransit: "IN_TRANSIT",
  en_livraison: "OUT_FOR_DELIVERY",
  indelivery: "OUT_FOR_DELIVERY",
  sortie_en_livraison: "OUT_FOR_DELIVERY",
  outfordelivery: "OUT_FOR_DELIVERY",
  livre: "DELIVERED",
  encaisse: "DELIVERED",
  collected: "DELIVERED",
  recouvert: "DELIVERED",
  echec_livraison: "DELIVERY_ATTEMPTED",
  faileddelivery: "DELIVERY_ATTEMPTED",
  delivery_failed: "DELIVERY_ATTEMPTED",
  commande_annulee: "CANCELLED",
  orderrefused: "DELIVERY_ATTEMPTED",
  returning: "RETURN_REQUESTED",
  en_retour: "RETURN_REQUESTED",
  inreturn: "RETURN_REQUESTED",
  retourne: "RETURNED",
  retour_confirme: "RETURNED",
  returnconfirmed: "RETURNED",
  reinjecte_stock: "RETURNED",
  annule: "CANCELLED",
  disponible_bureau: "AT_HUB",
  readyforpickup: "AT_HUB",
  en_attente_client: "AT_HUB",
  waitingclient: "AT_HUB",
};

function normalizeZrStatus(rawStatus: string): ParcelStatus {
  const direct = normalizeStatus(rawStatus, ZREXPRESS_STATUS_MAP);
  if (direct !== "UNKNOWN") {
    return direct;
  }
  const compact = rawStatus.trim().toLowerCase().replaceAll("_", "");
  return normalizeStatus(compact, ZREXPRESS_STATUS_MAP);
}

interface ZrV2ParcelResponse {
  amount?: number;
  createdAt?: string;
  deliveryPrice?: number;
  externalId?: string;
  id?: string;
  lastStateUpdateAt?: string;
  situation?: { name?: string };
  state?: { name?: string };
  title?: string;
  trackingNumber?: string;
}

export class ZrExpressAdapter implements CarrierAdapter {
  readonly id: CarrierId;
  private readonly http: HttpClient;
  private readonly isV2: boolean;
  private readonly labelAuthToken?: string;
  private readonly territoryCache = new Map<string, string>();

  constructor(config: ZrExpressConfig) {
    this.id = config.id ?? "zrexpress";
    this.isV2 = isV2Config(config);
    if (isV2Config(config)) {
      const apiKey = assertRequiredCredential(config.apiKey, "apiKey", this.id);
      const tenant = assertRequiredCredential(config.tenant, "tenant", this.id);
      this.labelAuthToken = config.bearerToken ?? apiKey;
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

  /**
   * Search a ZRExpress v2 territory UUID by name and level ('wilaya' or 'commune').
   */
  async searchTerritory(
    name: string,
    level: "wilaya" | "commune" = "wilaya",
    parentId?: string
  ): Promise<string | undefined> {
    if (!this.isV2) {
      throw new NotSupportedError("searchTerritory", this.id);
    }

    const cacheKey = `${level}:${parentId ?? ""}:${name.trim().toLowerCase()}`;
    const cached = this.territoryCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const filters: Array<{ field: string; operator: string; value: string }> = [
      { field: "name", operator: "eq", value: name },
      { field: "level", operator: "eq", value: level },
    ];
    if (parentId) {
      filters.push({ field: "parentId", operator: "eq", value: parentId });
    }

    const raw = await this.http.request<{
      items?: Array<{ id?: string }>;
    }>({
      method: "POST",
      path: "/territories/search",
      body: {
        advancedFilter: {
          logic: "and",
          filters,
        },
        pageNumber: 1,
        pageSize: 1,
      },
    });

    const id = raw.items?.[0]?.id;
    if (id) {
      this.territoryCache.set(cacheKey, id);
    }
    return id;
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);

    if (this.isV2) {
      return this.createParcelV2(input);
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

  private async createParcelV2(input: CreateParcelInput): Promise<Parcel> {
    const wilaya = assertWilayaCode(
      input.destination.wilayaCode,
      "destination.wilayaCode"
    );

    const cityTerritoryId = await this.searchTerritory(wilaya.name, "wilaya");
    if (!cityTerritoryId) {
      throw new ValidationError(
        `ZRExpress v2 could not resolve cityTerritoryId for wilaya "${wilaya.name}" (${wilaya.code})`,
        this.id
      );
    }

    const districtTerritoryId = UUID_RE.test(input.destination.commune.trim())
      ? input.destination.commune.trim()
      : await this.searchTerritory(
          input.destination.commune,
          "commune",
          cityTerritoryId
        );
    if (!districtTerritoryId) {
      throw new ValidationError(
        `ZRExpress v2 could not resolve districtTerritoryId for commune "${input.destination.commune}" in "${wilaya.name}"`,
        this.id
      );
    }

    const description = input.products
      .map((p) => `${p.quantity}x ${p.name}`)
      .join(", ");

    const body: Record<string, unknown> = {
      customer: {
        customerId: crypto.randomUUID(),
        name: `${input.recipient.firstName} ${input.recipient.lastName}`.trim(),
        phone: {
          number1: normalizeDzPhone(input.recipient.phone),
          number2: input.recipient.phone2
            ? normalizeDzPhone(input.recipient.phone2)
            : null,
        },
      },
      deliveryAddress: {
        cityTerritoryId,
        districtTerritoryId,
        street: input.destination.address ?? input.destination.commune,
      },
      orderedProducts: input.products.map((p) => ({
        productName: p.name,
        unitPrice: p.price ?? input.codAmount,
        quantity: p.quantity,
        stockType: "none",
      })),
      deliveryType: input.deliveryType === "stopdesk" ? "pickup-point" : "home",
      description,
      amount: input.codAmount,
      externalId: input.orderId,
    };

    if (
      input.deliveryType === "stopdesk" &&
      input.destination.stopdeskId !== undefined
    ) {
      body.hubId = String(input.destination.stopdeskId);
    }

    if (input.weightKg !== undefined) {
      body.weight = { weight: input.weightKg };
    }

    const created = await this.http.request<{
      id?: string;
      trackingNumber?: string;
    }>({
      method: "POST",
      path: "/parcels",
      body,
    });

    const parcelId = String(created.id ?? "").trim();
    if (!(parcelId || created.trackingNumber)) {
      throw new CarrierError("ZRExpress v2 returned no parcel ID", {
        carrier: this.id,
        details: created,
      });
    }

    // ZRExpress v2 POST /parcels returns only { id }; hydrate via GET /parcels/{id}.
    const details = parcelId
      ? await this.http.request<ZrV2ParcelResponse>({
          method: "GET",
          path: `/parcels/${encodeURIComponent(parcelId)}`,
        })
      : undefined;

    const tracking = String(
      details?.trackingNumber ?? created.trackingNumber ?? parcelId
    ).trim();
    const rawStatus = details?.state?.name ?? "OrderReceived";

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: normalizeZrStatus(rawStatus),
      rawStatus,
      raw: details ?? created,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    if (this.isV2) {
      const raw = await this.http.request<ZrV2ParcelResponse>({
        method: "GET",
        path: `/parcels/${encodeURIComponent(cleanTracking)}`,
      });

      if (!raw || raw.title) {
        throw new NotFoundError(
          `ZRExpress v2 parcel "${cleanTracking}" not found`,
          this.id,
          raw
        );
      }

      const rawStatus = raw.state?.name ?? "";
      const status = normalizeZrStatus(rawStatus);
      const timestamp = raw.lastStateUpdateAt ?? raw.createdAt ?? "";

      return {
        carrier: this.id,
        tracking: raw.trackingNumber ?? cleanTracking,
        status,
        rawStatus,
        events: rawStatus
          ? [
              {
                status,
                rawStatus,
                timestamp,
                note: raw.situation?.name,
              },
            ]
          : [],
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
      status: normalizeZrStatus(rawStatus),
      rawStatus,
      events: item
        ? [
            {
              status: normalizeZrStatus(rawStatus),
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
        rates?: Array<{
          cityTerritoryCode?: number | string;
          deliveryPriceHome?: number;
          deliveryPricePickupPoint?: number;
          homeDeliveryPrice?: number;
          homePrice?: number;
          pickupPointPrice?: number;
          returnFee?: number;
          stopdeskPrice?: number;
          toTerritoryCode?: number | string;
          wilayaCode?: number | string;
        }>;
      }>({
        method: "GET",
        path: "/delivery-pricing/rates",
      });

      const rates = raw.rates ?? [];
      const match = rates.find(
        (r) =>
          Number(
            r.cityTerritoryCode ?? r.toTerritoryCode ?? r.wilayaCode ?? 0
          ) === query.toWilaya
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
            match.homeDeliveryPrice ??
              match.deliveryPriceHome ??
              match.homePrice
          ),
          stopdeskPrice: toNullablePrice(
            match.pickupPointPrice ??
              match.deliveryPricePickupPoint ??
              match.stopdeskPrice
          ),
          returnFee: toNullablePrice(match.returnFee),
          currency: "DZD",
          raw: match,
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

  async cancelParcel(tracking: string): Promise<boolean> {
    if (!this.isV2) {
      throw new NotSupportedError("cancelParcel", this.id);
    }

    const cleanTracking = assertTracking(tracking, this.id);
    let parcelId = cleanTracking;

    if (!UUID_RE.test(cleanTracking)) {
      const details = await this.http.request<ZrV2ParcelResponse>({
        method: "GET",
        path: `/parcels/${encodeURIComponent(cleanTracking)}`,
      });
      if (!details.id) {
        throw new NotFoundError(
          `ZRExpress v2 parcel "${cleanTracking}" not found`,
          this.id,
          details
        );
      }
      parcelId = details.id;
    }

    await this.http.request({
      method: "DELETE",
      path: `/parcels/${encodeURIComponent(parcelId)}`,
    });
    return true;
  }

  async getLabel(tracking: string): Promise<LabelResult> {
    if (!this.isV2) {
      throw new NotSupportedError("getLabel", this.id);
    }

    const cleanTracking = assertTracking(tracking, this.id);
    const raw = await this.http.request<{
      failedTrackingNumbers?: string[];
      parcelLabelFiles?: Array<{ fileUrl?: string }>;
    }>({
      method: "POST",
      path: "/parcels/labels/individual",
      body: { trackingNumbers: [cleanTracking] },
      headers: this.labelAuthToken
        ? { Authorization: `Bearer ${this.labelAuthToken}` }
        : undefined,
    });

    if (raw.failedTrackingNumbers?.includes(cleanTracking)) {
      throw new NotFoundError(
        `ZRExpress v2 could not generate label for "${cleanTracking}"`,
        this.id,
        raw
      );
    }

    const fileUrl = raw.parcelLabelFiles?.[0]?.fileUrl?.trim();
    if (!fileUrl) {
      throw new CarrierError(
        `ZRExpress v2 returned no label URL for "${cleanTracking}"`,
        { carrier: this.id, details: raw }
      );
    }

    return {
      carrier: this.id,
      tracking: cleanTracking,
      url: fileUrl,
      format: "html_url",
    };
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.isV2
        ? this.http.request({
            method: "POST",
            path: "/workflows/search",
            body: { pageNumber: 1, pageSize: 1 },
          })
        : this.http.request({ method: "GET", path: "/token" })
    );
  }
}
