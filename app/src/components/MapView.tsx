import { useEffect, useRef } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Pane, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { tierColor, useScheme } from "../lib/colors";
import type { City } from "../lib/cities";
import type { AppData, Lookup } from "../lib/types";
import type { Compared, Letter } from "../lib/compare";
import { areaRadiusM } from "../lib/lookup";
import { AttractionsLayer, CallsLayer, HexLayer } from "./MapLayers";
import type { LayerState } from "./MapControls";
import { ControlStack } from "./ControlStack";

export interface Located {
  lat: number;
  lng: number;
  accuracy: number;
}

// Leaflet's default marker images break under bundlers; use a plain dot.
const pinIcon = L.divIcon({ className: "pin", iconSize: [18, 18], iconAnchor: [9, 9] });

// Compare spec P0-3: neutral lettered pins (dark pin, white letter) in both color schemes.
const letterIcons = new Map<Letter, L.DivIcon>();
export function letterIcon(letter: Letter): L.DivIcon {
  let icon = letterIcons.get(letter);
  if (!icon) {
    icon = L.divIcon({
      className: "letter-pin",
      html: `<span>${letter}</span>`,
      iconSize: [26, 34],
      iconAnchor: [13, 34],
    });
    letterIcons.set(letter, icon);
  }
  return icon;
}

function ClickToPin({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

// Spec P0-4: picking a city flies the map there. Skipped on first render, where
// the map already opens on the city.
function CityView({ city }: { city: City }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    map.flyTo(city.view.center, city.view.zoom, { duration: 0.8 });
  }, [city, map]);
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
  compared: Compared[];
  locating: boolean;
  onCity: (c: City) => void;
  onLocate: () => void;
  onPick: (lat: number, lng: number) => void;
}

export function MapView({ data, lookup, layers, located, compared, locating, onCity, onLocate, onPick }: Props) {
  const result = lookup?.kind === "result" ? lookup : null;
  // One circle for the area, centered on the pin: its fill is the area's tier (the group mean), not per-hex colors.
  const radiusM = result ? areaRadiusM(data, result.cell) : null;
  const scheme = useScheme();

  return (
    <MapContainer center={data.city.view.center} zoom={data.city.view.zoom} minZoom={9} maxZoom={19} className="map" zoomControl={false} preferCanvas>
      {layers.streets && (
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
      )}
      <TrackSize />
      <ClickToPin onPick={onPick} />
      <CityView city={data.city} />
      <FlyTo lookup={lookup} />
      <FlyTo lookup={located} />
      <ControlStack city={data.city} onCity={onCity} locating={locating} onLocate={onLocate} />
      {layers.hexes && <HexLayer data={data} />}
      {layers.calls && <CallsLayer city={data.city} />}
      {layers.attractions && <AttractionsLayer data={data} />}
      {result && radiusM && (
        // Own pane above the overlay pane (400), so the hex layer's canvas, added later, can't cover it.
        <Pane name="focus" style={{ zIndex: 450 }}>
          <Circle
            center={[result.lat, result.lng]}
            radius={radiusM}
            pathOptions={{
              color: "#1f2933",
              weight: 2.5,
              fillColor: tierColor(result.hex.area_tier, scheme),
              fillOpacity: 0.45,
            }}
            interactive={false}
          />
        </Pane>
      )}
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
      {/* Compared pins draw no circle; only the current result's area does. */}
      {compared.map((c) => (
        <Marker
          key={c.letter}
          position={[c.lookup.lat, c.lookup.lng]}
          icon={letterIcon(c.letter)}
          interactive={false}
          keyboard={false}
          title={`Location ${c.letter}`}
          zIndexOffset={1000}
        />
      ))}
    </MapContainer>
  );
}
