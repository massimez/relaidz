import { CarrierError, ValidationError } from "../../core/errors.ts";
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

export interface EcomConfig extends AdapterRuntimeOptions {
  apiKey: string;
  apiToken: string;
  /** When true, sends confirmee: 1 so parcels enter "En Traitement" immediately. Defaults to false. */
  autoValidate?: boolean;
  baseUrl?: string;
}

const ECOM_STATUS_MAP: Record<string, ParcelStatus> = {
  "en préparation": "DRAFT",
  "en traitement": "CREATED",
  "commande confirmée": "CREATED",
  "au bureau": "AT_HUB",
  "en livraison": "OUT_FOR_DELIVERY",
  "sortir en livraison": "OUT_FOR_DELIVERY",
  dispatcher: "IN_TRANSIT",
  reporté: "DELIVERY_ATTEMPTED",
  livrée: "DELIVERED",
  livré: "DELIVERED",
  encaisser: "DELIVERED",
  recouvert: "DELIVERED",
  récupérer: "DELIVERED",
  "retour de dispatche": "RETURN_REQUESTED",
  "retour navette": "RETURN_REQUESTED",
  "retour fournisseur": "RETURNED",
  "retour stock": "RETURNED",
  annuler: "RETURNED",
  "commande annuler": "CANCELLED",
  supprimée: "CANCELLED",
};

export class EcomAdapter implements CarrierAdapter {
  readonly id = "ecom" as const;
  private readonly http: HttpClient;
  private readonly autoValidate: boolean;

  constructor(config: EcomConfig) {
    this.autoValidate = config.autoValidate ?? false;
    const apiKey = assertRequiredCredential(config.apiKey, "apiKey", this.id);
    const apiToken = assertRequiredCredential(
      config.apiToken,
      "apiToken",
      this.id
    );
    this.http = new HttpClient({
      carrier: this.id,
      baseUrl: config.baseUrl ?? "https://ecom-dz.com/api_v2",
      headers: {
        "X-API-Key": apiKey,
        "X-API-Token": apiToken,
      },
      timeoutMs: config.timeoutMs,
      fetch: config.fetch,
    });
  }

  async createParcel(input: CreateParcelInput): Promise<Parcel> {
    validateParcelInput(input);

    const [firstProduct] = input.products;
    const isSingle = input.products.length === 1 && firstProduct !== undefined;
    const article = isSingle
      ? firstProduct.name
      : input.products.map((p) => `${p.quantity}x ${p.name}`).join(", ");

    const raw = await this.http.request<{
      resultats?: Array<{
        ok?: boolean;
        tracking?: string;
        code?: string;
        message?: string;
      }>;
    }>({
      method: "POST",
      path: "/colis",
      body: [
        {
          id_externe: input.orderId,
          nom_complet:
            `${input.recipient.firstName} ${input.recipient.lastName}`.trim(),
          mobile_1: normalizeDzPhone(input.recipient.phone),
          mobile_2: input.recipient.phone2
            ? normalizeDzPhone(input.recipient.phone2)
            : undefined,
          id_wilaya: input.destination.wilayaCode,
          commune: input.destination.commune,
          adresse: input.destination.address ?? input.destination.commune,
          stopdesk: input.deliveryType === "stopdesk" ? 1 : 0,
          code_stopdesk: input.destination.stopdeskId,
          total: input.codAmount,
          article,
          quantite: isSingle ? firstProduct.quantity : 1,
          ref_article: isSingle ? firstProduct.sku : undefined,
          note_fournisseur: input.note ?? undefined,
          confirmee: this.autoValidate ? 1 : 0,
        },
      ],
    });

    const line = raw.resultats?.[0];
    if (line?.ok === false) {
      throw new ValidationError(
        line.message ?? line.code ?? "E-com rejected parcel creation",
        this.id,
        line
      );
    }

    const tracking = String(line?.tracking ?? "").trim();
    if (!tracking) {
      throw new CarrierError("E-com returned no tracking number", {
        carrier: this.id,
        details: raw,
      });
    }

    return {
      carrier: this.id,
      tracking,
      orderId: input.orderId,
      status: this.autoValidate ? "CREATED" : "DRAFT",
      rawStatus: this.autoValidate ? "En Traitement" : "En Préparation",
      raw,
    };
  }

  async trackParcel(tracking: string): Promise<TrackingResult> {
    const cleanTracking = assertTracking(tracking, this.id);
    const raw = await this.http.request<{
      situation?: string;
      etat_logistique?: string;
      historique?: Array<{
        situation?: string;
        etat?: string;
        date?: string;
        note?: string;
      }>;
    }>({
      method: "GET",
      path: `/colis/${encodeURIComponent(cleanTracking)}`,
    });

    const events: TrackingEvent[] = (raw.historique ?? []).map((item) => {
      const rawStatus = item.situation ?? item.etat ?? "";
      return {
        status: normalizeStatus(rawStatus, ECOM_STATUS_MAP),
        rawStatus,
        timestamp: item.date ?? "",
        note: item.note,
      };
    });

    const latestRaw =
      raw.situation ?? raw.etat_logistique ?? events.at(-1)?.rawStatus ?? "";

    return {
      carrier: this.id,
      tracking,
      status: normalizeStatus(latestRaw, ECOM_STATUS_MAP),
      rawStatus: latestRaw,
      events,
      raw,
    };
  }

  async getRates(query: RateQuery): Promise<RateQuote[]> {
    assertWilayaCode(query.fromWilaya, "fromWilaya");
    assertWilayaCode(query.toWilaya, "toWilaya");

    const raw = await this.http.request<{
      wilayas?: Array<{
        id?: number;
        domicile?: number;
        stopdesk?: number;
        annuler?: number;
      }>;
    }>({
      method: "GET",
      path: "/tarifs",
    });

    const match = raw.wilayas?.find((w) => Number(w.id) === query.toWilaya);
    if (!match) {
      return [];
    }

    return [
      {
        carrier: this.id,
        fromWilaya: query.fromWilaya,
        toWilaya: query.toWilaya,
        homePrice: match.domicile ?? null,
        stopdeskPrice: match.stopdesk ?? null,
        returnFee: match.annuler ?? null,
        currency: "DZD",
        raw: match,
      },
    ];
  }

  async cancelParcel(tracking: string): Promise<boolean> {
    await this.http.request({
      method: "DELETE",
      path: `/colis/${encodeURIComponent(tracking)}`,
    });
    return true;
  }

  async getStopdesks(wilayaCode?: number): Promise<Stopdesk[]> {
    if (wilayaCode !== undefined) {
      assertWilayaCode(wilayaCode, "wilayaCode");
    }

    const raw = await this.http.request<
      Array<{
        code_stopdesk?: string;
        nom?: string;
        id_wilaya?: number;
        commune?: string;
        adresse?: string;
      }>
    >({
      method: "GET",
      path: "/stopdesks",
      query: wilayaCode === undefined ? undefined : { id_wilaya: wilayaCode },
    });

    return (Array.isArray(raw) ? raw : []).map((desk) => ({
      id: desk.code_stopdesk ?? "",
      name: desk.nom ?? desk.commune ?? "",
      wilayaCode: Number(desk.id_wilaya ?? wilayaCode ?? 0),
      commune: desk.commune ?? "",
      address: desk.adresse,
    }));
  }

  healthCheck(): Promise<HealthCheckResult> {
    return runHealthCheck(this.id, () =>
      this.http.request({ method: "GET", path: "/wilayas" })
    );
  }
}
