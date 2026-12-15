/**
 * Safely parses a carrier fee into a finite non-negative number or null.
 * Prevents JS Number(null) === 0 and Number("") === 0 from turning unavailable
 * delivery options into 0 DZD (free shipping).
 */
export function toNullablePrice(value: unknown): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === "string" && value.trim() === "") {
    return null;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

/**
 * Type guard for non-null plain object responses from HTTP calls.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
