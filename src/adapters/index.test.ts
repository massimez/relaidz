import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../core/errors.ts";
import { createAdapter } from "./index.ts";

describe("createAdapter factory", () => {
  it("creates built-in and Ecotrack preset adapters and rejects unknown or prototype keys", () => {
    const dhd = createAdapter("dhd", { token: "tok" });
    assert.equal(dhd.id, "dhd");

    const guepex = createAdapter("guepex", { apiId: "id", apiToken: "tok" });
    assert.equal(guepex.id, "guepex");

    // Prototype keys must not match ECOTRACK_PRESETS
    assert.throws(
      () => createAdapter("toString", { token: "tok" }),
      ValidationError
    );
    assert.throws(
      () => createAdapter("nonexistent-carrier", { token: "tok" }),
      ValidationError
    );
  });
});
