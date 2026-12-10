// Spec P0-1 to P0-4: two-way headline, pipeline share, gauge and colors.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { ResultCard } from "./ResultCard";
import { Gauge, gaugeSegments } from "./Gauge";
import { gaugeLabel, headline, headlineText } from "../lib/format";
import { airbnbSearchUrl } from "../lib/airbnb";
import { TIER_SCALES, getScheme, setScheme, tierColor } from "../lib/colors";
import type { Hex, Lookup, Meta, Places } from "../lib/types";
import { CITIES } from "../lib/cities";

const NYC = CITIES[0];

const dataDir = resolve(__dirname, "../../public/data");
const meta: Meta = JSON.parse(readFileSync(resolve(dataDir, "meta.json"), "utf8"));
const places: Places = JSON.parse(readFileSync(resolve(dataDir, "places.json"), "utf8"));
const hexes: Hex[] = JSON.parse(readFileSync(resolve(dataDir, "hexes.json"), "utf8"));

const firstOfTier = (t: number) => hexes.find((h) => h.area_tier === t)!;
const zeroCall = hexes.find((h) => h.area_calls === 0)!;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

function card(hex: Hex) {
  const lookup: Lookup = { kind: "result", lat: 40.75, lng: -73.98, cell: hex.h3, hex, usedNearest: false };
  return renderToStaticMarkup(<ResultCard city={NYC} meta={meta} places={places} lookup={lookup} />);
}

describe("two-way headline (P0-1)", () => {
  it.each([1, 2])("tier %i says fewer, with area_pct_higher", (t) => {
    const hex = firstOfTier(t);
    expect(headline(hex)).toEqual({ direction: "fewer", pct: hex.area_pct_higher });
    expect(text(card(hex))).toContain(`This area had fewer reported violent calls than ${hex.area_pct_higher}% of NYC areas.`);
  });

  it.each([3, 4])("tier %i says more, with area_pct (unchanged)", (t) => {
    const hex = firstOfTier(t);
    expect(headlineText(headline(hex), NYC)).toBe(`This area had more reported violent calls than ${hex.area_pct}% of NYC areas.`);
    expect(text(card(hex))).toContain(`This area had more reported violent calls than ${hex.area_pct}% of NYC areas.`);
  });

  it("a 0-call area gets the fewer sentence with its real share, never more than 0%", () => {
    const html = text(card(zeroCall));
    expect(html).toContain(`fewer reported violent calls than ${zeroCall.area_pct_higher}%`);
    expect(html).not.toContain("more reported violent calls than 0");
  });

  it("never says safe, unsafe or dangerous, in any tier", () => {
    for (const hex of [1, 2, 3, 4].map(firstOfTier).concat(zeroCall)) {
      expect(card(hex).toLowerCase()).not.toMatch(/\b(safe|unsafe|dangerous)\b/);
    }
  });
});

describe("area_pct_higher from the pipeline (P0-2)", () => {
  it("is present on every hex and equals the share with a strictly higher area value", () => {
    const rates = hexes.map((h) => h.area_calls / h.area_cells);
    const sorted = [...rates].sort((a, b) => a - b);
    // Strictly-higher count by binary search on the sorted rates.
    const higher = (r: number) => {
      let lo = 0, hi = sorted.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (sorted[mid] <= r) lo = mid + 1;
        else hi = mid;
      }
      return sorted.length - lo;
    };
    hexes.forEach((h, i) => {
      expect(h.area_pct_higher).toBe(Math.floor((100 * higher(rates[i])) / hexes.length));
    });
  });

  it("differs from 100 - area_pct where areas tie", () => {
    expect(zeroCall.area_pct_higher).not.toBe(100 - zeroCall.area_pct);
  });

  it("is documented in meta.json", () => {
    expect(meta.tiers.fields.area_pct_higher).toMatch(/strictly higher/);
  });
});

