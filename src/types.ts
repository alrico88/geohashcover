/**
 * Strategy used to select which geohash cells are included for a geometry.
 *
 * - `"intersect"` — Cells that share any area with a polygon, or cells crossed by a line.
 * - `"envelope"` — Every cell inside the geometry's rectangular bounding box.
 * - `"insideOnly"` — Only cells completely covered by a polygon (cells containing a hole are excluded). Same as `"intersect"` for lines and points.
 * - `"border"` — Only cells partially covered by a polygon's exterior or hole outline. Same as `"intersect"` for lines and points.
 */
export type HashMode = "intersect" | "envelope" | "insideOnly" | "border";

/**
 * Configuration options for {@link toGeohashes}.
 */
export interface Shape2geohashOptions {
  /**
   * Length of the returned geohashes, an integer between `1` and `12`.
   * Higher values produce smaller, more precise cells.
   *
   * @defaultValue `6`
   */
  precision?: number;

  /**
   * Strategy determining which geohash cells are returned for each geometry.
   *
   * @defaultValue `"intersect"`
   */
  hashMode?: HashMode;

  /**
   * Minimum fraction (`0`–`1`) of each cell's area that must be covered by a
   * polygon to be included. Only applies when {@link hashMode} is `"intersect"`.
   *
   * @defaultValue `0`
   */
  minIntersect?: number;
}
