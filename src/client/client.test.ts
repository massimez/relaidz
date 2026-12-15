import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../adapters/testing.ts";
import { NotFoundError } from "../core/errors.ts";
import type { CarrierAdapter, CreateParcelInput } from "../core/types.ts";
import { RelaiDz } from "./client.ts";

describe("RelaiDz Facade & Registry", () => {
  it("registers built-in, ecotrack white-label, and custom carriers and compares rates safely", async () => {
    const fetch = createMockFetch((url) => {
      if (url.includes("platform.dhd-dz.com")) {
        return {
          body: {
            livraison: [{ wilaya_id: 31, tarif: 600, tarif_stopdesk: 350 }],
          },
        };
      }
      return { status: 503, body: { error: "maintenance" } };
    });

    const customAdapter: CarrierAdapter = {
      id: "local-express",
      createParcel() {
        return Promise.reject(new Error("not needed"));
      },
      trackParcel() {
        return Promise.reject(new Error("not needed"));
      },
      getRates(query) {
        return Promise.resolve([
          {
            carrier: "local-express",
            fromWilaya: query.fromWilaya,
            toWilaya: query.toWilaya,
            homePrice: 500,
            stopdeskPrice: 300,
            currency: "DZD",
          },
        ]);
      },
    };

    const relai = new RelaiDz({
      fetch,
      carriers: {
        yalidine: { apiId: "id", apiToken: "tok" },
        dhd: { token: "tok" },
      },
    }).register("local-express", customAdapter);

    assert.deepEqual(relai.listCarriers(), [
      "yalidine",
      "dhd",
      "local-express",
    ]);
    assert.throws(() => relai.carrier("unknown"), NotFoundError);

    const { quotes, errors } = await relai.getRates({
      fromWilaya: 16,
      toWilaya: 31,
    });
    assert.equal(quotes.length, 2);
    assert.equal(quotes[0]?.carrier, "local-express");
    assert.equal(quotes[0]?.homePrice, 500);
    assert.equal(quotes[1]?.carrier, "dhd");
    assert.equal(quotes[1]?.homePrice, 600);
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.carrier, "yalidine");
  });

  it("handles partial failures cleanly in batch createParcels", async () => {
    const relai = new RelaiDz({ carriers: { sandbox: {} } });
    const badInput: CreateParcelInput = {
      ...SAMPLE_PARCEL_INPUT,
      orderId: "CMD-BAD",
      destination: { wilayaCode: 99, commune: "Nowhere" },
    };

    const batch = await relai.createParcels("sandbox", [
      SAMPLE_PARCEL_INPUT,
      badInput,
    ]);
    assert.equal(batch.created.length, 1);
    assert.equal(batch.created[0]?.orderId, SAMPLE_PARCEL_INPUT.orderId);
    assert.equal(batch.errors.length, 1);
    assert.equal(batch.errors[0]?.orderId, "CMD-BAD");
  });

  it("tracks multiple parcels cleanly in batch trackParcels with partial failures", async () => {
    const relai = new RelaiDz({ carriers: { sandbox: {} } });
    const created = await relai
      .carrier("sandbox")
      .createParcel(SAMPLE_PARCEL_INPUT);

    const batch = await relai.trackParcels("sandbox", [
      created.tracking,
      "RDZ-SBX-UNKNOWN",
    ]);
    assert.equal(batch.results.length, 1);
    assert.equal(batch.results[0]?.tracking, created.tracking);
    assert.equal(batch.errors.length, 1);
    assert.equal(batch.errors[0]?.tracking, "RDZ-SBX-UNKNOWN");
  });

  it("runs healthCheck across all registered carriers", async () => {
    const relai = new RelaiDz({ carriers: { sandbox: {} } });
    const results = await relai.healthCheck();
    assert.equal(results.length, 1);
    assert.equal(results[0]?.carrier, "sandbox");
    assert.equal(results[0]?.ok, true);
  });
});
