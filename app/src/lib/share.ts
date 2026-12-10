// Shareable link (PRD P1): encodes the pin, or up to 3 compared pins, with
// coordinates rounded to about 100 m. Never the typed address or any label.
//   one location:  ?at=40.713,-74.006
//   a comparison:  ?at=40.713,-74.006;40.751,-73.982 (in letter order)

export interface SharePoint {
  lat: number;
  lng: number;
}

export const MAX_SHARE = 3;

// 3 decimals: about 111 m north-south and 84 m east-west in NYC.
export const roundCoord = (x: number) => Math.round(x * 1000) / 1000;

export function shareQuery(points: SharePoint[]): string {
  const at = points
    .slice(0, MAX_SHARE)
    .map((p) => `${roundCoord(p.lat)},${roundCoord(p.lng)}`)
    .join(";");
  return `?at=${at}`;
}

// The link keeps the page's own path (GitHub Pages serves under a subpath).
export function shareUrl(origin: string, pathname: string, points: SharePoint[]): string {
  return `${origin}${pathname}${shareQuery(points)}`;
}

// Read the points back from a query string. Anything malformed is dropped.
export function parseShare(search: string): SharePoint[] {
  const raw = new URLSearchParams(search).get("at");
  if (!raw) return [];
  const out: SharePoint[] = [];
  for (const part of raw.split(";").slice(0, MAX_SHARE)) {
    const [a, b, extra] = part.split(",");
    if (extra !== undefined) continue;
    const lat = Number(a);
    const lng = Number(b);
    if (!a || !b || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    out.push({ lat: roundCoord(lat), lng: roundCoord(lng) });
  }
  return out;
}

export const SHARED_LABEL = "Shared location";
