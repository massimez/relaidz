export interface CommuneRecord {
  arName: string;
  latitude?: number;
  longitude?: number;
  name: string;
  postCode?: string;
  wilayaCode: number;
  /** Previous 58-wilaya code (useful for carriers that haven't migrated to 69 wilayas yet). */
  wilayaCode58?: number;
}

const DIACRITICS_RE = /\p{Diacritic}/gu;
const SEPARATORS_RE = /[-_'.]+/gu;
const WHITESPACE_RE = /\s+/gu;
const NON_ALNUM_RE = /[^a-z0-9]/gu;
const VOWELS_RE = /[aeiouy]/gu;
const DOUBLE_LETTERS_RE = /(?<char>.)\k<char>+/gu;

// Arabic normalization regexes (tashkeel/tatweel + common letter variants)
const ARABIC_TASHKEEL_RE = /[\u064B-\u065F\u0670\u0640]/gu;
const ARABIC_ALEF_RE = /[أإآٱ]/gu;
const ARABIC_TEH_MARBUTA_RE = /ة/gu;
const ARABIC_ALEF_MAKSURA_RE = /ى/gu;
const ARABIC_WAW_HAMZA_RE = /ؤ/gu;
const ARABIC_YEH_HAMZA_RE = /ئ/gu;

// Common Algerian Latin phonetic transliteration variants
const PHONETIC_OU_RE = /ou/gu;
const PHONETIC_PH_RE = /ph/gu;
const PHONETIC_CH_RE = /ch/gu;
const PHONETIC_DJ_RE = /dj/gu;
const PHONETIC_QG_RE = /[qg]/gu;

/**
 * Normalizes a Latin name by stripping accents/diacritics, lowercasing,
 * and unifying hyphens/apostrophes into single spaces.
 */
export function normalizeCommuneName(name: string): string {
  return name
    .normalize("NFD")
    .replace(DIACRITICS_RE, "")
    .replace(SEPARATORS_RE, " ")
    .replace(WHITESPACE_RE, " ")
    .trim()
    .toLowerCase();
}

/**
 * Normalizes Arabic text by removing tashkeel/tatweel and folding
 * common letter variants (أ/إ/آ -> ا, ة -> ه, ى -> ي).
 */
export function normalizeArabic(text: string): string {
  return text
    .replace(ARABIC_TASHKEEL_RE, "")
    .replace(ARABIC_ALEF_RE, "ا")
    .replace(ARABIC_TEH_MARBUTA_RE, "ه")
    .replace(ARABIC_ALEF_MAKSURA_RE, "ي")
    .replace(ARABIC_WAW_HAMZA_RE, "و")
    .replace(ARABIC_YEH_HAMZA_RE, "ي")
    .replace(WHITESPACE_RE, " ")
    .trim();
}

/**
 * Phonetic & spelling-tolerant consonant skeleton for Algerian Latin names
 * (e.g. "Ouargla" / "Warqla" -> "wrkl", "Djelfa" / "Jelfa" -> "jlf",
 * "Bab Ezzouar" / "Bab Azzouar" -> "bzw").
 */
export function looseCommuneKey(name: string): string {
  return normalizeCommuneName(name)
    .replace(PHONETIC_OU_RE, "w")
    .replace(PHONETIC_PH_RE, "f")
    .replace(PHONETIC_CH_RE, "sh")
    .replace(PHONETIC_DJ_RE, "j")
    .replace(PHONETIC_QG_RE, "k")
    .replace(NON_ALNUM_RE, "")
    .replace(VOWELS_RE, "")
    .replace(DOUBLE_LETTERS_RE, "$<char>");
}

/**
 * Pure matcher for any list of named Arabic/Latin records (communes or wilayas):
 * 1. Exact accent/case/hyphen-insensitive Latin match or normalized Arabic match.
 * 2. Phonetic/spelling-tolerant fallback when exactly 1 candidate matches (key length >= 3).
 */
export function matchNamedRecord<T extends { arName: string; name: string }>(
  records: readonly T[],
  query: string
): T | undefined {
  const trimmed = query.trim();
  if (!trimmed) {
    return undefined;
  }

  const normalizedLatin = normalizeCommuneName(trimmed);
  const normalizedAr = normalizeArabic(trimmed);

  const exact = records.find(
    (item) =>
      normalizeCommuneName(item.name) === normalizedLatin ||
      normalizeArabic(item.arName) === normalizedAr
  );
  if (exact) {
    return exact;
  }

  const looseQuery = looseCommuneKey(trimmed);
  if (looseQuery.length < 3) {
    return undefined;
  }

  const looseMatches = records.filter(
    (item) => looseCommuneKey(item.name) === looseQuery
  );
  return looseMatches.length === 1 ? looseMatches[0] : undefined;
}

export function matchCommuneInList(
  communes: readonly CommuneRecord[],
  query: string
): CommuneRecord | undefined {
  return matchNamedRecord(communes, query);
}
