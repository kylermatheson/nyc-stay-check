# Step 4: build the location index and export it for the React app.
#
#   1. Index hexes = every H3 res-9 hex in the city that contains an OSM street
#      (zero-call hexes included), plus any hex on city land that had a call
#      but no street, so no in-city call is dropped.
#   2. Count violent calls per hex.
#   3. Area value per hex = mean calls per indexed hex across the hex and its
#      k-ring-1 neighbors. A mean, not a sum, so waterfront hexes with fewer
#      indexed neighbors aren't ranked artificially low.
#   4. Percentile rank and tier for both the area value (headline) and the
#      single-hex count (secondary detail), from the citywide distribution.
#      Each city is ranked only against itself.
#
# Outputs (cfg$paths$out_dir; NYC: app/public/data/):
#   hexes.json            one row per indexed hex
#   meta.json             date range, filter, tier cutoffs, row counts
#   cfg$paths$boundary_out  simplified land boundary for the "not covered" check
#   places.json           attractions and borough labels for the map
#   call_points.json      violent calls grouped by reported coordinate [lat, lng, n]

source(here::here("pipeline", "config.R"))
suppressPackageStartupMessages({
  library(sf)
  library(h3jsr)
  library(osmdata)
})
sf_use_s2(FALSE)  # planar point-in-polygon on lon/lat is fine at city scale and much faster

# ---- Inputs ----------------------------------------------------------------

if (!file.exists(cfg$paths$raw)) {
  stop("Raw extract not found at ", cfg$paths$raw,
       ". Run 03_download.R first. The pipeline never substitutes sample data.")
}

types <- read_csv(cfg$paths$filter, show_col_types = FALSE)

calls_raw <- read_csv(cfg$paths$raw, col_types = cols(.default = col_character()))
calls <- calls_raw |>
  mutate(
    latitude = as.numeric(latitude),
    longitude = as.numeric(longitude),
    incident_date = as.Date(substr(incident_date, 1, 10))
  ) |>
  inner_join(select(types, typ_desc, category), by = "typ_desc")
stopifnot(nrow(calls) == nrow(calls_raw))  # every downloaded row is in the locked filter

total <- fromJSON(cfg$paths$total)

if (!file.exists(cfg$paths$boundary)) {
  dir.create(dirname(cfg$paths$boundary), showWarnings = FALSE, recursive = TRUE)
  download.file(cfg$boundary$url, cfg$paths$boundary, quiet = TRUE)
}
# City limits in parts (NYC: the five boroughs). A city without parts is
# fetched from OSM as one area.
parts <- st_read(cfg$paths$boundary, quiet = TRUE) |> st_make_valid()
city_land <- st_union(parts)
if (is.null(cfg$boundary$part_id)) {
  parts <- st_sf(part = "all", name = cfg$name, geometry = city_land)
  cfg$boundary$part_id <- "part"
  cfg$boundary$part_name <- "name"
}

# ---- OSM streets, every part of the city (cached) --------------------------

if (file.exists(cfg$paths$streets)) {
  streets <- readRDS(cfg$paths$streets)
} else {
  # Public Overpass servers are often busy: retry, rotating across mirrors.
  mirrors <- c("https://overpass-api.de/api/interpreter",
               "https://overpass.kumi.systems/api/interpreter",
               "https://overpass.private.coffee/api/interpreter")
  fetch_lines <- function(bb, tries = 6) {
    for (i in seq_len(tries)) {
      res <- tryCatch({
        set_overpass_url(mirrors[(i - 1) %% length(mirrors) + 1])
        q <- opq(bbox = as.numeric(bb), timeout = 600) |>
          add_osm_feature(key = "highway", value = cfg$street_types)
        osmdata_sf(q)$osm_lines
      }, error = function(e) {
        message("  Overpass failed (", conditionMessage(e), "), retry ", i, "/", tries)
        NULL
      })
      if (!is.null(res)) return(res)
      Sys.sleep(20)
    }
    stop("Could not fetch OSM streets from any Overpass mirror.")
  }
  # Each part is cached on its own so a failed run keeps finished ones.
  dir.create(dirname(cfg$paths$streets), showWarnings = FALSE, recursive = TRUE)
  streets <- purrr::map_dfr(seq_len(nrow(parts)), function(i) {
    part_file <- sub("\\.rds$", paste0("_", parts[[cfg$boundary$part_id]][i], ".rds"), cfg$paths$streets)
    if (file.exists(part_file)) return(readRDS(part_file))
    message("Fetching OSM streets: ", parts[[cfg$boundary$part_name]][i])
    lines <- fetch_lines(st_bbox(parts[i, ]))
    for (k in c("name", "bridge", "tunnel")) {
      if (!k %in% names(lines)) lines[[k]] <- NA_character_
    }
    lines <- select(lines, osm_id, highway, name, bridge, tunnel)
    saveRDS(lines, part_file)
    lines
  }) |>
    distinct(osm_id, .keep_all = TRUE)
  saveRDS(streets, cfg$paths$streets)
}

