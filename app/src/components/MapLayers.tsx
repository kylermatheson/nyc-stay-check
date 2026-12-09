// Map layers from report.qmd (PRD P0-5), drawn imperatively on one canvas
// renderer so thousands of hexes and call points stay fast.
import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { cellToBoundary } from "h3-js";
import { tierColor, useScheme } from "../lib/colors";
import { loadCallPoints } from "../lib/data";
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
export function CallsLayer() {
  const map = useMap();
  useEffect(() => {
    let cancelled = false;
    // Own pane under the overlay pane, so hexes, attractions and the result stay on top.
    if (!map.getPane("calls")) map.createPane("calls").style.zIndex = "390";
    const callRenderer = L.canvas({ padding: 0.5, pane: "calls" });
    const g = L.layerGroup().addTo(map);
    loadCallPoints().then((pts) => {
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
  }, [map]);
  return null;
}

export function AttractionsLayer({ data }: { data: AppData }) {
  useLayer(() => {
    const g = L.layerGroup();
    for (const a of data.places.attractions) {
      L.circleMarker([a.lat, a.lng], {
        renderer,
        radius: 6,
        color: "#b22222",
        weight: 2,
        fillColor: "#fff",
        fillOpacity: 1,
        bubblingMouseEvents: false,
      })
        .bindPopup(`<b>${a.name}</b><br>Borough: ${a.borough}`)
        .addTo(g);
    }
    return g;
  }, [data]);
  return null;
}

export function BoroughLabels({ data }: { data: AppData }) {
  useLayer(() => {
    const g = L.layerGroup();
    for (const b of data.places.borough_labels) {
      L.marker([b.lat, b.lng], {
        interactive: false,
        keyboard: false,
        zIndexOffset: 1000,
        icon: L.divIcon({ className: "boro-label", html: `<span>${b.name}</span>`, iconSize: [0, 0] }),
      }).addTo(g);
    }
    return g;
  }, [data]);
  return null;
}
