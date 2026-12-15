import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getStatusLabel, normalizeStatus, STATUS_LABELS } from "./status.ts";

describe("status", () => {
  it("normalizes raw carrier statuses case-insensitively and falls back to UNKNOWN", () => {
    const map = { livré: "DELIVERED" as const };
    assert.equal(normalizeStatus("  Livré ", map), "DELIVERED");
    assert.equal(normalizeStatus("something-else", map), "UNKNOWN");
    assert.equal(normalizeStatus("constructor", map), "UNKNOWN");
    assert.equal(normalizeStatus("toString", map), "UNKNOWN");
    assert.equal(normalizeStatus(null, map), "UNKNOWN");
  });

  it("provides localized EN, FR, and AR labels for every ParcelStatus", () => {
    assert.equal(getStatusLabel("DELIVERED", "en"), "Delivered");
    assert.equal(getStatusLabel("DELIVERED", "fr"), "Livré");
    assert.equal(getStatusLabel("DELIVERED", "ar"), "تم التوصيل");
    assert.equal(getStatusLabel("OUT_FOR_DELIVERY"), "En cours de livraison");
    assert.equal(Object.keys(STATUS_LABELS).length, 13);
  });
});
