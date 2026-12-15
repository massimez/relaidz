import type { CommuneRecord } from "./commune-match.ts";
import { matchCommuneInList } from "./commune-match.ts";
import { RAW_COMMUNES_BY_WILAYA } from "./data/communes/index.ts";
import type { WilayaEra } from "./wilayas.ts";
import { assertWilayaCode, isValidWilayaCode } from "./wilayas.ts";

export type { CommuneRecord } from "./commune-match.ts";
export {
  looseCommuneKey,
  normalizeArabic,
  normalizeCommuneName,
} from "./commune-match.ts";

const BY_WILAYA_69 = new Map<number, readonly CommuneRecord[]>();
const BY_WILAYA_58 = new Map<number, CommuneRecord[]>();
const ALL_COMMUNES: CommuneRecord[] = [];

for (const [codeKey, entries] of Object.entries(RAW_COMMUNES_BY_WILAYA)) {
  const wilayaCode = Number(codeKey);
  const records: CommuneRecord[] = entries.map((entry) => ({
    wilayaCode,
    wilayaCode58: entry.wilayaCode58,
    name: entry.name,
    arName: entry.arName,
    postCode: entry.postCode,
    latitude: entry.latitude,
    longitude: entry.longitude,
  }));
  BY_WILAYA_69.set(wilayaCode, records);
  ALL_COMMUNES.push(...records);

  for (const record of records) {
    const code58 = record.wilayaCode58 ?? wilayaCode;
    const list58 = BY_WILAYA_58.get(code58);
    if (list58) {
      list58.push(record);
    } else {
      BY_WILAYA_58.set(code58, [record]);
    }
  }
}

export const COMMUNES: readonly CommuneRecord[] = ALL_COMMUNES;

export function getCommunesByWilaya(
  wilayaCode: number,
  era: WilayaEra = 69
): readonly CommuneRecord[] {
  assertWilayaCode(wilayaCode, "wilayaCode", era);
  return era === 58
    ? (BY_WILAYA_58.get(wilayaCode) ?? [])
    : (BY_WILAYA_69.get(wilayaCode) ?? []);
}

/**
 * Cross-script fuzzy lookup of an official Algerian commune within a wilaya.
 * Handles French accents, Arabic tashkeel/letter variants, and phonetic transliterations.
 */
export function findCommune(
  wilayaCode: number,
  query: string,
  era: WilayaEra = 69
): CommuneRecord | undefined {
  if (!isValidWilayaCode(wilayaCode, era)) {
    return undefined;
  }
  return matchCommuneInList(getCommunesByWilaya(wilayaCode, era), query);
}

export function isValidCommune(
  wilayaCode: number,
  name: string,
  era: WilayaEra = 69
): boolean {
  return findCommune(wilayaCode, name, era) !== undefined;
}
