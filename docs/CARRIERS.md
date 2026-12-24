# RelaiDz — Carrier Capability Matrix

Click any carrier for its dedicated API reference (official doc links, auth headers, rate limits, field limits, error codes, and quirks).

| Carrier                      | Key         | Guide                                    | `createParcel` | `trackParcel` | `getRates` | `cancelParcel` |     `getLabel`     | `getStopdesks` | `getCommunes` | `healthCheck` |
| :--------------------------- | :---------- | :--------------------------------------- | :------------: | :-----------: | :--------: | :------------: | :----------------: | :------------: | :-----------: | :-----------: |
| **Sandbox**                  | `sandbox`   | [Quickstart](../examples/quickstart.ts)  |       ✅       |      ✅       |     ✅     |       ✅       |         ✅         |       ✅       | — _(offline)_ |      ✅       |
| **Yalidine**                 | `yalidine`  | [yalidine.md](./providers/yalidine.md)   |       ✅       |      ✅       |     ✅     |       ✅       |  🟡 (`labelUrl`)   |       ✅       |       —       |      ✅       |
| **GuepEx**                   | `guepex`    | [yalidine.md](./providers/yalidine.md)   |       ✅       |      ✅       |     ✅     |       ✅       |  🟡 (`labelUrl`)   |       ✅       |       —       |      ✅       |
| **ZRExpress** _(v1 & v2)_    | `zrexpress` | [zrexpress.md](./providers/zrexpress.md) |       ✅       |      ✅       |     ✅     |    🟡 (v2)     | 🟡 (v2 `html_url`) |       ❌       |       —       |      ✅       |
| **Ecotrack** _(75+ presets)_ | `ecotrack`  | [ecotrack.md](./providers/ecotrack.md)   |       ✅       |      ✅       |     ✅     |       ✅       |         ✅         |       ✅       |      ✅       |      ✅       |
| **Maystro Delivery**         | `maystro`   | [maystro.md](./providers/maystro.md)     |       ✅       |      ✅       |     ✅     |       ✅       |     ✅ (`pdf`)     |       ❌       |      ✅       |      ✅       |
| **NoEST Express**            | `noest`     | [noest.md](./providers/noest.md)         |       ✅       |      ✅       |     ✅     |       ✅       |         ✅         |       ✅       |       —       |      ✅       |
| **E-com Delivery**           | `ecom`      | [ecom.md](./providers/ecom.md)           |       ✅       |      ✅       |     ✅     |       ✅       |         ❌         |       ✅       |       —       |      ✅       |
| **MDM Express**              | `mdm`       | [mdm.md](./providers/mdm.md)             |       ✅       |      ✅       |     ✅     |       ❌       |         ❌         |       ✅       |       —       |      ✅       |
| **Elogistia**                | `elogistia` | [elogistia.md](./providers/elogistia.md) |       ✅       |      ✅       |     ✅     |       ❌       |         ❌         |       ❌       |      ✅       |      ✅       |
| **Zimou Express**            | `zimou`     | [zimou.md](./providers/zimou.md)         |       ✅       |      ✅       |     ✅     |       ✅       |   ✅ (`pdf_url`)   |       ❌       |       —       |      ✅       |

> **Offline Geo:** RelaiDz bundles all **69 wilayas** and **1,541 communes** locally (`WILAYAS`, `COMMUNES`, `getCommunesByWilaya`, `findCommune`), so checkout forms never need carrier API calls to list Algerian locations.

See also:

- [API Contract (Source of Truth)](./CONTRACT.md)
- [Errors, Rate Limits & Statuses (`EN` / `FR` / `AR`)](./ERRORS-AND-STATUSES.md)
