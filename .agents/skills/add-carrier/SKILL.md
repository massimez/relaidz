---
name: add-carrier
description: >-
  Use this skill when adding a new Algerian parcel carrier adapter to RelaiDz.
  Covers folder creation, CarrierAdapter implementation, factory wiring, colocated tests,
  and provider documentation.
---

# Add a New Carrier Adapter

Follow this checklist whenever adding a new carrier `<id>` (e.g. `zimou`, `osen`).
If the carrier runs on **Ecotrack**, use the `add-ecotrack-preset` skill instead — do not create a duplicate adapter.

## Steps

1. **Review the Contract**
   Read `docs/CONTRACT.md` to confirm canonical input/output types, `ParcelStatus`, and error classes.

2. **Create the Carrier Subfolder**
   Create `src/adapters/<id>/<id>.ts` implementing `CarrierAdapter`:
   - Compose `HttpClient` from `../../core/http.ts` (never use external HTTP libs).
   - Call `validateParcelInput(input)` and `normalizeDzPhone(...)` before network calls.
   - Call `assertWilayaCode(...)` in `getRates`, `getCommunes`, and `getStopdesks`.
   - Implement `healthCheck()` using `runHealthCheck(this.id, ...)`.
   - Only implement optional methods (`cancelParcel`, `getLabel`, `getStopdesks`, `getCommunes`) that the carrier genuinely supports.
   - Always preserve `raw` and `rawStatus`.

3. **Add Colocated Unit Tests**
   Create `src/adapters/<id>/<id>.test.ts` using `node:test`, `node:assert/strict`, `createMockFetch`, and `SAMPLE_PARCEL_INPUT` from `../testing.ts`.
   Verify auth headers, `createParcel`, `trackParcel` status mapping, `getRates`, `healthCheck`, and any carrier-specific quirks.

4. **Wire Exports & Factory**
   - Add `"<id>"` to `BuiltinCarrierId` in `src/core/types.ts`.
   - Export the adapter + config type and add a `case "<id>":` branch in `src/adapters/index.ts`.
   - Re-export the adapter + config type from `src/index.ts`.

5. **Document the Carrier**
   - Create `docs/providers/<id>.md` (official doc URL, base URL, auth, native endpoints, rate limits, quirks).
   - Add a row to `docs/CARRIERS.md` and link it from `docs/README.md`.

6. **Verify**
   Run `npm run fix && npm run check && npm run typecheck && npm test` and confirm **0 errors**.