streets <- streets |>
  filter(highway %in% cfg$street_types,
         is.na(bridge) | bridge == "no",
         is.na(tunnel) | tunnel == "no")

# Points every street_sample_m metres along each street, kept only if on city land.
street_pts <- streets |>
  st_geometry() |>
  st_transform(cfg$utm_epsg) |>
  st_segmentize(dfMaxLength = cfg$street_sample_m) |>
  st_cast("MULTIPOINT") |>
  st_cast("POINT") |>
  st_transform(4326)
street_pts <- street_pts[lengths(st_intersects(street_pts, city_land)) > 0]
street_cells <- unique(point_to_cell(street_pts, res = cfg$h3_res))
message("Street hexes: ", length(street_cells))

# ---- Calls to hexes --------------------------------------------------------

n_downloaded <- nrow(calls)
calls <- calls |> filter(!is.na(latitude), !is.na(longitude), latitude != 0, longitude != 0)
n_missing_coords <- n_downloaded - nrow(calls)

call_pts <- st_as_sf(calls, coords = c("longitude", "latitude"), crs = 4326)
calls$h3 <- point_to_cell(call_pts, res = cfg$h3_res)

# Hexes with calls but no street: keep the ones that touch city land.
extra <- setdiff(unique(calls$h3), street_cells)
extra_poly <- cell_to_polygon(extra, simple = FALSE)
call_only_cells <- extra[lengths(st_intersects(extra_poly, city_land)) > 0]

index_cells <- c(street_cells, call_only_cells)
calls_indexed <- calls |> filter(h3 %in% index_cells)
n_outside <- nrow(calls) - nrow(calls_indexed)

hexes <- tibble(h3 = index_cells) |>
  left_join(count(calls_indexed, h3, name = "calls"), by = "h3") |>
  mutate(calls = coalesce(calls, 0L))

# ---- Area values (hex + k-ring neighbors) ----------------------------------

disk <- get_disk(hexes$h3, ring_size = cfg$k_ring)
area <- tibble(h3 = rep(hexes$h3, lengths(disk)), nb = unlist(disk)) |>
  inner_join(select(hexes, nb = h3, nb_calls = calls), by = "nb") |>
  group_by(h3) |>
  summarise(area_calls = sum(nb_calls), area_cells = n(), .groups = "drop") |>
  mutate(area_rate = area_calls / area_cells)
hexes <- left_join(hexes, area, by = "h3")

# Share of indexed hexes with a strictly lower value, in whole percent, so
# "more reported violent calls than X% of areas in the city" is literally true.
pct_lower <- function(x) floor(100 * (min_rank(x) - 1) / length(x))
# Share with a strictly higher value, for "fewer reported violent calls than X%".
# Computed on its own, never as 100 - pct_lower: ties (such as the zero-call
# areas) would make that overstate it.
pct_higher <- function(x) floor(100 * (min_rank(desc(x)) - 1) / length(x))
tier_of <- function(pct) findInterval(pct, cfg$tier_breaks) + 1L

hexes <- hexes |>
  mutate(
    area_pct = pct_lower(area_rate),
    area_pct_higher = pct_higher(area_rate),
    area_tier = tier_of(area_pct),
    hex_pct = pct_lower(calls),
    hex_tier = tier_of(hex_pct)
  )

# Value at which each tier starts, for the method page.
cutoffs <- function(value, pct) {
  purrr::map_dbl(cfg$tier_breaks, function(b) {
    v <- value[pct >= b]
    if (length(v)) min(v) else NA_real_
  })
}

# ---- Export ----------------------------------------------------------------

dir.create(cfg$paths$out_dir, showWarnings = FALSE, recursive = TRUE)

hexes_out <- hexes |>
  select(h3, calls, area_calls, area_cells, area_pct, area_pct_higher, area_tier, hex_pct, hex_tier) |>
  arrange(h3)
write_json(hexes_out, file.path(cfg$paths$out_dir, "hexes.json"), dataframe = "rows")

