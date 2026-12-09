# NYC Stay Check: web app (v1, P0-1 to P0-7)

Static Vite + React + TypeScript app. No backend, no analytics. It reads the
files the R pipeline writes to `public/data/` (`hexes.json`, `meta.json`,
`nyc_boundary.geojson`, `places.json`, `call_points.json`); run `../pipeline/04_index.R` to refresh them.

```bash
npm install
npm run dev      # local dev server
npm test         # lookup matches the R hand check (pipeline/05_check.R); geocoder throttle
npm run build    # static site in dist/
```

## How a lookup works

1. **Search** (`src/lib/geocode.ts`): Nominatim, on submit only, requests queued at least
   1.1 s apart. The first request is bounded to the NYC box; if it finds nothing, one
   unbounded request tells "outside NYC" apart from "not found".
   **Pin**: a map click skips geocoding and runs the same lookup.
2. **NYC check** (`src/lib/geo.ts`): point-in-polygon against the land boundary. Outside →
   "This app covers NYC only".
3. **Hex** (`src/lib/lookup.ts`): h3-js `latLngToCell` at the pipeline's resolution. If that
   hex has no street, the nearest indexed hex by grid distance (ties by H3 id, as in
   `05_check.R`), and the card says so.
4. **Card** (`src/components/ResultCard.tsx`): area tier and percentile (hex + k-ring-1),
   area call count, single-block count as secondary detail, and the caveat line with dates
   from `meta.json`.

## Map, method page, phone (P0-5 to P0-7)

- Layers menu: OpenStreetMap streets (the only layer on at load), activity index hexes (colored by area
  tier, light to dark as calls go up), individual violent calls (loaded on first use), major attractions,
  borough labels. Attractions and labels come from `pipeline/config.R` via `places.json`.
- Collapsible menus, each with a ▾/▸ arrow: the search panel (open by default; a new result reopens it), Layers (collapsed by default) and the legend (open by default, collapsed on phones). A full-screen button (hidden where the browser has no
  Fullscreen API, such as iPhone Safari).
- Method page at `#method`. `MethodPage.test.tsx` fails if the page shows a number that isn't in `meta.json`.
- Below 480 px the search and result panel becomes a bottom sheet, and the map keeps the pin above it.

## Map controls (zoom and locate me)

Leaflet only; the compass and 3D view are P2 (they need MapLibre). `src/components/ControlStack.tsx`:
zoom in, zoom out and locate me in one dark stack on the left edge (bottom left above full screen on
desktop, just above the bottom sheet on phones). Buttons are 44 × 44 px with `aria-label` and a focus
ring; zoom buttons disable at the min/max zoom; the map's + and - keys use Leaflet's keyboard handler.
Locate me (`src/lib/locate.ts`) takes one fix per tap (10 s timeout, no cached position, no tracking),
shows a blue dot and accuracy circle, and only runs the lookup when "Check this spot" is tapped. The
position stays in memory and is never stored, logged or sent.

Nominatim's public server is fine for development and a portfolio demo, not for public app
traffic (PRD open question).

