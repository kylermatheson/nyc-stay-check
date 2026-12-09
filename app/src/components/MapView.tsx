import { useEffect } from "react";
import { Circle, CircleMarker, MapContainer, TileLayer, Marker, Polygon, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { cellToBoundary } from "h3-js";
import { tierColor, useScheme } from "../lib/colors";
import type { AppData, Lookup } from "../lib/types";
import { areaCells } from "../lib/lookup";
import { AttractionsLayer, BoroughLabels, CallsLayer, HexLayer } from "./MapLayers";
import type { LayerState } from "./MapControls";
import { ControlStack } from "./ControlStack";

export interface Located {
  lat: number;
  lng: number;
  accuracy: number;
}

// Leaflet's default marker images break under bundlers; use a plain dot.
const pinIcon = L.divIcon({ className: "pin", iconSize: [18, 18], iconAnchor: [9, 9] });

function ClickToPin({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

function FlyTo({ lookup }: { lookup: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!lookup) return;
    const zoom = Math.max(map.getZoom(), 15);
    // On phones the result sheet covers the bottom of the map: center the pin in the part still visible.
    const sheet = document.querySelector<HTMLElement>(".panel");
    const mapRect = map.getContainer().getBoundingClientRect();
    const covered = sheet && sheet.getBoundingClientRect().left <= mapRect.left + 1
      ? Math.max(0, mapRect.bottom - sheet.getBoundingClientRect().top)
      : 0;
    const target = map.unproject(map.project([lookup.lat, lookup.lng], zoom).add([0, covered / 2]), zoom);
    map.flyTo(target, zoom, { duration: 0.6 });
  }, [lookup, map]);
  return null;
}

// Keep Leaflet in step with its container (window resizes, panes, full screen, rotation).
function TrackSize() {
  const map = useMap();
  useEffect(() => {
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(map.getContainer());
    return () => ro.disconnect();
  }, [map]);
  return null;
}

interface Props {
  data: AppData;
  lookup: Lookup | null;
  layers: LayerState;
  located: Located | null;
  locating: boolean;
  onLocate: () => void;
  onPick: (lat: number, lng: number) => void;
}

export function MapView({ data, lookup, layers, located, locating, onLocate, onPick }: Props) {
  const result = lookup?.kind === "result" ? lookup : null;
  const area = result ? areaCells(data, result.cell) : [];
  const scheme = useScheme();

  return (
    <MapContainer center={[40.7, -73.95]} zoom={11} minZoom={9} maxZoom={19} className="map" zoomControl={false} preferCanvas>
      {layers.streets && (
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
      )}
      <TrackSize />
      <ClickToPin onPick={onPick} />
      <FlyTo lookup={lookup} />
      <FlyTo lookup={located} />
      <ControlStack locating={locating} onLocate={onLocate} />
      {layers.hexes && <HexLayer data={data} />}
      {layers.calls && <CallsLayer />}
      {layers.attractions && <AttractionsLayer data={data} />}
      {layers.boroughs && <BoroughLabels data={data} />}
      {area.map((c) => (
        <Polygon
          key={c}
          positions={cellToBoundary(c)}
          pathOptions={{
            color: "#1f2933",
            weight: c === result!.cell ? 3 : 1.2,
            fillColor: tierColor(result!.hex.area_tier, scheme),
            fillOpacity: 0.25,
          }}
          interactive={false}
        />
      ))}
      {located && (
        <>
          <Circle
            center={[located.lat, located.lng]}
            radius={located.accuracy}
            pathOptions={{ color: "#1a73e8", weight: 1, fillColor: "#1a73e8", fillOpacity: 0.12 }}
            interactive={false}
          />
          <CircleMarker
            center={[located.lat, located.lng]}
            radius={8}
            pathOptions={{ color: "#fff", weight: 3, fillColor: "#1a73e8", fillOpacity: 1 }}
            interactive={false}
          />
        </>
      )}
      {lookup && <Marker position={[lookup.lat, lookup.lng]} icon={pinIcon} interactive={false} />}
    </MapContainer>
  );
}
