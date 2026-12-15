# NoEST Express

- **API Version:** NOEST Public API v2.3 _(partner PDF provided in merchant dashboard)_
- **Base URL:** `https://app.noest-dz.com/api/public`
- **Rate Limit:** `60 req/min` · `30s` server timeout

---

## Configuration

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    noest: {
      apiToken: process.env.NOEST_API_TOKEN!,
      userGuid: process.env.NOEST_USER_GUID!,
      autoValidate: true, // default: true (bypasses the Draft State Trap)
    },
  },
});
```

| Credential | Where Sent                                                |
| :--------- | :-------------------------------------------------------- |
| `apiToken` | `Authorization: Bearer <apiToken>` header (and POST body) |
| `userGuid` | `user_guid` in POST bodies                                |

---

## Native Endpoint Mapping

| RelaiDz Method | Native Endpoint                              | Notes                                                            |
| :------------- | :------------------------------------------- | :--------------------------------------------------------------- |
| `createParcel` | `POST /create/order` (+ `POST /valid/order`) | Auto-validates when `autoValidate: true` (default).              |
| `trackParcel`  | `POST /get/trackings/info`                   | Sends `{ user_guid, trackings: [tracking] }`.                    |
| `getRates`     | `GET /fees`                                  | Reads `tarifs.delivery[wilayaCode]` (`tarif`, `tarif_stopdesk`). |
| `getStopdesks` | `GET /desks`                                 | Stations keyed by station code (e.g. `"16B"`, `"31A"`).          |
| `cancelParcel` | `POST /delete/order`                         | Only works on **unvalidated** orders.                            |
| `getLabel`     | `GET /get/order/label`                       | Returns printable label URL.                                     |
| `healthCheck`  | `GET /get/wilayas`                           | Verifies Bearer token and connectivity.                          |

---

## Important Quirks & Gotchas

- **The Draft State Trap:** Newly created NoEST orders sit in `upload` (Draft) state and will **not** be picked up until validated. RelaiDz sets `autoValidate: true` by default to execute `/valid/order` immediately. Set `autoValidate: false` if you need to edit or cancel orders before pickup.
- **`orderId` Minimum Length:** NoEST requires `reference` (`orderId`) to be at least **5 characters** and rejects duplicates (`duplicate_order`).
- **Commune Spelling Quirks:** NoEST uses a few non-standard spellings (e.g. `Bab Azzouar` instead of `Bab Ezzouar`).
- **Stopdesk Codes:** `stopdeskId` (`station_code`) must belong to the destination wilaya (e.g. `"16B"` for wilaya `16`).
