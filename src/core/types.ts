export type BuiltinCarrierId =
  | "sandbox"
  | "yalidine"
  | "guepex"
  | "zrexpress"
  | "maystro"
  | "ecotrack"
  | "noest"
  | "ecom"
  | "mdm"
  | "elogistia"
  | "zimou";

export type CarrierId = BuiltinCarrierId | (string & {});

export type DeliveryType = "home" | "stopdesk";

export type ParcelStatus =
  | "DRAFT"
  | "CREATED"
  | "READY_TO_SHIP"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "AT_HUB"
  | "OUT_FOR_DELIVERY"
  | "DELIVERY_ATTEMPTED"
  | "DELIVERED"
  | "RETURN_REQUESTED"
  | "RETURNED"
  | "CANCELLED"
  | "UNKNOWN";

export interface Wilaya {
  arName: string;
  code: number;
  latitude?: number;
  longitude?: number;
  name: string;
}

export interface Commune {
  hasStopdesk?: boolean;
  id?: string | number;
  name: string;
  wilayaCode: number;
}

export interface Stopdesk {
  address?: string;
  commune: string;
  id: string | number;
  name: string;
  wilayaCode: number;
}

export interface Recipient {
  firstName: string;
  lastName: string;
  phone: string;
  phone2?: string;
}

export interface Destination {
  address?: string;
  commune: string;
  /** Carrier-specific numeric commune ID when required (e.g. Maystro). */
  communeId?: number;
  stopdeskId?: string | number;
  wilayaCode: number; // 1..69
}

export interface ParcelProduct {
  name: string;
  price?: number;
  quantity: number;
  /** Catalog / product ID (required by MDM, optional on Maystro / E-com). */
  sku?: string;
}

export interface CreateParcelInput {
  codAmount: number; // DZD
  deliveryType: DeliveryType;
  destination: Destination;
  fragile?: boolean;
  freeShipping?: boolean;
  fromWilayaCode?: number;
  hasExchange?: boolean;
  note?: string;
  orderId: string;
  products: ParcelProduct[];
  recipient: Recipient;
  weightKg?: number;
}

export interface Parcel {
  carrier: CarrierId;
  labelUrl?: string;
  orderId: string;
  raw: unknown;
  rawStatus?: string;
  status: ParcelStatus;
  tracking: string;
}

export interface TrackingEvent {
  location?: string;
  note?: string;
  rawStatus: string;
  status: ParcelStatus;
  timestamp: string;
}

export interface TrackingResult {
  carrier: CarrierId;
  events: TrackingEvent[];
  raw: unknown;
  rawStatus: string;
  status: ParcelStatus;
  tracking: string;
}

export interface RateQuery {
  fromWilaya: number;
  toWilaya: number;
}

export interface RateQuote {
  carrier: CarrierId;
  currency: "DZD";
  fromWilaya: number;
  homePrice: number | null;
  raw?: unknown;
  returnFee?: number | null;
  stopdeskPrice: number | null;
  toWilaya: number;
}

export type LabelFormat = "pdf" | "pdf_url" | "html_url" | "image_url";

export interface LabelResult {
  carrier: CarrierId;
  format?: LabelFormat;
  pdf?: Uint8Array;
  tracking: string;
  url?: string;
}

export interface CarrierMetadata {
  apiDocs?: string;
  id: CarrierId;
  name: string;
  trackingUrl?: string;
  website?: string;
}

export type FetchLike = typeof fetch;

export interface AdapterRuntimeOptions {
  fetch?: FetchLike;
  timeoutMs?: number;
}

export interface BatchParcelResult {
  created: Parcel[];
  errors: Array<{ orderId: string; error: unknown }>;
}

export interface BatchTrackingResult {
  errors: Array<{ tracking: string; error: unknown }>;
  results: TrackingResult[];
}

export interface HealthCheckResult {
  carrier: CarrierId;
  error?: string;
  latencyMs: number;
  ok: boolean;
}

/**
 * Core Adapter Pattern interface.
 * Every carrier (local or future RelaiDz Cloud SaaS) implements this exact contract.
 */
export interface CarrierAdapter {
  cancelParcel?: (tracking: string) => Promise<boolean>;

  createParcel: (input: CreateParcelInput) => Promise<Parcel>;
  createParcels?: (inputs: CreateParcelInput[]) => Promise<BatchParcelResult>;
  getCommunes?: (wilayaCode: number) => Promise<Commune[]>;
  getLabel?: (tracking: string) => Promise<LabelResult>;
  getRates: (query: RateQuery) => Promise<RateQuote[]>;
  getStopdesks?: (wilayaCode?: number) => Promise<Stopdesk[]>;
  healthCheck?: () => Promise<HealthCheckResult>;
  readonly id: CarrierId;
  trackParcel: (tracking: string) => Promise<TrackingResult>;
  trackParcels?: (trackings: string[]) => Promise<BatchTrackingResult>;
}
