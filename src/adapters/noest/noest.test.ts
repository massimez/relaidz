import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { NoestAdapter } from "./noest.ts";

describe("NoestAdapter", () => {
  it("auto-validates newly created parcels to bypass the draft trap", async () => {
    const calledPaths: string[] = [];

    const fetch = createMockFetch((url) => {
      const path = new URL(url).pathname;
      calledPaths.push(path);
      if (path.endsWith("/create/order")) {
        return { body: { success: true, tracking: "NST-777" } };
      }
      if (path.endsWith("/valid/order")) {
        return { body: { success: true } };
      }
      if (path.endsWith("/get/trackings/info")) {
        return {
          body: {
            "NST-777": { OrderInfo: { status: "en_livraison" }, activity: [] },
          },
        };
      }
      if (path.endsWith("/fees")) {
        return {
          body: {
            tarifs: { delivery: { "31": { tarif: 600, tarif_stopdesk: 350 } } },
          },
        };
      }
      if (path.endsWith("/desks")) {
        return {
          body: {
            "16B": { code: "16B", name: "Hub Alger", commune: "Hydra" },
            "31A": { code: "31A", name: "Hub Oran", commune: "Oran" },
          },
        };
      }
      return { status: 404, body: {} };
    });

    const noest = new NoestAdapter({
      apiToken: "tok",
      userGuid: "guid",
      fetch,
    });
    const parcel = await noest.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "NST-777");
    assert.equal(parcel.status, "CREATED");
    assert.deepEqual(calledPaths, [
      "/api/public/create/order",
      "/api/public/valid/order",
    ]);

    const track = await noest.trackParcel("NST-777");
    assert.equal(track.status, "OUT_FOR_DELIVERY");

    const rates = await noest.getRates({ fromWilaya: 16, toWilaya: 31 });
    assert.equal(rates[0]?.homePrice, 600);

    const desks = await noest.getStopdesks(16);
    assert.equal(desks.length, 1);
    assert.equal(desks[0]?.id, "16B");

    calledPaths.length = 0;
    const draftNoest = new NoestAdapter({
      apiToken: "tok",
      userGuid: "guid",
      autoValidate: false,
      fetch,
    });
    const draft = await draftNoest.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(draft.status, "DRAFT");
    assert.deepEqual(calledPaths, ["/api/public/create/order"]);
  });
});
