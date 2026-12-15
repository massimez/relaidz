# MDM Express

- **OpenAPI / Swagger Docs:** `https://api.mdm.express/api/docs/swagger`
- **Base URL:** `https://api.mdm.express`
- **Auth:** `x-api-key` header + `storeId` (`STR-…`)

---

## Configuration

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    mdm: {
      apiKey: process.env.MDM_API_KEY!,
      storeId: process.env.MDM_STORE_ID!, // e.g. "STR-12345"
    },
  },
});
```

---

## Native Endpoint Mapping

| RelaiDz Method | Native Endpoint                                                          | Notes                                                                                                       |
| :------------- | :----------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------- |
| `createParcel` | `POST /api/v2/shipping/parcels`                                          | Sends `storeId`, `destination`, `client`, `products[]`, `productsPrice`, `isShippingFree: true`, `fragile`. |
| `trackParcel`  | `GET /api/v2/shipping/parcels/{trackingId}`                              | Maps `status` + `statusHistory[]`.                                                                          |
| `getRates`     | `POST /api/v2/shipping/parcels/calculate-fees`                           | Returns `fees.shipping`, `fees.stopDesk`, `fees.return`.                                                    |
| `getStopdesks` | `GET /api/v2/shipping/companies/offices?countryId=DZA&stateId=DZA{code}` | Returns active partner courier offices (`enabled !== false`).                                               |
| `healthCheck`  | `GET /api/geo/countries/DZA/deliverable-states`                          | Verifies API key and geo endpoint.                                                                          |

---

## Important Quirks & Gotchas

- **Fulfillment / Catalog Model:** MDM ships products stocked in MDM's catalog. Pass each item's MDM product ID (`PRD-…`) in `products[].sku` (mapped to MDM's `trackingId`).
- **State & City IDs:** MDM prefixes Algerian wilayas with `DZA` (e.g. `DZA16` for Alger). Pass MDM's city ID in `destination.communeId` when available.
- **No `cancelParcel` Endpoint:** MDM's OpenAPI spec does not expose parcel cancellation — parcels must be cancelled from the MDM dashboard.
- **Order Reference:** MDM has no dedicated merchant reference field; `MdmAdapter` embeds `Ref: <orderId>` inside `notes`.
