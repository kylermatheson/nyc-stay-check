import { cellToBoundary, gridDisk } from "h3-js";

export interface Box {
  north: number;
  south: number;
  east: number;
  west: number;
}

// Airbnb spec P0-2: the box around the result area (the hex plus its k-ring
// neighbors), with every corner rounded outward to 3 decimals (about 100 m) so
// the box still covers the whole area. The full disk is used, like the circle
// on the map, so waterfront results get the same size of box.
export function areaBox(cell: string, kRing: number): Box {
  let north = -Infinity, south = Infinity, east = -Infinity, west = Infinity;
  for (const c of gridDisk(cell, kRing)) {
    for (const [lat, lng] of cellToBoundary(c)) {
      north = Math.max(north, lat);
      south = Math.min(south, lat);
      east = Math.max(east, lng);
      west = Math.min(west, lng);
    }
  }
  return { north: up(north), south: down(south), east: up(east), west: down(west) };
}

const up = (x: number) => Math.ceil(x * 1000) / 1000;
const down = (x: number) => Math.floor(x * 1000) / 1000;
const fmt = (x: number) => x.toFixed(3);

// Airbnb's map search, framed on the box. The format isn't documented by Airbnb;
// it was checked by hand on 2026-12-09. Built in one place so dates, guests or
// other sites (spec P2) are one change.
export function airbnbSearchUrl(cell: string, kRing: number, place = "New-York--NY"): string {
  const b = areaBox(cell, kRing);
  return (
    `https://www.airbnb.com/s/${place}/homes` +
    `?ne_lat=${fmt(b.north)}&ne_lng=${fmt(b.east)}&sw_lat=${fmt(b.south)}&sw_lng=${fmt(b.west)}` +
    "&search_by_map=true"
  );
}
