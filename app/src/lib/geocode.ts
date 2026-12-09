// Nominatim geocoding, run on submit only (never as-you-type), at most one
// request per second, per https://operations.osmfoundation.org/policies/nominatim/
import { NYC_BOUNDS } from "./geo";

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

async function search(q: string, bounded: boolean): Promise<GeocodeHit | null> {
  const params = new URLSearchParams({ q, format: "jsonv2", limit: "1", countrycodes: "us" });
  if (bounded) {
    const b = NYC_BOUNDS;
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
  | { kind: "found"; hit: GeocodeHit } // inside the NYC box; the caller checks the land boundary
  | { kind: "outside"; hit: GeocodeHit } // only matches outside NYC
  | { kind: "not-found" };

// Search inside the NYC box first. If nothing matches there, one unbounded
// request tells "outside NYC" apart from "not found".
export async function geocode(q: string): Promise<GeocodeResult> {
  const inNyc = await search(q, true);
  if (inNyc) return { kind: "found", hit: inNyc };
  const anywhere = await search(q, false);
  return anywhere ? { kind: "outside", hit: anywhere } : { kind: "not-found" };
}
