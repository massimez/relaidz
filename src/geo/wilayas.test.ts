import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../core/errors.ts";
import {
  assertWilayaCode,
  findWilaya,
  getWilaya,
  getWilayas,
  isValidWilayaCode,
  WILAYAS,
} from "./wilayas.ts";

describe("wilayas", () => {
  it("contains all 69 Algerian wilayas with sequential codes 1..69", () => {
    assert.equal(WILAYAS.length, 69);
    for (let code = 1; code <= 69; code += 1) {
      assert.equal(isValidWilayaCode(code), true);
      assert.equal(getWilaya(code)?.code, code);
    }
    const alger = getWilaya(16);
    assert.equal(alger?.name, "Alger");
    assert.ok(
      alger?.latitude !== undefined &&
        alger.latitude > 36 &&
        alger.latitude < 37
    );
    assert.ok(
      alger?.longitude !== undefined &&
        alger.longitude > 2 &&
        alger.longitude < 4
    );
    assert.equal(getWilaya(31)?.name, "Oran");
    assert.equal(getWilaya(58)?.name, "El Meniaa");
    assert.equal(getWilaya(59)?.name, "Aflou");
    assert.equal(getWilaya(66)?.name, "Messaad");
    assert.equal(getWilaya(69)?.name, "El Abiodh Sidi Cheikh");
  });

  it("throws ValidationError for out-of-range wilaya codes", () => {
    assert.equal(isValidWilayaCode(0), false);
    assert.equal(isValidWilayaCode(70), false);
    assert.equal(isValidWilayaCode(59, 58), false);
    assert.throws(() => assertWilayaCode(99), ValidationError);
  });

  it("supports cross-script fuzzy findWilaya (Arabic variants, phonetic Latin) and 58/69 eras", () => {
    assert.equal(getWilayas(58).length, 58);
    assert.equal(getWilayas(69).length, 69);

    assert.equal(findWilaya("16")?.code, 16);
    assert.equal(findWilaya("Warqla")?.code, 30); // Ouargla
    assert.equal(findWilaya("Jelfa")?.code, 17); // Djelfa
    assert.equal(findWilaya("ادرار")?.code, 1); // Arabic without hamza
    assert.equal(findWilaya("البليده")?.code, 9); // ة -> ه variant
    assert.equal(findWilaya("الْجَزَائِر")?.code, 16); // Arabic with tashkeel
    assert.equal(findWilaya("Aflou", 69)?.code, 59);
    assert.equal(findWilaya("Aflou", 58), undefined);
  });
});
