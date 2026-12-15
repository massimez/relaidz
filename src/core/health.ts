import type { CarrierId, HealthCheckResult } from "./types.ts";

/**
 * Pure helper to probe a carrier endpoint and measure latency without throwing.
 */
export async function runHealthCheck(
  carrier: CarrierId,
  probe: () => Promise<unknown>
): Promise<HealthCheckResult> {
  const start = performance.now();
  try {
    await probe();
    return {
      carrier,
      ok: true,
      latencyMs: Math.round(performance.now() - start),
    };
  } catch (err) {
    return {
      carrier,
      ok: false,
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
