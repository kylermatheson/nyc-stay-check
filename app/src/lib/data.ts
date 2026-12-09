import type { AppData, CallPoint, Hex, Meta, Places } from "./types";

const base = import.meta.env.BASE_URL;

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${base}data/${path}`);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res.json() as Promise<T>;
}

export async function loadData(): Promise<AppData> {
  const [meta, rows, boundary, places] = await Promise.all([
    getJson<Meta>("meta.json"),
    getJson<Hex[]>("hexes.json"),
    getJson<GeoJSON.FeatureCollection>("nyc_boundary.geojson"),
    getJson<Places>("places.json"),
  ]);
  return { meta, hexes: new Map(rows.map((h) => [h.h3, h])), boundary, places };
}

// The individual-call layer is large and off by default: load it on first use.
let callPoints: Promise<CallPoint[]> | null = null;
export function loadCallPoints(): Promise<CallPoint[]> {
  callPoints ??= getJson<CallPoint[]>("call_points.json");
  return callPoints;
}
