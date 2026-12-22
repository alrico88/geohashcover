/* eslint-disable no-loss-of-precision */
import { describe, test, expect } from "vite-plus/test";
import type { GeoJSON } from "geojson";
import ngeohash from "ngeohash";

import { toGeohashes } from "../src/index.ts";
import { resolveOptions, shapeToGeohashes } from "../src/core.ts";
import { createGrid } from "../src/grid.ts";
import { lineCells } from "../src/scanline.ts";
import * as geojsonExamples from "./geojsonExamples.ts";
import { berlinPolygon, sorted } from "./helpers.ts";

function expectNoDuplicates(geohashes: string[]): void {
  expect(geohashes).toEqual([...new Set(geohashes)]);
}

function bboxToCoordinates(bbox: number[]) {
  return [
    [
      [bbox[1], bbox[2]],
      [bbox[3], bbox[2]],
      [bbox[3], bbox[0]],
      [bbox[1], bbox[0]],
      [bbox[1], bbox[2]],
    ],
  ];
}

describe("Berlin tests", () => {
  test("intersect", () => {
    const geohashes = toGeohashes(berlinPolygon);
    expectNoDuplicates(geohashes);
    expect(geohashes).toHaveLength(2137);
  });

  test("intersect is insideOnly plus border", () => {
    const inside = toGeohashes(berlinPolygon, { hashMode: "insideOnly" });
    const border = toGeohashes(berlinPolygon, { hashMode: "border" });
    expect(inside.filter((gh) => border.includes(gh))).toEqual([]);
    expect(sorted([...inside, ...border])).toEqual(sorted(toGeohashes(berlinPolygon)));
  });

  test("envelope", () => {
    const geohashes = toGeohashes(berlinPolygon, {
      hashMode: "envelope",
    });
    expectNoDuplicates(geohashes);
    expect(geohashes).toHaveLength(3969);
  });

  test("insideOnly", () => {
    const expectedGeohashes = [
      "u337n",
      "u337p",
      "u33e0",
      "u33e1",
      "u33e4",
      "u336u",
      "u336v",
      "u336y",
      "u336z",
      "u33db",
      "u33dc",
      "u33df",
      "u33dg",
      "u33du",
      "u336s",
      "u336t",
      "u336w",
      "u336x",
      "u33d8",
      "u33d9",
      "u33dd",
      "u33de",
      "u33ds",
      "u3367",
      "u336k",
      "u336m",
      "u336q",
      "u336r",
      "u33d2",
      "u33d3",
      "u33d6",
      "u33d7",
      "u33dk",
      "u33dn",
    ];
    const geohashes = toGeohashes(berlinPolygon, {
      hashMode: "insideOnly",
      precision: 5,
    });
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("border", () => {
    const geohashes = toGeohashes(berlinPolygon, {
      hashMode: "border",
    });
    expectNoDuplicates(geohashes);
    expect(geohashes).toHaveLength(388);
  });
});

describe("Manual tests", () => {
  test("Test exact geohash", () => {
    const testGeohash = "u336x";
    const bbox = ngeohash.decode_bbox(testGeohash);
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: bboxToCoordinates(bbox) },
      { precision: testGeohash.length },
    );
    expect(geohashes).toHaveLength(1);
    expect(geohashes[0]).toBe(testGeohash);
  });

  test("Test polygon", () => {
    const polygon = [
      [
        [13.331187, 52.49439],
        [13.371699, 52.509027],
        [13.4245712, 52.50401228],
        [13.41221166, 52.457175],
        [13.3414871, 52.4504801],
        [13.331187, 52.49439],
      ],
    ];
    const expectedGeohashes = ["u336x", "u33d8", "u33d9", "u336r", "u33d2", "u33d3"];
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: polygon },
      {
        precision: expectedGeohashes[0].length,
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test multi polygon", () => {
    const polygon = [
      [13.331187, 52.49439],
      [13.371699, 52.509027],
      [13.4245712, 52.50401228],
      [13.41221166, 52.457175],
      [13.3414871, 52.4504801],
      [13.331187, 52.49439],
    ] as [number, number][];

    const polygon2 = polygon.map(([lon, lat]) => [lon + 0.26, lat] as [number, number]);

    const multiPolygon = [[polygon], [polygon2]];
    const expectedGeohashes = [
      "u336x",
      "u33d8",
      "u33d9",
      "u336r",
      "u33d2",
      "u33d3",
      "u33dt",
      "u33dw",
      "u33dx",
      "u33dm",
      "u33dq",
      "u33dr",
    ];
    const geohashes = toGeohashes(
      { type: "MultiPolygon", coordinates: multiPolygon },
      {
        precision: expectedGeohashes[0].length,
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test polygon with a hole", () => {
    const polygon = [
      [
        [13.328475952148438, 52.54713081557263],
        [13.330535888671875, 52.4350833510599],
        [13.423233032226562, 52.44178076592579],
        [13.410873413085938, 52.55172368081563],
        [13.328475952148438, 52.54713081557263],
      ],
      [
        [13.336029052734373, 52.5433726592131],
        [13.338775634765625, 52.441362207320445],
        [13.41499328613281, 52.44596613327885],
        [13.40606689453125, 52.54838346285351],
        [13.336029052734373, 52.5433726592131],
      ],
    ];

    const expectedGeohashes = [
      "u336z",
      "u33db",
      "u33dc",
      "u336x",
      "u33d9",
      "u336r",
      "u33d2",
      "u33d3",
    ];
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: polygon },
      {
        precision: expectedGeohashes[0].length,
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test polygon with hashMode 'border'", () => {
    const polygon = [
      [
        [13.328475952148438, 52.54713081557263],
        [13.330535888671875, 52.4350833510599],
        [13.423233032226562, 52.44178076592579],
        [13.410873413085938, 52.55172368081563],
        [13.328475952148438, 52.54713081557263],
      ],
    ];

    const expectedGeohashes = [
      "u336z",
      "u33db",
      "u33dc",
      "u336x",
      "u33d9",
      "u336r",
      "u33d2",
      "u33d3",
    ];
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: polygon },
      {
        precision: expectedGeohashes[0].length,
        hashMode: "border",
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test polygon with hashMode 'insideOnly'", () => {
    const polygon = [
      [
        [13.328819274902344, 52.510579539510864],
        [13.327960968017578, 52.43351349719224],
        [13.422374725341797, 52.4388507721828],
        [13.41482162475586, 52.549427308276925],
        [13.327789306640625, 52.5481746907895],
        [13.328819274902344, 52.510579539510864],
      ],
    ];

    const expectedGeohashes = ["u33d8"];
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: polygon },
      {
        precision: expectedGeohashes[0].length,
        hashMode: "insideOnly",
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test polygon with hashMode 'envelope'", () => {
    const polygon = [
      [
        [13.33740234375, 52.453498792506736],
        [13.407440185546875, 52.45308034523523],
        [13.402633666992188, 52.53919655252312],
        [13.33740234375, 52.453498792506736],
      ],
    ];

    const expectedGeohashes = [
      "u336z",
      "u33db",
      "u33dc",
      "u336x",
      "u33d8",
      "u33d9",
      "u336r",
      "u33d2",
      "u33d3",
    ];
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: polygon },
      {
        precision: expectedGeohashes[0].length,
        hashMode: "envelope",
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test line with hashMode 'intersect'", () => {
    const line = [
      [13.286631, 52.501994],
      [13.383104, 52.443386],
      [13.481295, 52.459287],
    ];

    const expectedGeohashes = ["u336w", "u336x", "u336r", "u33d2", "u33d3", "u33d6"];
    const geohashes = toGeohashes(
      { type: "LineString", coordinates: line },
      {
        precision: expectedGeohashes[0].length,
        hashMode: "intersect",
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test line with hashMode 'border'", () => {
    const line = [
      [13.286631, 52.501994],
      [13.383104, 52.443386],
      [13.481295, 52.459287],
    ];

    const expectedGeohashes = ["u336w", "u336x", "u336r", "u33d2", "u33d3", "u33d6"];
    const geohashes = toGeohashes(
      { type: "LineString", coordinates: line },
      {
        precision: expectedGeohashes[0].length,
        hashMode: "border",
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test line with hashMode 'insideOnly'", () => {
    const line = [
      [13.286631, 52.501994],
      [13.383104, 52.443386],
      [13.481295, 52.459287],
    ];

    const expectedGeohashes = ["u336w", "u336x", "u336r", "u33d2", "u33d3", "u33d6"];
    const geohashes = toGeohashes(
      { type: "LineString", coordinates: line },
      {
        precision: expectedGeohashes[0].length,
        hashMode: "insideOnly",
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test line with hashMode 'envelope'", () => {
    const line = [
      [13.286631, 52.501994],
      [13.383104, 52.443386],
      [13.481295, 52.459287],
    ];

    const expectedGeohashes = [
      "u336w",
      "u336x",
      "u33d8",
      "u33d9",
      "u33dd",
      "u336q",
      "u336r",
      "u33d2",
      "u33d3",
      "u33d6",
    ];
    const geohashes = toGeohashes(
      { type: "LineString", coordinates: line },
      {
        precision: expectedGeohashes[0].length,
        hashMode: "envelope",
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test minIntersect 0.5", () => {
    const polygon = [
      [
        [13.331187, 52.49439],
        [13.371699, 52.509027],
        [13.4245712, 52.50401228],
        [13.41221166, 52.457175],
        [13.3414871, 52.4504801],
        [13.331187, 52.49439],
      ],
    ];
    const expectedGeohashes = ["u33d8"];
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: polygon },
      {
        precision: expectedGeohashes[0].length,
        minIntersect: 0.5,
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Test minIntersect 0.25", () => {
    const polygon = [
      [
        [13.331187, 52.49439],
        [13.371699, 52.509027],
        [13.4245712, 52.50401228],
        [13.41221166, 52.457175],
        [13.3414871, 52.4504801],
        [13.331187, 52.49439],
      ],
    ];
    const expectedGeohashes = ["u336x", "u33d8", "u33d9", "u33d2"];
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: polygon },
      {
        precision: expectedGeohashes[0].length,
        minIntersect: 0.25,
      },
    );
    expect(sorted(geohashes)).toEqual(sorted(expectedGeohashes));
  });

  test("Overlapping polygons -> deduplicates automatically", () => {
    const geohashes = toGeohashes(geojsonExamples.overlappingPolygons());
    expectNoDuplicates(geohashes);
  });

  test("Test point", () => {
    const testGeohash = "u336xps";
    const geohashes = toGeohashes(geojsonExamples.Point(), {
      precision: testGeohash.length,
    });
    expect(geohashes).toHaveLength(1);
    expect(geohashes[0]).toBe(testGeohash);
  });

  test("Test multi point", () => {
    const testGeohashes = ["u336xps", "u336xnw"];
    const geohashes = toGeohashes(geojsonExamples.MultiPoint(), {
      precision: testGeohashes[0].length,
    });
    expect(geohashes).toHaveLength(2);
    expect(geohashes[0]).toBe(testGeohashes[0]);
    expect(geohashes[1]).toBe(testGeohashes[1]);
  });

  test("Test very small line", () => {
    const testGeohashes = ["ez3cys"];
    const geohashes = toGeohashes({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [-8.49468397061034, 41.1146472476304],
          [-8.49468566805409, 41.1146850333377],
        ],
      },
      properties: null,
    });
    expect(geohashes).toHaveLength(1);
    expect(geohashes[0]).toBe(testGeohashes[0]);
  });

  test("shapeToGeohashes point directly", () => {
    const geohashes = shapeToGeohashes([13.32165, 52.5125], resolveOptions({ precision: 7 }));
    expect(geohashes).toHaveLength(1);
    expect(geohashes[0]).toBe("u336xps");
  });

  test("empty geometries and null-geometry Feature return []", () => {
    expect(toGeohashes({ type: "LineString", coordinates: [] })).toEqual([]);
    expect(toGeohashes({ type: "Polygon", coordinates: [] })).toEqual([]);
    expect(toGeohashes({ type: "Polygon", coordinates: [[]] })).toEqual([]);
    expect(toGeohashes({ type: "Polygon", coordinates: [[]] }, { hashMode: "envelope" })).toEqual(
      [],
    );
    expect(toGeohashes({ type: "Point", coordinates: [] })).toEqual([]);
    expect(toGeohashes({ type: "MultiLineString", coordinates: [] })).toEqual([]);
    expect(toGeohashes({ type: "MultiLineString", coordinates: [[]] })).toEqual([]);
    expect(toGeohashes({ type: "MultiPolygon", coordinates: [] })).toEqual([]);
    expect(
      toGeohashes({ type: "Feature", geometry: null, properties: {} } as unknown as GeoJSON),
    ).toEqual([]);
  });

  test("unclosed polygon ring matches closed polygon ring", () => {
    const closed = [
      [
        [13.331187, 52.49439],
        [13.371699, 52.509027],
        [13.4245712, 52.50401228],
        [13.41221166, 52.457175],
        [13.3414871, 52.4504801],
        [13.331187, 52.49439],
      ],
    ];
    const unclosed = [closed[0].slice(0, -1)];
    expect(
      sorted(toGeohashes({ type: "Polygon", coordinates: unclosed }, { precision: 5 })),
    ).toEqual(sorted(toGeohashes({ type: "Polygon", coordinates: closed }, { precision: 5 })));
  });

  test("polygon with longitudes outside [-180, 180] wraps cleanly", () => {
    const shifted = {
      type: "Polygon" as const,
      coordinates: [
        [
          [185, 10],
          [186, 10],
          [186, 11],
          [185, 11],
          [185, 10],
        ],
      ],
    };
    const canonical = {
      type: "Polygon" as const,
      coordinates: [
        [
          [-175, 10],
          [-174, 10],
          [-174, 11],
          [-175, 11],
          [-175, 10],
        ],
      ],
    };
    expect(sorted(toGeohashes(shifted, { precision: 3 }))).toEqual(
      sorted(toGeohashes(canonical, { precision: 3 })),
    );
  });

  test("polygon rows outside latitude range are skipped", () => {
    const outOfRange = {
      type: "Polygon" as const,
      coordinates: [
        [
          [0, 89],
          [1, 89],
          [1, 95],
          [0, 95],
          [0, 89],
        ],
      ],
    };
    const clamped = {
      type: "Polygon" as const,
      coordinates: [
        [
          [0, 89],
          [1, 89],
          [1, 90],
          [0, 90],
          [0, 89],
        ],
      ],
    };
    expect(sorted(toGeohashes(outOfRange, { precision: 3 }))).toEqual(
      sorted(toGeohashes(clamped, { precision: 3 })),
    );
  });

  test("flat degenerate polygon with empty scanline rows returns []", () => {
    const flat = {
      type: "Polygon" as const,
      coordinates: [
        [
          [0, 0.5],
          [1, 0.5],
          [0, 0.5],
        ],
      ],
    };
    expect(toGeohashes(flat, { precision: 3 })).toEqual([]);
  });

  test("lineCells ignores empty lines", () => {
    const visited: string[] = [];
    lineCells([], createGrid(4), (col, row) => {
      visited.push(`${col}:${row}`);
    });
    expect(visited).toEqual([]);
  });

  test("vertical and horizontal lines with longitudes outside [-180, 180] wrap consistently in intersect and envelope modes", () => {
    const shiftedVertical = {
      type: "LineString" as const,
      coordinates: [
        [181, 0],
        [181, 1],
      ],
    };
    const canonicalVertical = {
      type: "LineString" as const,
      coordinates: [
        [-179, 0],
        [-179, 1],
      ],
    };
    expect(toGeohashes(shiftedVertical, { precision: 3 })).toEqual(["800"]);
    expect(toGeohashes(shiftedVertical, { precision: 3 })).toEqual(
      toGeohashes(canonicalVertical, { precision: 3 }),
    );
    expect(sorted(toGeohashes(shiftedVertical, { precision: 3, hashMode: "envelope" }))).toEqual(
      sorted(toGeohashes(canonicalVertical, { precision: 3, hashMode: "envelope" })),
    );

    const shiftedHorizontal = {
      type: "LineString" as const,
      coordinates: [
        [181, 0],
        [182, 0],
      ],
    };
    const canonicalHorizontal = {
      type: "LineString" as const,
      coordinates: [
        [-179, 0],
        [-178, 0],
      ],
    };
    expect(sorted(toGeohashes(shiftedHorizontal, { precision: 3 }))).toEqual(
      sorted(toGeohashes(canonicalHorizontal, { precision: 3 })),
    );
    expect(sorted(toGeohashes(shiftedHorizontal, { precision: 3, hashMode: "envelope" }))).toEqual(
      sorted(toGeohashes(canonicalHorizontal, { precision: 3, hashMode: "envelope" })),
    );

    const westBoundary = {
      type: "LineString" as const,
      coordinates: [
        [-180, 0],
        [-180, 1],
      ],
    };
    const wrappedWestBoundary = {
      type: "LineString" as const,
      coordinates: [
        [-540, 0],
        [-540, 1],
      ],
    };
    expect(toGeohashes(westBoundary, { precision: 3 })).toEqual(["800"]);
    expect(toGeohashes(wrappedWestBoundary, { precision: 3 })).toEqual(
      toGeohashes(westBoundary, { precision: 3 }),
    );
    expect(
      sorted(toGeohashes(wrappedWestBoundary, { precision: 3, hashMode: "envelope" })),
    ).toEqual(sorted(toGeohashes(westBoundary, { precision: 3, hashMode: "envelope" })));
  });

  test("point geometries wrap longitudes outside [-180, 180) consistently", () => {
    expect(toGeohashes({ type: "Point", coordinates: [181, 0] }, { precision: 3 })).toEqual(
      toGeohashes({ type: "Point", coordinates: [-179, 0] }, { precision: 3 }),
    );
    expect(toGeohashes({ type: "Point", coordinates: [-540, 0] }, { precision: 3 })).toEqual(
      toGeohashes({ type: "Point", coordinates: [-180, 0] }, { precision: 3 }),
    );
    expect(toGeohashes({ type: "Point", coordinates: [180, 0] }, { precision: 3 })).toEqual([
      ngeohash.encode(0, 180, 3),
    ]);
    expect(toGeohashes({ type: "Point", coordinates: [180, 0] }, { precision: 3 })).toEqual(
      toGeohashes({ type: "LineString", coordinates: [[180, 0]] }, { precision: 3 }),
    );
    expect(toGeohashes({ type: "Point", coordinates: [540, 0] }, { precision: 3 })).toEqual(
      toGeohashes({ type: "Point", coordinates: [180, 0] }, { precision: 3 }),
    );
  });

  test("exact geohash cell envelope returns only that cell", () => {
    const testGeohash = "u336x";
    const bbox = ngeohash.decode_bbox(testGeohash);
    const geohashes = toGeohashes(
      { type: "Polygon", coordinates: bboxToCoordinates(bbox) },
      { precision: testGeohash.length, hashMode: "envelope" },
    );
    expect(geohashes).toEqual([testGeohash]);
  });

  test("polygon and line wider than 360° deduplicate cleanly", () => {
    const widePoly = {
      type: "Polygon" as const,
      coordinates: [
        [
          [-200, 0],
          [200, 0],
          [200, 10],
          [-200, 10],
          [-200, 0],
        ],
      ],
    };
    const polyHashes = toGeohashes(widePoly, { precision: 1 });
    expectNoDuplicates(polyHashes);
    expect(polyHashes).toHaveLength(8);

    const wideLine = {
      type: "LineString" as const,
      coordinates: [
        [-200, 5],
        [200, 5],
      ],
    };
    const lineHashes = toGeohashes(wideLine, { precision: 1 });
    expectNoDuplicates(lineHashes);
    expect(lineHashes).toHaveLength(8);
  });

  test("polygon completely outside latitude bounds returns []", () => {
    const outOfBounds = {
      type: "Polygon" as const,
      coordinates: [
        [
          [0, 91],
          [1, 91],
          [1, 95],
          [0, 95],
          [0, 91],
        ],
      ],
    };
    expect(toGeohashes(outOfBounds, { precision: 12 })).toEqual([]);
  });

  test("overlapping holes do not invert coverage back to filled", () => {
    const cell = ngeohash.decode_bbox("s000");
    const [minLat, minLon, maxLat, maxLon] = cell;
    const poly = {
      type: "Polygon" as const,
      coordinates: [
        [
          [minLon - 1, minLat - 1],
          [maxLon + 1, minLat - 1],
          [maxLon + 1, maxLat + 1],
          [minLon - 1, maxLat + 1],
          [minLon - 1, minLat - 1],
        ],
        // Two identical overlapping holes covering cell s000
        [
          [minLon, minLat],
          [minLon, maxLat],
          [maxLon, maxLat],
          [maxLon, minLat],
          [minLon, minLat],
        ],
        [
          [minLon, minLat],
          [minLon, maxLat],
          [maxLon, maxLat],
          [maxLon, minLat],
          [minLon, minLat],
        ],
      ],
    };
    expect(toGeohashes(poly, { precision: 4 })).not.toContain("s000");
  });

  test("tiny polygon at precision 12 preserves signed area accuracy", () => {
    const lon = 13.32165;
    const lat = 52.5125;
    const eps = 1e-7;
    const tiny = {
      type: "Polygon" as const,
      coordinates: [
        [
          [lon, lat],
          [lon + eps, lat],
          [lon + eps, lat + eps],
          [lon, lat + eps],
          [lon, lat],
        ],
      ],
    };
    const hashes = toGeohashes(tiny, { precision: 12 });
    expect(hashes.length).toBeGreaterThan(0);
    expect(hashes).toContain(ngeohash.encode(lat + eps / 2, lon + eps / 2, 12));
  });

  test("polygon ignores rings with fewer than 3 vertices without allocating rows", () => {
    expect(
      toGeohashes(
        {
          type: "Polygon",
          coordinates: [
            [
              [0, 0],
              [1, 0],
            ],
          ],
        },
        { precision: 3 },
      ),
    ).toEqual([]);
    expect(
      toGeohashes(
        {
          type: "Polygon",
          coordinates: [
            [
              [0, -90],
              [0, 90],
            ],
          ],
        },
        { precision: 12 },
      ),
    ).toEqual([]);
  });

  test("extreme or non-finite coordinates terminate cleanly without infinite loops", () => {
    expect(
      toGeohashes(
        {
          type: "LineString",
          coordinates: [
            [-Infinity, 0],
            [0, 0],
          ],
        },
        { precision: 3 },
      ),
    ).toEqual([]);
    expect(
      toGeohashes(
        {
          type: "LineString",
          coordinates: [
            [1e18, 0],
            [1e18 + 1000, 0],
          ],
        },
        { precision: 1 },
      ),
    ).toHaveLength(8);
    expect(
      toGeohashes(
        {
          type: "LineString",
          coordinates: [
            [1e18, 0],
            [1e18 + 1000, 0],
          ],
        },
        { precision: 1, hashMode: "envelope" },
      ),
    ).toHaveLength(8);
    expect(
      toGeohashes(
        {
          type: "LineString",
          coordinates: [
            [-Infinity, 0],
            [0, 0],
          ],
        },
        { precision: 1, hashMode: "envelope" },
      ),
    ).toEqual([]);
    expect(toGeohashes({ type: "Point", coordinates: [Number.NaN, 0] }, { precision: 3 })).toEqual(
      [],
    );
    expect(
      toGeohashes(
        {
          type: "Polygon",
          coordinates: [
            [
              [0, 1],
              [1e18, 1],
              [1e18, 2],
              [0, 2],
              [0, 1],
            ],
          ],
        },
        { precision: 1, hashMode: "insideOnly" },
      ),
    ).toEqual([]);
    expect(
      toGeohashes(
        {
          type: "Polygon",
          coordinates: [
            [
              [1e18, 1],
              [1e18 + 256, 1],
              [1e18 + 256, 2],
              [1e18, 2],
              [1e18, 1],
            ],
          ],
        },
        { precision: 1 },
      ),
    ).toEqual([]);
  });

  test("points just past cell boundaries match ngeohash precision", () => {
    expect(
      toGeohashes({ type: "Point", coordinates: [0, 45.00000000000001] }, { precision: 1 }),
    ).toEqual([ngeohash.encode(45.00000000000001, 0, 1)]);
    expect(toGeohashes({ type: "Point", coordinates: [1e-16, 1e-16] }, { precision: 1 })).toEqual([
      ngeohash.encode(1e-16, 1e-16, 1),
    ]);
  });
});
