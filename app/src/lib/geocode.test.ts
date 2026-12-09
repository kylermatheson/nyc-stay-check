import { afterEach, describe, expect, it, vi } from "vitest";
import { geocode } from "./geocode";

afterEach(() => vi.unstubAllGlobals());

describe("geocode", () => {
  it("keeps Nominatim requests at least 1 s apart and bounds the first one to NYC", async () => {
    const calls: { url: string; t: number }[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push({ url, t: Date.now() });
      return new Response("[]", { status: 200 }); // nothing found: forces the second, unbounded request
    });
    const results = await Promise.all([geocode("a"), geocode("b")]);
    expect(results.every((r) => r.kind === "not-found")).toBe(true);
    expect(calls).toHaveLength(4);
    for (let i = 1; i < calls.length; i++) expect(calls[i].t - calls[i - 1].t).toBeGreaterThanOrEqual(1000);
    // Each search: one request bounded to NYC, then one unbounded (they may interleave).
    for (const q of ["q=a&", "q=b&"]) {
      const mine = calls.filter((c) => c.url.includes(q));
      expect(mine.map((c) => c.url.includes("bounded=1"))).toEqual([true, false]);
    }
  }, 10000);
});
