# E-com Delivery (API v2)

- **Documentation:** Partner dashboard developer page (API v2)
- **Base URL:** `https://ecom-dz.com/api_v2`
- **Rate Limits:** `50/min` · `2,000/h` · `20,000/day` (`X-RateLimit-Remaining-*` headers)

---

## Configuration

```ts
import { RelaiDz } from "relaidz";

const relai = new RelaiDz({
  carriers: {
    ecom: {
      apiKey: process.env.ECOM_API_KEY!,
      apiToken: process.env.ECOM_API_TOKEN!,
      autoValidate: false, // true -> confirmee: 1 ("En Traitement")
    },
  },
});
```

| Header        | Config Field |
| :------------ | :----------- |
| `X-API-Key`   | `apiKey`     |
| `X-API-Token` | `apiToken`   |

---

## Native Endpoint Mapping

| RelaiDz Method | Native Endpoint             | Notes                                                                |
| :------------- | :-------------------------- | :------------------------------------------------------------------- |
| `createParcel` | `POST /colis`               | JSON array of 1 parcel; checks `resultats[0].ok`.                    |
| `trackParcel`  | `GET /colis/{tracking}`     | Maps `situation` + `etat_logistique` + `historique[]`.               |
| `getRates`     | `GET /tarifs`               | Reads `wilayas[]` (`domicile`, `stopdesk`, `annuler` → `returnFee`). |
| `getStopdesks` | `GET /stopdesks?id_wilaya=` | Returns desks with `code_stopdesk`.                                  |
| `cancelParcel` | `DELETE /colis/{tracking}`  | Soft delete; only allowed while `"En Préparation"`.                  |
| `healthCheck`  | `GET /wilayas`              | Verifies API key and token.                                          |

---

## Important Quirks & Field Limits

- **Strict Field Lengths (HTTP 422 if exceeded):**
  - `nom_complet` (`firstName + lastName`): **1–60 chars**
  - `adresse`: **≤ 100 chars**
  - `id_externe` (`orderId`): **≤ 20 chars**
  - `note_fournisseur` (`note`): **≤ 255 chars**
  - `total` (`codAmount`): **0–150,000 DZD** (accounts with `colis_0da: false` cannot go below the wilaya fee).
- **HTTP 201 Partial Failures:** `POST /colis` can return HTTP `201` while `resultats[0].ok === false` (e.g. `total_insuffisant`, unknown stopdesk). `EcomAdapter` detects this and throws `ValidationError`.
- **Unknown Fields Rejected:** E-com v2 returns `422` if unexpected JSON keys are sent.
