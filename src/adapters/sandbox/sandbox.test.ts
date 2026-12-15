import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NotFoundError, ValidationError } from "../../core/errors.ts";
import { SAMPLE_PARCEL_INPUT } from "../testing.ts";
import { SandboxAdapter } from "./sandbox.ts";

describe("SandboxAdapter", () => {
  it("simulates full parcel lifecycle (create, track, label, rates, cancel) with zero credentials", async () => {
    const sbx = new SandboxAdapter();

    const parcel = await sbx.createParcel(SAMPLE_PARCEL_INPUT);
    assert.equal(parcel.carrier, "sandbox");
    assert.equal(parcel.tracking, "RDZ-SBX-000001");
    assert.equal(parcel.status, "CREATED");

    const tracking = await sbx.trackParcel(parcel.tracking);
    assert.equal(tracking.status, "CREATED");
    assert.equal(tracking.events.length, 1);

    const label = await sbx.getLabel(parcel.tracking);
    assert.equal(label.url, parcel.labelUrl);

    const rates = await sbx.getRates({ fromWilaya: 16, toWilaya: 11 });
    assert.equal(rates[0]?.homePrice, 900);
    assert.equal(rates[0]?.stopdeskPrice, 600);

    const stopdesks = await sbx.getStopdesks(16);
    assert.equal(stopdesks.length, 1);
    assert.equal(stopdesks[0]?.wilayaCode, 16);

    assert.equal(await sbx.cancelParcel(parcel.tracking), true);
    assert.equal((await sbx.trackParcel(parcel.tracking)).status, "CANCELLED");
  });

  it("enforces the same validation and NotFoundError rules as live carriers", async () => {
    const sbx = new SandboxAdapter();
    await assert.rejects(
      () => sbx.trackParcel("RDZ-SBX-999999"),
      NotFoundError
    );
    await assert.rejects(
      () => sbx.createParcel({ ...SAMPLE_PARCEL_INPUT, orderId: "" }),
      ValidationError
    );
  });
});
