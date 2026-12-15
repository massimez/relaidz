# ZRExpress (Legacy Procolis & v2 Platform)

- **Official v2 API Reference:** <https://docs.zrexpress.app/reference>
- **Official v2 Guides:** <https://docs.zrexpress.app/docs> · [Authentication](https://docs.zrexpress.app/docs/authentication)
- **Base URLs:**
  - v2 Platform: `https://api.zrexpress.app/api/v1`
  - Legacy Procolis: `https://procolis.com/api_v1`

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
    },

    // OR Legacy Procolis credentials:
    // zrexpress: {
    //   token: process.env.ZREXPRESS_TOKEN!,
    //   key: process.env.ZREXPRESS_KEY!,
    // },
  },
});
```

| Mode                | Headers Sent            | Config Fields      |
| :------------------ | :---------------------- | :----------------- |
| **v2 Platform**     | `X-Api-Key`, `X-Tenant` | `apiKey`, `tenant` |
| **Legacy Procolis** | `token`, `key`          | `token`, `key`     |

---

## Native Endpoint Mapping

| RelaiDz Method | v2 Endpoint                        | Legacy Procolis Endpoint |
| :------------- | :--------------------------------- | :----------------------- |
| `createParcel` | `POST /parcels`                    | `POST /add_colis`        |
| `trackParcel`  | `GET /parcels/{tracking}/tracking` | `POST /lire`             |
| `getRates`     | `GET /rates`                       | `POST /tarification`     |
| `healthCheck`  | `GET /health`                      | `GET /token`             |

---

## Important Quirks & Gotchas

- **RFC 7807 Errors (v2):** ZRExpress v2 returns structured problem details (`{ type, title, status, detail, errors: [{ code, description }], traceId }`).
- **COD Amount Limit (v2):** Maximum `150,000 DZD` (delivery fee included).
- **`externalId` Uniqueness (v2):** `orderId` (`externalId`, max 100 chars) must be unique per account.
- **Initial State (v2):** Without an explicit `stateId`, new v2 parcels start in `OrderReceived` (`commande_recue`) and must be moved to `ReadyToDispatch` before hub drop-off.
- **Phone Normalization:** RelaiDz normalizes Algerian numbers automatically before sending.
