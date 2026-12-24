# RelaiDz Documentation

Welcome to the **RelaiDz** documentation — a zero-dependency, 100% local TypeScript SDK for Algerian parcel carriers.

## Core Guides

- [**API Contract (Source of Truth)**](./CONTRACT.md) — `RelaiDz` Facade, `CarrierAdapter` interface, domain models, and offline Algerian geo/phone utilities.
- [**Errors & Statuses Guide**](./ERRORS-AND-STATUSES.md) — Unified error hierarchy, rate-limit handling, and localized status table (`EN` / `FR` / `AR`).
- [**Carrier Capability Matrix**](./CARRIERS.md) — Quick comparison of supported operations across all carriers.
- [**Runnable Quickstart**](../examples/quickstart.ts) — Try RelaiDz locally in seconds with `node examples/quickstart.ts` (zero credentials).

## Per-Carrier API Guides (`docs/providers/`)

- [**Yalidine & GuepEx**](./providers/yalidine.md) — Quotas (`5/s`, `50/min`), `freeshipping` behavior, volumetric weight surcharge.
- [**ZRExpress (v1 Procolis & v2)**](./providers/zrexpress.md) — Official v2 docs (`docs.zrexpress.app`), RFC 7807 errors, legacy vs. v2 auth.
- [**Ecotrack (DHD, Anderson, Conexlog…)**](./providers/ecotrack.md) — White-label presets, query-param creation, `autoValidate`, business error codes (`10001`–`10003`).
- [**Maystro Delivery**](./providers/maystro.md) — Dual hosts (`orders-management` + `backend`), numeric `communeId`, 24h duplicate rule, error codes (`10`–`101`).
- [**NoEST Express**](./providers/noest.md) — 60 req/min rate limit, Draft State Trap (`autoValidate`), stop-desk codes, `orderId` length rules.
- [**E-com Delivery (API v2)**](./providers/ecom.md) — Dual headers (`X-API-Key` + `X-API-Token`), field length caps, HTTP 201 partial failures.
- [**MDM Express**](./providers/mdm.md) — Fulfillment/catalog product model, `storeId`, `DZA` geo codes, Swagger docs.
- [**Elogistia**](./providers/elogistia.md) — Query-string API key security note, required `email` field, `stop_desk` values (`1` vs `2`).
- [**Zimou Express**](./providers/zimou.md) — Delivery router (v3 API), `Express`/`Flexible` home tiers, numeric `status_id` mapping, partner tracking.
