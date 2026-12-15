# Ecotrack (DHD, Anderson, Conexlog, Rocket…)

Ecotrack is a white-label logistics platform powering ~80 Algerian delivery companies. Every Ecotrack tenant exposes the **exact same API** on its own domain — **one `EcotrackAdapter`** serves all of them.

- **Rate Limit:** ~`50 req/min` (`429 Too Many Attempts.`). Note that `autoValidate: true` makes **2 calls** per order.

---

## Configuration

Use a built-in `preset` or pass any custom Ecotrack tenant `baseUrl`:

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    // Any preset key in ECOTRACK_PRESETS works directly with just { token }
    dhd: {
      token: process.env.DHD_TOKEN!,
      autoValidate: true, // optional: calls /valid/order right after creation
    },
    // Unlisted Ecotrack tenant: pass type: "ecotrack" + https:// baseUrl
    myCustomCourier: {
      type: "ecotrack",
      baseUrl: "https://custom.ecotrack.dz",
      token: process.env.CUSTOM_TOKEN!,
    },
  },
});
```

### Built-in Presets (`ECOTRACK_PRESETS`)

| Preset Key       | Carrier             | Host                                     |
| :--------------- | :------------------ | :--------------------------------------- |
| `dhd`            | DHD Livraison       | `https://platform.dhd-dz.com`            |
| `anderson`       | Anderson Logistique | `https://anderson-ecommerce.ecotrack.dz` |
| `rb-livraison`   | RB Livraison        | `https://rblivraison.ecotrack.dz`        |
| `conexlog`       | Conexlog            | `https://app.conexlog-dz.com`            |
| `rocket`         | Rocket Delivery     | `https://rocket.ecotrack.dz`             |
| `golivri`        | GoLivri             | `https://golivri.ecotrack.dz`            |
| `msm-go`         | MSM Go              | `https://msmgo.ecotrack.dz`              |
| `world-express`  | World Express       | `https://worldexpress.ecotrack.dz`       |
| `48hr-livraison` | 48H Livraison       | `https://48hr.ecotrack.dz`               |

---

## Native Endpoint Mapping

| RelaiDz Method | Native Endpoint                           | Notes                                                                                              |
| :------------- | :---------------------------------------- | :------------------------------------------------------------------------------------------------- |
| `createParcel` | `POST /api/v1/create/order?...`           | **Query parameters** (not JSON body). Optionally followed by `POST /api/v1/valid/order?tracking=`. |
| `trackParcel`  | `GET /api/v1/get/tracking/info?tracking=` | Maps stable snake_case status keys (`en_hub`, `en_livraison`, `livre_non_encaisse`, etc.).         |
| `getRates`     | `GET /api/v1/get/fees`                    | Returns all wilayas (`tarif`, `tarif_stopdesk`).                                                   |
| `getCommunes`  | `GET /api/v1/get/communes?wilaya_id=`     | Returns communes with `has_stop_desk` flag.                                                        |
| `getStopdesks` | `GET /api/v1/get/communes?wilaya_id=`     | Filters communes where `has_stop_desk` is truthy.                                                  |
| `cancelParcel` | `DELETE /api/v1/delete/order?tracking=`   | Only allowed **before** validation.                                                                |
| `getLabel`     | `GET /api/v1/get/order/label?tracking=`   | Returns printable label URL.                                                                       |
| `healthCheck`  | `GET /api/v1/get/wilayas`                 | Verifies Bearer token and tenant reachability.                                                     |

---

## Important Quirks & Business Error Codes

- **Query Params on Create:** Single-order creation sends all fields in the query string (`reference`, `nom_client`, `telephone`, `code_wilaya`, `commune`, `montant`, `stop_desk`, etc.).
- **Business Error Codes (sometimes HTTP 200 `{ success: false, error }`):**
  - `10001`: Order already validated (cannot be modified or deleted).
  - `10002`: Tenant does not deliver to the requested wilaya.
  - `10003`: Return cannot be requested for this order.
- **HTTPS Required:** Custom `baseUrl` values must start with `https://` (`ValidationError` otherwise) so Bearer tokens never travel over plain HTTP.
- **Exact Tracking Matching:** Some Ecotrack tenants return keyed objects or lists from `/get/tracking/info`. `EcotrackAdapter` matches the exact `tracking` key and throws `NotFoundError` if absent (never blindly takes the first row).
- **Status Wording Drift:** Individual Ecotrack tenants often customize French display labels; RelaiDz maps stable snake_case status keys and always preserves `rawStatus`.
- **Labels (PDF vs URL):** Depending on the tenant, label endpoints may return raw PDF bytes rather than a JSON `{ url }`.
- **Not Ecotrack:** NoEST, MDM, and Elogistia use completely separate APIs — use their dedicated adapters.
