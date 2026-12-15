import { matchNamedRecord } from "./commune-match.ts";
import dairasData from "./data/dairas.json" with { type: "json" };
import type { WilayaEra } from "./wilayas.ts";
import { assertWilayaCode, isValidWilayaCode } from "./wilayas.ts";

export interface DairaRecord {
  arName: string;
  code: string;
  name: string;
  wilayaCode: number;
  wilayaCode58: number;
}

export const DAIRAS: readonly DairaRecord[] = dairasData;

const BY_CODE = new Map<string, DairaRecord>(DAIRAS.map((d) => [d.code, d]));
const BY_WILAYA_69 = new Map<number, DairaRecord[]>();
const BY_WILAYA_58 = new Map<number, DairaRecord[]>();

for (const daira of DAIRAS) {
  const list69 = BY_WILAYA_69.get(daira.wilayaCode);
  if (list69) {
    list69.push(daira);
  } else {
    BY_WILAYA_69.set(daira.wilayaCode, [daira]);
  }

  const list58 = BY_WILAYA_58.get(daira.wilayaCode58);
  if (list58) {
    list58.push(daira);
  } else {
    BY_WILAYA_58.set(daira.wilayaCode58, [daira]);
  }
}

export function getDaira(code: string): DairaRecord | undefined {
  return BY_CODE.get(code.trim());
}

export function getDairasByWilaya(
  wilayaCode: number,
  era: WilayaEra = 69
): readonly DairaRecord[] {
  assertWilayaCode(wilayaCode, "wilayaCode", era);
  return era === 58
    ? (BY_WILAYA_58.get(wilayaCode) ?? [])
    : (BY_WILAYA_69.get(wilayaCode) ?? []);
}

/**
 * Cross-script fuzzy lookup of an Algerian daira within a wilaya.
 */
export function findDaira(
  wilayaCode: number,
  query: string,
  era: WilayaEra = 69
): DairaRecord | undefined {
  if (!isValidWilayaCode(wilayaCode, era)) {
    return undefined;
  }
  return matchNamedRecord(getDairasByWilaya(wilayaCode, era), query);
}
