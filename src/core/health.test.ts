import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runHealthCheck } from "./health.ts";

describe("runHealthCheck", () => {
  it("returns ok: true on success and ok: false with error message on failure", async () => {
    const ok = await runHealthCheck("yalidine", () => Promise.resolve(true));
    assert.equal(ok.carrier, "yalidine");
    assert.equal(ok.ok, true);
    assert.equal(typeof ok.latencyMs, "number");

    const fail = await runHealthCheck("yalidine", () =>
      Promise.reject(new Error("timeout"))
    );
    assert.equal(fail.carrier, "yalidine");
    assert.equal(fail.ok, false);
    assert.equal(fail.error, "timeout");
  });
});
