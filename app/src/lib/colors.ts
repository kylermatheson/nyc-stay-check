// Spec P0-4: tier colors. Green to red by default; a "Colorblind-friendly colors"
// switch swaps every tier use (map, legend, card, gauge) to blue to orange.
// Both scales live here, and every tier use reads the active one.
import { useSyncExternalStore } from "react";

export type Scheme = "default" | "colorblind";

export const TIER_SCALES: Record<Scheme, readonly string[]> = {
  default: ["#1a9850", "#d9ef8b", "#fc8d59", "#d73027"],
  colorblind: ["#0072b2", "#a6cee3", "#f5b971", "#d55e00"],
};

// One key, remembered on this device only; nothing else is stored.
export const STORAGE_KEY = "nyc-stay-check:colorblind";

function readStored(): Scheme {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === "1" ? "colorblind" : "default";
  } catch {
    return "default"; // storage blocked: fall back to the default scale
  }
}

let scheme: Scheme = readStored();
const listeners = new Set<() => void>();

export function getScheme(): Scheme {
  return scheme;
}

export function setScheme(next: Scheme) {
  if (next === scheme) return;
  scheme = next;
  try {
    if (next === "colorblind") localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // storage blocked: the choice still applies for this visit
  }
  listeners.forEach((f) => f());
}

function subscribe(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

export function useScheme(): Scheme {
  return useSyncExternalStore(subscribe, getScheme, getScheme);
}

export const tierColors = (s: Scheme = scheme) => TIER_SCALES[s];
export const tierColor = (tier: number, s: Scheme = scheme) => TIER_SCALES[s][tier - 1] ?? "#999";
