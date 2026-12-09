# NYC Stay Check: data pipeline (Phase 0)

Turns NYPD calls for service into the location index the React app reads.
Settings (date range, H3 resolution, tier bands, street types) live in `config.R`.

Run from the project root, in order:

| Script | What it does | Output |
| --- | --- | --- |
| `01_call_types.R` | Counts every `typ_desc` for the date range, a month at a time (Socrata times out on a full-year aggregate) | `data/processed/call_type_counts.csv` |
| `02_lock_filter.R` | Locks the violent-call filter to exact call types | `pipeline/violent_call_types.csv` (committed) |
| `03_download.R` | Downloads only those call types, paged by 50,000, deduped by `cad_evnt_id`; records the citywide total | `data/raw/` (git-ignored) |
| `04_index.R` | OSM streets for all five boroughs (cached), street hexes, counts, k-ring-1 area values, percentiles and tiers | `app/public/data/hexes.json`, `meta.json`, `nyc_boundary.geojson` |
| `05_check.R` | Phase 0 gate: recounts 14 test locations from the raw CSV by polygon test and compares with `hexes.json` | `data/processed/phase0_check.csv` |

```bash
for s in 01_call_types 02_lock_filter 03_download 04_index 05_check; do Rscript pipeline/$s.R || break; done
```

An optional `SOCRATA_APP_TOKEN` environment variable avoids throttling. If the
raw extract is missing, `04_index.R` stops; it never substitutes sample data.

## Method choices

- **Filter:** assault, robbery, firearm, knife, ShotSpotter and shots-fired types; FAMILY and CHILD ABUSE (domestic) types left out. 82 call types.
- **Index:** every res-9 hex on NYC land crossed by an OSM street (motorways, footways, service roads, bridges and tunnels excluded), including zero-call hexes, plus 62 land hexes that had calls but no street, so no call inside NYC is dropped.
- **Area value:** mean calls per indexed hex over the hex and its 6 neighbors. A mean rather than a sum, so waterfront hexes with fewer indexed neighbors aren't ranked low just for that.
- **Percentile:** share of indexed hexes with a strictly lower value. **Tiers:** below p25 Lower, p25 to p75 Typical, p75 to p90 Higher, p90 and up Highest.

## hexes.json fields

`h3`, `calls` (single hex), `area_calls` and `area_cells` (hex + indexed neighbors), `area_pct` and `area_tier` (headline), `hex_pct` and `hex_tier` (secondary detail). Tiers are 1 to 4; labels are in `meta.json`.
