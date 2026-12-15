# Errors, Rate Limits & Unified Statuses

## 1. Error Hierarchy (`RelaiDzError`)

Every error thrown by RelaiDz inherits from `RelaiDzError` and exposes:

- `code`: machine-readable `RelaiDzErrorCode`
- `carrier`: which carrier produced the error (when applicable)
- `statusCode`: HTTP status code (when applicable)
- `details`: raw or structured carrier error payload
- `cause`: original underlying `Error` (preserved on network/timeout failures)

| Class               | `code`             |     HTTP      | Recommended Handling                                                       |
| :------------------ | :----------------- | :-----------: | :------------------------------------------------------------------------- |
| `AuthError`         | `AUTH_ERROR`       |   401 / 403   | Alert merchant to check/regenerate API keys; do **not** retry.             |
| `ValidationError`   | `VALIDATION_ERROR` |   400 / 422   | Fix input payload (wilaya, phone, commune, amount); do **not** retry.      |
| `NotFoundError`     | `NOT_FOUND`        |      404      | Unknown tracking number, missing rate, or unregistered carrier.            |
| `RateLimitError`    | `RATE_LIMIT`       |      429      | Back off and retry later (respect carrier quotas).                         |
| `NotSupportedError` | `NOT_SUPPORTED`    |       —       | Feature unavailable for this carrier (check [CARRIERS.md](./CARRIERS.md)). |
| `CarrierError`      | `CARRIER_ERROR`    | 5xx / timeout | Transient outage or network timeout; safe to retry with backoff.           |

### Catching Typed Errors

```ts
import {
  AuthError,
  RateLimitError,
  RelaiDzError,
  ValidationError,
} from "relaidz";

try {
  await relai.carrier("yalidine").createParcel(input);
} catch (err) {
  if (err instanceof ValidationError) {
    // Show field error to user
  } else if (err instanceof AuthError) {
    // Prompt merchant to verify credentials
  } else if (err instanceof RateLimitError) {
    // Enqueue for delayed retry
  } else if (err instanceof RelaiDzError) {
    console.error(err.code, err.carrier, err.details);
  }
}
```

---

## 2. Carrier Rate Limits at a Glance

| Carrier               | Known Quotas / Limits                                                            |
| :-------------------- | :------------------------------------------------------------------------------- |
| **Yalidine / GuepEx** | 5 req/s · 50 req/min · 1,000 req/h · 10,000 req/day (`x-*-quota-left` headers)   |
| **Ecotrack**          | ~50 req/min (`429 Too Many Attempts.`) — `autoValidate: true` uses 2 calls/order |
| **NoEST**             | 60 req/min · 30s server timeout                                                  |
| **E-com Delivery**    | 50 req/min · 2,000 req/h · 20,000 req/day (`X-RateLimit-Remaining-*` headers)    |

---

## 3. Unified Statuses (`ParcelStatus`) & Localization

Use `getStatusLabel(status, locale)` (`"en" | "fr" | "ar"`) to display localized labels in merchant dashboards or customer notifications.

| `ParcelStatus`       | English (`en`)     | Français (`fr`)       | العربية (`ar`)     |
| :------------------- | :----------------- | :-------------------- | :----------------- |
| `DRAFT`              | Draft              | Brouillon             | مسودة              |
| `CREATED`            | Created            | Créé                  | تم الإنشاء          |
| `READY_TO_SHIP`      | Ready to ship      | Prêt à expédier       | جاهز للشحن         |
| `PICKED_UP`          | Picked up          | Ramassé               | تم الاستلام          |
| `IN_TRANSIT`         | In transit         | En transit            | قيد النقل          |
| `AT_HUB`             | At hub             | Au centre             | في المركز          |
| `OUT_FOR_DELIVERY`   | Out for delivery   | En cours de livraison | قيد التوصيل        |
| `DELIVERY_ATTEMPTED` | Delivery attempted | Tentative échouée     | محاولة توصيل فاشلة |
| `DELIVERED`          | Delivered          | Livré                 | تم التوصيل         |
| `RETURN_REQUESTED`   | Return in progress | Retour en cours       | قيد الإرجاع         |
| `RETURNED`           | Returned           | Retourné              | تم الإرجاع          |
| `CANCELLED`          | Cancelled          | Annulé                | ملغى               |
| `UNKNOWN`            | Unknown            | Inconnu               | غير معروف          |
