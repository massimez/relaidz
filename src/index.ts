export type {
  CarrierConfig,
  EcomConfig,
  EcotrackConfig,
  EcotrackPresetId,
  ElogistiaConfig,
  MaystroConfig,
  MdmConfig,
  NoestConfig,
  ProcolisPresetId,
  SandboxConfig,
  YalidineConfig,
  YalidinePresetId,
  ZimouConfig,
  ZimouHomeDeliveryTier,
  ZrExpressConfig,
  ZrExpressLegacyConfig,
  ZrExpressV2Config,
} from "./adapters/index.ts";
export {
  CARRIER_METADATA,
  createAdapter,
  ECOTRACK_PRESETS,
  EcomAdapter,
  EcotrackAdapter,
  ElogistiaAdapter,
  getCarrierMetadata,
  MaystroAdapter,
  MdmAdapter,
  NoestAdapter,
  PROCOLIS_PRESETS,
  SandboxAdapter,
  YALIDINE_PRESETS,
  YalidineAdapter,
  ZimouAdapter,
  ZrExpressAdapter,
} from "./adapters/index.ts";
export type {
  MultiCarrierRatesResult,
  RelaiDzConfig,
} from "./client/client.ts";
export { RelaiDz } from "./client/client.ts";
export type { RelaiDzErrorCode, RelaiDzErrorOptions } from "./core/errors.ts";
export {
  AuthError,
  CarrierError,
  NotFoundError,
  NotSupportedError,
  RateLimitError,
  RelaiDzError,
  ValidationError,
} from "./core/errors.ts";
export { runHealthCheck } from "./core/health.ts";
export type { HttpClientOptions, RequestOptions } from "./core/http.ts";
export { HttpClient } from "./core/http.ts";
export type { StatusLabels, StatusLocale } from "./core/status.ts";
export {
  getStatusLabel,
  isActiveStatus,
  isTerminalStatus,
  normalizeStatus,
  STATUS_LABELS,
} from "./core/status.ts";
export type {
  AdapterRuntimeOptions,
  BatchParcelResult,
  BatchTrackingResult,
  BuiltinCarrierId,
  CarrierAdapter,
  CarrierId,
  CarrierMetadata,
  Commune,
  CreateParcelInput,
  DeliveryType,
  Destination,
  FetchLike,
  HealthCheckResult,
  LabelFormat,
  LabelResult,
  Parcel,
  ParcelProduct,
  ParcelStatus,
  RateQuery,
  RateQuote,
  Recipient,
  Stopdesk,
  TrackingEvent,
  TrackingResult,
  Wilaya,
} from "./core/types.ts";
export {
  assertDzPhone,
  isValidDzPhone,
  normalizeDzPhone,
} from "./core/validation/phone.ts";
export { validateParcelInput } from "./core/validation/validation.ts";
export type { WilayaEra } from "./geo/wilayas.ts";
export {
  assertWilayaCode,
  findWilaya,
  getWilaya,
  getWilayas,
  isValidWilayaCode,
  WILAYAS,
} from "./geo/wilayas.ts";
