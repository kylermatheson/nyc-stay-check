// Map layers from report.qmd (PRD P0-5), drawn imperatively on one canvas
// renderer so thousands of hexes and call points stay fast.
import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { cellToBoundary } from "h3-js";
import { tierColor, useScheme } from "../lib/colors";
import type { City } from "../lib/cities";
import { loadCallPoints } from "../lib/data";
import { declutter } from "../lib/declutter";
import type { AppData } from "../lib/types";

const renderer = L.canvas({ padding: 0.5 });

// Add a layer while mounted.
function useLayer(make: () => L.Layer | null, deps: unknown[]) {
  const map = useMap();
  useEffect(() => {
    const layer = make();
    if (!layer) return;
    layer.addTo(map);
    return () => {
      layer.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, ...deps]);
}

// Every indexed hex, colored by its area tier in the active scale; redrawn when the scale changes.
export function HexLayer({ data }: { data: AppData }) {
  const scheme = useScheme();
  useLayer(() => {
    const g = L.layerGroup();
    for (const h of data.hexes.values()) {
      L.polygon(cellToBoundary(h.h3), {
        renderer,
        interactive: false, // clicks fall through to the map and run the lookup
        stroke: true,
        color: "#5f6b76",
        weight: 0.3,
        fillColor: tierColor(h.area_tier, scheme),
        fillOpacity: 0.55,
      }).addTo(g);
    }
    return g;
  }, [data, scheme]);
  return null;
}

// Calls grouped by reported coordinate, sized by count, as in the report.
export function CallsLayer({ city }: { city: City }) {
  const map = useMap();
  useEffect(() => {
    let cancelled = false;
    // Own pane under the overlay pane, so hexes, attractions and the result stay on top.
    if (!map.getPane("calls")) map.createPane("calls").style.zIndex = "390";
    const callRenderer = L.canvas({ padding: 0.5, pane: "calls" });
    const g = L.layerGroup().addTo(map);
    loadCallPoints(city).then((pts) => {
      if (cancelled) return;
      for (const [lat, lng, n] of pts) {
        L.circleMarker([lat, lng], {
          renderer: callRenderer,
          pane: "calls",
          radius: Math.min(10, 3 + 2 * Math.sqrt(n)),
          stroke: false,
          fillColor: "#102a72",
          fillOpacity: 0.7,
          bubblingMouseEvents: false,
        })
          .bindPopup(
            `<b>Reported violent-call location</b><br>Calls at this coordinate: ${n.toLocaleString("en-US")}<br><small>Several calls may share one point.</small>`,
          )
          .addTo(g);
      }
    });
    return () => {
      cancelled = true;
      g.remove();
    };
  }, [map, city]);
  return null;
}

export function AttractionsLayer({ data }: { data: AppData }) {
  const map = useMap();
  useEffect(() => {
    const g = L.layerGroup();
    const markers: L.CircleMarker[] = [];
    for (const a of data.places.attractions) {
      const m = L.circleMarker([a.lat, a.lng], {
        renderer,
        radius: 6,
        color: "#b22222",
        weight: 2,
        fillColor: "#fff",
        fillOpacity: 1,
        bubblingMouseEvents: false,
      })
        .bindPopup(`<b>${a.name}</b><br>${data.city.districtNoun}: ${a.borough}`)
        // Always-on name label beside the dot; clicks still go to the dot's popup.
        .bindTooltip(a.name, { permanent: true, direction: "right", offset: [8, 0], className: "attraction-label" })
        .addTo(g);
      markers.push(m);
    }
    const tidy = () => {
      const els = markers.map((m) => m.getTooltip()?.getElement());
      els.forEach((el) => el && (el.style.visibility = ""));
      const shown = declutter(els.map((el) => el?.getBoundingClientRect() ?? { left: 0, top: 0, right: 0, bottom: 0 }));
      els.forEach((el, i) => el && (el.style.visibility = shown[i] ? "" : "hidden"));
    };
    // Measure once the map has settled (after a zoom or the fly to a new city).
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tidy);
    };
    g.addTo(map);
    later();
    map.on("zoomend moveend", later);
    return () => {
      cancelAnimationFrame(frame);
      map.off("zoomend moveend", later);
      g.remove();
    };
  }, [map, data]);
  return null;
}
