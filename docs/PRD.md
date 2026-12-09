# PRD: NYC Stay Check

Dec 8, 2026 · @Kyle

## Summary

v1 turns the NYC violent-crime map from `report.qmd` into a standalone web app. A traveler enters a rental address or drops a pin and gets a plain-language read on reported violent-call activity nearby, ranked against the rest of NYC.

The report already works as a prototype for the core loop:

- **Data:** one year of geocoded NYPD calls for service, filtered to a violent proxy (assault, robbery, firearm, knife, ShotSpotter).
- **Index:** calls counted per Uber H3 resolution-9 hexagon (about 0.1 km², a block or two across).
- **UI:** Leaflet map with layer toggles, an address box geocoded through Nominatim, a nearest-cell lookup, a three-tier signal and nearby attractions within about a mile.

The main product decision: the app reports **relative activity** against the rest of NYC. The data counts police calls, not confirmed crimes or personal risk, and every result is worded that way.

Three method fixes come before any new feature (detail under Requirements):

1. Addresses in hexes with zero calls currently get a neighboring hex's count, because the lookup only holds hexes with at least one call.
2. The tier cutoff is a hard-coded 10 calls. The quartile index (`ntile`) is computed but never used.
3. A single hex is smaller than the fuzz on a listing's approximate location, so one hex can mislead.

## Problem statement

Travelers booking a short-term rental in NYC can't easily judge the area around a listing. Listings show photos and an approximate pin, and the exact address often stays hidden until after booking. Public crime data exists, but as raw records most visitors can't use.

Without a fast way to check, people fall back on price, photos or a neighborhood's reputation. That leads to stays where they feel uneasy, or to paying a premium to avoid areas that are fine.

Evidence so far is the author's own planning need plus the working prototype. No user research yet. That gap is an open question below.

## Goals

**User goals**

1. **Fast answer:** a visitor gets a location result within 30 seconds of landing, with no account or setup.
2. **Correct reading:** at least 80% of usability-test participants explain correctly what the result means: reported calls, ranked against NYC, not a promise about any one stay.
3. **Better decisions:** visitors use the app to compare listings, with at least 40% of test participants checking two or more locations.

**Project goals**

4. **Reproducible method:** the same location always returns the same result, and the method page documents every step from raw data to tier.
5. **Portfolio-ready:** the app is deployed at a public URL with the R pipeline in the repo, so it can be shown as a finished data product.

## Non-goals

- **No score that implies personal risk.** The data can't support it, and labeling whole neighborhoods carries real fairness and liability risk.
- **NYC only.** The pipeline is built around the NYPD data. Other cities each need their own data source.
- **No real-time data.** v1 uses one calendar year. Refreshes are a later pipeline job.
- **No booking-site integration or listing scraping.** It breaks those sites' terms of use, and users can paste an address or drop a pin themselves.
- **No accounts or saved history.** Nothing in the core loop needs them, and skipping them means no personal data to store.
- **No analytics or tracking scripts.** v1 metrics come from the usability test.

## User stories

**First-time NYC visitor** (primary)

- As a first-time visitor, I want to enter my rental's address and see how its area compares to the rest of NYC, so that I can decide whether to book.
- As a first-time visitor, I want the result in plain language with a short "what this means" note, so that I don't misread a raw number.
- As a first-time visitor, I want to see major attractions near the location, so that I can weigh activity against convenience.

**Traveler comparing a shortlist**

- As a traveler with 2–3 candidate listings, I want to check each one and see them side by side, so that I can pick between them.

**Traveler with only an approximate location**

- As a traveler whose listing shows only an approximate pin, I want to drop a pin or enter a cross street and get an area-level result, so that I can still judge it before booking.

**Data-literate skeptic**

- As a skeptical user, I want to see the data source, date range and method, so that I can judge how much to trust the result.

**Edge cases**

- As a user who enters an address outside NYC, I want a clear message that the app covers NYC only, so that I'm not shown a wrong result.
- As a user whose address isn't found, I want a hint (add a ZIP code or borough, or drop a pin), so that I can still get a result.
- As a user whose location had zero reported violent calls, I want to see "0, lowest tier", not a nearby hex's count.

## Data source

