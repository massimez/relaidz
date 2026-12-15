import type { CommuneRecord } from "./commune-match.ts";
import { matchCommuneInList } from "./commune-match.ts";
import type { RawCommuneEntry } from "./data/communes/index.ts";
import { assertWilayaCode, isValidWilayaCode } from "./wilayas.ts";

export type { CommuneRecord } from "./commune-match.ts";
export {
  looseCommuneKey,
  normalizeArabic,
  normalizeCommuneName,
} from "./commune-match.ts";
export type { WilayaEra } from "./wilayas.ts";
export {
  assertWilayaCode,
  findWilaya,
  getWilaya,
  getWilayas,
  isValidWilayaCode,
  WILAYAS,
} from "./wilayas.ts";

const IN_FLIGHT_CACHE = new Map<number, Promise<readonly CommuneRecord[]>>();

/**
 * Dynamically loads only the requested wilaya's communes JSON (~2 KB) and caches
 * the in-flight promise (deduplicating concurrent calls without permanently caching failures).
 */
export function loadCommunesByWilaya(
  wilayaCode: number
): Promise<readonly CommuneRecord[]> {
  assertWilayaCode(wilayaCode, "wilayaCode");

  const existing = IN_FLIGHT_CACHE.get(wilayaCode);
  if (existing) {
    return existing;
  }

  const padded = String(wilayaCode).padStart(2, "0");
  const promise = (
    import(`./data/communes/${padded}.json`, {
      with: { type: "json" },
    }) as Promise<{ default: readonly RawCommuneEntry[] }>
  )
    .then((mod) =>
      mod.default.map((entry) => ({
        wilayaCode,
        wilayaCode58: entry.wilayaCode58,
        name: entry.name,
        arName: entry.arName,
        postCode: entry.postCode,
        latitude: entry.latitude,
        longitude: entry.longitude,
      }))
    )
    .catch((err) => {
      IN_FLIGHT_CACHE.delete(wilayaCode);
      throw err;
    });

  IN_FLIGHT_CACHE.set(wilayaCode, promise);
  return promise;
}

/**
 * Lazy async version of findCommune() — only loads the single target wilaya JSON.
 */
export async function findCommuneAsync(
  wilayaCode: number,
  query: string
): Promise<CommuneRecord | undefined> {
  if (!isValidWilayaCode(wilayaCode)) {
    return undefined;
  }
  const communes = await loadCommunesByWilaya(wilayaCode);
  return matchCommuneInList(communes, query);
}
