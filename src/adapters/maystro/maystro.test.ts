import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { MaystroAdapter } from "./maystro.ts";

describe("MaystroAdapter", () => {
  it("resolves communeId automatically, uses dual hosts, and sends Token auth", async () => {
    let createdPayload: Record<string, unknown> | undefined;

    const maystro = new MaystroAdapter({
      apiKey: "maystro-key",
      fetch: createMockFetch((url, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        assert.equal(headers.Authorization, "Token maystro-key");
        if (url.includes("/base/communes/")) {
          return { body: [{ id: 1605, name: "Hydra", wilaya: 16 }] };
        }
        if (url.endsWith("/api/orders/")) {
          const [first] = JSON.parse(String(init?.body)) as Record<
            string,
            unknown
          >[];
          createdPayload = first;
          return { body: [{ tracking: "MAY-001", success: true }] };
        }
        if (url.includes("/stores/orders/MAY-001/")) {
          return {
            body: {
              status: "delivered",
              history: [{ status: "delivered", created_at: "2026-12-15" }],
            },
          };
        }
        if (url.includes("/stores/delivery_price/")) {
          const isDesk = url.includes("delivery_type=2");
          return { body: { delivery_price: isDesk ? 250 : 450 } };
        }
        if (url.includes("/delivery/starter/starter_bordureau/")) {
          const payload = JSON.parse(String(init?.body)) as {
            all_created: boolean;
            orders_ids: string[];
          };
          assert.equal(payload.all_created, true);
          assert.deepEqual(payload.orders_ids, ["MAY-001"]);
          return { body: new Uint8Array([0x25, 0x50, 0x44, 0x46]) };
        }
        return { status: 404, body: {} };
      }),
    });

    const parcel = await maystro.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "MAY-001");
    assert.equal(createdPayload?.commune, 1605);
    assert.equal(createdPayload?.customer_phone, "0550123456");

    const track = await maystro.trackParcel("MAY-001");
    assert.equal(track.status, "DELIVERED");

    const rates = await maystro.getRates({ fromWilaya: 16, toWilaya: 16 });
    assert.equal(rates[0]?.homePrice, 450);
    assert.equal(rates[0]?.stopdeskPrice, 250);

    const label = await maystro.getLabel("MAY-001");
    assert.equal(label.format, "pdf");
    assert.deepEqual(label.pdf, new Uint8Array([0x25, 0x50, 0x44, 0x46]));
  });
});
