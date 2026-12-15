import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { YalidineAdapter } from "./yalidine.ts";

describe("YalidineAdapter", () => {
  it("sends X-API-ID/X-API-TOKEN headers and normalizes parcel, tracking, and fees", async () => {
    const yalidine = new YalidineAdapter({
      apiId: "yal-id",
      apiToken: "yal-tok",
      fetch: createMockFetch((url, init) => {
        const headers = init?.headers as Record<string, string>;
        assert.equal(headers["X-API-ID"], "yal-id");
        assert.equal(headers["X-API-TOKEN"], "yal-tok");

        if (url.endsWith("/parcels/")) {
          return {
            body: {
              [SAMPLE_PARCEL_INPUT.orderId]: {
                tracking: "YAL-100",
                label: "https://yalidine.app/labels/YAL-100.pdf",
              },
            },
          };
        }
        if (url.includes("/histories/YAL-100")) {
          return {
            body: {
              data: [
                {
                  status: "Livré",
                  date_status: "2026-12-15",
                  center_name: "Alger",
                },
              ],
            },
          };
        }
        if (url.includes("/fees/")) {
          return {
            body: {
              per_commune: { "1601": { express_home: 500, express_desk: 300 } },
              retour_fee: 100,
            },
          };
        }
        if (url.includes("/centers/")) {
          return {
            body: {
              data: [
                {
                  center_id: 1601,
                  name: "Agence Hydra",
                  wilaya_id: 16,
                  commune_name: "Hydra",
                  address: "Rue des Frères Bouadou",
                },
              ],
            },
          };
        }
        return { status: 404, body: {} };
      }),
    });

    const parcel = await yalidine.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "YAL-100");
    assert.equal(parcel.labelUrl, "https://yalidine.app/labels/YAL-100.pdf");

    const tracking = await yalidine.trackParcel("YAL-100");
    assert.equal(tracking.status, "DELIVERED");

    const rates = await yalidine.getRates({ fromWilaya: 16, toWilaya: 31 });
    assert.equal(rates[0]?.homePrice, 500);
    assert.equal(rates[0]?.stopdeskPrice, 300);
    assert.equal(rates[0]?.returnFee, 100);

    const stopdesks = await yalidine.getStopdesks(16);
    assert.equal(stopdesks.length, 1);
    assert.equal(stopdesks[0]?.id, 1601);
    assert.equal(stopdesks[0]?.name, "Agence Hydra");
  });

  it("supports GuepEx preset and healthCheck", async () => {
    let seenHost = "";
    const guepex = new YalidineAdapter({
      preset: "guepex",
      apiId: "g-id",
      apiToken: "g-tok",
      fetch: createMockFetch((url) => {
        seenHost = new URL(url).host;
        return { body: { data: [] } };
      }),
    });

    const health = await guepex.healthCheck();
    assert.equal(health.carrier, "guepex");
    assert.equal(health.ok, true);
    assert.equal(seenHost, "api.guepex.app");
  });
});
