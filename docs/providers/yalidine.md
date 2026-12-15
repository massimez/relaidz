# Yalidine & GuepEx

- **Official Developer Docs:** <https://yalidine.app/app/dev/docs/api/> _(merchant login required)_
- **Base URLs:**
  - Yalidine: `https://api.yalidine.app/v1`
  - GuepEx (same API platform): `https://api.guepex.app/v1`
- **Rate Limits:** `5/s` · `50/min` · `1,000/h` · `10,000/day` (reported via `x-second-quota-left`, `x-minute-quota-left`, `x-hour-quota-left`, `x-day-quota-left` response headers).

---

## Configuration

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    yalidine: {
      apiId: process.env.YALIDINE_API_ID!,
      apiToken: process.env.YALIDINE_API_TOKEN!,
    },
    guepex: {
      apiId: process.env.GUEPEX_API_ID!,
      apiToken: process.env.GUEPEX_API_TOKEN!,
    },
  },
});
```

| Header        | Config Field |
| :------------ | :----------- |
| `X-API-ID`    | `apiId`      |
| `X-API-TOKEN` | `apiToken`   |

---

## Native Endpoint Mapping

| RelaiDz Method | Native Endpoint                            | Notes                                                                                      |
| :------------- | :----------------------------------------- | :----------------------------------------------------------------------------------------- |
| `createParcel` | `POST /parcels/`                           | Body is a JSON array of parcels; response is keyed by `order_id` and includes `label` URL. |
| `trackParcel`  | `GET /histories/{tracking}`                | Returns status history rows (`date_status`, `status`, `reason`, `center_name`).            |
| `getRates`     | `GET /fees/?from_wilaya_id=&to_wilaya_id=` | Returns `per_commune` (`express_home`, `express_desk`) + `retour_fee`.                     |
| `getStopdesks` | `GET /centers/?wilaya_id=`                 | Returns Yalidine/GuepEx agency centers (`center_id` = `stopdeskId`).                       |
| `cancelParcel` | `DELETE /parcels/{tracking}`               | Only parcels still in `En préparation` can be deleted.                                     |
| `healthCheck`  | `GET /wilayas/?page_size=1`                | Verifies credentials and connectivity.                                                     |

---

## Important Quirks & Gotchas

- **Wilaya Names Required:** Yalidine expects official wilaya **names** (`to_wilaya_name`, `from_wilaya_name`). RelaiDz resolves `wilayaCode` (`1..58`) automatically via its built-in wilayas dataset.
- **`freeshipping` Flag:** When `freeShipping: true`, Yalidine does **not** add the delivery fee on top of `price` (the merchant absorbs it). When `false`, the recipient pays `price` + delivery fee.
- **Labels (Bordereaux):** Yalidine has no separate PDF download endpoint — the printable bordereau link is returned directly in `parcel.labelUrl`.
- **Overweight Surcharge:** Yalidine charges `oversize_fee` per kg above 5 kg using billable weight `max(weight, L × W × H × 0.0002)`.
- **Disabled Accounts:** A disabled account returns HTTP `401` on `createParcel` while read endpoints (`getRates`, `getStopdesks`) may still succeed.
