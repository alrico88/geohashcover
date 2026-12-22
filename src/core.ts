import ngeohash from "ngeohash";

import { isPoint, isLine } from "./geo.js";
import {
  cellHash,
  columnAt,
  createGrid,
  gridX,
  gridY,
  rowAt,
  wrapColumn,
  wrapLongitude,
} from "./grid.js";
import type { GeohashGrid } from "./grid.js";
import { lineCells, polygonCoverage, span } from "./scanline.js";
import type { CellVisitor, Position } from "./scanline.js";
import type { HashMode, Shape2geohashOptions } from "./types.js";

/** Normalized, validated options with all defaults applied. */
export interface ResolvedOptions {
  /** Geohash length (`1`–`12`). */
  precision: number;
  /** Cell selection mode. */
  hashMode: HashMode;
  /** Minimum covered cell fraction (`0`–`1`), used in `"intersect"` mode. */
  minIntersect: number;
}

const hashModes: readonly HashMode[] = ["intersect", "envelope", "insideOnly", "border"];

/**
 * Validates and resolves user options, applying library defaults.
 *
 * @param options - Partial user configuration
 * @returns Fully populated and validated options
 * @throws {RangeError} If `precision`, `hashMode`, or `minIntersect` is out of range
 */
export function resolveOptions(options: Shape2geohashOptions = {}): ResolvedOptions {
  const precision = options.precision ?? 6;
  const hashMode = options.hashMode ?? "intersect";
  const minIntersect = options.minIntersect ?? 0;

  if (!Number.isInteger(precision) || precision < 1 || precision > 12) {
    throw new RangeError(`precision must be an integer between 1 and 12, got ${precision}`);
  }
  if (!hashModes.includes(hashMode)) {
    throw new RangeError(`hashMode must be one of ${hashModes.join(", ")}, got ${hashMode}`);
  }
  if (!(minIntersect >= 0 && minIntersect <= 1)) {
    throw new RangeError(`minIntersect must be between 0 and 1, got ${minIntersect}`);
  }

  return { precision, hashMode, minIntersect };
}

/**
 * Emits geohashes for a single extracted coordinate structure (point, line, or polygon)
 * through `emit`. Calls `onWrap` when a polygon spans more than 360° and may repeat cells.
 */
export function collectShapeGeohashes(
  coordinates: unknown[],
  options: ResolvedOptions,
  grid: GeohashGrid,
  emit: (hash: string) => void,
  onWrap?: () => void,
): void {
  if (coordinates.length === 0) {
    return;
  }

  if (isPoint(coordinates)) {
    const [lon, lat] = coordinates as Position;
    if (Number.isFinite(lon) && Number.isFinite(lat)) {
      emit(ngeohash.encode(lat, wrapLongitude(lon), options.precision));
    }
    return;
  }

  const add: CellVisitor = (column, row) => {
    emit(cellHash(grid, column, row));
  };

  if (options.hashMode === "envelope") {
    envelopeCells(coordinates, grid, add);
  } else if (isLine(coordinates)) {
    lineCells(coordinates as Position[], grid, add);
  } else {
    polygonCoverage(
      coordinates as Position[][],
      grid,
      (column, row, coverage) => {
        if (keepCell(coverage, options)) {
          add(column, row);
        }
      },
      onWrap,
    );
  }
}

/**
 * Converts a single extracted coordinate structure (point, line, or polygon)
 * into a deduplicated array of geohash strings.
 *
 * @param coordinates - Coordinate array extracted from a GeoJSON geometry
 * @param options - Validated options from {@link resolveOptions}
 * @param grid - Precomputed geohash grid for `options.precision`
 * @returns Deduplicated array of geohash strings
 */
export function shapeToGeohashes(
  coordinates: unknown[],
  options: ResolvedOptions,
  grid: GeohashGrid = createGrid(options.precision),
): string[] {
  if (coordinates.length === 0) {
    return [];
  }

  if (options.hashMode !== "envelope" && isLine(coordinates)) {
    const hashes = new Set<string>();
    collectShapeGeohashes(coordinates, options, grid, (hash) => {
      hashes.add(hash);
    });
    return Array.from(hashes);
  }

  const result: string[] = [];
  let wrapped = false;
  collectShapeGeohashes(
    coordinates,
    options,
    grid,
    (hash) => {
      result.push(hash);
    },
    () => {
      wrapped = true;
    },
  );
  return wrapped ? Array.from(new Set(result)) : result;
}

function keepCell(coverage: number, { hashMode, minIntersect }: ResolvedOptions): boolean {
  switch (hashMode) {
    case "insideOnly":
      return coverage === 1;
    case "border":
      return coverage < 1;
    default:
      return coverage >= minIntersect;
  }
}

function envelopeCells(coordinates: unknown[], grid: GeohashGrid, add: CellVisitor): void {
  const positions = (isLine(coordinates) ? coordinates : coordinates[0]) as Position[] | undefined;
  if (!positions || positions.length === 0) {
    return;
  }

  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < positions.length; i++) {
    const lon = positions[i][0];
    const lat = positions[i][1];
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  if (
    !Number.isFinite(minLon) ||
    !Number.isFinite(maxLon) ||
    !Number.isFinite(minLat) ||
    !Number.isFinite(maxLat)
  ) {
    return;
  }

  const [colStart, rawColEnd] = span(gridX(grid, minLon), gridX(grid, maxLon), (x) =>
    columnAt(grid, x),
  );
  const colSpan = Math.min(grid.colCount, rawColEnd - colStart + 1);
  if (!(colSpan > 0)) {
    return;
  }
  const startCol = wrapColumn(grid, colStart);

  const [rawRowStart, rawRowEnd] = span(gridY(grid, minLat), gridY(grid, maxLat), (y) =>
    rowAt(grid, y),
  );
  const rowStart = Math.max(0, rawRowStart);
  const rowEnd = Math.min(grid.maxRow, rawRowEnd);

  for (let row = rowStart; row <= rowEnd; row++) {
    let col = startCol;
    for (let i = 0; i < colSpan; i++) {
      add(col, row);
      if (++col === grid.colCount) {
        col = 0;
      }
    }
  }
}
