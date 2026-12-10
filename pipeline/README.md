# NYC Stay Check: data pipeline (Phase 0)

Turns police calls for service into the location index the React app reads.
One pipeline serves every city:

- `config.R` holds the shared method (date range, H3 resolution, tier bands, street types) and the helpers.
- `cities/<city>.R` holds everything specific to one city: dataset and field names, boundary, UTM zone, the
  violent-type rule, landmarks, Phase 0 test locations and file paths.

Every script takes the city as its first argument and defaults to `nyc`
(`Rscript pipeline/04_index.R nyc`). Adding a city means adding a city file and
running the steps below for it; the scripts don't change. A new city's files
go to `data/raw/<city>/`, `data/processed/<city>/`, `pipeline/violent_types_<city>.csv`
and `app/public/data/<city>/`. NYC keeps its original paths, shown below,
until the app loads data per city.

Run from the project root, in order:

| Script | What it does | Output |
| --- | --- | --- |
| `01_call_types.R` | Counts every `typ_desc` for the date range, a month at a time (Socrata times out on a full-year aggregate) | `data/processed/call_type_counts.csv` |
| `02_lock_filter.R` | Locks the violent-call filter to exact call types | `pipeline/violent_call_types.csv` (committed) |
| `03_download.R` | Downloads only those call types, paged by 50,000, deduped by `cad_evnt_id`; records the citywide total | `data/raw/` (git-ignored) |
| `04_index.R` | OSM streets for all five boroughs (cached), street hexes, counts, k-ring-1 area values, percentiles and tiers | `app/public/data/hexes.json`, `meta.json`, `nyc_boundary.geojson` |
| `05_check.R` | Phase 0 gate: recounts 14 test locations from the raw CSV by polygon test and compares with `hexes.json` | `data/processed/phase0_check.csv` |

```bash
for s in 01_call_types 02_lock_filter 03_download 04_index 05_check; do Rscript pipeline/$s.R nyc || break; done
```

An optional `SOCRATA_APP_TOKEN` environment variable avoids throttling. If the
raw extract is missing, `04_index.R` stops; it never substitutes sample data.

## Method choices (NYC)

- **Filter:** assault, robbery, firearm, knife, ShotSpotter and shots-fired types; FAMILY and CHILD ABUSE (domestic) types left out. 82 call types.
- **Index:** every res-9 hex on NYC land crossed by an OSM street (motorways, footways, service roads, bridges and tunnels excluded), including zero-call hexes, plus 62 land hexes that had calls but no street, so no call inside NYC is dropped.
- **Area value:** mean calls per indexed hex over the hex and its 6 neighbors. A mean rather than a sum, so waterfront hexes with fewer indexed neighbors aren't ranked low just for that.
- **Percentile:** share of indexed hexes with a strictly lower value. **Tiers:** below p25 Lower, p25 to p75 Typical, p75 to p90 Higher, p90 and up Highest.

## Method choices (San Francisco)

Same index, area value, percentile and tiers as NYC; only the inputs differ.

- **Source:** [Law Enforcement Dispatched Calls for Service: Closed](https://data.sf.gov/d/2zdj-bwza) (`2zdj-bwza`), PDDL 1.0. 606,762 calls in 2025.
- **Call type:** the original call type (`call_type_original_desc`), the one the dispatcher picked from the call, which matches what NYC's `typ_desc` records. The final type is kept in the raw extract only.
- **Filter:** assault and battery, aggravated assault / ADW, fights with weapons, robbery and strongarm robbery, person with a gun, shots fired, shootings, person with a knife, stabbings and ShotSpotter. Left out: fights without a weapon, holdup alarms, and domestic (DV), child-abuse (CA) and elder-abuse (EA) variants, as NYC leaves out FAMILY and CHILD ABUSE types. Sexual assault is left out because SF publishes no location for it. 24 call types, 19,006 calls (`violent_types_sf.csv`).
- **Locations:** snapped by SF to the nearest intersection, so the single-block count isn't shown in the app (multi-city spec P0-6). 563 sensitive calls carry no location and are dropped.
- **Boundary:** DataSF Analysis Neighborhoods (`j2bu-swwd`), merged: the city limits on land, Treasure Island included, the Farallon Islands not. 1,118 hexes indexed.
- **Phase 0:** 14 test locations (`cities/sf.R`), all matching the raw recount.

## hexes.json fields

`h3`, `calls` (single hex), `area_calls` and `area_cells` (hex + indexed neighbors), `area_pct` and `area_tier` (headline), `hex_pct` and `hex_tier` (secondary detail). Tiers are 1 to 4; labels are in `meta.json`.
