import type { GeoJSON } from "geojson";

const COORDINATE_TYPES = new Set([
  "Polygon",
  "MultiPolygon",
  "LineString",
  "MultiLineString",
  "Point",
  "MultiPoint",
]);

/** Returns `true` when `coordinates` has MultiPolygon nesting (`Position[][][]`). */
export function isMulti(coordinates: unknown[]): boolean {
  return Array.isArray((coordinates[0] as unknown[][] | undefined)?.[0]?.[0]);
}

/** Returns `true` when `coordinates` represents a LineString (`Position[]`). */
export function isLine(coordinates: unknown[]): boolean {
  const first = coordinates[0];
  return Array.isArray(first) && first.length > 0 && !Array.isArray(first[0]);
}

/** Returns `true` when `coordinates` represents a Point (`Position`). */
export function isPoint(coordinates: unknown[]): boolean {
  return coordinates.length > 0 && !Array.isArray(coordinates[0]);
}

/**
 * Recursively extracts individual shape coordinate arrays (points, lines, and polygons)
 * from any valid GeoJSON object.
 *
 * @param geoJSON - Any GeoJSON object
 * @returns Flat list of primitive shape coordinate arrays
 * @throws {Error} If the GeoJSON object is missing required properties or has invalid structure
 */
export function extractCoordinatesFromGeoJSON(geoJSON: GeoJSON): unknown[][] {
  const result: unknown[][] = [];

  if (!geoJSON || typeof geoJSON !== "object" || !geoJSON.type) {
    throw new Error("GeoJSON Error: GeoJSON object is missing type property");
  }

  if (COORDINATE_TYPES.has(geoJSON.type) && !("coordinates" in geoJSON)) {
    throw new Error(`GeoJSON Error: ${geoJSON.type} is missing "coordinates" property`);
  }

  switch (geoJSON.type) {
    case "FeatureCollection":
      if (!Array.isArray(geoJSON.features)) {
        throw new Error("GeoJSON Error: FeatureCollection is missing features array");
      }
      for (const f of geoJSON.features) {
        result.push(...extractCoordinatesFromGeoJSON(f));
      }
      break;
    case "GeometryCollection":
      if (!Array.isArray(geoJSON.geometries)) {
        throw new Error("GeoJSON Error: GeometryCollection is missing geometries array");
      }
      for (const g of geoJSON.geometries) {
        result.push(...extractCoordinatesFromGeoJSON(g));
      }
      break;
    case "Feature":
      if (!("geometry" in geoJSON) || geoJSON.geometry === undefined) {
        throw new Error("GeoJSON Error: Feature is missing geometry property");
      }
      if (geoJSON.geometry === null) {
        break;
      }
      result.push(...extractCoordinatesFromGeoJSON(geoJSON.geometry));
      break;
    case "Polygon":
      result.push(geoJSON.coordinates as unknown[]);
      break;
    case "MultiPolygon":
      if (geoJSON.coordinates.length > 0 && !isMulti(geoJSON.coordinates as unknown[][])) {
        throw new Error("GeoJSON Error: MultiPolygon is actually not a MultiPolygon");
      }
      result.push(...(geoJSON.coordinates as unknown[][]));
      break;
    case "LineString":
      result.push(geoJSON.coordinates as unknown[]);
      break;
    case "MultiLineString":
      result.push(...(geoJSON.coordinates as unknown[][]));
      break;
    case "Point":
      result.push(geoJSON.coordinates as unknown[]);
      break;
    case "MultiPoint":
      result.push(...(geoJSON.coordinates as unknown[][]));
      break;
  }

  return result;
}
