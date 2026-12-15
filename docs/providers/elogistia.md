# Elogistia

- **Official Public Docs:** None published publicly (endpoints verified against live Elogistia API responses).
- **Base URL:** `https://api.elogistia.com` _(trailing `/` required on every path)_
- **Auth:** Query-string API key (`apiKey=` on orders/tracking, `key=` on fees/municipalities).

---

## Configuration

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    elogistia: {
      apiKey: process.env.ELOGISTIA_API_KEY!,
      email: "orders@mystore.dz", // optional, defaults to "customer@example.com"
    },
  },
});
```

---

## Native Endpoint Mapping

| RelaiDz Method | Native Endpoint                       | Notes                                                                 |
| :------------- | :------------------------------------ | :-------------------------------------------------------------------- |
| `createParcel` | `POST /insertCommande/?apiKey=...`    | All fields passed as query params; returns `{ success: "ELO--..." }`. |
| `trackParcel`  | `GET /getTracking/?apiKey=&tracking=` | Returns `[{ Date, Statut, Log }]`; mapped by keyword rules.           |
| `getRates`     | `GET /getShippingCost/?key=`          | Returns `[{ wilayaID, wilayaLabel, home, stopdesk }]`.                |
| `getCommunes`  | `GET /getMunicipalities/?key=`        | Returns Elogistia's municipalities filtered by `wilayaCode`.          |
| `healthCheck`  | `GET /getShippingCost/?key=`          | Verifies API key against the fee grid.                                |

---

## Important Quirks & Security Notes

- **API Key in Query String:** By Elogistia's API design, the API key travels in the URL query string (`apiKey=` / `key=`). Make sure your HTTP/proxy access logs scrub query strings so your key is never leaked.
- **Required `mail` Field:** Elogistia requires an email parameter (`mail`) on every order creation; configure `email` on `ElogistiaConfig` or let RelaiDz default to `"customer@example.com"`.
- **Delivery Mode Codes:** `stop_desk` / `modeDeLivraison` uses `1` for home delivery and `2` for stopdesk (Elogistia selects the desk automatically).
- **Unsupported Operations:** Elogistia does not expose `cancelParcel` or `getStopdesks` endpoints.
