// Multi-city spec P0-3 to P0-6: city wording, "not covered", the NYC-only
// block detail, search switching cities and starting over on a switch.
import { readFileSync } from "node:fs";
import { declutter } from "./declutter";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CITIES, cityAt, coveredList } from "./cities";
import { caveat, gaugeLabel, headline, headlineText } from "./format";
import { geocode } from "./geocode";
import { compareFlow, initialFlow } from "./compare";
import { ResultCard } from "../components/ResultCard";
import type { Hex, Lookup, Meta, Places } from "./types";

const [NYC, SF] = CITIES;
const dataDir = resolve(__dirname, "../../public/data");
const meta: Meta = JSON.parse(readFileSync(resolve(dataDir, "meta.json"), "utf8"));
const places: Places = JSON.parse(readFileSync(resolve(dataDir, "places.json"), "utf8"));
const hexes: Hex[] = JSON.parse(readFileSync(resolve(dataDir, "hexes.json"), "utf8"));
const hex = hexes.find((h) => h.area_tier === 4 && h.calls > 0)!;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

function card(city: (typeof CITIES)[number], lookup: Lookup) {
  return text(renderToStaticMarkup(<ResultCard city={city} meta={meta} places={places} lookup={lookup} />));
}
const result: Lookup = { kind: "result", lat: 37.78, lng: -122.41, cell: hex.h3, hex, usedNearest: false };

afterEach(() => vi.unstubAllGlobals());

describe("city wording (P0-5)", () => {
  it("names the city every result ranks against", () => {
    const h = headline(hex);
    expect(headlineText(h, SF)).toBe(`This area had more reported violent calls than ${h.pct}% of areas in San Francisco.`);
    expect(gaugeLabel(meta, hex, SF)).toMatch(/than \d+% of areas in San Francisco\.$/);
    expect(card(SF, result)).toContain(`than ${h.pct}% of areas in San Francisco.`);
    expect(card(SF, result)).not.toContain("NYC");
  });

  it("names each city's own source in the caveat", () => {
    expect(caveat(meta, SF)).toMatch(/^Based on San Francisco police dispatched calls for service, /);
    expect(caveat(meta, NYC)).toMatch(/^Based on NYPD calls for service, /);
  });
});

describe("Browse Airbnb per city", () => {
  it("searches the result's own city on Airbnb", () => {
    const html = renderToStaticMarkup(<ResultCard city={SF} meta={meta} places={places} lookup={result} />);
    expect(html).toContain("https://www.airbnb.com/s/San-Francisco--CA/homes?");
    const nyc = renderToStaticMarkup(<ResultCard city={NYC} meta={meta} places={places} lookup={result} />);
    expect(nyc).toContain("https://www.airbnb.com/s/New-York--NY/homes?");
  });
});

describe("single-block detail (P0-6)", () => {
  it("shows in NYC and nowhere else", () => {
    const nycCard = card(NYC, { ...result, lat: 40.75, lng: -73.98 });
    expect(nycCard).toContain("Calls in this block alone");
    expect(card(SF, result)).not.toContain("Calls in this block alone");
    expect(card(SF, result)).toContain("Calls in this area");
  });
});

describe("not covered (P0-3)", () => {
  it("shows no tier outside every covered city and lists the cities", () => {
    const out = card(NYC, { kind: "outside", lat: 37.8044, lng: -122.2712 });
    expect(out).toContain("Not covered.");
    expect(out).toContain("New York City and San Francisco");
    expect(out).not.toMatch(/reported activity/);
    expect(coveredList()).toBe("New York City and San Francisco");
  });

  it("finds which city's box a point falls in", () => {
    expect(cityAt(40.7484, -73.9857)?.id).toBe("nyc");
    expect(cityAt(37.788, -122.4075)?.id).toBe("sf");
    expect(cityAt(37.8044, -122.2712)).toBeUndefined(); // Oakland
    expect(cityAt(37.6879, -122.4702)).toBeUndefined(); // Daly City
  });
});

describe("search switches cities (P0-4)", () => {
  // The first, bounded request finds nothing; the unbounded one returns `hit`.
  function stubNominatim(hit: { lat: number; lon: number; display_name: string }) {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      const body = url.includes("bounded=1") ? [] : [{ lat: String(hit.lat), lon: String(hit.lon), display_name: hit.display_name }];
      return new Response(JSON.stringify(body), { status: 200 });
    });
    return urls;
  }

  it("a place in another covered city comes back with that city", async () => {
    const urls = stubNominatim({ lat: 37.8087, lon: -122.4098, display_name: "Pier 39, San Francisco" });
    const r = await geocode("Pier 39", NYC);
    expect(r.kind).toBe("found");
    expect(r.kind === "found" && r.city.id).toBe("sf");
    // The first request is bounded to the city on the map.
    expect(decodeURIComponent(urls[0])).toContain(`viewbox=${NYC.bounds.west},${NYC.bounds.north}`);
  }, 10000);

  it("a place outside every covered city is not covered", async () => {
    stubNominatim({ lat: 37.8044, lon: -122.2712, display_name: "Oakland, California" });
    const r = await geocode("Oakland", SF);
    expect(r.kind).toBe("outside");
  }, 10000);
});

describe("switching cities clears the old result and pin (P0-4)", () => {
  it("starts over: no result, no comparison, nothing armed", () => {
    let s = compareFlow(initialFlow, { type: "pick", lookup: result });
    s = compareFlow(s, { type: "add" });
    expect(s.list).toHaveLength(1);
    s = compareFlow(s, { type: "city", name: "San Francisco" });
    expect(s).toEqual({ ...initialFlow, announce: "Showing San Francisco." });
  });
});

describe("attraction labels", () => {
  const box = (left: number, top: number) => ({ left, top, right: left + 100, bottom: top + 20 });
  it("hides a label that overlaps one listed earlier, and keeps the rest", () => {
    expect(declutter([box(0, 0), box(50, 10), box(0, 30), box(200, 0)])).toEqual([true, false, true, true]);
  });
  it("lets a label overlap one that is itself hidden", () => {
    // B overlaps A and is hidden; C overlaps only B, so it stays.
    expect(declutter([box(0, 0), box(90, 0), box(180, 0)])).toEqual([true, false, true]);
  });
});
