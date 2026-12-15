import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "../core/errors.ts";
import {
  ALGERIA_SVG_VIEWBOX,
  getMapSvg,
  getWilayaGeoJsonFeature,
  getWilayaSvgPath,
  loadAlgeriaGeoJson,
  WILAYA_SVG_PATHS,
} from "./maps.ts";

describe("maps (SVG & GeoJSON)", () => {
  it("provides SVG paths for all 69 wilayas and generates standalone SVG", () => {
    assert.equal(Object.keys(WILAYA_SVG_PATHS).length, 69);
    const algerPath = getWilayaSvgPath(16);
    assert.ok(algerPath?.startsWith("M"));
    assert.throws(() => getWilayaSvgPath(99), ValidationError);

    const svg = getMapSvg({ fill: '#fff" onload="alert(1)' });
    assert.ok(svg.includes(`viewBox="${ALGERIA_SVG_VIEWBOX}"`));
    assert.ok(svg.includes('id="wilaya-16"'));
    assert.ok(svg.includes('id="wilaya-69"'));
    assert.ok(!svg.includes('onload="alert(1)"'));
    assert.ok(svg.includes("&quot;"));
  });

  it("lazily loads the 69-wilaya GeoJSON FeatureCollection", async () => {
    const geo = await loadAlgeriaGeoJson();
    assert.equal(geo.type, "FeatureCollection");
    assert.equal(geo.features.length, 69);

    const alger = await getWilayaGeoJsonFeature(16);
    assert.equal(alger?.properties.code, "16");
    assert.equal(alger?.properties.name_fr, "Alger");
  });
});
