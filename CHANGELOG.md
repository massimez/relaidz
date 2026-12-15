# Changelog

All notable changes to **RelaiDz** are documented in this file.

## [0.1.0] - 2026-12-15

### Added

- **Core Facade & Registry (`RelaiDz`)**: multi-carrier `getRates()` comparison, batch `createParcels()`, batch `trackParcels()`, and `healthCheck()` with `Promise.allSettled`.
- **10 Carrier Integrations**: Yalidine, GuepEx, ZRExpress (v1 Procolis & v2), Ecotrack (9 built-in white-label presets + custom `https://` tenants), Maystro Delivery, NoEST Express (with `autoValidate`), E-com Delivery (API v2), MDM Express, Elogistia, and built-in `SandboxAdapter`.
- **Offline Algerian Datasets & Utilities**: 1,541 communes with accent/hyphen/Arabic lookup (`findCommune`), Algerian phone normalization (`+213` → `05/06/07`), and 13 unified parcel statuses with `EN` / `FR` / `AR` labels.
- **Documentation & Tooling**: `docs/CONTRACT.md`, `docs/CARRIERS.md`, `docs/ERRORS-AND-STATUSES.md`, per-carrier guides in `docs/providers/`, runnable `examples/quickstart.ts`, Ultracite linting, and GitHub Actions CI.
