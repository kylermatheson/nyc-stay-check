import type { City } from "./cities";
import type { Hex, Meta } from "./types";

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function formatDate(iso: string): string {
  return fmt.format(new Date(`${iso}T00:00:00Z`));
}

// P0-4: one caveat line on every card, dates read from meta.json.
export function caveat(meta: Meta, city: City): string {
  return `Based on ${city.source}, ${formatDate(meta.date_range.start)} to ${formatDate(
    meta.date_range.end,
  )}. Calls aren't confirmed crimes, and busy areas get more calls.`;
}

export function tierLabel(meta: Meta, tier: number): string {
  return meta.tiers.labels[tier - 1] ?? `Tier ${tier}`;
}

// Title case for headings and titles: every word capitalized except short
// articles, conjunctions and prepositions that aren't first ("Data Details",
// "Calls in the Filter"). Hyphenated words are capitalized on both sides.
const MINOR = new Set(["a", "an", "the", "and", "or", "but", "nor", "of", "in", "on", "at", "to", "by", "for", "per", "vs"]);
export function titleCase(s: string): string {
  return s
    .split(" ")
    .map((w, i) =>
      i > 0 && MINOR.has(w.toLowerCase())
        ? w.toLowerCase()
        : w.split("-").map((p) => (p ? p[0].toUpperCase() + p.slice(1) : p)).join("-"),
    )
    .join(" ");
}

// A tier's label as a title ("Higher Reported Activity").
export const tierTitle = (meta: Meta, tier: number) => titleCase(tierLabel(meta, tier));

export const n = (x: number) => x.toLocaleString("en-US");

// "about 1 mile" from a radius in metres.
export function aboutMiles(m: number): string {
  const mi = Math.round((m / 1609.344) * 10) / 10;
  return `about ${mi} ${mi === 1 ? "mile" : "miles"}`;
}

export const pct = (x: number) => `${x}%`;

// Spec P0-1: the headline's direction follows the area tier. Lower and Typical
// count the areas that were busier; Higher and Highest count the quieter ones.
// The "fewer" share is area_pct_higher from the pipeline, never 100 - area_pct.
export type Headline = { direction: "fewer" | "more"; pct: number };

export function headline(hex: Pick<Hex, "area_tier" | "area_pct" | "area_pct_higher">): Headline {
  return hex.area_tier <= 2
    ? { direction: "fewer", pct: hex.area_pct_higher }
    : { direction: "more", pct: hex.area_pct };
}

export function headlineText(h: Headline, city: City): string {
  return `This area had ${h.direction} reported violent calls than ${h.pct}% of ${city.areas}.`;
}

// Screen-reader text for the gauge: the tier, then the headline.
export function gaugeLabel(meta: Meta, hex: Hex, city: City): string {
  const h = headline(hex);
  const cap = h.direction === "fewer" ? "Fewer" : "More";
  return `${tierLabel(meta, hex.area_tier)}. ${cap} reported calls than ${h.pct}% of ${city.areas}.`;
}
