// Point-in-polygon against the NYC land boundary the pipeline exports.
// Handles Polygon, MultiPolygon and GeometryCollection, with holes.

type Ring = number[][];

function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inPolygon(lng: number, lat: number, rings: Ring[]): boolean {
  if (!rings.length || !inRing(lng, lat, rings[0])) return false;
  return !rings.slice(1).some((hole) => inRing(lng, lat, hole));
}

function inGeometry(lng: number, lat: number, g: GeoJSON.Geometry): boolean {
  switch (g.type) {
    case "Polygon":
      return inPolygon(lng, lat, g.coordinates);
    case "MultiPolygon":
      return g.coordinates.some((p) => inPolygon(lng, lat, p));
    case "GeometryCollection":
      return g.geometries.some((x) => inGeometry(lng, lat, x));
    default:
      return false;
  }
}

export function inBoundary(lat: number, lng: number, fc: GeoJSON.FeatureCollection): boolean {
  return fc.features.some((f) => f.geometry && inGeometry(lng, lat, f.geometry));
}

// Box around the five boroughs, for bounding geocoder results.
export const NYC_BOUNDS = { west: -74.2591, south: 40.4774, east: -73.7004, north: 40.9176 };

// Great-circle distance in metres.
export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(a));
}
