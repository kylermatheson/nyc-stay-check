// City / zoom in / zoom out / locate me, one stack on the map's left edge.
import { useEffect, useRef, useState } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import type { City } from "../lib/cities";
import { CityButton } from "./CityButton";

interface Props {
  city: City;
  onCity: (c: City) => void;
  locating: boolean;
  onLocate: () => void;
}

export function ControlStack({ city, onCity, locating, onLocate }: Props) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  const ref = useRef<HTMLDivElement>(null);

  // Keep clicks and scrolls on the buttons from reaching the map (no pin drop).
  useEffect(() => {
    if (!ref.current) return;
    L.DomEvent.disableClickPropagation(ref.current);
    L.DomEvent.disableScrollPropagation(ref.current);
  }, []);

  useEffect(() => {
    const f = () => setZoom(map.getZoom());
    map.on("zoomend", f);
    return () => {
      map.off("zoomend", f);
    };
  }, [map]);

  const atMax = zoom >= map.getMaxZoom();
  const atMin = zoom <= map.getMinZoom();

  return (
    <div className="ctl-stack" ref={ref}>
      <CityButton city={city} onCity={onCity} />
      <div className="ctl-group">
        <button type="button" className="ctl" aria-label="Zoom in" title="Zoom in" disabled={atMax} onClick={() => map.zoomIn(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        <span className="ctl-divider" aria-hidden="true" />
        <button type="button" className="ctl" aria-label="Zoom out" title="Zoom out" disabled={atMin} onClick={() => map.zoomOut(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
        </button>
      </div>
      <button
        type="button"
        className="ctl ctl-solo"
        aria-label={locating ? "Finding your location" : "Show my location"}
        title="Show my location"
        aria-busy={locating}
        disabled={locating}
        onClick={onLocate}
      >
        {locating ? (
          <span className="spinner" aria-hidden="true" />
        ) : (
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
        )}
      </button>
    </div>
  );
}
