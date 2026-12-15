import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { ElogistiaAdapter } from "./elogistia.ts";

describe("ElogistiaAdapter", () => {
  it("uses query apiKey/key params and real Elogistia endpoints", async () => {
    const elogistia = new ElogistiaAdapter({
      apiKey: "elg-key",
      fetch: createMockFetch((url) => {
        const parsed = new URL(url);
        if (parsed.pathname === "/insertCommande/") {
          assert.equal(parsed.searchParams.get("apiKey"), "elg-key");
          return { body: { success: "ELO--31A-12248690" } };
        }
        if (parsed.pathname === "/getTracking/") {
          assert.equal(parsed.searchParams.get("apiKey"), "elg-key");
          return {
            body: [{ Date: "2026-12-15", Statut: "Chez le livreur", Log: "" }],
          };
        }
        if (parsed.pathname === "/getShippingCost/") {
          assert.equal(parsed.searchParams.get("key"), "elg-key");
          return { body: [{ wilayaID: "16", home: "450", stopdesk: "" }] };
        }
        return { status: 404, body: {} };
      }),
    });

    const parcel = await elogistia.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "ELO--31A-12248690");
    assert.equal(
      (await elogistia.trackParcel("ELO--31A-12248690")).status,
      "OUT_FOR_DELIVERY"
    );
    const quotes = await elogistia.getRates({ fromWilaya: 16, toWilaya: 16 });
    assert.equal(quotes[0]?.homePrice, 450);
    assert.equal(quotes[0]?.stopdeskPrice, null);
    assert.equal((await elogistia.healthCheck()).ok, true);
  });
});
