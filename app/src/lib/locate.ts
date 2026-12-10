// Locate me: one position fix per tap, no tracking. The position stays in
// memory only; it is never stored, logged or sent anywhere.
import { coveredList } from "./cities";
import { inBoundary } from "./geo";

export const LOCATE_TIMEOUT_MS = 10_000;

export type LocateOutcome =
  | { kind: "ok"; lat: number; lng: number; accuracy: number }
  | { kind: "outside" }
  | { kind: "denied" }
  | { kind: "timeout" }
  | { kind: "unavailable" };

type Geo = Pick<Geolocation, "getCurrentPosition">;

export function locateOnce(
  geo: Geo | undefined,
  boundary: GeoJSON.FeatureCollection,
  timeoutMs = LOCATE_TIMEOUT_MS,
): Promise<LocateOutcome> {
  if (!geo) return Promise.resolve({ kind: "unavailable" });
  return new Promise((resolve) => {
    geo.getCurrentPosition(
      ({ coords }) => {
        const { latitude: lat, longitude: lng, accuracy } = coords;
        resolve(inBoundary(lat, lng, boundary) ? { kind: "ok", lat, lng, accuracy } : { kind: "outside" });
      },
      (err) => {
        // GeolocationPositionError codes: 1 denied, 2 unavailable, 3 timeout.
        resolve({ kind: err.code === 1 ? "denied" : err.code === 3 ? "timeout" : "unavailable" });
      },
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
    );
  });
}

export const LOCATE_MESSAGES: Record<Exclude<LocateOutcome["kind"], "ok">, { title: string; body: string }> = {
  outside: { title: "You're outside the city on the map.", body: `This app covers ${coveredList()}. Switch cities or search an address.` },
  denied: {
    title: "Location is off for this site.",
    body: "To use it, allow location for this site in your browser's settings (the icon next to the address bar), then tap locate again.",
  },
  timeout: { title: "Couldn't find your location.", body: "Try again or search an address." },
  unavailable: { title: "Couldn't find your location.", body: "Try again or search an address." },
};