describe("gauge (P0-3)", () => {
  it("segments follow the meta.json cutoffs and span 0 to 100", () => {
    const segs = gaugeSegments(meta.tiers.breaks_pct);
    expect(segs.map((s) => [s.from, s.to])).toEqual([
      [0, meta.tiers.breaks_pct[0]],
      [meta.tiers.breaks_pct[0], meta.tiers.breaks_pct[1]],
      [meta.tiers.breaks_pct[1], meta.tiers.breaks_pct[2]],
      [meta.tiers.breaks_pct[2], 100],
    ]);
  });

  it("has role img and an aria-label with the tier and the headline", () => {
    const hex = firstOfTier(2);
    expect(gaugeLabel(meta, hex, NYC)).toBe(`Typical reported activity. Fewer reported calls than ${hex.area_pct_higher}% of NYC areas.`);
    const html = renderToStaticMarkup(<Gauge city={NYC} meta={meta} hex={hex} />);
    expect(html).toContain('role="img"');
    expect(html).toContain(`aria-label="${gaugeLabel(meta, hex, NYC)}"`);
    expect(gaugeLabel(meta, firstOfTier(4), NYC)).toMatch(/^Highest reported activity\. More reported calls than \d+% of NYC areas\.$/);
  });

  it("puts the marker at area_pct, at the left edge for a 0-call area, and labels only its tier", () => {
    const html = renderToStaticMarkup(<Gauge city={NYC} meta={meta} hex={zeroCall} />);
    expect(html).toContain('class="gauge-marker" style="left:0%;transform:translateX(-0%)"');
    expect(text(html)).toContain("Fewer calls More calls");
    const tierText = html.match(/class="gauge-tier"[^>]*><span[^>]*>([^<]+)</)![1];
    expect(tierText).toBe("Lower");
    const hex = firstOfTier(3);
    expect(renderToStaticMarkup(<Gauge city={NYC} meta={meta} hex={hex} />)).toContain(`left:${hex.area_pct}%`);
  });
});

describe("tier colors (P0-4)", () => {
  afterEach(() => setScheme("default"));

  it("defaults to green to red, and the switch swaps every tier to blue to orange", () => {
    expect(getScheme()).toBe("default");
    expect([1, 2, 3, 4].map((t) => tierColor(t))).toEqual(["#1a9850", "#d9ef8b", "#fc8d59", "#d73027"]);
    setScheme("colorblind");
    expect([1, 2, 3, 4].map((t) => tierColor(t))).toEqual(["#0072b2", "#a6cee3", "#f5b971", "#d55e00"]);
    expect(renderToStaticMarkup(<Gauge city={NYC} meta={meta} hex={zeroCall} />)).toContain(TIER_SCALES.colorblind[0]);
  });
});

describe("Airbnb link (Airbnb spec P0-1 to P0-3)", () => {
  const link = (html: string) => html.match(/<a class="airbnb-link"[^>]*>/)?.[0];

  it("shows on a result, in a new tab with no referrer, framed on the result's hex", () => {
    const hex = firstOfTier(2);
    const a = link(card(hex))!;
    expect(a).toContain('target="_blank"');
    expect(a).toContain('rel="noopener noreferrer"');
    expect(a).toContain(`href="${airbnbSearchUrl(hex.h3, meta.h3.k_ring).replace(/&/g, "&amp;")}"`);
    expect(text(card(hex))).toContain("Browse Airbnb (opens in a new tab)");
  });

  it("uses the hex the result used, not the pin's own hex", () => {
    const hex = firstOfTier(3);
    const lookup: Lookup = { kind: "result", lat: 40.777, lng: -73.969, cell: hex.h3, hex, usedNearest: true };
    const html = renderToStaticMarkup(<ResultCard city={NYC} meta={meta} places={places} lookup={lookup} />);
    expect(link(html)).toContain(airbnbSearchUrl(hex.h3, meta.h3.k_ring).replace(/&/g, "&amp;"));
  });

  it.each(["outside", "no-street-nearby"] as const)("is absent for %s", (kind) => {
    const html = renderToStaticMarkup(<ResultCard city={NYC} meta={meta} places={places} lookup={{ kind, lat: 0, lng: 0 }} />);
    expect(html).not.toContain("airbnb");
  });

  it("looks the same in every tier and never ties itself to the tier", () => {
    const strip = (html: string) => html.match(/<div class="airbnb">.*?<\/div>/)![0].replace(/href="[^"]*"/, "");
    const blocks = [1, 2, 3, 4].map((t) => strip(card(firstOfTier(t))));
    expect(new Set(blocks).size).toBe(1);
    expect(blocks[0].toLowerCase()).not.toMatch(/recommend|\bsafe|\bbest\b|lower|higher|highest|lowest/);
  });

  it("loads nothing from Airbnb into the page", () => {
    const html = card(firstOfTier(4));
    expect(html).not.toMatch(/<(script|img|link|iframe)[^>]*airbnb/i);
  });
});
