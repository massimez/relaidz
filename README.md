# RelaiDz

[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript&logoColor=white)](./tsconfig.json)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522-339933?logo=node.js&logoColor=white)](./package.json)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](./package.json)
[![Ultracite](https://img.shields.io/badge/lint-Ultracite-111111)](./biome.jsonc)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)

> **One zero-dependency TypeScript SDK for every Algerian shipping carrier — 100% local, no third-party proxy.**

---

## Why RelaiDz?

- **100% Local & Sovereign:** Calls carrier APIs directly from your backend using native `fetch` — your API tokens and customer phone numbers never transit through a third-party server.
- **Zero Runtime Dependencies:** Works cleanly in Node.js 22+, Bun, Deno, and Edge runtimes.
- **Multi-Carrier Orchestration:** Register multiple carriers in one `RelaiDz` instance to compare rates in parallel (`getRates`), create/track parcels in batches (`createParcels`, `trackParcels`), and probe credentials (`healthCheck`).
- **Built-In Algerian Utilities (Offline):** All **69 wilayas**, **538 dairas**, and **1,541 communes** (with postal codes, GPS coordinates, and 58/69 era support), cross-script fuzzy search (Arabic tashkeel + French accents + phonetic transliterations), SVG maps & GeoJSON (`relaidz/geo/maps`), Algerian phone normalization (`+213` → `05/06/07`), and **13 unified parcel statuses** localized in **EN / FR / AR**.
- **Built-In Local Sandbox:** Test the full parcel lifecycle (`create`, `track`, `rates`, `stopdesks`, `label`, `cancel`) with zero credentials.

---

## Supported Carriers

| Carrier                                   | Key                            | Guide                                  | Highlights                                                                        |
| :---------------------------------------- | :----------------------------- | :------------------------------------- | :-------------------------------------------------------------------------------- |
| **Yalidine**                              | `yalidine`                     | [Guide](./docs/providers/yalidine.md)  | Create, track, fees, stopdesks (`/centers/`), cancel, label URL                   |
| **GuepEx**                                | `guepex`                       | [Guide](./docs/providers/yalidine.md)  | Built-in Yalidine-platform preset (`api.guepex.app`)                              |
| **ZRExpress**                             | `zrexpress`                    | [Guide](./docs/providers/zrexpress.md) | Auto-detects **v2** (`apiKey` + `tenant`) & **legacy Procolis** (`token` + `key`) |
| **Ecotrack** _(DHD, Anderson, Conexlog…)_ | `dhd`, `anderson`, `ecotrack`… | [Guide](./docs/providers/ecotrack.md)  | 9 built-in presets (`dhd: { token }`) + any `https://` Ecotrack tenant            |
| **Maystro Delivery**                      | `maystro`                      | [Guide](./docs/providers/maystro.md)   | Dual-host support + automatic numeric `communeId` resolution                      |
| **NoEST Express**                         | `noest`                        | [Guide](./docs/providers/noest.md)     | Auto-validates newly created parcels (`autoValidate: true`) + stopdesks           |
| **E-com Delivery**                        | `ecom`                         | [Guide](./docs/providers/ecom.md)      | API v2 (`X-API-Key` + `X-API-Token`), stopdesks, cancel                           |
| **MDM Express**                           | `mdm`                          | [Guide](./docs/providers/mdm.md)       | v2 shipping API, catalog SKU support, fragile flag, offices                       |
| **Elogistia**                             | `elogistia`                    | [Guide](./docs/providers/elogistia.md) | Create, track, shipping costs, municipalities                                     |
| **Sandbox**                               | `sandbox`                      | [Quickstart](./examples/quickstart.ts) | Full in-memory simulation with zero network calls                                 |

See the full capability matrix in [`docs/CARRIERS.md`](./docs/CARRIERS.md).

---

## Quickstart

Try it right away with zero credentials using the runnable example:

```bash
node examples/quickstart.ts
```

### Geo-Only Usage (Wilayas, Communes & DZ Phones — Zero Shipping Code)

If you only need Algerian locations or phone validation (fully tree-shakeable):

```ts
import {
  COMMUNES,
  DAIRAS,
  findCommune,
  findWilaya,
  getCommunesByWilaya,
  WILAYAS,
} from "relaidz/geo";
import { findCommuneAsync, loadCommunesByWilaya } from "relaidz/geo/lazy";
import { getMapSvg, loadAlgeriaGeoJson } from "relaidz/geo/maps";
import { isValidDzPhone, normalizeDzPhone } from "relaidz/phone";

console.log(WILAYAS.length, DAIRAS.length, COMMUNES.length); // 69, 538, 1541
console.log(findWilaya("Warqla")?.name); // "Ouargla" (phonetic)
console.log(findWilaya("البليده")?.name); // "Blida" (Arabic variant)
console.log(getCommunesByWilaya(16).length); // Algiers communes (sync)
console.log(await loadCommunesByWilaya(31)); // Oran only (~2 KB lazy load)
console.log(findCommune(16, "Bab Azzouar")); // Spelling-tolerant -> "Bab Ezzouar"
console.log(await findCommuneAsync(6, "bejaia")); // { wilayaCode: 6, name: "Béjaïa", arName: "بجاية" }
console.log(getMapSvg({ era: 69 }).slice(0, 60)); // Standalone 69-wilaya SVG
console.log((await loadAlgeriaGeoJson()).features.length); // 69 GeoJSON polygons
console.log(normalizeDzPhone("+213 550 12 34 56")); // "0550123456"
console.log(isValidDzPhone("0550123456")); // true
```

### Multi-Carrier Example

```ts
import { getStatusLabel, RelaiDz } from "relaidz";
import { findCommune } from "relaidz/geo";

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
    // Any Ecotrack preset works directly with just { token }
    dhd: { token: process.env.DHD_TOKEN! },
    zrexpress: {
      apiKey: process.env.ZREXPRESS_API_KEY!,
      tenant: process.env.ZREXPRESS_TENANT!,
    },
    noest: {
      apiToken: process.env.NOEST_API_TOKEN!,
      userGuid: process.env.NOEST_USER_GUID!,
    },
  },
});

// 1. Verify credentials across all carriers
const health = await relai.healthCheck();

// 2. Compare DZD rates in parallel (sorted cheapest-first; one failing carrier never crashes the rest)
const { quotes, errors } = await relai.getRates({
  fromWilaya: 16,
  toWilaya: 31,
});

// 3. Offline Algerian commune lookup (accent/hyphen/Arabic tolerant)
const commune = findCommune(16, "el-harrach"); // { wilayaCode: 16, name: "El Harrach", arName: "الحراش" }

// 4. Create a parcel (+213 phone normalized automatically)
const parcel = await relai.carrier("yalidine").createParcel({
  orderId: "CMD-1042",
  recipient: {
    firstName: "Karim",
    lastName: "Benali",
    phone: "+213 550 12 34 56",
  },
  destination: {
    wilayaCode: 31,
    commune: "Oran",
    address: "Rue Larbi Ben Mhidi",
  },
  deliveryType: "home",
  codAmount: 3500,
  products: [{ name: "T-shirt", quantity: 2 }],
});

// 5. Batch track & display localized status (EN / FR / AR)
const { results } = await relai.trackParcels("yalidine", [parcel.tracking]);
console.log(getStatusLabel(results[0]!.status, "fr")); // "Créé"
console.log(getStatusLabel(results[0]!.status, "ar")); // "تم الإنشاء"
```

---

## Documentation

- [`docs/README.md`](./docs/README.md) — Documentation hub
- [`docs/CONTRACT.md`](./docs/CONTRACT.md) — Unified API contract (Source of Truth)
- [`docs/CARRIERS.md`](./docs/CARRIERS.md) — Carrier capability matrix
- [`docs/ERRORS-AND-STATUSES.md`](./docs/ERRORS-AND-STATUSES.md) — Error hierarchy, rate limits, and `EN` / `FR` / `AR` statuses
- [`docs/providers/`](./docs/providers/) — Dedicated API reference & quirks guide per carrier

---

## Project Structure (KISS + Colocated Tests)

```text
relaidz/
├── .github/                 # CI workflow + Bug / New Carrier / PR templates
├── .agents/skills/          # AI agent skills (Ultracite, TDD, TS, Architecture, add-carrier)
├── AGENTS.md                # Agentic repo instructions
├── biome.jsonc              # Ultracite (ultracite/biome/core)
├── docs/                    # CONTRACT, CARRIERS, ERRORS-AND-STATUSES, providers/*
├── examples/                # Runnable quickstart.ts
└── src/
    ├── index.ts             # Lean root exports (shipping + wilayas + phone + status)
    ├── client/              # RelaiDz Facade + Registry (client.ts + client.test.ts)
    ├── core/                # errors, health, http, status, types + validation/
    ├── geo/                 # Self-contained geo module + minified data/ (wilayas, dairas, communes, maps)
    └── adapters/            # 1 subfolder per carrier (<carrier>.ts + <carrier>.test.ts)
```

---

## Development & Contributing

```bash
npm run check      # Ultracite / Biome check (0 errors)
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm test           # Run all colocated unit tests (node --test)
npm run fix        # Auto-format & fix via Ultracite
```

Contributions are welcome — especially new Ecotrack presets, carrier adapters, and anonymized carrier payload reports. See [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`SECURITY.md`](./SECURITY.md).

## License & Attribution

[MIT](./LICENSE) © 2026 RelaiDz Contributors.  
The offline Algerian geographic datasets (wilayas, dairas, communes, SVG maps, and GeoJSON) incorporate MIT-licensed data from `algeria-geo`.
