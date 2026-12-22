import ngeohash from "ngeohash";

/**
 * The geohash cells of one precision form a regular lon/lat grid. Columns are
 * counted from -180° and rows from -90°, so a cell is just a (column, row) pair.
 */
export interface GeohashGrid {
  /** Geohash character length (`1`–`12`). */
  precision: number;
  /** Number of columns across the 360° longitude span. */
  colCount: number;
  /** Width of one cell in degrees of longitude. */
  cellWidth: number;
  /** Height of one cell in degrees of latitude. */
  cellHeight: number;
  /** Highest valid column index (`colCount - 1`). */
  maxColumn: number;
  /** Highest valid row index (`rowCount - 1`). */
  maxRow: number;
}

/**
 * Builds the regular lon/lat grid descriptor for a given geohash precision (`1`–`12`).
 *
 * @param precision - Geohash character length (`1`–`12`)
 * @returns Grid dimensions and cell extents
 */
export function createGrid(precision: number): GeohashGrid {
  const [minLat, minLon, maxLat, maxLon] = ngeohash.decode_bbox(ngeohash.encode(0, 0, precision));
  const cellWidth = maxLon - minLon;
  const cellHeight = maxLat - minLat;
  const colCount = Math.round(360 / cellWidth);
  return {
    precision,
    colCount,
    cellWidth,
    cellHeight,
    maxColumn: colCount - 1,
    maxRow: Math.round(180 / cellHeight) - 1,
  };
}

/** Converts a longitude in degrees into fractional column units from -180°. */
export function gridX(grid: GeohashGrid, lon: number): number {
  return (lon + 180) / grid.cellWidth;
}

/** Converts a latitude in degrees into fractional row units from -90°. */
export function gridY(grid: GeohashGrid, lat: number): number {
  return (lat + 90) / grid.cellHeight;
}

/**
 * Wraps a longitude into `[-180, 180]`, preserving `+180°` (and its positive 360°
 * multiples) on the eastern edge while wrapping `-180°` (and its negative 360°
 * multiples) to `-180°`, matching {@link columnAt} and `ngeohash.encode`.
 */
export function wrapLongitude(lon: number): number {
  if (lon >= -180 && lon <= 180) {
    return lon;
  }
  if (lon > 0 && (lon - 180) % 360 === 0) {
    return 180;
  }
  return ((((lon + 180) % 360) + 360) % 360) - 180;
}

/** Unwrapped column holding `x`, matching ngeohash: a point on a boundary belongs to the western cell (with -180° and its negative 360° wraps in column 0). */
export function columnAt(grid: GeohashGrid, x: number): number {
  return x <= 0 && x % grid.colCount === 0 ? x : Math.ceil(x) - 1;
}

/** Wraps an unwrapped column index into `[0, grid.maxColumn]`. */
export function wrapColumn(grid: GeohashGrid, column: number): number {
  const colCount = grid.colCount;
  return ((column % colCount) + colCount) % colCount;
}

/** Row holding `y`, matching ngeohash: a point on a boundary belongs to the southern cell. */
export function rowAt(grid: GeohashGrid, y: number): number {
  return Math.min(grid.maxRow, Math.max(0, Math.ceil(y) - 1));
}

/** Encodes a `(column, row)` cell to its geohash string via `ngeohash.encode`. */
export function cellHash(grid: GeohashGrid, column: number, row: number): string {
  return ngeohash.encode(
    -90 + (row + 0.5) * grid.cellHeight,
    -180 + (column + 0.5) * grid.cellWidth,
    grid.precision,
  );
}
