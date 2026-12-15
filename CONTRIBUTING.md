# Contributing to RelaiDz

Thank you for contributing to **RelaiDz**! Whether you are adding an Ecotrack preset, implementing a new carrier, fixing a payload mismatch, or improving docs, this guide explains the full workflow and our engineering standards.

---

## 1. Opening an Issue

Before opening a new issue:

1. **Search existing issues & PRs** to avoid duplicates.
2. **Choose the right template:**
   - **Bug Report** (`.github/ISSUE_TEMPLATE/bug_report.yml`) — API mismatches, parsing bugs, validation issues.
   - **New Carrier / Ecotrack Preset** (`.github/ISSUE_TEMPLATE/new_carrier.yml`) — requesting a new Algerian courier or Ecotrack white-label tenant.
3. **Provide actionable details:**
   - Carrier name & Node.js version.
   - Minimal reproduction snippet (using `SandboxAdapter` or mocked `fetch` when possible).
   - Anonymized carrier request/response JSON.
4. **Security rule:** **Never paste real API keys, tokens, `user_guid`s, or real customer names/phone numbers** in issues or screenshots.

---

## 2. Pull Request Flow

### Step 1 — Fork & Set Up Locally

Requires **Node.js ≥ 22** (runs TypeScript natively with zero build step):

```bash
git clone https://github.com/<your-username>/relaidz.git
cd relaidz
npm install
npm test
```

### Step 2 — Create a Focused Branch

Keep each PR scoped to **one change** (one carrier, one bug fix, or one doc update):

```bash
git checkout -b feat/add-test-adapter
# or: fix/noest-tracking-status, docs/ecotrack-preset
```

### Step 3 — Implement, Test & Sync Docs

- Add or update **colocated tests** (`<module>.test.ts` next to `<module>.ts`) using `createMockFetch` from `src/adapters/testing.ts` (**zero live network calls**).
- If public models, statuses, errors, or carrier endpoints changed, update `docs/CONTRACT.md`, `docs/CARRIERS.md`, and `docs/providers/<carrier>.md` in the **same PR**.

### Step 4 — Run the Quality Gate

Every command below must exit with **0 errors** before opening your PR:

```bash
npm run fix                # Auto-format & fix via Ultracite (Biome)
npm run check              # Must report 0 errors
npm run typecheck          # Strict TypeScript (tsc --noEmit) — 0 errors
npm test                   # All colocated unit tests (node --test)
node examples/quickstart.ts # End-to-end Sandbox smoke check
```

### Step 5 — Commit & Open Your PR

- Use **Conventional Commits** for clean history and changelogs:
  - `feat(maystro): add stopdesk lookup`
  - `fix(ecotrack): match exact tracking key in list responses`
  - `docs(carriers): document ZRExpress v2 quotas`
  - `chore(ci): test on Node 24`
- Push your branch and open a Pull Request against `main`, completing every item in `.github/PULL_REQUEST_TEMPLATE.md`.

---

## 3. Common Contribution Recipes

### Add an Ecotrack White-Label Courier (2 minutes)

If a courier runs on Ecotrack, **do not** create a new adapter:

1. Add its `{ name, baseUrl }` (`https://...`, no trailing `/api/v1`) to `src/adapters/ecotrack/ecotrack-carriers.json`.
2. Add a row to `docs/providers/ecotrack.md`.
3. Run `npm run fix && npm run check && npm test`.

### Add a New Carrier Adapter

1. Read `docs/CONTRACT.md` first.
2. Create `src/adapters/<carrier>/<carrier>.ts` implementing `CarrierAdapter` (compose `HttpClient` from `../../core/http.ts`).
3. Create colocated `src/adapters/<carrier>/<carrier>.test.ts` using `createMockFetch`.
4. Wire it into `src/core/types.ts`, `src/adapters/index.ts`, and `src/index.ts`.
5. Add `docs/providers/<carrier>.md` and update `docs/CARRIERS.md` + `docs/README.md`.

---

## 4. Coding Best Practices & Design Standards

- **KISS (Keep It Simple):** Prefer small, direct functions and flat modules. Avoid DI containers, deep class hierarchies, or premature abstractions.
- **Zero runtime dependencies:** `package.json` `dependencies` must stay `{}` — use native `fetch`, `URL`, `AbortController`, and standard JS/TS APIs.
- **Erasable TypeScript:** Code runs natively in Node 22/24 (`erasableSyntaxOnly: true`). Never use `enum`, `namespace`, or constructor parameter properties (`constructor(readonly x: T)`).
- **Fail fast before network:** Always validate with `validateParcelInput()`, `assertWilayaCode()`, and `normalizeDzPhone()` before sending HTTP requests.
- **Honest capabilities:** Only implement optional `CarrierAdapter` methods (`cancelParcel`, `getLabel`, `getStopdesks`, `getCommunes`) when the carrier API genuinely supports them.
- **Preserve native data:** Always return `raw` (and `rawStatus`) so users never lose carrier-specific fields.
- **Keep root `relaidz` lean:** Heavy datasets (communes, dairas, maps) stay on dedicated subpaths (`relaidz/geo`, `relaidz/geo/lazy`, `relaidz/geo/dairas`, `relaidz/geo/maps`).
- **Ultracite zero-error bar:** Follow all rules enforced by `biome.jsonc` (no `!` non-null assertions, no `++`, top-level `u`-flagged regexes, preserve `cause` on wrapped errors).
