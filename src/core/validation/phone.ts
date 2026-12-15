import { ValidationError } from "../errors.ts";

const DZ_MOBILE_RE = /^0[567]\d{8}$/u;
const DZ_LANDLINE_RE = /^0[234]\d{7}$/u;
const PHONE_SEPARATORS_RE = /[\s().-]+/gu;

/**
 * Pure helper: normalizes Algerian phone numbers (+213 / 00213 / +213 05... / spaces / dashes)
 * to local format (05/06/07XXXXXXXX or 02/03/04XXXXXXX).
 */
export function normalizeDzPhone(raw: string): string {
  const digits = raw.replace(PHONE_SEPARATORS_RE, "");
  let national: string | undefined;

  if (digits.startsWith("+213")) {
    national = digits.slice(4);
  } else if (digits.startsWith("00213")) {
    national = digits.slice(5);
  } else if (digits.startsWith("213") && digits.length >= 11) {
    national = digits.slice(3);
  }

  if (national !== undefined) {
    return national.startsWith("0") ? national : `0${national}`;
  }
  return digits;
}

export function isValidDzPhone(raw: string): boolean {
  const normalized = normalizeDzPhone(raw);
  return DZ_MOBILE_RE.test(normalized) || DZ_LANDLINE_RE.test(normalized);
}

export function assertDzPhone(raw: string, field = "recipient.phone"): string {
  const normalized = normalizeDzPhone(raw);
  if (!(DZ_MOBILE_RE.test(normalized) || DZ_LANDLINE_RE.test(normalized))) {
    throw new ValidationError(
      `Invalid Algerian phone number for ${field}: "${raw}" (expected 05/06/07xxxxxxxx or 02/03/04xxxxxxx)`
    );
  }
  return normalized;
}
