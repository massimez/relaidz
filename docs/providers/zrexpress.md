# ZRExpress (Legacy Procolis & v2 Platform)

- **Official v2 API Reference:** <https://docs.zrexpress.app/reference>
- **Official v2 Guides:** <https://docs.zrexpress.app/docs> · [Authentication](https://docs.zrexpress.app/docs/authentication)
- **Base URLs:**
  - v2 Platform: `https://api.zrexpress.app/api/v1`
  - Legacy Procolis: `https://procolis.com/api_v1`
- **Procolis-engine presets:** `procolis`, `abex`, `colilog`, `flash-delivery`, `leopard`

---

## Configuration

`ZrExpressAdapter` automatically detects whether you pass **v2** or **legacy Procolis** credentials:

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    // New ZRExpress v2 platform
    zrexpress: {
      apiKey: process.env.ZREXPRESS_API_KEY!,
      tenant: process.env.ZREXPRESS_TENANT!,
      // Optional JWT if getLabel() requires a separate bearer token:
      // bearerToken: process.env.ZREXPRESS_BEARER_TOKEN,
    },

    // OR Legacy Procolis credentials:
    // zrexpress: {
    //   token: process.env.ZREXPRESS_TOKEN!,
    //   key: process.env.ZREXPRESS_KEY!,
    // },
  },
});
```

| Mode                | Headers Sent            | Config Fields                      |
| :------------------ | :---------------------- | :--------------------------------- |
| **v2 Platform**     | `X-Api-Key`, `X-Tenant` | `apiKey`, `tenant`, `bearerToken?` |
| **Legacy Procolis** | `token`, `key`          | `token`, `key`                     |

---

## Native Endpoint Mapping

| RelaiDz Method | v2 Endpoint                                                        | Legacy Procolis Endpoint |
| :------------- | :----------------------------------------------------------------- | :----------------------- |
| `createParcel` | `POST /territories/search` → `POST /parcels` → `GET /parcels/{id}` | `POST /add_colis`        |
| `trackParcel`  | `GET /parcels/{uuid_or_tracking}`                                  | `POST /lire`             |
| `getRates`     | `GET /delivery-pricing/rates`                                      | `POST /tarification`     |
| `cancelParcel` | `DELETE /parcels/{uuid}`                                           | — _(not supported)_      |
| `getLabel`     | `POST /parcels/labels/individual` (`format: "html_url"`)           | — _(not supported)_      |
| `healthCheck`  | `POST /workflows/search`                                           | `GET /token`             |

---

## Important Quirks & Gotchas

- **Territory UUIDs (v2):** ZRExpress v2 requires `cityTerritoryId` and `districtTerritoryId` UUIDs. RelaiDz resolves and caches them automatically via `POST /territories/search` (or you can pass a commune UUID directly).
- **2-Step Creation (v2):** `POST /parcels` returns only `{ id }`. RelaiDz automatically follows up with `GET /parcels/{id}` to return the full `trackingNumber`.
- **Expiring HTML Labels (v2):** `getLabel()` returns a time-limited Azure Blob SAS URL pointing to an HTML label (`format: "html_url"`). Download or print promptly instead of caching the URL.
- **RFC 7807 Errors (v2):** ZRExpress v2 returns structured problem details (`{ type, title, status, detail, errors: [{ code, description }], traceId }`).
- **COD Amount Limit (v2):** Maximum `150,000 DZD` (delivery fee included).
- **`externalId` Uniqueness (v2):** `orderId` (`externalId`, max 100 chars) must be unique per account.
- **Phone Normalization:** RelaiDz normalizes Algerian numbers automatically before sending.
