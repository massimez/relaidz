import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../errors.ts";
import { assertDzPhone, isValidDzPhone, normalizeDzPhone } from "./phone.ts";

describe("Algerian phone normalization & validation", () => {
  it("normalizes +213, 00213, spaces, and dashes to local DZ format", () => {
    assert.equal(normalizeDzPhone("+213 550 12 34 56"), "0550123456");
    assert.equal(normalizeDzPhone("+213 0550 12 34 56"), "0550123456");
    assert.equal(normalizeDzPhone("00213-661-99-88-77"), "0661998877");
    assert.equal(normalizeDzPhone("0770.11.22.33"), "0770112233");
    assert.equal(normalizeDzPhone("+213 21 63 12 34"), "021631234");
  });

  it("validates mobile (05/06/07) and landline (02/03/04) numbers and rejects invalid ones", () => {
    assert.equal(isValidDzPhone("+213 550 12 34 56"), true);
    assert.equal(isValidDzPhone("021631234"), true);
    assert.equal(isValidDzPhone("0880123456"), false);
    assert.equal(isValidDzPhone("12345"), false);
    assert.throws(() => assertDzPhone("invalid-phone"), ValidationError);
  });
});
