# Step 5 (Phase 0 gate): hand-check the exported index at the city's test
# locations (cfg$tests, at least 10 per city).
# Counts are recomputed straight from the raw CSV with point-in-polygon tests
# on the hex outlines, independent of the point_to_cell path 04_index.R uses,
# then compared with hexes.json. Edge cases from the PRD are checked too.
# Output: cfg$paths$check; stops with an error on any mismatch.

source(here::here("pipeline", "config.R"))
suppressPackageStartupMessages({
  library(sf)
  library(h3jsr)
})
sf_use_s2(FALSE)

hexes <- fromJSON(file.path(cfg$paths$out_dir, "hexes.json"))
boundary <- st_read(file.path(cfg$paths$out_dir, cfg$paths$boundary_out), quiet = TRUE)
# Rows without coordinates (SF's sensitive calls) are dropped, as in 04_index.R.
raw <- read_csv(cfg$paths$raw, show_col_types = FALSE) |>
  filter(!is.na(latitude), !is.na(longitude), latitude != 0, longitude != 0) |>
  st_as_sf(coords = c("longitude", "latitude"), crs = 4326)

tests <- cfg$tests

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
  in_city <- lengths(st_intersects(pt, boundary)) > 0
  cell <- point_to_cell(pt, res = cfg$h3_res)
  used <- if (cell %in% hexes$h3) cell else if (in_city) nearest_indexed(cell) else NA_character_
  row <- hexes[hexes$h3 %in% used, ]

  # The CSV column keeps its original name, in_nyc, so NYC's output is unchanged.
  if (!in_city) {
    return(tibble(label, cell, in_nyc = in_city, used_cell = NA_character_,
                  note = paste(cfg$short_name, "only message"),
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
    label, cell, in_nyc = in_city, used_cell = used,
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

dir.create(dirname(cfg$paths$check), showWarnings = FALSE, recursive = TRUE)
write_csv(results, cfg$paths$check)
print(select(results, label, note, calls, calls_check, area_calls, area_check,
             area_pct, pct_check, area_pct_higher, higher_check, area_tier, pass), n = Inf, width = Inf)
message("Zero-call hexes: ", nrow(zero), "; all lowest hex tier and sample of 20 has no raw calls: ", zero_ok)

if (!all(results$pass) || !zero_ok) stop("Phase 0 check failed.")
message("Phase 0 check passed.")
