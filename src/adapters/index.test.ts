import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../core/errors.ts";
import { createAdapter } from "./index.ts";

describe("createAdapter factory", () => {
  it("creates built-in and preset adapters and rejects unknown or prototype keys", () => {
    const dhd = createAdapter("dhd", { token: "tok" });
    assert.equal(dhd.id, "dhd");

    const guepex = createAdapter("guepex", { apiId: "id", apiToken: "tok" });
    assert.equal(guepex.id, "guepex");

    const yalitec = createAdapter("yalitec", { apiId: "id", apiToken: "tok" });
    assert.equal(yalitec.id, "yalitec");

    const abex = createAdapter("abex", { token: "tok", key: "key" });
    assert.equal(abex.id, "abex");

    const zimou = createAdapter("zimou", { token: "tok" });
    assert.equal(zimou.id, "zimou");

    // Prototype keys must not match preset registries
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
