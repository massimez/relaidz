import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { MdmAdapter } from "./mdm.ts";

describe("MdmAdapter", () => {
  it("uses x-api-key + storeId and MDM v2 shipping endpoints", async () => {
    let payload: Record<string, unknown> | undefined;
    const mdm = new MdmAdapter({
      apiKey: "mdm-key",
      storeId: "STR-123",
      fetch: createMockFetch((url, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        assert.equal(headers["x-api-key"], "mdm-key");

        if (url.endsWith("/api/v2/shipping/parcels")) {
          payload = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return { body: { trackingId: "MDM-1" } };
        }
        if (url.endsWith("/api/v2/shipping/parcels/MDM-1")) {
          return { body: { status: "delivered", statusHistory: [] } };
        }
        if (url.endsWith("/api/v2/shipping/parcels/calculate-fees")) {
          return {
            body: { fees: { shipping: 650, stopDesk: 450, return: 150 } },
          };
        }
        if (url.includes("/api/v2/shipping/companies/offices")) {
          return {
            body: {
              data: [{ id: "16A", name: "Office Alger", cityName: "Hydra" }],
            },
          };
        }
        if (url.endsWith("/deliverable-states")) {
          return { body: { data: [] } };
        }
        return { status: 404, body: {} };
      }),
    });

    const parcel = await mdm.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "MDM-1");
    assert.equal(payload?.storeId, "STR-123");
    assert.equal(payload?.fragile, true);
    assert.equal(payload?.isShippingFree, false);
    assert.equal((await mdm.trackParcel("MDM-1")).status, "DELIVERED");
    assert.equal(
      (await mdm.getRates({ fromWilaya: 16, toWilaya: 16 }))[0]?.homePrice,
      650
    );
    assert.equal((await mdm.getStopdesks(16))[0]?.id, "16A");
    assert.equal((await mdm.healthCheck()).ok, true);
  });
});
