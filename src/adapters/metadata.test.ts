import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CARRIER_METADATA, getCarrierMetadata } from "./metadata.ts";

describe("carrier metadata", () => {
  it("exposes static metadata for core carriers and white-label presets", () => {
    const yalidine = getCarrierMetadata("yalidine");
    assert.equal(yalidine?.name, "Yalidine");
    assert.ok(yalidine?.trackingUrl);

    const zimou = getCarrierMetadata("zimou");
    assert.equal(zimou?.name, "Zimou Express");
    assert.equal(zimou?.apiDocs, "https://zimou.express/api/docs");

    const dhd = getCarrierMetadata("dhd");
    assert.equal(dhd?.name, "DHD Livraison");

    assert.equal(getCarrierMetadata("toString"), undefined);
    assert.equal(getCarrierMetadata("nonexistent"), undefined);
    assert.ok(Object.keys(CARRIER_METADATA).length > 80);
  });
});
