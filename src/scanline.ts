import { columnAt, gridX, gridY, rowAt, wrapColumn } from "./grid.js";
import type { GeohashGrid } from "./grid.js";

export type Position = [number, number];

/** Called once per cell; `coverage` is the fraction (0-1] of the cell inside the polygon. */
type CoverageVisitor = (column: number, row: number, coverage: number) => void;
export type CellVisitor = (column: number, row: number) => void;

/** Sparse per-row accumulation buffer: column -> signed area delta. */
type RowDeltas = Map<number, number>;

function addDelta(rows: (RowDeltas | undefined)[], r: number, column: number, delta: number): void {
  let row = rows[r];
  if (row === undefined) {
    row = new Map();
    rows[r] = row;
  }
  row.set(column, (row.get(column) ?? 0) + delta);
}

/**
 * Signed-area accumulation for one polygon edge (the font-rs rasterizer).
 * For every row in `[0, rowCount)` the edge crosses, it records how much the
 * edge changes the covered area of each cell it passes through. A left-to-right
 * running sum of these deltas then gives the exact coverage of every cell in the row.
 */
function accumulateEdge(
  rows: (RowDeltas | undefined)[],
  rowCount: number,
  sign: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): void {
  if (ay === by) {
    return;
  }

  let dir = sign;
  let x0 = ax;
  let y0 = ay;
  let x1 = bx;
  let y1 = by;
  if (y0 > y1) {
    dir = -sign;
    x0 = bx;
    y0 = by;
    x1 = ax;
    y1 = ay;
  }

  if (y1 <= 0 || y0 >= rowCount) {
    return;
  }

  const dxdy = (x1 - x0) / (y1 - y0);
  const rStart = Math.max(0, Math.floor(y0));
  const rEnd = Math.min(rowCount, Math.ceil(y1));

  for (let r = rStart; r < rEnd; r++) {
    const yLo = Math.max(r, y0);
    const yHi = Math.min(r + 1, y1);
    const dy = yHi - yLo;
    const x = x0 + dxdy * (yLo - y0);
    const xNext = x0 + dxdy * (yHi - y0);
    const d = dy * dir;

    const xa = Math.min(x, xNext);
    const xb = Math.max(x, xNext);
    const ia = Math.floor(xa);
    const ib = Math.ceil(xb);

    if (ib <= ia + 1) {
      // Edge stays within one cell in this row.
      const xmf = 0.5 * (x + xNext) - ia;
      addDelta(rows, r, ia, d - d * xmf);
      addDelta(rows, r, ia + 1, d * xmf);
    } else {
      const s = 1 / (xb - xa);
      const xaf = xa - ia;
      const a0 = 0.5 * s * (1 - xaf) * (1 - xaf);
      const xbf = xb - ib + 1;
      const am = 0.5 * s * xbf * xbf;
      addDelta(rows, r, ia, d * a0);
      if (ib === ia + 2) {
        addDelta(rows, r, ia + 1, d * (1 - a0 - am));
      } else {
        const a1 = s * (1.5 - xaf);
        addDelta(rows, r, ia + 1, d * (a1 - a0));
        for (let c = ia + 2; c < ib - 1; c++) {
          addDelta(rows, r, c, d * s);
        }
        const a2 = a1 + (ib - ia - 3) * s;
        addDelta(rows, r, ib - 1, d * (1 - a2 - am));
      }
      addDelta(rows, r, ib, d * am);
    }
  }
}

/**
 * Signed area of a ring shifted by `(originX, originY)` to avoid catastrophic
 * cancellation at high precisions or large coordinate offsets.
 */
function signedArea(ring: Position[], originX: number, originY: number): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xj = ring[j][0] - originX;
    const yj = ring[j][1] - originY;
    const xi = ring[i][0] - originX;
    const yi = ring[i][1] - originY;
    sum += (xj - xi) * (yj + yi);
  }
  return sum / 2;
}

const EPSILON = 1e-9;

/**
 * Visits every cell with non-zero coverage by the polygon (`rings[0]` is the
 * exterior, the rest are holes). Cost is proportional to the cells crossed by
 * edges plus the cells visited, independent of how they are classified.
 */
