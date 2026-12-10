// Compare locations spec, P0-1 to P0-5.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CompareView } from "./CompareView";
import { CompareGauge } from "./Gauge";
import { ResultCard } from "./ResultCard";
import {
  addCompared,
  addState,
  byLetter,
  compareFlow,
  initialFlow,
  isComparing,
  type FlowEvent,
  type FlowState,
  compareGaugeLabel,
  removeCompared,
  stackLevels,
  type Compared,
  type ResultLookup,
} from "../lib/compare";
import { headline, headlineText } from "../lib/format";
import { airbnbSearchUrl } from "../lib/airbnb";
import type { Hex, Meta, Places } from "../lib/types";
import { CITIES } from "../lib/cities";

const NYC = CITIES[0];

const dataDir = resolve(__dirname, "../../public/data");
const meta: Meta = JSON.parse(readFileSync(resolve(dataDir, "meta.json"), "utf8"));
const places: Places = JSON.parse(readFileSync(resolve(dataDir, "places.json"), "utf8"));
const hexes: Hex[] = JSON.parse(readFileSync(resolve(dataDir, "hexes.json"), "utf8"));

const firstOfTier = (t: number) => hexes.find((h) => h.area_tier === t)!;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const result = (hex: Hex, label = `Spot ${hex.h3}`): ResultLookup => ({
  kind: "result", lat: 40.75, lng: -73.98, cell: hex.h3, hex, usedNearest: false, label,
});

function build(...hs: Hex[]): Compared[] {
  let list: Compared[] = [];
  for (const h of hs) list = addCompared(list, result(h))!.list;
  return list;
}

const noop = () => {};
const view = (list: Compared[], armed = false, notice: string | null = null) =>
  renderToStaticMarkup(
    <CompareView city={NYC}
      meta={meta}
      places={places}
      list={list}
      armed={armed}
      notice={notice}
      onAdd={noop}
      onRemove={noop}
      onShow={noop}
    />,
  );

describe("adding (P0-1)", () => {
  it("letters A, B, C in the order added, and reuses a removed letter", () => {
    const list = build(firstOfTier(1), firstOfTier(3), firstOfTier(4));
    expect(list.map((c) => [c.letter, c.lookup.cell])).toEqual([
      ["A", firstOfTier(1).h3],
      ["B", firstOfTier(3).h3],
      ["C", firstOfTier(4).h3],
    ]);
    const after = addCompared(removeCompared(list, "B"), result(firstOfTier(2)))!;
    expect(after.letter).toBe("B");
    expect(after.list.map((c) => c.letter)).toEqual(["A", "B", "C"]);
  });

  it("is full at 3 and the button says so, disabled", () => {
    const list = build(firstOfTier(1), firstOfTier(2), firstOfTier(3));
    const fourth = result(firstOfTier(4));
    expect(addState(list, fourth)).toEqual({ kind: "full" });
    expect(addCompared(list, fourth)).toBeNull();
    const html = renderToStaticMarkup(
      <ResultCard city={NYC} meta={meta} places={places} lookup={fourth} compare={{ state: addState(list, fourth), onAdd: noop }} />,
    );
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Comparison full \(3\)\. Remove one to add another\.<\/button>/);
  });

  it("refuses a duplicate hex and names its letter", () => {
    const list = build(firstOfTier(1), firstOfTier(3));
    const again = result(firstOfTier(3), "Another label, same hex");
    expect(addState(list, again)).toEqual({ kind: "duplicate", letter: "B" });
    expect(addCompared(list, again)).toBeNull();
    const html = renderToStaticMarkup(
      <ResultCard city={NYC} meta={meta} places={places} lookup={again} compare={{ state: addState(list, again), onAdd: noop }} />,
    );
    expect(html).toContain("Already in comparison as B");
  });

  it("shows an enabled Compare button on a result, and none on messages", () => {
    const r = result(firstOfTier(2));
    const html = renderToStaticMarkup(
      <ResultCard city={NYC} meta={meta} places={places} lookup={r} compare={{ state: addState([], r), onAdd: noop }} />,
    );
    expect(html).toMatch(/<button type="button" class="add-compare">Compare<\/button>/);
    for (const kind of ["outside", "no-street-nearby"] as const) {
      const msg = renderToStaticMarkup(<ResultCard city={NYC} meta={meta} places={places} lookup={{ kind, lat: 0, lng: 0 }} />);
      expect(msg).not.toContain("Compare");
    }
  });
});

