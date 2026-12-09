import { useEffect, useState } from "react";
import { setScheme, tierColor, useScheme } from "../lib/colors";
import { pct } from "../lib/format";
import type { Meta } from "../lib/types";

const PHONE = "(max-width: 480px)";

export type LayerKey = "streets" | "hexes" | "calls" | "attractions" | "boroughs";
export type LayerState = Record<LayerKey, boolean>;

export const LAYER_NAMES: Record<LayerKey, string> = {
  streets: "OpenStreetMap streets",
  hexes: "Activity index (hexes)",
  calls: "Individual violent calls",
  attractions: "Major attractions",
  boroughs: "Borough labels",
};

// On load only the street map is on; the other layers are opt-in from the Layers menu.
export const DEFAULT_LAYERS: LayerState = { streets: true, hexes: false, calls: false, attractions: false, boroughs: false };

export function LayerToggles({ layers, onChange }: { layers: LayerState; onChange: (l: LayerState) => void }) {
  const [open, setOpen] = useState(false); // collapsed by default on every screen size
  const scheme = useScheme();
  const colorblind = scheme === "colorblind";
  return (
    <div className="map-control layers">
      <button type="button" className="control-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        Layers {open ? "▾" : "▸"}
      </button>
      {open && (
        <fieldset>
          <legend className="sr-only">Map layers</legend>
          {(Object.keys(LAYER_NAMES) as LayerKey[]).map((k) => (
            <label key={k}>
              <input type="checkbox" checked={layers[k]} onChange={(e) => onChange({ ...layers, [k]: e.target.checked })} />
              {LAYER_NAMES[k]}
            </label>
          ))}
          {/* Spec P0-4: swaps every tier color at once (map, legend, card, gauge). */}
          <div className="scheme-row">
            <span id="scheme-label">Colorblind-friendly colors</span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={colorblind}
              aria-labelledby="scheme-label"
              onClick={() => setScheme(colorblind ? "default" : "colorblind")}
            />
          </div>
        </fieldset>
      )}
    </div>
  );
}

// Legend runs from fewer to more reported calls in the active tier scale (spec P0-4).
// Bands and values come from meta.json.
export function Legend({ meta }: { meta: Meta }) {
  const scheme = useScheme();
  // Open by default on wider screens, collapsed on phones; the header toggles it.
  // Follows the width live too (rotating a phone, resizing, DevTools device mode),
  // not just the width at page load.
  const [open, setOpen] = useState(() => !window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const f = (e: MediaQueryListEvent) => setOpen(!e.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  const b = meta.tiers.breaks_pct;
  const c = meta.tiers.area_rate_cutoffs;
  const fmt = (x: number) => x.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const rows = meta.tiers.labels.map((label, i) => {
    const lo = i === 0 ? null : b[i - 1];
    const hi = i < b.length ? b[i] : null;
    const range = lo === null ? `below ${pct(hi!)}` : hi === null ? `top ${pct(100 - lo)}` : `${pct(lo)} to ${pct(hi)}`;
    const value =
      i === 0 ? `under ${fmt(c[0])}` : i < c.length ? `${fmt(c[i - 1])} to ${fmt(c[i])}` : `${fmt(c[i - 1])} or more`;
    return { label, range, value, color: tierColor(i + 1, scheme) };
  });
  return (
    <div className="map-control legend">
      <button type="button" className="control-btn legend-title" aria-expanded={open} onClick={() => setOpen(!open)}>
        Legend {open ? "▾" : "▸"}
      </button>
      {open && (
        <div>
          <p className="legend-sub">Each hex's area: the block and its neighbors. {scheme === "colorblind" ? "Blue" : "Green"} = fewer reported violent calls,{" "}
            {scheme === "colorblind" ? "orange" : "red"} = more.</p>
          <ul>
            {rows.map((r) => (
              <li key={r.label}>
                <span className="swatch" style={{ background: r.color }} />
                <span>
                  <b>{r.label.replace(" reported activity", "")}</b>
                  <small>
                    {" "}
                    {r.range} of areas · {r.value} calls per block
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function FullscreenButton({ target }: { target: () => HTMLElement | null }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  if (!document.fullscreenEnabled) return null; // e.g. iPhone Safari; the map already fills the screen
  return (
    <button
      type="button"
      className="map-control control-btn fullscreen"
      onClick={() => (on ? document.exitFullscreen() : target()?.requestFullscreen())}
    >
      {on ? "Exit full screen" : "Full screen map"}
    </button>
  );
}
