import { cellArea, gridRingUnsafe, gridDisk, latLngToCell } from "h3-js";
import { inBoundary } from "./geo";
import type { AppData, Lookup } from "./types";

const MAX_K = 10;

// Find the hex that contains the point (P0-1). If that hex has no street, use
// the nearest indexed hex by grid distance, ties broken by H3 id, which matches
// nearest_indexed() in pipeline/05_check.R.
export function lookupPoint(data: AppData, lat: number, lng: number, label?: string): Lookup {
  if (!inBoundary(lat, lng, data.boundary)) return { kind: "outside", lat, lng, label };

  const res = data.meta.h3.resolution;
  const cell = latLngToCell(lat, lng, res);
  const own = data.hexes.get(cell);
  if (own) return { kind: "result", lat, lng, cell, hex: own, usedNearest: false, label };

  for (let k = 1; k <= MAX_K; k++) {
    let ring: string[];
    try {
      ring = gridRingUnsafe(cell, k);
    } catch {
      // Pentagon distortion: fall back to the disk minus the inner disk.
      const inner = new Set(gridDisk(cell, k - 1));
      ring = gridDisk(cell, k).filter((c) => !inner.has(c));
    }
    const hits = ring.filter((c) => data.hexes.has(c)).sort();
    if (hits.length) {
      return { kind: "result", lat, lng, cell: hits[0], hex: data.hexes.get(hits[0])!, usedNearest: true, label };
    }
  }
  return { kind: "no-street-nearby", lat, lng, label };
}

// Radius of the circle the map draws around the pin for the area: the same
// area as the hex plus its k-ring neighbors. The headline is one number (the
// mean over the group), so the map draws one shape filled with its tier. The
// full disk sets the size, so the circle is the same everywhere, even on the
// waterfront where some neighbors aren't indexed.
export function areaRadiusM(data: AppData, cell: string): number {
  const m2 = gridDisk(cell, data.meta.h3.k_ring).reduce((sum, c) => sum + cellArea(c, "m2"), 0);
  return Math.sqrt(m2 / Math.PI);
}
