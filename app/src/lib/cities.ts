// The covered cities (multi-city spec). Each city's data comes from its own
// run of the R pipeline (pipeline/cities/<id>.R) and is ranked only against
// itself: nothing here compares one city with another.

export type CityId = "nyc" | "sf";

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface City {
  id: CityId;
  name: string; // "New York City"
  short: string; // "NYC", for tight spots such as the city button
  menuName: string; // name in the city list
  // Folder under public/data/. NYC's files sit at the top level until they move
  // into a folder of their own.
  dataDir: string;
  boundaryFile: string;
  // Box around the city limits, for bounding geocoder results and telling
  // which city a search hit falls in.
  bounds: Bounds;
  view: { center: [number, number]; zoom: number };
  // Spec P0-5: every headline names the city it ranks against.
  areas: string; // "NYC areas", "areas in San Francisco"
  source: string; // for the caveat: "Based on <source>, <dates>."
  searchLabel: string;
  searchExample: string; // shown when a search finds nothing
  districtNoun: string; // attraction popups: "Borough: Manhattan"
  publisher: { name: string; url: string }; // credited under the search box, every city at once
  airbnbPlace: string; // Airbnb's search path for the city, e.g. "New-York--NY"
  // Spec P0-6: the single-block count needs exact call locations. SF and
  // Chicago snap locations to intersections or blocks, so it is NYC only.
  blockDetail: boolean;
}

export const CITIES: City[] = [
  {
    id: "nyc",
    name: "New York City",
    short: "NYC",
    menuName: "New York",
    dataDir: "",
    boundaryFile: "nyc_boundary.geojson",
    bounds: { west: -74.2591, south: 40.4774, east: -73.7004, north: 40.9176 },
    view: { center: [40.7, -73.95], zoom: 11 },
    areas: "NYC areas",
    source: "NYPD calls for service",
    searchLabel: "NYC address, cross street or place",
    searchExample: '"Brooklyn, NY 11215"',
    districtNoun: "Borough",
    publisher: { name: "NYC Open Data", url: "https://data.cityofnewyork.us/d/d6zx-ckhd" },
    airbnbPlace: "New-York--NY",
    blockDetail: true,
  },
  {
    id: "sf",
    name: "San Francisco",
    short: "SF",
    menuName: "San Francisco",
    dataDir: "sf/",
    boundaryFile: "boundary.geojson",
    bounds: { west: -122.5149, south: 37.7081, east: -122.357, north: 37.8333 },
    view: { center: [37.7599, -122.4443], zoom: 12 },
    areas: "areas in San Francisco",
    source: "San Francisco police dispatched calls for service",
    searchLabel: "San Francisco address, cross street or place",
    searchExample: '"Mission St & 16th St, San Francisco"',
    districtNoun: "Neighborhood",
    publisher: { name: "DataSF", url: "https://data.sf.gov/d/2zdj-bwza" },
    airbnbPlace: "San-Francisco--CA",
    blockDetail: false,
  },
];

export const DEFAULT_CITY = CITIES[0];

export function cityById(id: string | null | undefined): City | undefined {
  return CITIES.find((c) => c.id === id);
}

export function inBounds(b: Bounds, lat: number, lng: number): boolean {
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}

// The covered city whose box holds a point, if any. The caller still checks
// that city's land boundary.
export function cityAt(lat: number, lng: number): City | undefined {
  return CITIES.find((c) => inBounds(c.bounds, lat, lng));
}

// "New York City and San Francisco"
export function coveredList(): string {
  const names = CITIES.map((c) => c.name);
  return names.length <= 2 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
