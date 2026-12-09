# NYC Stay Check

Enter an address or drop a pin anywhere in New York City and see how much **reported
violent-call activity** the surrounding blocks get, ranked against the rest of the city.
Built for travelers sizing up a short-term rental before they book.

**Live app:** https://kylermatheson.github.io/nyc-stay-check/

> Results describe NYPD calls for service, not confirmed crimes and not personal risk.
> Busy areas get more calls. Every result in the app says so.

## How it works

1. **Data:** one year (2025) of NYPD calls for service from NYC Open Data, filtered to
   82 locked violent call types (assault, robbery, firearm, knife, ShotSpotter, shots fired).
2. **Index:** calls counted per [H3](https://h3geo.org/) resolution-9 hexagon (about a block
   or two across). Only hexes crossed by a street are ranked, so water and park interiors
   don't drag the citywide comparison down. Zero-call street hexes are kept.
3. **Area result:** each hex is scored on itself plus its six neighbors, which tolerates the
   fuzzy pins on rental listings. Percentile rank sets one of four tiers: Lower, Typical,
   Higher or Highest reported activity.
4. **App:** a static React + Leaflet site looks the point up with `h3-js` in the browser.
   No backend, no accounts, no analytics.

## Repo layout

| Folder | What's in it |
| --- | --- |
| [`pipeline/`](pipeline/) | R scripts that download the data and build the index (`hexes.json`, `meta.json`) |
| [`app/`](app/) | Vite + React + TypeScript web app that reads the pipeline output |
| [`analysis/`](analysis/) | The original Quarto exploration (`report.qmd`) the app grew out of |
| [`docs/`](docs/) | Product requirements (PRD) |
| [`data/`](data/) | Raw downloads (git-ignored) and small processed outputs |

## Run it

**App** (uses the committed data in `app/public/data/`):

```bash
cd app
npm install
npm run dev     # local dev server
npm test        # lookup, geocoder throttle, method page checks
npm run build   # static site in app/dist/
```

Every push to `main` that touches `app/` runs the tests, builds the site and deploys it to
GitHub Pages (`.github/workflows/deploy.yml`).

**Pipeline** (R 4.6.1 via `rig`, packages via `renv`):

```r
renv::restore()
```

```bash
for s in 01_call_types 02_lock_filter 03_download 04_index 05_check; do
  Rscript pipeline/$s.R || break
done
```

Set `SOCRATA_APP_TOKEN` to a free NYC Open Data app token to avoid throttling.
See [`pipeline/README.md`](pipeline/README.md) for the method details.

## Limits

- Calls for service include unfounded, duplicate and mislocated reports.
- Police call volume partly reflects where policing and reporting happen.
- Tourist areas are overstated because counts aren't normalized by foot traffic.
- One-year snapshot; the date range is shown on every result.
- Geocoding uses OpenStreetMap's public Nominatim server, fine for a demo but not for
  heavy traffic.

## Credits

Data: [NYC Open Data](https://opendata.cityofnewyork.us/) (NYPD Calls for Service),
© [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
Started as a data wrangling and visualization project, then rebuilt as a standalone app.
