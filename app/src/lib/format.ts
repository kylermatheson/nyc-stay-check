import type { Hex, Meta } from "./types";

const fmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function formatDate(iso: string): string {
  return fmt.format(new Date(`${iso}T00:00:00Z`));
}

// P0-4: one caveat line on every card, dates read from meta.json.
export function caveat(meta: Meta): string {
  return `Based on NYPD calls for service, ${formatDate(meta.date_range.start)} to ${formatDate(
    meta.date_range.end,
  )}. Calls aren't confirmed crimes, and busy areas get more calls.`;
}

export function tierLabel(meta: Meta, tier: number): string {
  return meta.tiers.labels[tier - 1] ?? `Tier ${tier}`;
}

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

export function headlineText(h: Headline): string {
  return `This area had ${h.direction} reported violent calls than ${h.pct}% of NYC areas.`;
}

// Screen-reader text for the gauge: the tier, then the headline.
export function gaugeLabel(meta: Meta, hex: Hex): string {
  const h = headline(hex);
  const cap = h.direction === "fewer" ? "Fewer" : "More";
  return `${tierLabel(meta, hex.area_tier)}. ${cap} reported calls than ${h.pct}% of NYC areas.`;
}
