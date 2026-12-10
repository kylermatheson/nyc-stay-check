import { airbnbSearchUrl } from "../lib/airbnb";

// Airbnb spec P0-1 to P0-3: a plain link to Airbnb's own search, framed on the
// result area, styled like the Compare button. The same for every tier;
// no Airbnb script, image or font.
export function AirbnbLink({ cell, kRing, place, text = "Browse Airbnb", small = false }: {
  cell: string;
  kRing: number;
  place: string; // the city's Airbnb search path
  text?: string;
  small?: boolean;
}) {
  return (
    <a
      className={small ? "airbnb-link airbnb-link-small" : "airbnb-link"}
      href={airbnbSearchUrl(cell, kRing, place)}
      target="_blank"
      rel="noopener noreferrer"
    >
      {text}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