describe("comparison view (P0-2)", () => {
  const list = build(firstOfTier(4), firstOfTier(1), firstOfTier(2));

  it("keeps rows in letter order, never by calls or tier", () => {
    const shuffled = [list[2], list[0], list[1]];
    const html = text(view(shuffled));
    const order = ["A", "B", "C"].map((l) => html.indexOf(`Remove ${l}`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(byLetter(shuffled).map((c) => c.letter)).toEqual(["A", "B", "C"]);
  });

  it("shows each location's two-way headline word for word, and the caveat once", () => {
    const html = text(view(list));
    for (const c of list) expect(html).toContain(headlineText(headline(c.lookup.hex), NYC));
    expect(html.match(/confirmed crimes/g)).toHaveLength(1);
  });

  it("draws one shared gauge with a marker per location, only once 2 are held", () => {
    const html = view(list);
    expect(html.match(/role="img"/g)).toHaveLength(1);
    expect(html.match(/class="gauge-marker"/g)).toHaveLength(3);
    expect(html.match(/class="compare-letter"/g)).toHaveLength(3);
    const one = view(list.slice(0, 1));
    expect(one).not.toContain('role="img"');
    expect(text(one)).toContain("Add one more location");
  });

  it("never uses safety or winner words", () => {
    const all = [1, 2, 3, 4].map(firstOfTier);
    for (const pair of [[all[0], all[3]], [all[1], all[2]], all.slice(0, 3)]) {
      expect(view(build(...pair)).toLowerCase()).not.toMatch(/\b(safe|unsafe|dangerous|best|safest)\b/);
    }
  });
});

describe("compare flow: add, then click", () => {
  const [h1, h2, h3, h4] = [1, 2, 3, 4].map(firstOfTier);
  const run = (events: FlowEvent[], from: FlowState = initialFlow) => events.reduce(compareFlow, from);
  const pick = (h: Hex): FlowEvent => ({ type: "pick", lookup: result(h) });

  it("Compare holds A and arms; the next pick is added and opens the view", () => {
    const armed = run([pick(h1), { type: "add" }]);
    expect(armed.list.map((c) => c.letter)).toEqual(["A"]);
    expect(armed.armed).toBe(true);
    expect(isComparing(armed)).toBe(false);
    const s = run([pick(h2)], armed);
    expect(s.list.map((c) => [c.letter, c.lookup.cell])).toEqual([["A", h1.h3], ["B", h2.h3]]);
    expect(s.armed).toBe(false);
    expect(isComparing(s)).toBe(true);
    expect(s.announce).toBe("Added as B. 2 in comparison.");
  });

  it("ignores a pick in the view unless Compare armed it, then adds C", () => {
    const two = run([pick(h1), { type: "add" }, pick(h2)]);
    const ignored = run([pick(h3)], two);
    expect(ignored.list).toHaveLength(2);
    expect(ignored.lookup).toBe(two.lookup);
    expect(ignored.notice).toMatch(/Compare/);
    const three = run([{ type: "add" }, pick(h3)], ignored);
    expect(three.list.map((c) => c.letter)).toEqual(["A", "B", "C"]);
    expect(three.notice).toBeNull();
    expect(run([{ type: "add" }], three).armed).toBe(false); // full: nothing to arm
  });

  it("a duplicate or no-result pick keeps the flow armed", () => {
    const armed = run([pick(h1), { type: "add" }]);
    const dup = run([pick(h1)], armed);
    expect(dup.armed).toBe(true);
    expect(dup.list).toHaveLength(1);
    const outside = run([{ type: "pick", lookup: { kind: "outside", lat: 0, lng: 0 } }], armed);
    expect(outside.armed).toBe(true);
    const inView = run([pick(h2), { type: "add" }, pick(h1)], armed);
    expect(inView.armed).toBe(true);
    expect(inView.notice).toBe("That spot is already in the comparison as A.");
  });

  it("Reset clears the comparison and goes back to A's result", () => {
    const s = run([pick(h1), { type: "add" }, pick(h2), { type: "add" }, pick(h3), { type: "reset" }]);
    expect(s.list).toEqual([]);
    expect(s.armed).toBe(false);
    expect(s.lookup).toEqual(result(h1));
    expect(s.announce).toBe("Comparison cleared.");
    // Back to normal: a pick just shows its result.
    expect(run([pick(h4)], s).lookup).toEqual(result(h4));
  });

  it("removing down to one shows it and waits for a new second location", () => {
    const s = run([pick(h1), { type: "add" }, pick(h2), { type: "remove", letter: "A" }]);
    expect(s.list.map((c) => c.letter)).toEqual(["B"]);
    expect(s.armed).toBe(true);
    expect(s.lookup).toEqual(result(h2));
    expect(run([pick(h3)], s).list.map((c) => c.letter)).toEqual(["A", "B"]);
  });

  it("tapping a row shows that location and keeps the view", () => {
    const s = run([pick(h1), { type: "add" }, pick(h2), { type: "show", letter: "A" }]);
    expect(s.lookup).toEqual(result(h1));
    expect(isComparing(s)).toBe(true);
  });

  it("the view has an Compare button, then the armed hint, and neither when full", () => {
    const two = build(h1, h2);
    expect(view(two)).toMatch(/<button type="button" class="add-compare">Compare<\/button>/);
    expect(text(view(two, true))).toContain("Click the map or search to add C.");
    expect(view(two)).not.toContain("Back to result");
    const full = view(build(h1, h2, h3));
    expect(full).not.toContain("add-compare");
    expect(text(view(two, false, "Press Compare to add another location."))).toContain(
      "Press Compare to add another location.",
    );
  });
});

describe("shared gauge stacking (P0-2)", () => {
  it("stacks markers within STACK_GAP (7) points, including equal values, and keeps far ones on the base row", () => {
    const levels = stackLevels([
      { letter: "A", pct: 50 },
      { letter: "B", pct: 56 },
      { letter: "C", pct: 90 },
    ]);
    expect([levels.get("A"), levels.get("B"), levels.get("C")]).toEqual([0, 1, 0]);
    const same = stackLevels([
      { letter: "A", pct: 40 },
      { letter: "B", pct: 40 },
      { letter: "C", pct: 40 },
    ]);
    expect(new Set(same.values()).size).toBe(3);
  });

  it("renders both letters when two locations share one hex value", () => {
    const h = firstOfTier(2);
    const twin = hexes.find((x) => x.h3 !== h.h3 && x.area_pct === h.area_pct)!;
    const html = renderToStaticMarkup(<CompareGauge city={NYC} meta={meta} list={build(h, twin)} />);
    expect(html).toContain('data-letter="A"');
    expect(html).toContain('data-letter="B"');
    expect(html).toMatch(/data-letter="B"[^>]*bottom:22px/);
  });
});

describe("accessible comparison (P0-4)", () => {
  it("labels the shared gauge with every location in letter order", () => {
    const a = firstOfTier(2), b = firstOfTier(3);
    const label = compareGaugeLabel(meta, build(a, b), NYC);
    expect(label).toBe(
      `A, Typical, fewer reported calls than ${a.area_pct_higher}% of NYC areas. ` +
        `B, Higher, more reported calls than ${b.area_pct}% of NYC areas.`,
    );
  });

  it("puts letters and tier names in text, not only in color or position", () => {
    const html = text(view(build(firstOfTier(1), firstOfTier(4))));
    expect(html).toContain("Lower Reported Activity");
    expect(html).toContain("Highest Reported Activity");
    expect(html).toContain("A:");
    expect(html).toContain("B:");
  });
});

describe("memory only (P0-5)", () => {
  it("the compare code never touches storage, cookies or the URL", () => {
    for (const f of ["../lib/compare.ts", "./CompareView.tsx"]) {
      const src = readFileSync(resolve(__dirname, f), "utf8");
      expect(src).not.toMatch(/localStorage|sessionStorage|document\.cookie|location\.(hash|search|href)|history\./);
    }
  });
});

describe("Airbnb links in compare (Airbnb spec P1)", () => {
  const hrefs = (html: string) =>
    [...html.matchAll(/<a class="airbnb-link[^"]*" href="([^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));

  it("gives each location its own link, framed on its own area, in the table and the stacked view", () => {
    const hs = [firstOfTier(1), firstOfTier(3), firstOfTier(4)];
    const html = view(build(...hs));
    const want = hs.map((h) => airbnbSearchUrl(h.h3, meta.h3.k_ring));
    expect(hrefs(html)).toEqual([...want, ...want]);
    expect(text(html)).toContain("Browse near A");
    expect(text(html)).toContain("Browse near C");
  });

  it("styles every link the same whatever the tier, and none sits inside a button", () => {
    const html = view(build(firstOfTier(1), firstOfTier(4)));
    const classes = [...html.matchAll(/<a class="(airbnb-link[^"]*)"/g)].map((m) => m[1]);
    expect(new Set(classes).size).toBe(1);
    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>).)*airbnb/);
  });
});
