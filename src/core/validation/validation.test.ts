import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SAMPLE_PARCEL_INPUT } from "../../adapters/testing.ts";
import { ValidationError } from "../errors.ts";
import {
  assertRequiredCredential,
  assertTracking,
  validateParcelInput,
} from "./validation.ts";

describe("validateParcelInput & core validators", () => {
  it("accepts valid parcel input and rejects invalid products, weight, or deliveryType", () => {
    assert.doesNotThrow(() => validateParcelInput(SAMPLE_PARCEL_INPUT));

    assert.throws(
      () =>
        validateParcelInput({
          ...SAMPLE_PARCEL_INPUT,
          products: [{ name: "  ", quantity: 1 }],
        }),
      ValidationError
    );
    assert.throws(
      () =>
        validateParcelInput({
          ...SAMPLE_PARCEL_INPUT,
          products: [{ name: "Shoe", quantity: 0 }],
        }),
      ValidationError
    );
    assert.throws(
      () =>
        validateParcelInput({
          ...SAMPLE_PARCEL_INPUT,
          weightKg: -2,
        }),
      ValidationError
    );
    assert.throws(
      () =>
        validateParcelInput({
          ...SAMPLE_PARCEL_INPUT,
          codAmount: -100,
        }),
      ValidationError
    );
  });

  it("validates tracking strings and required carrier credentials", () => {
    assert.equal(assertTracking("  YAL-1  "), "YAL-1");
    assert.throws(() => assertTracking("   "), ValidationError);

    assert.equal(assertRequiredCredential(" tok ", "token", "dhd"), "tok");
    assert.throws(
      () => assertRequiredCredential("", "token", "dhd"),
      ValidationError
    );
  });
});
