import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NotSupportedError } from "../../core/errors.ts";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { ZrExpressAdapter } from "./zrexpress.ts";

describe("ZrExpressAdapter", () => {
  it("sends token/key headers and handles legacy Procolis create, track, and rates", async () => {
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

    await assert.rejects(() => zr.cancelParcel("ZR-555"), NotSupportedError);
    await assert.rejects(() => zr.getLabel("ZR-555"), NotSupportedError);
  });

  it("supports ZRExpress v2 (2-step create, territory search, track, rates, cancel, label, health)", async () => {
    const cityUuid = "11111111-1111-4111-8111-111111111111";
    const districtUuid = "22222222-2222-4222-8222-222222222222";
    const parcelUuid = "33333333-3333-4333-8333-333333333333";
    let deletedPath: string | undefined;

    const zrV2 = new ZrExpressAdapter({
      apiKey: "v2-key",
      tenant: "v2-tenant",
      fetch: createMockFetch((url, init) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        assert.equal(headers["X-Api-Key"], "v2-key");
        assert.equal(headers["X-Tenant"], "v2-tenant");

        if (url.endsWith("/territories/search")) {
          const payload = JSON.parse(String(init?.body)) as {
            advancedFilter: {
              filters: Array<{ field: string; value: string }>;
            };
          };
          const level = payload.advancedFilter.filters.find(
            (f) => f.field === "level"
          )?.value;
          return {
            body: {
              items: [{ id: level === "wilaya" ? cityUuid : districtUuid }],
            },
          };
        }

        if (url.endsWith("/parcels") && init?.method === "POST") {
          const payload = JSON.parse(String(init.body)) as {
            deliveryAddress: {
              cityTerritoryId: string;
              districtTerritoryId: string;
            };
            deliveryType: string;
          };
          assert.equal(payload.deliveryAddress.cityTerritoryId, cityUuid);
          assert.equal(
            payload.deliveryAddress.districtTerritoryId,
            districtUuid
          );
          assert.equal(payload.deliveryType, "home");
          return { body: { id: parcelUuid } };
        }

        if (
          (url.endsWith(`/parcels/${parcelUuid}`) ||
            url.endsWith("/parcels/16-JUKYSI-ZR")) &&
          init?.method === "GET"
        ) {
          return {
            body: {
              id: parcelUuid,
              trackingNumber: "16-JUKYSI-ZR",
              state: { name: "OutForDelivery" },
              lastStateUpdateAt: "2026-12-20T10:00:00Z",
            },
          };
        }

        if (
          url.endsWith(`/parcels/${parcelUuid}`) &&
          init?.method === "DELETE"
        ) {
          deletedPath = url;
          return { body: { id: parcelUuid } };
        }

        if (url.endsWith("/parcels/labels/individual")) {
          assert.equal(headers.Authorization, "Bearer v2-key");
          return {
            body: {
              parcelLabelFiles: [
                { fileUrl: "https://blob.zrexpress.app/label.html?sas=123" },
              ],
            },
          };
        }

        if (url.endsWith("/delivery-pricing/rates")) {
          return {
            body: {
              rates: [
                {
                  cityTerritoryCode: 31,
                  homeDeliveryPrice: 700,
                  pickupPointPrice: 450,
                  returnFee: 200,
                },
              ],
            },
          };
        }

        if (url.endsWith("/workflows/search")) {
          return { body: { items: [] } };
        }

        return { status: 404, body: {} };
      }),
    });

    const parcel = await zrV2.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.tracking, "16-JUKYSI-ZR");
    assert.equal(parcel.status, "OUT_FOR_DELIVERY");

    const track = await zrV2.trackParcel("16-JUKYSI-ZR");
    assert.equal(track.status, "OUT_FOR_DELIVERY");
    assert.equal(track.rawStatus, "OutForDelivery");

    const rates = await zrV2.getRates({ fromWilaya: 16, toWilaya: 31 });
    assert.equal(rates[0]?.homePrice, 700);
    assert.equal(rates[0]?.stopdeskPrice, 450);
    assert.equal(rates[0]?.returnFee, 200);

    const label = await zrV2.getLabel("16-JUKYSI-ZR");
    assert.equal(label.url, "https://blob.zrexpress.app/label.html?sas=123");
    assert.equal(label.format, "html_url");

    assert.equal(await zrV2.cancelParcel("16-JUKYSI-ZR"), true);
    assert.ok(deletedPath?.endsWith(`/parcels/${parcelUuid}`));

    assert.equal((await zrV2.healthCheck()).ok, true);
  });
});
