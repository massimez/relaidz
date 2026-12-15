export type { Wilaya } from "../core/types.ts";
export type { CommuneRecord } from "./commune-match.ts";
export {
  looseCommuneKey,
  normalizeArabic,
  normalizeCommuneName,
} from "./commune-match.ts";
export {
  COMMUNES,
  findCommune,
  getCommunesByWilaya,
  isValidCommune,
} from "./communes.ts";
export type { DairaRecord } from "./dairas.ts";
export { DAIRAS, findDaira, getDaira, getDairasByWilaya } from "./dairas.ts";
export type { WilayaEra } from "./wilayas.ts";
export {
  assertWilayaCode,
  findWilaya,
  getWilaya,
  getWilayas,
  isValidWilayaCode,
  WILAYAS,
} from "./wilayas.ts";
