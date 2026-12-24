import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../../core/errors.ts";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { ZimouAdapter } from "./zimou.ts";

const YALIDINE_RE = /Yalidine/u;

describe("ZimouAdapter", () => {
  it("creates, tracks (by tracking code and ID), fetches rates, labels, cancels, and checks health", async () => {
    const zimou = new ZimouAdapter({
      token: "zimou-tok",
      homeDeliveryTier: "Flexible",
      fetch: createMockFetch((url, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        assert.equal(headers.Authorization, "Bearer zimou-tok");

        if (url.endsWith("/v3/packages") && init?.method === "POST") {
          const payload = JSON.parse(String(init.body)) as Record<
            string,
            unknown
          >;
          assert.equal(payload.delivery_type, "Flexible");
          assert.equal(payload.client_phone, "0550123456");
          return {
            body: {
              data: {
                id: 2_632_165,
                tracking_code: "ZM-ABC123",
                status_id: 1,
                status_name: "EN PREPARATION",
                print_url: "https://zimou.express/print/2632165.pdf",
              },
            },
          };
        }

        if (url.includes("/v3/packages/status")) {
          return {
            body: {
              "ZM-ABC123": {
                id: 2_632_165,
                tracking_code: "ZM-ABC123",
                status_id: 8,
                status_name: "LIVRÉ",
                tracking_partner_company: "Yalidine",
                delivery_company_tracking_code: "YAL-999",
                updated_at: "2026-12-20T12:00:00Z",
              },
            },
          };
        }

        if (url.endsWith("/v3/packages/2632165")) {
          return {
            body: {
              data: {
                id: 2_632_165,
                tracking_code: "ZM-ABC123",
                status_id: 7,
                status_name: "SORTIE EN LIVRAISON",
                print_url: "https://zimou.express/print/2632165.pdf",
              },
            },
          };
        }

        if (url.endsWith("/v3/my/prices")) {
          return {
            body: {
              data: [
                {
                  wilaya_id: 31,
                  express_price: 750,
                  stopdesk_price: 450,
                  return_fee: 200,
                },
              ],
            },
          };
        }

        if (url.endsWith("/v3/packages/bulk") && init?.method === "DELETE") {
          return { body: { success: true } };
        }

        if (url.endsWith("/v3/user")) {
          return { body: { id: 1, name: "Merchant" } };
        }

        return { status: 404, body: {} };
      }),
    });

    const parcel = await zimou.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "ZM-ABC123");
    assert.equal(parcel.status, "CREATED");
    assert.equal(parcel.labelUrl, "https://zimou.express/print/2632165.pdf");

    const trackByCode = await zimou.trackParcel("ZM-ABC123");
    assert.equal(trackByCode.status, "DELIVERED");
    assert.match(trackByCode.events[0]?.note ?? "", YALIDINE_RE);

    const trackById = await zimou.trackParcel("2632165");
    assert.equal(trackById.status, "OUT_FOR_DELIVERY");

    const rates = await zimou.getRates({ fromWilaya: 16, toWilaya: 31 });
    assert.equal(rates[0]?.homePrice, 750);
    assert.equal(rates[0]?.stopdeskPrice, 450);
    assert.equal(rates[0]?.returnFee, 200);

    const label = await zimou.getLabel("ZM-ABC123");
    assert.equal(label.url, "https://zimou.express/print/2632165.pdf");
    assert.equal(label.format, "pdf_url");

    assert.equal(await zimou.cancelParcel("ZM-ABC123"), true);
    assert.equal((await zimou.healthCheck()).ok, true);
  });

  it("throws ValidationError when Zimou returns error: 1 on HTTP 201", async () => {
    const zimou = new ZimouAdapter({
      token: "zimou-tok",
      fetch: createMockFetch(() => ({
        status: 201,
        body: { error: 1, message: "Invalid commune" },
      })),
    });

    await assert.rejects(
      () => zimou.createParcel(SAMPLE_PARCEL_INPUT),
      ValidationError
    );
  });
});
