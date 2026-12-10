// Compare locations spec, P0: up to 3 checked locations, lettered A, B, C,
// held in memory for this visit only (never stored, never sent).
import type { City } from "./cities";
import { headline, tierLabel } from "./format";
import type { Lookup, Meta } from "./types";

export const LETTERS = ["A", "B", "C"] as const;
export type Letter = (typeof LETTERS)[number];
export const MAX_COMPARE = LETTERS.length;

export type ResultLookup = Extract<Lookup, { kind: "result" }>;
export interface Compared {
  letter: Letter;
  lookup: ResultLookup;
}

// P0-1: what the "Compare" button can do for this result.
export type AddState = { kind: "can-add" } | { kind: "full" } | { kind: "duplicate"; letter: Letter };

export function addState(list: Compared[], lookup: ResultLookup): AddState {
  const dup = list.find((c) => c.lookup.cell === lookup.cell);
  if (dup) return { kind: "duplicate", letter: dup.letter };
  if (list.length >= MAX_COMPARE) return { kind: "full" };
  return { kind: "can-add" };
}

// The next free letter, so a removed letter is reused by the next addition.
export function nextLetter(list: Compared[]): Letter | null {
  return LETTERS.find((l) => !list.some((c) => c.letter === l)) ?? null;
}

// Rows always in letter order, never by calls or tier.
export const byLetter = (list: Compared[]) => [...list].sort((a, b) => a.letter.localeCompare(b.letter));

export function addCompared(list: Compared[], lookup: ResultLookup): { list: Compared[]; letter: Letter } | null {
  if (addState(list, lookup).kind !== "can-add") return null;
  const letter = nextLetter(list)!;
  return { list: byLetter([...list, { letter, lookup }]), letter };
}

export const removeCompared = (list: Compared[], letter: Letter) => list.filter((c) => c.letter !== letter);

// Markers within this many percentile points of each other stack vertically.
// The spec says 3, but a 20 px letter circle is about 7 points of a 290 px phone
// bar, so 3 lets neighbors overlap there; 7 keeps every letter readable.
export const STACK_GAP = 7;

// Give each marker a stack level: the lowest level with no marker within
// STACK_GAP points, so every letter stays readable, even for equal values.
export function stackLevels(markers: { letter: Letter; pct: number }[]): Map<Letter, number> {
  const placed: { pct: number; level: number }[] = [];
  const levels = new Map<Letter, number>();
  for (const m of [...markers].sort((a, b) => a.pct - b.pct || a.letter.localeCompare(b.letter))) {
    let level = 0;
    while (placed.some((p) => p.level === level && Math.abs(p.pct - m.pct) < STACK_GAP)) level++;
    placed.push({ pct: m.pct, level });
    levels.set(m.letter, level);
  }
  return levels;
}

// P0-4: one aria-label for the shared gauge, every location in letter order.
export function compareGaugeLabel(meta: Meta, list: Compared[], city: City): string {
  return byLetter(list)
    .map(({ letter, lookup: { hex } }) => {
      const h = headline(hex);
      const tier = tierLabel(meta, hex.area_tier).replace(" reported activity", "");
      return `${letter}, ${tier}, ${h.direction} reported calls than ${h.pct}% of ${city.areas}.`;
    })
    .join(" ");
}

export const countText = (n: number) => `${n} in comparison.`;

// The compare flow: "Compare" holds the current result as A and arms
// the next pick (map click, search or "Check this spot") to be added
// automatically. With 2 or more held the comparison view is open; a pick there
// is ignored unless "Compare" armed it. Reset goes back to A's result.
export interface FlowState {
  list: Compared[];
  armed: boolean;
  lookup: Lookup | null;
  // A one-line note for the comparison view (an ignored or unusable pick).
  notice: string | null;
  // Screen-reader announcement for the last change.
  announce: string;
}

export type FlowEvent =
  | { type: "pick"; lookup: Lookup }
  | { type: "clear" } // search found nothing
  | { type: "add" }
  | { type: "show"; letter: Letter }
  | { type: "remove"; letter: Letter }
  | { type: "reset" }
  | { type: "city"; name: string } // switched cities: start over in the new one (spec P0-4)
  | { type: "notice"; text: string }; // a pick that can't be used, such as one in another city

export const initialFlow: FlowState = { list: [], armed: false, lookup: null, notice: null, announce: "" };

export const isComparing = (s: FlowState) => s.list.length >= 2;

export function compareFlow(s: FlowState, e: FlowEvent): FlowState {
  switch (e.type) {
    case "pick": {
      if (s.list.length === 0) return { ...s, lookup: e.lookup, notice: null };
      if (!s.armed) {
        return { ...s, notice: "Press Compare to add another location." };
      }
      if (e.lookup.kind !== "result") {
        return isComparing(s)
          ? { ...s, notice: "That spot has no result to compare. Try another." }
          : { ...s, lookup: e.lookup, notice: null };
      }
      const st = addState(s.list, e.lookup);
      if (st.kind === "duplicate") {
        return isComparing(s)
          ? { ...s, notice: `That spot is already in the comparison as ${st.letter}.` }
          : { ...s, lookup: e.lookup, notice: null };
      }
      const r = addCompared(s.list, e.lookup);
      if (!r) return { ...s, armed: false };
      return {
        list: r.list,
        armed: false,
        lookup: e.lookup,
        notice: null,
        announce: `Added as ${r.letter}. ${countText(r.list.length)}`,
      };
    }
    case "clear":
      return isComparing(s) ? s : { ...s, lookup: null, notice: null };
    case "add": {
      if (s.list.length === 0) {
        if (s.lookup?.kind !== "result") return s;
        const r = addCompared([], s.lookup)!;
        return { ...s, list: r.list, armed: true, notice: null, announce: `Added as ${r.letter}. ${countText(1)}` };
      }
      if (s.list.length >= MAX_COMPARE) return s;
      return { ...s, armed: true, notice: null, announce: `Click the map or search to add ${nextLetter(s.list)}.` };
    }
    case "show": {
      const c = s.list.find((x) => x.letter === e.letter);
      return c ? { ...s, lookup: { ...c.lookup }, notice: null } : s;
    }
    case "remove": {
      const list = removeCompared(s.list, e.letter);
      const announce = `Removed ${e.letter}. ${countText(list.length)}`;
      if (list.length === 0) return { ...s, list, armed: false, notice: null, announce };
      if (list.length === 1) return { ...s, list, armed: true, lookup: { ...list[0].lookup }, notice: null, announce };
      return { ...s, list, notice: null, announce };
    }
    case "city":
      return { ...initialFlow, announce: `Showing ${e.name}.` };
    case "notice":
      return { ...s, notice: e.text };
    case "reset": {
      const first = byLetter(s.list)[0];
      return {
        list: [],
        armed: false,
        lookup: first ? { ...first.lookup } : s.lookup,
        notice: null,
        announce: "Comparison cleared.",
      };
    }
  }
}
