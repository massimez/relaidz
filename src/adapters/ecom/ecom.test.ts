import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { EcomAdapter } from "./ecom.ts";

describe("EcomAdapter", () => {
  it("uses X-API-Key/X-API-Token headers and real API v2 endpoints", async () => {
    const ecom = new EcomAdapter({
      apiKey: "ecom-key",
      apiToken: "ecom-tok",
      autoValidate: true,
      fetch: createMockFetch((url, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        assert.equal(headers["X-API-Key"], "ecom-key");
        assert.equal(headers["X-API-Token"], "ecom-tok");

        if (url.endsWith("/colis")) {
          return { body: { resultats: [{ ok: true, tracking: "ECM-1" }] } };
        }
        if (url.endsWith("/colis/ECM-1")) {
          return { body: { situation: "Livrée", historique: [] } };
        }
        if (url.endsWith("/tarifs")) {
          return {
            body: {
              wilayas: [{ id: 16, domicile: 400, stopdesk: 250, annuler: 100 }],
            },
          };
        }
        if (url.includes("/stopdesks")) {
          return {
            body: [
              {
                code_stopdesk: "16A",
                nom: "Desk Alger",
                id_wilaya: 16,
                commune: "Hydra",
              },
            ],
          };
        }
        if (url.endsWith("/wilayas")) {
          return { body: [] };
        }
        return { status: 404, body: {} };
      }),
    });

    const parcel = await ecom.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "ECM-1");
    assert.equal(parcel.status, "CREATED");
    assert.equal((await ecom.trackParcel("ECM-1")).status, "DELIVERED");
    assert.equal(
      (await ecom.getRates({ fromWilaya: 16, toWilaya: 16 }))[0]?.homePrice,
      400
    );
    assert.equal((await ecom.getStopdesks(16))[0]?.id, "16A");
    assert.equal((await ecom.healthCheck()).ok, true);
  });
});
