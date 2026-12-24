# Maystro Delivery

- **Official API Documentation:** <https://maystro.gitbook.io/maystro-delivery-documentation/reference/maystro-delivery-api-reference>
- **Dual Hosts:**
  - Orders & Locations: `https://orders-management.maystro-delivery.com/api`
  - Fees, Tracking & Cancel: `https://backend.maystro-delivery.com/api`
- **Auth Header:** `Authorization: Token <apiKey>` (Django REST Framework `TokenAuthentication`)

---

## Configuration

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    maystro: {
      apiKey: process.env.MAYSTRO_API_KEY!,
    },
  },
});
```

---

## Native Endpoint Mapping

| RelaiDz Method | Host & Native Endpoint                                                       | Notes                                                                               |
| :------------- | :--------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- |
| `createParcel` | `POST {orders}/orders/`                                                      | JSON array of 1 order (`total_price` integer, `wilaya` name, `commune` numeric ID). |
| `trackParcel`  | `GET {backend}/stores/orders/{tracking}/`                                    | Maps numeric (`4`, `31`, `41`, `50`, `52`) and text statuses.                       |
| `getRates`     | `GET {backend}/stores/delivery_price/?commune=&delivery_type=&express=false` | Queries `delivery_type=1` (home) and `delivery_type=2` (stopdesk).                  |
| `getCommunes`  | `GET {orders}/base/communes/?wilaya={code}`                                  | Returns Maystro's internal numeric commune IDs.                                     |
| `cancelParcel` | `PATCH {backend}/shared/status/{id}/`                                        | Sends `{ status: 50, abort_reason: 21 }` (`ABORTED`).                               |
| `getLabel`     | `POST {backend}/delivery/starter/starter_bordureau/`                         | Returns raw PDF bytes (`Uint8Array`, `format: "pdf"`).                              |
| `healthCheck`  | `GET {orders}/base/wilayas/`                                                 | Verifies token against the orders host.                                             |

---

## Important Quirks & Error Codes

- **Numeric `communeId` Required:** Maystro does not accept raw text commune names on order creation. If you omit `destination.communeId`, `MaystroAdapter` automatically fetches `/base/communes/?wilaya=` and resolves the matching numeric ID.
- **24-Hour Duplicate Rule (Error `55`):** Maystro rejects any order with the **same `customer_name` + `customer_phone`** created within the last 24 hours. Avoid blindly retrying `createParcel` after a network timeout.
- **Common Maystro Error Codes:**
  - `10`: Invalid/missing price
  - `20`: Address missing
  - `30`: Invalid customer name or phone
  - `40`: Wilaya or commune does not exist
  - `45`: Delivery type unavailable for this commune
  - `50`: Products missing/invalid
  - `55`: Duplicate order within 24h
  - `100`: `external_id` (`orderId`) exceeds 100 chars
  - `101`: Insufficient account points to cover delivery