v1 uses [NYPD Calls for Service (Historic)](https://data.cityofnewyork.us/d/d6zx-ckhd) from NYC Open Data (dataset ID `d6zx-ckhd`). It covers 2018-01-01 to 2025-12-31, about 55 million rows. v1 uses calendar year 2025, the latest full year.

The raw file isn't in the repo: `data/` holds only a README. Get it like this:

1. **Check the call types first.** List every `typ_desc` value and its count, then lock the exact values that make up the violent filter:

   `https://data.cityofnewyork.us/resource/d6zx-ckhd.json?$select=typ_desc,count(*)&$where=incident_date between '2025-01-01T00:00:00' and '2025-12-31T23:59:59'&$group=typ_desc&$order=count(*) DESC&$limit=5000`
2. **Download only the rows v1 needs.** A full year is millions of rows, so filter on the server through the Socrata API rather than exporting the whole dataset:

   `https://data.cityofnewyork.us/resource/d6zx-ckhd.csv?$select=cad_evnt_id,incident_date,incident_time,boro_nm,typ_desc,latitude,longitude&$where=incident_date between '2025-01-01T00:00:00' and '2025-12-31T23:59:59' AND typ_desc in(<locked values from step 1>)&$order=cad_evnt_id&$limit=50000&$offset=0`
3. **Page through it.** Raise `$offset` by 50,000 until a page comes back with fewer rows. A free app token from an NYC Open Data account avoids throttling. In R, `httr` and `readr` are already in `renv.lock`.
4. **Save it** to `data/raw/nyc_nypd_calls_for_service_year_extract.csv`, the path `report.qmd` already reads. Add `data/raw/` to `.gitignore`.
5. **Get the citywide total separately.** The presentation's total-calls figure comes from a `$select=count(*)` query, not from downloading every call.

If the raw file is missing, the pipeline stops with an error. It never generates or substitutes sample data.

## Tech approach

- **Data pipeline: R.** The existing `report.qmd` code becomes a script that reads the raw CSV and writes two files to the app's `public/data/` folder: `hexes.json` (every hex and its counts, about 7,500 hexes for NYC at res 9) and `meta.json` (date range, call-type list, tier cutoffs, row counts).
- **Front end: React.** Vite + React + TypeScript, `react-leaflet` for the map (keeps the report's Leaflet setup) and `h3-js` for hex lookup and drawing.
- **No backend.** The app is static files on GitHub Pages, Netlify or Vercel.
- **Geocoding** runs in the browser against Nominatim on submit only (see P0-3).
- **No analytics or tracking scripts.**

## Requirements

v1 builds P0 only. P1 and P2 are listed so the design leaves room for them, and none of them ship in v1.

### P0: must have

**P0-1 Correct location index.** The index is computed in the R pipeline and exported as `hexes.json` and `meta.json` for the React app.

- [ ] The index holds every res-9 hex in NYC that contains at least one OpenStreetMap street segment, including hexes with 0 calls. Hexes with no street (open water, park interiors) are left out, so they don't pull the citywide comparison down.
- [ ] The pipeline pulls OSM streets for all five boroughs, not just Manhattan as `report.qmd` does now, and caches them in `data/processed/`.
- [ ] The app finds the hex that contains the point (h3-js `latLngToCell`), not the nearest hex centroid.
- [ ] Tiers come from the citywide distribution (percentile or quartile), not a fixed cutoff of 10.
- [ ] Given a point in a street hex with 0 calls, when the user searches, then the result shows 0 calls and the lowest tier. Given a point in a hex with no street, the app uses the nearest street hex and says so.

**P0-2 Area-level result.** The headline result covers the hex plus its ring of neighbors (H3 k-ring 1), so it tolerates approximate pins and smooths single-hex noise.

- [ ] The result card shows the area's percentile rank ("more reported violent calls than X% of NYC areas"), its tier and its call count.
- [ ] The single-hex count stays available as a secondary detail.

**P0-3 Search by address or pin.**

- [ ] An address, cross street or place name geocodes within NYC bounds.
- [ ] Clicking the map drops a pin and runs the same lookup.
- [ ] Outside NYC: show "This app covers NYC only" and no result.
- [ ] Not found: suggest adding a ZIP code or borough, or dropping a pin.
- [ ] Geocoding follows the provider's usage policy (for Nominatim: at most 1 request per second, no search-as-you-type, attribution shown).

**P0-4 Result wording.**

- [ ] Tier labels describe the level of reported activity, for example "Lower / Typical / Higher / Highest reported activity".
- [ ] Every result card carries one line: "Based on NYPD calls for service, {start date} to {end date}. Calls aren't confirmed crimes, and busy areas get more calls." The dates are the min and max `incident_date` in the data, written to `meta.json` by the pipeline and read by the app, never typed by hand.

**P0-5 Map.** Keep the report's map: hex layer, legend, layer toggles, borough labels, attractions, full screen.

- [ ] The legend reads in the obvious direction (darker or warmer = more calls). The current viridis scale makes lighter mean more.

**P0-6 Method page.** Data source, date range, the violent-call filter, the H3 resolution, how tiers are set and known limits. Every number on the page is read from `meta.json`.

**P0-7 Works on a phone.** Search and result card are usable at 375 px wide.

### P1: nice to have

- **Compare up to 3 locations** in a side-by-side table: tier, percentile, nearest attractions.
- **Breakdown by call type** (assault, robbery, firearm, knife, ShotSpotter) for the area.
- **Time-of-day pattern** for the area, from `incident_time`.
- **Shareable link** that encodes the pin with coordinates rounded to about 100 m, never the typed address.
- **Distance to the nearest subway station.**

### P2: future, design for it now

- **More years of data** and a trend view. Keep the pipeline parameterized by date range.
- **Normalization** by population or foot traffic, so busy tourist areas aren't overstated.
- **Other cities.** Keep the call-type filter and the boundary as config, not code.
- **NYPD complaint data** as a second, confirmed-report signal next to calls.

## Success metrics

All v1 metrics come from a moderated usability test with 5–8 participants who are planning or have recently taken an NYC trip. v1 has no analytics.

| Metric | Type | Target | Stretch | How measured |
| --- | --- | --- | --- | --- |
| Time from landing to first result | Leading | Median under 30 s | Under 15 s | Usability-test timing |
| Search success (valid NYC address returns a result) | Leading | 90% | 97% | Scripted test with 50 addresses across all 5 boroughs |
| Correct interpretation of the result | Leading | 80% of participants | 100% | Post-task question: "What does this result tell you?" |
| Participants who check 2+ locations | Leading | 40% | 60% | Shortlist task in the usability test |
| "Would use this when booking" | Lagging | 4 of 5 average | 4.5 | Post-test survey, 1–5 scale |

Evaluate right after the test round.

## Risks and data caveats

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Stigmatizing neighborhoods | Police call volume partly reflects where policing and reporting happen, so a "high" label can unfairly brand communities. | Relative activity wording, caveats on every result, method page. |
| Calls aren't crimes | Calls for service include unfounded, duplicate and mislocated reports. | Say so on the card. Consider complaint data as a second signal (P2). |
| Crowds inflate counts | Times Square and other tourist areas get many calls because of foot traffic, not higher per-person risk. | Caveat on every result card. Normalization is P2. |
| One-year snapshot | One year may not reflect current conditions. | Show the date range on every result. Plan refreshes. |
| Approximate listing pins | The exact address is often hidden before booking. | Area-level result (P0-2) and pin search. |
| Liability | Someone could rely on the result and have a bad experience. | Every card and the method page state that results describe reported activity only. |
| Brand names | A booking site's brand in the product name or logo could draw a complaint. | Neutral product name. |

## Open questions

| Question | Owner | Blocking? |
| --- | --- | --- |
| Is this a class deliverable, a portfolio piece or a public product? It sets the bar for hosting, geocoding and legal review. | Kyle / stakeholder | Yes |
| Which geocoder for a public deployment? Nominatim's public server isn't meant for app traffic. | Engineering | Yes, for public launch |
| Is 2025 the right year for v1, or should it match the year of the original class extract? | Kyle | No |
| Is H3 res 9 with a k-ring-1 neighborhood the right area size, or would res 8 read better? | Data | No |
| Should NYPD complaint data replace or sit beside calls for service? | Data | No |
| What tier labels and colors do test users read correctly? | Design | No, settle in the usability test |
| Do real travelers want this? Run 5 short interviews before building P1. | Kyle | No |

## Timeline and phasing

No hard deadline is set yet. If this is a class deliverable, the due date drives everything below.

1. **Phase 0, data and method (about 1 week).** Download 2025 data (see Data source). In R: add zero-call hexes, tiers from the distribution, k-ring area counts, export `hexes.json` and `meta.json`. Gate: the result for 10 test addresses matches a hand check.
2. **Phase 1, MVP (2–3 weeks).** P0-1 to P0-7 as a static React app. Gate: deployed at a URL and passes the 50-address search test.
3. **Phase 2, test and learn (1–2 weeks).** Usability test with 5–8 people and fix wording. Gate: interpretation of 80% or better. P1 starts only after this.
4. **Phase 3, public launch (optional).** Production geocoder, disclaimer review, and a decision on whether to add analytics. Only if the open question on product scope says public.
