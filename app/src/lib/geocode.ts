// Nominatim geocoding, run on submit only (never as-you-type), at most one
// request per second, per https://operations.osmfoundation.org/policies/nominatim/
import { CITIES, cityAt, type City } from "./cities";

const ENDPOINT = "https://nominatim.openstreetmap.org/search";
const MIN_GAP_MS = 1100;
let lastRequest = 0;
let queue: Promise<unknown> = Promise.resolve();

export interface GeocodeHit {
  lat: number;
  lng: number;
  label: string;
}

// Serialize requests and keep them at least MIN_GAP_MS apart.
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequest + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequest = Date.now();
    return fn();
  });
  queue = run.catch(() => undefined);
  return run;
}

async function search(q: string, box: City["bounds"] | null): Promise<GeocodeHit | null> {
  const params = new URLSearchParams({ q, format: "jsonv2", limit: "1", countrycodes: "us" });
  if (box) {
    const b = box;
    params.set("viewbox", `${b.west},${b.north},${b.east},${b.south}`);
    params.set("bounded", "1");
  }
  const res = await throttled(() => fetch(`${ENDPOINT}?${params}`, { headers: { Accept: "application/json" } }));
  if (!res.ok) throw new Error(`Geocoder error (${res.status})`);
  const rows = (await res.json()) as { lat: string; lon: string; display_name: string }[];
  if (!rows.length) return null;
  return { lat: Number(rows[0].lat), lng: Number(rows[0].lon), label: rows[0].display_name };
}

export type GeocodeResult =
  | { kind: "found"; hit: GeocodeHit; city: City } // inside a covered city's box; the caller checks its land boundary
  | { kind: "outside"; hit: GeocodeHit } // only matches outside every covered city
  | { kind: "not-found" };

// Search inside the current city's box first. If nothing matches there, one
// unbounded request finds the place anywhere: inside another covered city's box
// the app switches to that city (spec P0-4), elsewhere it says "not covered".
export async function geocode(q: string, current: City = CITIES[0]): Promise<GeocodeResult> {
  const here = await search(q, current.bounds);
  if (here) return { kind: "found", hit: here, city: current };
  const anywhere = await search(q, null);
  if (!anywhere) return { kind: "not-found" };
  const other = cityAt(anywhere.lat, anywhere.lng);
  return other ? { kind: "found", hit: anywhere, city: other }
    : { kind: "outside", hit: anywhere };
}
