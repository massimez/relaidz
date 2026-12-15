import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../core/errors.ts";
import {
  COMMUNES,
  findCommune,
  getCommunesByWilaya,
  isValidCommune,
  normalizeCommuneName,
} from "./communes.ts";
import { findCommuneAsync, loadCommunesByWilaya } from "./lazy.ts";

describe("communes", () => {
  it("contains all 69 wilayas (01..69) with 1,541 official communes, postal codes, and coordinates", () => {
    assert.equal(COMMUNES.length, 1541);
    for (let code = 1; code <= 69; code += 1) {
      assert.ok(
        getCommunesByWilaya(code).length > 0,
        `wilaya ${code} has communes`
      );
    }
    assert.throws(() => getCommunesByWilaya(99), ValidationError);
  });

  it("matches communes ignoring accents, case, hyphens, spelling drift, and Arabic names", () => {
    assert.equal(normalizeCommuneName("Béjaïa"), "bejaia");
    assert.equal(normalizeCommuneName("El-Harrach"), "el harrach");

    assert.equal(findCommune(6, "bejaia")?.wilayaCode, 6);
    assert.equal(isValidCommune(16, "el-harrach"), true);
    assert.equal(isValidCommune(16, "hydra"), true);
    assert.equal(isValidCommune(16, "NotACommune"), false);
    assert.equal(isValidCommune(999, "Hydra"), false);
    assert.equal(findCommune(999, "Hydra"), undefined);

    // Spelling-tolerant fallback ("Bab Azzouar" -> "Bab Ezzouar")
    assert.equal(
      findCommune(16, "Bab Azzouar")?.name.toLowerCase(),
      "bab ezzouar"
    );

    // Arabic lookup + postCode + coordinates (Algeria lat 18..38, lng -10..13)
    const adrar = findCommune(1, "أدرار");
    assert.equal(adrar?.name, "Adrar");
    assert.equal(adrar?.postCode, "01000");
    assert.ok(
      adrar?.latitude !== undefined &&
        adrar.latitude > 27 &&
        adrar.latitude < 29
    );
    assert.ok(
      adrar?.longitude !== undefined &&
        adrar.longitude > -2 &&
        adrar.longitude < 1
    );

    // New 2026 wilayas (59..69) + previous 58-wilaya era lookup
    const gueltat = findCommune(59, "Gueltat Sidi Saad");
    assert.equal(gueltat?.wilayaCode, 59);
    assert.equal(gueltat?.wilayaCode58, 3);
    assert.equal(findCommune(3, "Gueltat Sidi Saad", 58)?.wilayaCode58, 3);
    assert.equal(findCommune(1, "ادرار")?.name, "Adrar"); // Arabic without hamza
    assert.equal(findCommune(69, "El Abiodh Sidi Cheikh")?.wilayaCode, 69);
  });

  it("lazily loads a single wilaya JSON on demand via loadCommunesByWilaya & findCommuneAsync", async () => {
    const oran = await loadCommunesByWilaya(31);
    assert.ok(oran.length > 20);
    assert.equal(oran[0]?.wilayaCode, 31);

    const aflou = await loadCommunesByWilaya(59);
    assert.ok(aflou.length > 0);
    assert.equal(aflou[0]?.wilayaCode, 59);

    const match = await findCommuneAsync(16, "Bab Azzouar");
    assert.equal(match?.name.toLowerCase(), "bab ezzouar");
  });
});