boundary <- city_land |>
  st_transform(cfg$utm_epsg) |>
  st_simplify(preserveTopology = TRUE, dTolerance = 20) |>
  st_transform(4326) |>
  st_sf(name = cfg$name, geometry = _)
boundary_path <- file.path(cfg$paths$out_dir, cfg$paths$boundary_out)
if (file.exists(boundary_path)) file.remove(boundary_path)
st_write(boundary, boundary_path, quiet = TRUE, layer_options = "COORDINATE_PRECISION=5")

# Map context and the individual-call layer (P0-5). Calls that share a
# coordinate become one point with a count, as in report.qmd.
write_json(
  list(attraction_radius_m = cfg$attraction_radius_m,
       attractions = cfg$attractions, borough_labels = cfg$borough_labels),
  file.path(cfg$paths$out_dir, "places.json"), dataframe = "rows", auto_unbox = TRUE, digits = NA
)
call_points <- calls_indexed |>
  count(latitude, longitude, name = "n") |>
  arrange(desc(n))
# Coordinates rounded to 5 decimals (about 1 m) for file size only; grouping uses the raw values.
write_json(as.matrix(mutate(call_points, across(c(latitude, longitude), \(x) round(x, 5)))), file.path(cfg$paths$out_dir, "call_points.json"), digits = NA)

type_counts <- calls_indexed |> count(typ_desc, category, name = "calls") |> arrange(category, desc(calls))
hex_area_km2 <- mean(as.numeric(st_area(st_transform(cell_to_polygon(sample(index_cells, min(500, length(index_cells)))), cfg$utm_epsg)))) / 1e6

meta <- list(
  generated_at = format(Sys.time(), "%Y-%m-%dT%H:%M:%SZ", tz = "UTC"),
  source = list(
    name = cfg$source$name,
    publisher = cfg$source$publisher,
    dataset_id = cfg$dataset_id,
    url = cfg$source$url,
    downloaded_at = total$downloaded_at
  ),
  date_range = list(
    start = format(min(calls_indexed$incident_date)),
    end = format(max(calls_indexed$incident_date))
  ),
  filter = list(
    description = cfg$filter_description,
    categories = sort(unique(types$category)),
    call_types = type_counts
  ),
  h3 = list(
    resolution = cfg$h3_res,
    k_ring = cfg$k_ring,
    mean_hex_area_km2 = round(hex_area_km2, 3)
  ),
  index = list(
    street_types = cfg$street_types,
    street_sample_m = cfg$street_sample_m,
    call_locations = nrow(call_points),
    street_source = "OpenStreetMap contributors (Overpass API), bridges and tunnels excluded",
    boundary_source = cfg$boundary$source
  ),
  tiers = list(
    method = paste(
      "Each hex's area value is the mean violent calls per indexed hex across the hex",
      "and its ring of 6 neighbors. Its percentile is the share of all indexed hexes with",
      "a strictly lower area value. Tiers are percentile bands."
    ),
    fields = list(
      area_pct = paste(
        "Share of indexed hexes, in whole percent rounded down, with a strictly lower area value.",
        "Used for Higher and Highest areas: more reported violent calls than this share."
      ),
      area_pct_higher = paste(
        "Share of indexed hexes, in whole percent rounded down, with a strictly higher area value.",
        "Used for Lower and Typical areas: fewer reported violent calls than this share."
      )
    ),
    breaks_pct = cfg$tier_breaks,
    labels = cfg$tier_labels,
    area_rate_cutoffs = round(cutoffs(hexes$area_rate, hexes$area_pct), 3),
    hex_calls_cutoffs = cutoffs(hexes$calls, hexes$hex_pct)
  ),
  counts = list(
    citywide_total_calls = total$total_calls,
    violent_calls_downloaded = n_downloaded,
    violent_calls_missing_coords = n_missing_coords,
    violent_calls_outside_nyc = n_outside,
    violent_calls_indexed = nrow(calls_indexed),
    violent_calls_by_category = as.list(table(calls_indexed$category)),
    hexes_indexed = nrow(hexes),
    hexes_with_street = length(street_cells),
    hexes_call_only = length(call_only_cells),
    hexes_zero_calls = sum(hexes$calls == 0)
  )
)
write_json(meta, file.path(cfg$paths$out_dir, "meta.json"), auto_unbox = TRUE, pretty = TRUE, digits = NA)

message("Indexed ", nrow(hexes), " hexes (", sum(hexes$calls == 0), " with zero calls), ",
        format(nrow(calls_indexed), big.mark = ","), " calls. Dates ",
        meta$date_range$start, " to ", meta$date_range$end)
print(count(hexes, area_tier))
