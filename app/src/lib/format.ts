import type { Meta } from "./types";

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
