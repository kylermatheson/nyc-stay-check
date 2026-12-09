# Step 5 (Phase 0 gate): hand-check the exported index at 10 test locations.
# Counts are recomputed straight from the raw CSV with point-in-polygon tests
# on the hex outlines, independent of the point_to_cell path 04_index.R uses,
# then compared with hexes.json. Edge cases from the PRD are checked too.
# Coordinates are fixed (no geocoding) so the check is reproducible.
# Output: data/processed/phase0_check.csv; stops with an error on any mismatch.

source(here::here("pipeline", "config.R"))
suppressPackageStartupMessages({
  library(sf)
  library(h3jsr)
})
sf_use_s2(FALSE)

hexes <- fromJSON(file.path(cfg$paths$out_dir, "hexes.json"))
boundary <- st_read(file.path(cfg$paths$out_dir, "nyc_boundary.geojson"), quiet = TRUE)
raw <- read_csv(cfg$paths$raw, show_col_types = FALSE) |>
  st_as_sf(coords = c("longitude", "latitude"), crs = 4326)

tests <- tribble(
  ~label,                               ~lat,     ~lng,      ~expect,
  "Empire State Building, Manhattan",   40.7484,  -73.9857,  "indexed",
  "Times Square, Manhattan",            40.7580,  -73.9855,  "indexed",
  "Grand Central, Manhattan",           40.7527,  -73.9772,  "indexed",
  "7th Ave & 9th St, Park Slope",       40.6672,  -73.9810,  "indexed",
  "Bedford Ave L, Williamsburg",        40.7171,  -73.9566,  "indexed",
  "30th Ave & Steinway St, Astoria",    40.7656,  -73.9150,  "indexed",
  "Main St & Roosevelt Ave, Flushing",  40.7596,  -73.8303,  "indexed",
  "Yankee Stadium, Bronx",              40.8296,  -73.9262,  "indexed",
  "Fordham Rd & Grand Concourse",       40.8622,  -73.8977,  "indexed",
  "St. George Ferry Terminal, SI",      40.6437,  -74.0733,  "indexed",
  # Indexed through the 86th St Transverse and East Drive (a car-free drive,
  # tagged pedestrian in OSM), so it has 0 calls but stays in the index.
  "Central Park, Great Lawn",           40.7813,  -73.9665,  "indexed",
  # Park interior with no street: falls back to the nearest street hex.
  "Central Park, Turtle Pond",          40.7770,  -73.9690,  "nearest",
  "Hudson River (open water)",          40.7600,  -74.0100,  "outside",
  "Hoboken, NJ",                        40.7440,  -74.0324,  "outside"
)

# Count raw calls inside a set of hex outlines, by polygon test.
calls_in <- function(cells) {
  if (!length(cells)) return(0L)
  poly <- st_union(cell_to_polygon(cells))
  sum(lengths(st_intersects(raw, poly)) > 0)
}

# Nearest indexed hex by grid distance: what the app does for a point in a hex
# with no street (P0-1).
nearest_indexed <- function(cell, max_k = 10) {
  for (k in 1:max_k) {
    ring <- get_ring(cell, ring_size = k)[[1]]
    hit <- intersect(ring, hexes$h3)
    if (length(hit)) return(sort(hit)[1])
  }
  NA_character_
}

check_point <- function(label, lat, lng, expect) {
  pt <- st_sfc(st_point(c(lng, lat)), crs = 4326)
  in_nyc <- lengths(st_intersects(pt, boundary)) > 0
  cell <- point_to_cell(pt, res = cfg$h3_res)
  used <- if (cell %in% hexes$h3) cell else if (in_nyc) nearest_indexed(cell) else NA_character_
  row <- hexes[hexes$h3 %in% used, ]

  if (!in_nyc) {
    return(tibble(label, cell, in_nyc, used_cell = NA_character_, note = "NYC only message",
                  calls = NA, calls_check = NA, area_calls = NA, area_check = NA,
                  area_pct = NA, pct_check = NA, area_pct_higher = NA, higher_check = NA,
                  area_tier = NA, hex_tier = NA,
                  pass = expect == "outside"))
  }

  nb <- intersect(get_disk(used, ring_size = cfg$k_ring)[[1]], hexes$h3)
  area_check <- calls_in(nb)
  rate <- row$area_calls / row$area_cells
  all_rates <- hexes$area_calls / hexes$area_cells
  pct_check <- floor(100 * mean(all_rates < rate - 1e-9))
  higher_check <- floor(100 * mean(all_rates > rate + 1e-9))

  calls_check <- calls_in(used)
  tibble(
    label, cell, in_nyc, used_cell = used,
    note = if (used == cell) "in index" else "nearest street hex",
    calls = row$calls, calls_check,
    area_calls = row$area_calls, area_check,
    area_pct = row$area_pct, pct_check,
    area_pct_higher = row$area_pct_higher, higher_check,
    area_tier = row$area_tier, hex_tier = row$hex_tier,
    pass = expect != "outside" && calls == calls_check && area_calls == area_check &&
      area_pct == pct_check && area_pct_higher == higher_check && length(nb) == row$area_cells &&
      (expect != "indexed" || used == cell) &&
      (expect != "nearest" || used != cell)
  )
}

results <- purrr::pmap_dfr(tests, check_point)

# Zero-call rule (P0-1): every zero-call hex is the lowest hex tier and truly
# has no calls in the raw data. Spot-check 20 of them by polygon test.
set.seed(2025)
zero <- hexes[hexes$calls == 0, ]
zero_sample <- zero[sample(nrow(zero), 20), ]
zero_ok <- all(zero$hex_pct == 0, zero$hex_tier == 1) &&
  all(purrr::map_int(zero_sample$h3, calls_in) == 0)

write_csv(results, here("data", "processed", "phase0_check.csv"))
print(select(results, label, note, calls, calls_check, area_calls, area_check,
             area_pct, pct_check, area_pct_higher, higher_check, area_tier, pass), n = Inf, width = Inf)
message("Zero-call hexes: ", nrow(zero), "; all lowest hex tier and sample of 20 has no raw calls: ", zero_ok)

if (!all(results$pass) || !zero_ok) stop("Phase 0 check failed.")
message("Phase 0 check passed.")
