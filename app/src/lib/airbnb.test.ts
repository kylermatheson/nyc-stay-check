// Airbnb spec P0-2: the link's box covers the result area, rounded outward to
// 3 decimals, and the same result always gives the same URL.
import { cellToBoundary, gridDisk } from "h3-js";
import { describe, expect, it } from "vitest";
import { airbnbSearchUrl, areaBox } from "./airbnb";

const parkSlope = "892a1077417ffff";
const k = 1;

describe("areaBox", () => {
  it("covers every vertex of the hex and its k-ring neighbors", () => {
    const b = areaBox(parkSlope, k);
    for (const c of gridDisk(parkSlope, k)) {
      for (const [lat, lng] of cellToBoundary(c)) {
        expect(lat).toBeLessThanOrEqual(b.north);
        expect(lat).toBeGreaterThanOrEqual(b.south);
        expect(lng).toBeLessThanOrEqual(b.east);
        expect(lng).toBeGreaterThanOrEqual(b.west);
      }
    }
  });

  it("rounds outward by less than 0.001 degrees on each side", () => {
    const pts = gridDisk(parkSlope, k).flatMap((c) => cellToBoundary(c));
    const lats = pts.map((p) => p[0]);
    const lngs = pts.map((p) => p[1]);
    const b = areaBox(parkSlope, k);
    expect(b.north - Math.max(...lats)).toBeLessThan(0.001);
    expect(Math.min(...lats) - b.south).toBeLessThan(0.001);
    expect(b.east - Math.max(...lngs)).toBeLessThan(0.001);
    expect(Math.min(...lngs) - b.west).toBeLessThan(0.001);
  });

  it("is a small box, not a borough", () => {
    const b = areaBox(parkSlope, k);
    expect(b.north - b.south).toBeLessThan(0.02);
    expect(b.east - b.west).toBeLessThan(0.02);
  });
});

describe("airbnbSearchUrl", () => {
  it("uses Airbnb's map-search format with 3-decimal corners", () => {
    const url = airbnbSearchUrl(parkSlope, k);
    expect(url).toMatch(
      /^https:\/\/www\.airbnb\.com\/s\/New-York--NY\/homes\?ne_lat=40\.\d{3}&ne_lng=-73\.\d{3}&sw_lat=40\.\d{3}&sw_lng=-73\.\d{3}&search_by_map=true$/,
    );
    const p = new URL(url).searchParams;
    const b = areaBox(parkSlope, k);
    expect(Number(p.get("ne_lat"))).toBe(b.north);
    expect(Number(p.get("sw_lng"))).toBe(b.west);
  });

  it("is the same for the same result", () => {
    expect(airbnbSearchUrl(parkSlope, k)).toBe(airbnbSearchUrl(parkSlope, k));
  });

  it("differs for different hexes", () => {
    expect(airbnbSearchUrl(parkSlope, k)).not.toBe(airbnbSearchUrl("892a100d2d7ffff", k));
  });
});
