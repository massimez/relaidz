import wilayaPathsData from "./data/maps/wilaya-paths.json" with {
  type: "json",
};
import { assertWilayaCode, WILAYAS } from "./wilayas.ts";

export const ALGERIA_SVG_VIEWBOX = "0 0 10000 9999";

export const WILAYA_SVG_PATHS: Readonly<Record<string, string>> =
  wilayaPathsData;

export interface MapSvgOptions {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export interface GeoJsonFeature {
  geometry: {
    coordinates: unknown;
    type: string;
  };
  properties: {
    code: string;
    communes_count?: number;
    dairas_count?: number;
    era?: number;
    is_new_wilaya?: boolean;
    name_ar: string;
    name_en: string;
    name_fr: string;
    phone_code?: string;
  };
  type: "Feature";
}

export interface AlgeriaGeoJson {
  features: GeoJsonFeature[];
  type: "FeatureCollection";
}

const XML_ESCAPE_RE = /[&<>"']/gu;
const XML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeXml(value: string): string {
  return value.replace(XML_ESCAPE_RE, (ch) => XML_ESCAPE_MAP[ch] ?? ch);
}

let geoJsonPromise: Promise<AlgeriaGeoJson> | undefined;

/**
 * Returns the SVG path `d` attribute for any Algerian wilaya (1..69).
 */
export function getWilayaSvgPath(wilayaCode: number): string | undefined {
  assertWilayaCode(wilayaCode, "wilayaCode");
  return WILAYA_SVG_PATHS[String(wilayaCode)];
}

/**
 * Generates a standalone, semantic 69-wilaya SVG map of Algeria (viewBox="0 0 10000 9999").
 * All attribute values are XML-escaped to prevent SVG injection.
 */
export function getMapSvg(options: MapSvgOptions = {}): string {
  const fill = escapeXml(options.fill ?? "#e2e8f0");
  const stroke = escapeXml(options.stroke ?? "#ffffff");
  const strokeWidth = Number.isFinite(options.strokeWidth)
    ? String(options.strokeWidth)
    : "12";

  const paths = WILAYAS.map((w) => {
    const d = WILAYA_SVG_PATHS[String(w.code)];
    if (!d) {
      return "";
    }
    const name = escapeXml(w.name);
    const arName = escapeXml(w.arName);
    return `<path id="wilaya-${w.code}" data-code="${w.code}" data-name="${name}" data-name-ar="${arName}" d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"><title>${name} - ${arName}</title></path>`;
  })
    .filter(Boolean)
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ALGERIA_SVG_VIEWBOX}">${paths}</svg>`;
}

/**
 * Lazily loads the 69-wilaya GeoJSON FeatureCollection (~503 KB minified)
 * for Leaflet, Mapbox, D3, etc. Deduplicates concurrent calls.
 */
export function loadAlgeriaGeoJson(): Promise<AlgeriaGeoJson> {
  if (!geoJsonPromise) {
    geoJsonPromise = (
      import("./data/maps/algeria-69.geojson.json", {
        with: { type: "json" },
      }) as Promise<{ default: AlgeriaGeoJson }>
    )
      .then((mod) => mod.default)
      .catch((err) => {
        geoJsonPromise = undefined;
        throw err;
      });
  }
  return geoJsonPromise;
}

/**
 * Lazily retrieves a single wilaya's GeoJSON Feature by code (1..69).
 */
export async function getWilayaGeoJsonFeature(
  wilayaCode: number
): Promise<GeoJsonFeature | undefined> {
  assertWilayaCode(wilayaCode, "wilayaCode");
  const geo = await loadAlgeriaGeoJson();
  return geo.features.find((f) => Number(f.properties.code) === wilayaCode);
}
