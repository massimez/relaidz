import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AuthError,
  NotFoundError,
  ValidationError,
} from "../../core/errors.ts";
import { createMockFetch, SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { EcotrackAdapter } from "./ecotrack.ts";

describe("EcotrackAdapter", () => {
  it("supports built-in presets (e.g. dhd) and full create/track/rates flow", async () => {
    let seenHost = "";
    const fetch = createMockFetch((url, init) => {
      seenHost = new URL(url).host;
      const headers = (init?.headers ?? {}) as Record<string, string>;
      assert.equal(headers.Authorization, "Bearer secret-token");

      if (url.includes("/api/v1/create/order")) {
        return { body: { success: true, tracking: "DHD-998877" } };
      }
      if (url.includes("/api/v1/get/tracking/info")) {
        return {
          body: {
            status: "en_livraison",
            activity: [
              {
                date: "2026-12-15 08:00",
                status: "en_hub",
                location: "Hub Oran",
              },
              {
                date: "2026-12-15 10:00",
                status: "en_livraison",
                location: "Oran",
              },
            ],
          },
        };
      }
      if (url.endsWith("/api/v1/get/fees")) {
        return {
          body: {
            livraison: [
              { wilaya_id: 16, tarif: 400, tarif_stopdesk: 250 },
              { wilaya_id: 31, tarif: 650, tarif_stopdesk: 400 },
            ],
          },
        };
      }
      if (url.includes("/api/v1/get/communes")) {
        return {
          body: [
            { nom: "Oran", wilaya_id: 31, has_stop_desk: 1 },
            { nom: "Bir El Djir", wilaya_id: 31, has_stop_desk: 0 },
          ],
        };
      }
      return { status: 404, body: { message: "not found" } };
    });

    const dhd = new EcotrackAdapter({
      preset: "dhd",
      token: "secret-token",
      fetch,
    });
    const parcel = await dhd.createParcel(SAMPLE_PARCEL_INPUT);

    assert.equal(seenHost, "platform.dhd-dz.com");
    assert.equal(parcel.carrier, "dhd");
    assert.equal(parcel.tracking, "DHD-998877");

    const tracking = await dhd.trackParcel("DHD-998877");
    assert.equal(tracking.status, "OUT_FOR_DELIVERY");
    assert.equal(tracking.events[0]?.status, "AT_HUB");

    const quotes = await dhd.getRates({ fromWilaya: 16, toWilaya: 31 });
    assert.equal(quotes[0]?.homePrice, 650);
    assert.equal(quotes[0]?.stopdeskPrice, 400);

    const stopdesks = await dhd.getStopdesks(31);
    assert.equal(stopdesks.length, 1);
    assert.equal(stopdesks[0]?.commune, "Oran");
  });

  it("maps HTTP 401 to AuthError and fails fast on invalid input", async () => {
    let called = false;
    const dhd = new EcotrackAdapter({
      preset: "dhd",
      token: "bad-token",
      fetch: createMockFetch(() => {
        called = true;
        return { status: 401, body: { error: "Unauthorized" } };
      }),
    });

    await assert.rejects(
      () =>
        dhd.createParcel({
          ...SAMPLE_PARCEL_INPUT,
          destination: { wilayaCode: 99, commune: "Nowhere" },
        }),
      ValidationError
    );
    assert.equal(called, false);

    await assert.rejects(() => dhd.trackParcel("DHD-1"), AuthError);
  });

  it("enforces https:// on baseUrl and matches exact tracking key in multi-entry responses", async () => {
    assert.throws(
      () =>
        new EcotrackAdapter({
          baseUrl: "http://insecure.ecotrack.dz",
          token: "tok",
        }),
      ValidationError
    );

    const dhd = new EcotrackAdapter({
      preset: "dhd",
      token: "tok",
      fetch: createMockFetch(() => ({
        body: {
          "DHD-OTHER": { status: "livre_non_encaisse", activity: [] },
          "DHD-EXACT": { status: "en_hub", activity: [] },
        },
      })),
    });

    assert.equal((await dhd.trackParcel("DHD-EXACT")).status, "AT_HUB");
    await assert.rejects(() => dhd.trackParcel("DHD-MISSING"), NotFoundError);
  });
});
