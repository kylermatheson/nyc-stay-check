// Phase 0 gate, app side: the browser lookup (h3-js latLngToCell, boundary test,
// nearest-street fallback) must return the same hex and numbers as the R hand
// check in pipeline/05_check.R, which recounts calls from the raw CSV.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { areaRadiusM, lookupPoint } from "./lookup";
import { caveat } from "./format";
import type { AppData, Hex, Meta } from "./types";
import { CITIES } from "./cities";

const NYC = CITIES[0];

const dir = resolve(__dirname, "../../public/data");
const read = (f: string) => JSON.parse(readFileSync(resolve(dir, f), "utf8"));
const meta: Meta = read("meta.json");
const rows: Hex[] = read("hexes.json");
const data: AppData = { meta, hexes: new Map(rows.map((h) => [h.h3, h])), boundary: read("nyc_boundary.geojson"), places: read("places.json") };

// Expected values from data/processed/phase0_check.csv (R polygon recount).
const cases = [
  ["Empire State Building", 40.7484, -73.9857, "892a100d2d7ffff", false, 83, 832, 97, 4],
  ["Times Square", 40.758, -73.9855, "892a100d67bffff", false, 211, 1498, 99, 4],
  ["Grand Central", 40.7527, -73.9772, "892a100d62bffff", false, 132, 469, 90, 4],
  ["7th Ave & 9th St, Park Slope", 40.6672, -73.981, "892a1077417ffff", false, 83, 169, 71, 2],
  ["Bedford Ave L, Williamsburg", 40.7171, -73.9566, "892a100ded3ffff", false, 28, 198, 74, 2],
  ["30th Ave & Steinway St, Astoria", 40.7656, -73.915, "892a100f31bffff", false, 65, 223, 77, 3],
  ["Main St & Roosevelt Ave, Flushing", 40.7596, -73.8303, "892a100e063ffff", false, 161, 573, 93, 4],
  ["Yankee Stadium", 40.8296, -73.9262, "892a100a86fffff", false, 185, 518, 92, 4],
  ["Fordham Rd & Grand Concourse", 40.8622, -73.8977, "892a100ac8bffff", false, 221, 1606, 99, 4],
  ["St. George Ferry Terminal", 40.6437, -74.0733, "892a1070bb7ffff", false, 46, 128, 72, 2],
  ["Central Park, Great Lawn (0-call street hex)", 40.7813, -73.9665, "892a1008957ffff", false, 0, 38, 37, 2],
  ["Central Park, Turtle Pond (no street)", 40.777, -73.969, "892a1008947ffff", true, 6, 24, 32, 2],
] as const;

describe("lookupPoint matches the R hand check", () => {
  it.each(cases)("%s", (_label, lat, lng, cell, nearest, calls, area, pct, tier) => {
    const r = lookupPoint(data, lat, lng);
    expect(r.kind).toBe("result");
    if (r.kind !== "result") return;
    expect(r.cell).toBe(cell);
    expect(r.usedNearest).toBe(nearest);
    expect([r.hex.calls, r.hex.area_calls, r.hex.area_pct, r.hex.area_tier]).toEqual([calls, area, pct, tier]);
  });

  it("zero-call street hex is the lowest single-hex tier", () => {
    const r = lookupPoint(data, 40.7813, -73.9665);
    expect(r.kind === "result" && r.hex.calls === 0 && r.hex.hex_tier === 1).toBe(true);
    expect(rows.filter((h) => h.calls === 0).every((h) => h.hex_tier === 1 && h.hex_pct === 0)).toBe(true);
  });

  it.each([
    ["Hudson River", 40.76, -74.01],
    ["Hoboken, NJ", 40.744, -74.0324],
    ["Boston", 42.3601, -71.0589],
  ])("%s is outside NYC", (_l, lat, lng) => {
    expect(lookupPoint(data, lat, lng).kind).toBe("outside");
  });

  it("areaRadiusM gives the circle the area of the whole k-ring group", () => {
    const inland = "892a1077417ffff"; // Park Slope, all 7 cells indexed
    const shore = rows.find((h) => h.area_cells < 7)!.h3; // waterfront: some neighbors not indexed
    const r = areaRadiusM(data, inland);
    expect(r).toBeGreaterThan(440);
    expect(r).toBeLessThan(520);
    expect(areaRadiusM(data, shore)).toBeCloseTo(r, -1); // same size, within ~5 m
  });

  it("caveat dates come from meta.json", () => {
    expect(caveat(meta, NYC)).toBe(
      "Based on NYPD calls for service, Jan 1, 2025 to Dec 31, 2025. Calls aren't confirmed crimes, and busy areas get more calls.",
    );
  });
});