export function polygonCoverage(
  rings: Position[][],
  grid: GeohashGrid,
  visit: CoverageVisitor,
  onWrap?: () => void,
): void {
  // Filter degenerate rings before computing bbox/allocating rows so a 2-point
  // or zero-area ring spanning [-90, 90] cannot trigger a huge allocation.
  const activeRings: { ring: Position[]; sign: number }[] = [];
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (let index = 0; index < rings.length; index++) {
    const ring = rings[index];
    if (ring.length < 3) {
      continue;
    }

    let ringMinLon = Infinity;
    let ringMaxLon = -Infinity;
    let ringMinLat = Infinity;
    let ringMaxLat = -Infinity;
    let finite = true;
    for (let i = 0; i < ring.length; i++) {
      const lon = ring[i][0];
      const lat = ring[i][1];
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
        finite = false;
        break;
      }
      if (lon < ringMinLon) ringMinLon = lon;
      if (lon > ringMaxLon) ringMaxLon = lon;
      if (lat < ringMinLat) ringMinLat = lat;
      if (lat > ringMaxLat) ringMaxLat = lat;
    }
    if (!finite) {
      continue;
    }

    const area = signedArea(ring, ringMinLon, ringMinLat);
    if (area === 0) {
      continue;
    }

    // Exterior winds to produce positive running sums (+1); holes wind opposite (-1) to subtract.
    const wanted = index === 0 ? -1 : 1;
    const sign = Math.sign(area) === wanted ? 1 : -1;
    activeRings.push({ ring, sign });

    if (ringMinLon < minLon) minLon = ringMinLon;
    if (ringMaxLon > maxLon) maxLon = ringMaxLon;
    if (ringMinLat < minLat) minLat = ringMinLat;
    if (ringMaxLat > maxLat) maxLat = ringMaxLat;
  }

  if (activeRings.length === 0) {
    return;
  }

  // Work relative to the clamped bbox so the area math stays precise at high precisions
  // and out-of-range latitude rows are never allocated.
  const minX = gridX(grid, minLon);
  const maxX = gridX(grid, maxLon);
  const minY = gridY(grid, minLat);
  const maxY = gridY(grid, maxLat);

  const column0 = Math.floor(minX);
  const colEnd = Math.ceil(maxX);
  if (!Number.isSafeInteger(column0) || !Number.isSafeInteger(colEnd)) {
    return;
  }
  const columns = colEnd - column0;
  const row0 = Math.max(0, Math.floor(minY));
  const rowEnd = Math.min(grid.maxRow + 1, Math.ceil(maxY));
  const rowCount = rowEnd - row0;

  if (columns <= 0 || rowCount <= 0) {
    return;
  }

  if (columns > grid.colCount) {
    onWrap?.();
  }

  const rows: (RowDeltas | undefined)[] = Array.from({ length: rowCount });

  for (let index = 0; index < activeRings.length; index++) {
    const { ring, sign } = activeRings[index];

    let prevX = gridX(grid, ring[ring.length - 1][0]) - column0;
    let prevY = gridY(grid, ring[ring.length - 1][1]) - row0;

    for (let i = 0; i < ring.length; i++) {
      const currX = gridX(grid, ring[i][0]) - column0;
      const currY = gridY(grid, ring[i][1]) - row0;

      accumulateEdge(rows, rowCount, sign, prevX, prevY, currX, currY);

      prevX = currX;
      prevY = currY;
    }
  }

  for (let r = 0; r < rowCount; r++) {
    const row = rows[r];
    if (row === undefined || row.size === 0) {
      continue;
    }
    const rawRow = row0 + r;
    const keys = Array.from(row.keys()).sort((a, b) => a - b);
    let acc = 0;
    for (let k = 0; k < keys.length; k++) {
      acc += row.get(keys[k])!;
      const coverage = acc <= 0 ? 0 : acc >= 1 ? 1 : acc;
      if (coverage <= EPSILON) {
        continue;
      }
      // Between two recorded deltas the running sum, and so the coverage, is constant.
      const end = Math.min(columns, k + 1 < keys.length ? keys[k + 1] : keys[k] + 1);
      const runLen = Math.min(end - keys[k], grid.colCount);
      if (runLen <= 0) {
        continue;
      }
      const normalized = coverage >= 1 - EPSILON ? 1 : coverage;
      let col = wrapColumn(grid, column0 + keys[k]);
      for (let i = 0; i < runLen; i++) {
        visit(col, rawRow, normalized);
        if (++col === grid.colCount) {
          col = 0;
        }
      }
    }
  }
}

/** Cells for a span [lo, hi] along one axis; a degenerate span falls back to the point rule. */
export function span(lo: number, hi: number, cellOf: (v: number) => number): [number, number] {
  if (lo === hi) {
    const cell = cellOf(lo);
    return [cell, cell];
  }
  return [Math.floor(lo), Math.ceil(hi) - 1];
}

/** Visits every cell whose interior the line passes through (cells may repeat at vertices). */
export function lineCells(line: Position[], grid: GeohashGrid, visit: CellVisitor): void {
  if (line.length === 0) {
    return;
  }
  // A single-position line is treated as a zero-length segment.
  const segments = Math.max(1, line.length - 1);
  for (let i = 0; i < segments; i++) {
    const end = line[Math.min(i + 1, line.length - 1)];
    const ax = gridX(grid, line[i][0]);
    const ay = gridY(grid, line[i][1]);
    const bx = gridX(grid, end[0]);
    const by = gridY(grid, end[1]);
    if (
      !Number.isFinite(ax) ||
      !Number.isFinite(ay) ||
      !Number.isFinite(bx) ||
      !Number.isFinite(by)
    ) {
      continue;
    }

    const [rowLo, rowHi] = span(Math.min(ay, by), Math.max(ay, by), (y) => rowAt(grid, y));
    const rStart = Math.max(0, rowLo);
    const rEnd = Math.min(grid.maxRow, rowHi);

    for (let r = rStart; r <= rEnd; r++) {
      let xa = ax;
      let xb = bx;
      if (ay !== by) {
        const ta = Math.min(1, Math.max(0, (r - ay) / (by - ay)));
        const tb = Math.min(1, Math.max(0, (r + 1 - ay) / (by - ay)));
        xa = ax + (bx - ax) * ta;
        xb = ax + (bx - ax) * tb;
      }
      const [colLo, rawColHi] = span(Math.min(xa, xb), Math.max(xa, xb), (x) => columnAt(grid, x));
      const colSpan = Math.min(grid.colCount, rawColHi - colLo + 1);
      if (!(colSpan > 0)) {
        continue;
      }
      let col = wrapColumn(grid, colLo);
      for (let k = 0; k < colSpan; k++) {
        visit(col, r);
        if (++col === grid.colCount) {
          col = 0;
        }
      }
    }
  }
}
