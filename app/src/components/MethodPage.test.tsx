// P0-6: every number on the method page must come from meta.json.
// Render the page, pull every number out of its text, and check each against
// the numbers in meta.json (plus values derived from them: dates, k-ring size,
// 100 minus a percentile break).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MethodPage } from "./MethodPage";
import type { Meta } from "../lib/types";
import { CITIES } from "../lib/cities";

const NYC = CITIES[0];

const meta: Meta = JSON.parse(readFileSync(resolve(__dirname, "../../public/data/meta.json"), "utf8"));

function numbersIn(x: unknown, out: Set<string>) {
  if (typeof x === "number") {
    out.add(String(x));
    out.add(String(Math.round(x * 10) / 10));
  } else if (typeof x === "string") {
    for (const m of x.match(/\d+/g) ?? []) out.add(String(Number(m))); // dates, typ_desc text
  } else if (Array.isArray(x)) {
    out.add(String(x.length)); // e.g. "All 82 call types"
    x.forEach((v) => numbersIn(v, out));
  } else if (x && typeof x === "object") Object.values(x).forEach((v) => numbersIn(v, out));
}

it("method page shows no hand-typed numbers", () => {
  const html = renderToStaticMarkup(<MethodPage city={NYC} meta={meta} />);
  const text = html.replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
  const allowed = new Set<string>();
  numbersIn(meta, allowed);
  allowed.add(String(3 * meta.h3.k_ring * (meta.h3.k_ring + 1)));
  meta.tiers.breaks_pct.forEach((b) => allowed.add(String(100 - b)));

  const found = (text.match(/\d[\d,]*(\.\d+)?/g) ?? []).map((s) => String(Number(s.replace(/,/g, ""))));
  const stray = found.filter((s) => !allowed.has(s));
  expect(found.length).toBeGreaterThan(20);
  expect(stray).toEqual([]);
});
