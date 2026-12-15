import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { ZrExpressAdapter } from "./zrexpress.ts";

describe("ZrExpressAdapter", () => {
  it("sends token/key headers and handles create, track, and rates", async () => {
    const zr = new ZrExpressAdapter({
      token: "zr-tok",
      key: "zr-key",
      fetch: createMockFetch((url, init) => {
        const headers = init?.headers as Record<string, string>;
        assert.equal(headers.token, "zr-tok");
        assert.equal(headers.key, "zr-key");

        if (url.endsWith("/add_colis")) {
          return { body: { Colis: [{ Tracking: "ZR-555" }] } };
        }
        if (url.endsWith("/lire")) {
          return {
            body: {
              Colis: [
                { Situation: "En livraison", DateH_Action: "2026-12-15" },
              ],
            },
          };
        }
        if (url.endsWith("/tarification")) {
          return {
            body: [
              { IDWilaya: 31, Domicile: 650, Stopdesk: 400, Annuler: 150 },
            ],
          };
        }
        return { status: 404, body: {} };
      }),
    });

    const parcel = await zr.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "ZR-555");

    const tracking = await zr.trackParcel("ZR-555");
    assert.equal(tracking.status, "OUT_FOR_DELIVERY");

    const rates = await zr.getRates({ fromWilaya: 16, toWilaya: 31 });
    assert.equal(rates[0]?.homePrice, 650);
    assert.equal(rates[0]?.stopdeskPrice, 400);
  });

  it("supports ZRExpress v2 (apiKey + tenant) and healthCheck", async () => {
    const zrV2 = new ZrExpressAdapter({
      apiKey: "v2-key",
      tenant: "v2-tenant",
      fetch: createMockFetch((url, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        assert.equal(headers["X-Api-Key"], "v2-key");
        assert.equal(headers["X-Tenant"], "v2-tenant");

        if (url.endsWith("/parcels")) {
          return { body: { trackingNumber: "ZRV2-99" } };
        }
        if (url.endsWith("/health")) {
          return { body: { ok: true } };
        }
        return { status: 404, body: {} };
      }),
    });

    const parcel = await zrV2.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "ZRV2-99");
    assert.equal((await zrV2.healthCheck()).ok, true);
  });
});
