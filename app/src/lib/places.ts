import { distanceM } from "./geo";
import type { Attraction, Places } from "./types";

export function nearbyAttractions(places: Places, lat: number, lng: number): (Attraction & { m: number })[] {
  return places.attractions
    .map((a) => ({ ...a, m: distanceM(lat, lng, a.lat, a.lng) }))
    .filter((a) => a.m <= places.attraction_radius_m)
    .sort((a, b) => a.m - b.m);
}
