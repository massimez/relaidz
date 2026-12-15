# RelaiDz — Agent Instructions

**RelaiDz** is a zero-dependency, 100% local TypeScript SDK for Algerian parcel carriers (Yalidine, GuepEx, ZRExpress, Ecotrack/DHD, Maystro, NoEST, E-com, MDM, Elogistia, Sandbox).

## Source of Truth

Before modifying public APIs, models, or carrier behavior, read:

- `docs/CONTRACT.md` — Canonical `RelaiDz` Facade, `CarrierAdapter`, domain models, statuses, and error taxonomy.
- `docs/CARRIERS.md` & `docs/providers/<carrier>.md` — Verified native endpoints, auth headers, and carrier quirks.

## Architecture & Design Patterns (Strict KISS)

- **Adapter (`CarrierAdapter`)**: 1 carrier = 1 subfolder in `src/adapters/<carrier>/` containing `<carrier>.ts` and colocated `<carrier>.test.ts`.
- **Facade + Registry (`RelaiDz`)**: `src/client/client.ts` orchestrates multi-carrier `getRates()`, batch `createParcels()`, `trackParcels()`, and `healthCheck()` using `Promise.allSettled`.
- **Simple Factory**: `src/adapters/index.ts` instantiates adapters from plain config objects (including Ecotrack presets via `ECOTRACK_PRESETS`).
- **Composition > Inheritance**: Inject `HttpClient` (`src/core/http.ts`, native `fetch` only). Never build deep class hierarchies.
- **Pure Functions**: Keep validation, phone normalization, wilaya/commune lookup, and status mapping pure in `src/core/`.

## Hard Invariants

1. **Zero runtime dependencies**: `package.json` `dependencies` MUST remain `{}`.
2. **Erasable TypeScript**: Code runs natively in Node 22/24 (`erasableSyntaxOnly: true`). Never use TS parameter properties (`constructor(readonly x: T)`), `enum`, or `namespace`.
3. **Fail fast before network**: Always call `validateParcelInput()` / `assertWilayaCode()` / `normalizeDzPhone()` before hitting carrier APIs.
4. **Preserve raw carrier data**: Every `Parcel`, `TrackingResult`, and `RateQuote` keeps `raw` (and `rawStatus` where applicable).
5. **Never commit secrets**: All tests MUST use `createMockFetch` (`src/adapters/testing.ts`) with fake tokens — zero live network calls in `npm test`.
6. **Colocated tests**: Every source module's test lives next to it as `<name>.test.ts`.

## Verification Commands

Run all four before finishing any code change:

```bash
npm run fix        # Ultracite auto-fix (Biome)
npm run check      # Must pass with 0 errors
npm run typecheck  # tsc --noEmit — must pass with 0 errors
npm test           # node --test "src/**/*.test.ts" — all tests must pass
```

## Workspace Skills (`.agents/skills/`)

- `add-carrier` — Add a new carrier adapter subfolder, factory wiring, tests, and provider guide.
