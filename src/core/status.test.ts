import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getStatusLabel,
  isActiveStatus,
  isTerminalStatus,
  normalizeStatus,
  STATUS_LABELS,
} from "./status.ts";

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

  it("classifies terminal and active parcel statuses", () => {
    assert.equal(isTerminalStatus("DELIVERED"), true);
    assert.equal(isTerminalStatus("RETURNED"), true);
    assert.equal(isTerminalStatus("CANCELLED"), true);
    assert.equal(isTerminalStatus("IN_TRANSIT"), false);

    assert.equal(isActiveStatus("PICKED_UP"), true);
    assert.equal(isActiveStatus("IN_TRANSIT"), true);
    assert.equal(isActiveStatus("AT_HUB"), true);
    assert.equal(isActiveStatus("OUT_FOR_DELIVERY"), true);
    assert.equal(isActiveStatus("RETURN_REQUESTED"), true);
    assert.equal(isActiveStatus("DELIVERED"), false);
    assert.equal(isActiveStatus("CREATED"), false);
  });
});
