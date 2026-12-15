import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../core/errors.ts";
import { DAIRAS, findDaira, getDaira, getDairasByWilaya } from "./dairas.ts";

describe("dairas", () => {
  it("contains all 538 official Algerian dairas across 69 wilayas", () => {
    assert.equal(DAIRAS.length, 538);
    assert.equal(getDaira("0101")?.name, "Adrar");
    assert.ok(getDairasByWilaya(15).length > 10);
    assert.ok(getDairasByWilaya(59, 69).length > 0);
    assert.throws(() => getDairasByWilaya(99), ValidationError);
  });

  it("supports cross-script findDaira and 58/69 historical eras", () => {
    assert.equal(findDaira(1, "ادرار")?.code, "0101");
    assert.ok(
      getDairasByWilaya(3, 58).length > getDairasByWilaya(3, 69).length
    );
  });
});
