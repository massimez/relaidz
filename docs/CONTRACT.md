# RelaiDz — API Contract (Source of Truth)

This document defines the canonical TypeScript contract for **RelaiDz**. Every carrier adapter and future SDK or REST gateway **must** conform to these interfaces, error codes, and status mappings.

---

## 1. Facade (`RelaiDz`)

`RelaiDz` is the single entry point that manages a registry of `CarrierAdapter` instances and provides multi-carrier orchestration.

| Method          | Signature                                                                           | Description                                                                     |
| :-------------- | :---------------------------------------------------------------------------------- | :------------------------------------------------------------------------------ |
| `register`      | `(id: CarrierId, adapter: CarrierAdapter) => this`                                  | Register or override any built-in, white-label, or custom adapter.              |
| `listCarriers`  | `() => CarrierId[]`                                                                 | Return all registered carrier IDs.                                              |
| `carrier`       | `(id: CarrierId) => CarrierAdapter`                                                 | Retrieve a registered adapter (throws `NotFoundError` if missing).              |
| `getRates`      | `(query: RateQuery, carrierIds?: CarrierId[]) => Promise<MultiCarrierRatesResult>`  | Query rates in parallel (`Promise.allSettled`), sorted by cheapest `homePrice`. |
| `createParcels` | `(carrierId: CarrierId, inputs: CreateParcelInput[]) => Promise<BatchParcelResult>` | Batch parcel creation with isolated per-order errors.                           |
| `trackParcels`  | `(carrierId: CarrierId, trackings: string[]) => Promise<BatchTrackingResult>`       | Batch tracking with isolated per-tracking errors.                               |
| `healthCheck`   | `(carrierIds?: CarrierId[]) => Promise<HealthCheckResult[]>`                        | Probe one or all carriers to verify credentials and measure latency.            |

---

## 2. Adapter Interface (`CarrierAdapter`)

| Method                      | Required | Returns                        | Notes                                                                          |
| :-------------------------- | :------: | :----------------------------- | :----------------------------------------------------------------------------- |
| `createParcel(input)`       |   Yes    | `Promise<Parcel>`              | Validates input locally before any HTTP call.                                  |
| `trackParcel(tracking)`     |   Yes    | `Promise<TrackingResult>`      | Returns normalized status + chronological `events[]`.                          |
| `getRates(query)`           |   Yes    | `Promise<RateQuote[]>`         | Returns `homePrice`, `stopdeskPrice`, optional `returnFee` in `DZD`.           |
| `cancelParcel(tracking)`    | Optional | `Promise<boolean>`             | Only implemented when the carrier API supports cancellation.                   |
| `getLabel(tracking)`        | Optional | `Promise<LabelResult>`         | Returns `url` or PDF `Uint8Array`.                                             |
| `getCommunes(wilayaCode)`   | Optional | `Promise<Commune[]>`           | Live carrier commune list (for carrier-specific IDs/spellings).                |
| `getStopdesks(wilayaCode?)` | Optional | `Promise<Stopdesk[]>`          | Stop-desk / pickup-point locations.                                            |
| `healthCheck()`             | Optional | `Promise<HealthCheckResult>`   | Non-throwing connectivity & auth probe (`{ carrier, ok, latencyMs, error? }`). |
| `createParcels(inputs)`     | Optional | `Promise<BatchParcelResult>`   | Native bulk creation override when supported.                                  |
| `trackParcels(trackings)`   | Optional | `Promise<BatchTrackingResult>` | Native bulk tracking override when supported.                                  |

---

## 3. Canonical Domain Models

### `CreateParcelInput`

