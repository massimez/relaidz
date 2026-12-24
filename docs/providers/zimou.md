# Zimou Express (v3 API)

- **Official API Documentation:** <https://zimou.express/api/docs>
- **Base URL:** `https://zimou.express/api`
- **Auth Header:** `Authorization: Bearer <token>`

Zimou Express is a **delivery router** that dispatches parcels to partner carriers (Yalidine, Maystro, DHD, etc.) and exposes both its own tracking code and the partner carrier's tracking code in `raw`.

---

## Configuration

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    zimou: {
      token: process.env.ZIMOU_TOKEN!,
      // Optional: "Express" (default) or "Flexible" (economy) for home deliveries
      homeDeliveryTier: "Express",
    },
  },
});
```

---

## Native Endpoint Mapping

| RelaiDz Method | Native Endpoint                                  | Notes                                                              |
| :------------- | :----------------------------------------------- | :----------------------------------------------------------------- |
| `createParcel` | `POST /v3/packages`                              | Maps `stopdesk` to `"Point relais"`, `home` to `homeDeliveryTier`. |
| `trackParcel`  | `GET /v3/packages/{id}` or `/v3/packages/status` | Accepts either numeric Zimou package ID or tracking code string.   |
| `getRates`     | `GET /v3/my/prices`                              | Returns account-configured prices per wilaya.                      |
| `cancelParcel` | `DELETE /v3/packages/bulk`                       | Sends `{ tracking_codes: [tracking] }`.                            |
| `getLabel`     | `GET /v3/packages/{id}` (`print_url`)            | Direct PDF URL (`format: "pdf_url"`).                              |
| `healthCheck`  | `GET /v3/user`                                   | Verifies Bearer token.                                             |

---

## Important Quirks

- **HTTP 201 Business Errors:** Zimou may return HTTP `201` with `{ error: 1, message: "..." }`. `ZimouAdapter` detects this and throws `ValidationError`.
- **Numeric `status_id` Mapping:** Zimou returns authoritative integer status IDs (`1..118`) alongside French `status_name` strings; RelaiDz prioritizes `status_id` and falls back to `status_name`.
- **Partner Carrier Details:** When dispatched to a partner carrier, `raw.tracking_partner_company` and `raw.delivery_company_tracking_code` are preserved and included in the tracking event note.
