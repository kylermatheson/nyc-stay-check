// Shapes of the files the R pipeline writes to public/data/ (one set per city).
import type { City } from "./cities";

export interface Hex {
  h3: string;
  calls: number; // single hex
  area_calls: number; // hex + indexed k-ring-1 neighbors
  area_cells: number;
  area_pct: number; // share of indexed hexes with a strictly lower area value
  area_pct_higher: number; // share with a strictly higher area value (not 100 - area_pct: ties)
  area_tier: number; // 1..4
  hex_pct: number;
  hex_tier: number; // 1..4
}

export interface Meta {
  generated_at: string;
  date_range: { start: string; end: string };
  source: { name: string; publisher: string; dataset_id: string; url: string; downloaded_at: string };
  filter: {
    description: string;
    categories: string[];
    call_types: { typ_desc: string; category: string; calls: number }[];
  };
  h3: { resolution: number; k_ring: number; mean_hex_area_km2: number };
  index: {
    street_types: string[];
    street_sample_m: number;
    call_locations: number;
    street_source: string;
    boundary_source: string;
  };
  tiers: {
    method: string;
    fields: { area_pct: string; area_pct_higher: string };
    breaks_pct: number[];
    labels: string[];
    area_rate_cutoffs: number[];
    hex_calls_cutoffs: number[];
  };
  counts: {
    citywide_total_calls: number;
    violent_calls_downloaded: number;
    violent_calls_missing_coords: number;
    violent_calls_outside_nyc: number; // outside the city's land, whatever the city
    violent_calls_indexed: number;
    violent_calls_by_category: Record<string, number>;
    hexes_indexed: number;
    hexes_with_street: number;
    hexes_call_only: number;
    hexes_zero_calls: number;
  };
}

export interface Attraction {
  name: string;
  borough: string;
  lat: number;
  lng: number;
}

export interface Places {
  attraction_radius_m: number;
  attractions: Attraction[];
  borough_labels: { name: string; lat: number; lng: number }[];
}

// [lat, lng, calls at that coordinate]
export type CallPoint = [number, number, number];

export interface AppData {
  city: City;
  meta: Meta;
  hexes: Map<string, Hex>;
  boundary: GeoJSON.FeatureCollection;
  places: Places;
}

export type Lookup =
  | { kind: "result"; lat: number; lng: number; cell: string; hex: Hex; usedNearest: boolean; label?: string }
  | { kind: "outside"; lat: number; lng: number; label?: string }
  | { kind: "no-street-nearby"; lat: number; lng: number; label?: string };
