# data/

Pipeline inputs and caches. Nothing in `data/raw/` is committed.

- `raw/` (git-ignored): the NYPD calls-for-service extract and the citywide total, written by
  `pipeline/03_download.R` from NYC Open Data dataset
  [`d6zx-ckhd`](https://data.cityofnewyork.us/d/d6zx-ckhd).
- `processed/`: small outputs that are committed (`call_type_counts.csv`, `phase0_check.csv`)
  and large caches that are not (OSM streets `.rds`, borough boundaries).

If the raw extract is missing, `pipeline/04_index.R` stops with an error. It never substitutes
sample data. All paths are built with `here::here()` from the repo root.
