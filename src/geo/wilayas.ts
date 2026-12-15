import { ValidationError } from "../core/errors.ts";
import type { Wilaya } from "../core/types.ts";
import { matchNamedRecord } from "./commune-match.ts";
import wilayasData from "./data/wilayas.json" with { type: "json" };

export type WilayaEra = 58 | 69;

export const WILAYAS: readonly Wilaya[] = wilayasData;
const WILAYAS_58: readonly Wilaya[] = WILAYAS.filter((w) => w.code <= 58);

const BY_CODE = new Map<number, Wilaya>(WILAYAS.map((w) => [w.code, w]));

export function getWilayas(era: WilayaEra = 69): readonly Wilaya[] {
  return era === 58 ? WILAYAS_58 : WILAYAS;
}

export function isValidWilayaCode(code: number, era: WilayaEra = 69): boolean {
  if (!Number.isInteger(code)) {
    return false;
  }
  return era === 58 ? code >= 1 && code <= 58 : BY_CODE.has(code);
}

export function getWilaya(
  code: number,
  era: WilayaEra = 69
): Wilaya | undefined {
  if (era === 58 && code > 58) {
    return undefined;
  }
  return BY_CODE.get(code);
}

export function assertWilayaCode(
  code: number,
  field = "wilayaCode",
  era: WilayaEra = 69
): Wilaya {
  const wilaya = getWilaya(code, era);
  if (!wilaya) {
    throw new ValidationError(
      `Invalid Algerian ${field}: ${code} (expected 1..${era})`
    );
  }
  return wilaya;
}

/**
 * Cross-script fuzzy lookup for an Algerian wilaya by numeric code,
 * Latin name (accent/phonetic tolerant: "Warqla" -> "Ouargla", "Jelfa" -> "Djelfa"),
 * or Arabic name (tashkeel/hamza tolerant: "ادرار" -> "أدرار", "البليده" -> "البليدة").
 */
export function findWilaya(
  query: string | number,
  era: WilayaEra = 69
): Wilaya | undefined {
  if (typeof query === "number") {
    return getWilaya(query, era);
  }
  const trimmed = query.trim();
  if (!trimmed) {
    return undefined;
  }
  const asNum = Number(trimmed);
  if (Number.isInteger(asNum) && asNum > 0) {
    return getWilaya(asNum, era);
  }
  return matchNamedRecord(getWilayas(era), trimmed);
}
