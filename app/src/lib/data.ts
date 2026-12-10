import type { City } from "./cities";
import type { AppData, CallPoint, Hex, Meta, Places } from "./types";

const base = import.meta.env.BASE_URL;

async function getJson<T>(city: City, file: string): Promise<T> {
  const path = `${city.dataDir}${file}`;
  const res = await fetch(`${base}data/${path}`);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return res.json() as Promise<T>;
}

// Spec P0-4: each city's data loads only when that city is opened, once per visit.
const loaded = new Map<string, Promise<AppData>>();
export function loadData(city: City): Promise<AppData> {
  let p = loaded.get(city.id);
  if (!p) {
    p = Promise.all([
      getJson<Meta>(city, "meta.json"),
      getJson<Hex[]>(city, "hexes.json"),
      getJson<GeoJSON.FeatureCollection>(city, city.boundaryFile),
      getJson<Places>(city, "places.json"),
    ]).then(([meta, rows, boundary, places]) => ({
      city,
      meta,
      hexes: new Map(rows.map((h) => [h.h3, h])),
      boundary,
      places,
    }));
    p.catch(() => loaded.delete(city.id)); // let a failed load be retried
    loaded.set(city.id, p);
  }
  return p;
}

// The individual-call layer is large and off by default: load it on first use.
const callPoints = new Map<string, Promise<CallPoint[]>>();
export function loadCallPoints(city: City): Promise<CallPoint[]> {
  let p = callPoints.get(city.id);
  if (!p) {
    p = getJson<CallPoint[]>(city, "call_points.json");
    callPoints.set(city.id, p);
  }
  return p;
}