```ts
interface CreateParcelInput {
  orderId: string;
  recipient: {
    firstName: string;
    lastName: string;
    phone: string; // Normalized automatically (+213 / 00213 -> 05/06/07XXXXXXXX)
    phone2?: string;
  };
  destination: {
    wilayaCode: number; // Official Algerian wilaya code 1..69
    commune: string;
    communeId?: number; // Carrier-specific numeric ID when needed (e.g. Maystro)
    address?: string;
    stopdeskId?: string | number;
  };
  deliveryType: "home" | "stopdesk";
  codAmount: number; // Cash on Delivery amount in DZD (>= 0)
  products: Array<{
    name: string;
    quantity: number;
    price?: number;
    sku?: string; // Catalog / product ID (required by MDM, optional on Maystro/E-com)
  }>;
  fromWilayaCode?: number;
  weightKg?: number;
  freeShipping?: boolean;
  hasExchange?: boolean;
  fragile?: boolean;
  note?: string;
}
```

### `Parcel` / `TrackingResult` / `RateQuote`

- Every carrier response **must** preserve `raw` (native carrier payload) and `rawStatus` so callers never lose carrier-specific data.
- All monetary amounts use `currency: "DZD"`.

---

## 4. Unified Statuses & Localization (`EN` / `FR` / `AR`)

| `ParcelStatus`       | EN                 | FR                    | AR                 |
| :------------------- | :----------------- | :-------------------- | :----------------- |
| `DRAFT`              | Draft              | Brouillon             | مسودة              |
| `CREATED`            | Created            | Créé                  | تم الإنشاء          |
| `READY_TO_SHIP`      | Ready to ship      | Prêt à expédier       | جاهز للشحن         |
| `PICKED_UP`          | Picked up          | Ramassé               | تم الاستلام          |
| `IN_TRANSIT`         | In transit         | En transit            | قيد النقل          |
| `AT_HUB`             | At hub             | Au centre             | في المركز          |
| `OUT_FOR_DELIVERY`   | Out for delivery   | En cours de livraison | قيد التوصيل        |
| `DELIVERY_ATTEMPTED` | Delivery attempted | Tentative échouée     | محاولة توصيل فاشلة |
| `DELIVERED`          | Delivered          | Livré                 | تم التوصيل         |
| `RETURN_REQUESTED`   | Return in progress | Retour en cours       | قيد الإرجاع         |
| `RETURNED`           | Returned           | Retourné              | تم الإرجاع          |
| `CANCELLED`          | Cancelled          | Annulé                | ملغى               |
| `UNKNOWN`            | Unknown            | Inconnu               | غير معروف          |

Use `getStatusLabel(status, "en" | "fr" | "ar")` to render localized labels.

---

## 5. Error Taxonomy (`RelaiDzError`)

| Class               | `code`             | Typical Trigger                                                |
| :------------------ | :----------------- | :------------------------------------------------------------- |
| `AuthError`         | `AUTH_ERROR`       | HTTP 401 / 403, invalid API key/token                          |
| `ValidationError`   | `VALIDATION_ERROR` | Local fail-fast validation, HTTP 400 / 422                     |
| `NotFoundError`     | `NOT_FOUND`        | HTTP 404, unknown tracking or unregistered carrier             |
| `RateLimitError`    | `RATE_LIMIT`       | HTTP 429                                                       |
| `NotSupportedError` | `NOT_SUPPORTED`    | Operation unavailable for a carrier                            |
| `CarrierError`      | `CARRIER_ERROR`    | HTTP 5xx, network failure, request timeout (preserves `cause`) |

---

## 6. Offline Algerian Datasets & Validation Rules

- **Wilayas:** 69 official Algerian wilayas (`1..69`) in `src/data/wilayas.json`.
- **Communes:** 1,541 official Algerian communes across all 69 wilayas (`src/data/communes/01.json`..`69.json`, with postal codes, GPS coordinates, and `wilayaCode58`) with accent-, case-, hyphen-, spelling-tolerant, and Arabic lookup (`findCommune`, `getCommunesByWilaya`, `loadCommunesByWilaya`).
- **Phone numbers:** `normalizeDzPhone` converts `+213` / `00213` / spaces / dashes into local Algerian format (`05/06/07XXXXXXXX` or `02/03/04XXXXXXX`) and fails fast with `ValidationError` before any network call.
