// PRD P1 shareable link: pins rounded to about 100 m, never the typed address.
import { describe, expect, it } from "vitest";
import { MAX_SHARE, parseShare, roundCoord, shareQuery, shareUrl } from "./share";
import { compareFlow, initialFlow, isComparing, type FlowEvent } from "./compare";
import type { Hex, Lookup } from "./types";

const metres = (dLat: number, dLng: number, lat = 40.7) =>
  Math.hypot(dLat * 111_320, dLng * 111_320 * Math.cos((lat * Math.PI) / 180));

describe("share link", () => {
  it("rounds to 3 decimals, within about 100 m of the real spot", () => {
    const lat = 40.712776, lng = -74.005974;
    expect([roundCoord(lat), roundCoord(lng)]).toEqual([40.713, -74.006]);
    // Worst case is half a step each way.
    expect(metres(0.0005, 0.0005)).toBeLessThan(100);
  });

  it("encodes one point, or up to 3 in order, and keeps the page path", () => {
    expect(shareQuery([{ lat: 40.712776, lng: -74.005974 }])).toBe("?at=40.713,-74.006");
    const four = [1, 2, 3, 4].map((i) => ({ lat: 40.7 + i / 100, lng: -73.9 }));
    expect(shareQuery(four)).toBe("?at=40.71,-73.9;40.72,-73.9;40.73,-73.9");
    expect(shareUrl("https://example.github.io", "/nyc-stay-check/", four.slice(0, 1))).toBe(
      "https://example.github.io/nyc-stay-check/?at=40.71,-73.9",
    );
  });

  it("round-trips through the query string", () => {
    const pts = [
      { lat: 40.713, lng: -74.006 },
      { lat: 40.751, lng: -73.982 },
    ];
    expect(parseShare(shareQuery(pts))).toEqual(pts);
  });

  it("never carries a label or address, whatever the lookup holds", () => {
    const q = shareQuery([{ lat: 40.75, lng: -73.98, label: "350 5th Ave, New York" } as never]);
    expect(q).toBe("?at=40.75,-73.98");
  });

  it("drops malformed points and caps at 3", () => {
    expect(parseShare("")).toEqual([]);
    expect(parseShare("?at=")).toEqual([]);
    expect(parseShare("?at=abc,1;40.7,-73.9;40.7;91,0;40.7,-73.9,5")).toEqual([{ lat: 40.7, lng: -73.9 }]);
    const many = Array.from({ length: 5 }, () => "40.7,-73.9").join(";");
    expect(parseShare(`?at=${many}`)).toHaveLength(MAX_SHARE);
    // Re-rounds anything more precise than the link should hold.
    expect(parseShare("?at=40.7127761,-74.0059731")).toEqual([{ lat: 40.713, lng: -74.006 }]);
  });
});

describe("opening a shared comparison", () => {
  const hex = (h3: string): Hex => ({
    h3, calls: 1, area_calls: 5, area_cells: 7, area_pct: 50, area_pct_higher: 40, area_tier: 2, hex_pct: 50, hex_tier: 2,
  });
  const at = (cell: string): Lookup => ({ kind: "result", lat: 40.7, lng: -73.9, cell, hex: hex(cell), usedNearest: false });

  // The same events App dispatches for a link: pick, then add + pick for each later point.
  const open = (lookups: Lookup[]) =>
    lookups
      .flatMap((l, i): FlowEvent[] => [...(i > 0 ? [{ type: "add" } as const] : []), { type: "pick", lookup: l }])
      .reduce(compareFlow, initialFlow);

  it("one point shows its result with no comparison", () => {
    const s = open([at("a")]);
    expect(s.list).toEqual([]);
    expect(s.lookup).toEqual(at("a"));
  });

  it("2 or 3 points open the comparison, lettered in link order", () => {
    const s = open([at("a"), at("b"), at("c")]);
    expect(isComparing(s)).toBe(true);
    expect(s.list.map((c) => [c.letter, c.lookup.cell])).toEqual([["A", "a"], ["B", "b"], ["C", "c"]]);
    expect(s.armed).toBe(false);
  });
});
