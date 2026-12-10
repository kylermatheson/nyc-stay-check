# Shared settings and helpers for the NYC Stay Check data pipeline.
# Every script sources this file. Change the date range or method here, not in
# the scripts (PRD P2: keep the pipeline parameterized).
#
# One pipeline, a config per city (multi-city spec P0-1). Each script takes the
# city as its first argument, defaulting to nyc:
#   Rscript pipeline/04_index.R sf
# City-specific settings (dataset, field names, boundary, landmarks, test
# locations, violent-type rule) live in pipeline/cities/<city>.R.

suppressPackageStartupMessages({
  library(dplyr)
  library(readr)
  library(httr)
  library(jsonlite)
  library(here)
})

shared <- list(
  start_date = as.Date("2025-01-01"),
  end_date   = as.Date("2025-12-31"),
  h3_res     = 9L,
  k_ring     = 1L,
  # Tiers come from the citywide distribution of area values (PRD P0-1).
  # A hex's tier is set by its percentile rank among all indexed hexes in its
  # own city: below p25 = Lower, p25 to p75 = Typical (the middle half), p75 to
  # p90 = Higher, p90 and up = Highest.
  tier_breaks = c(25, 75, 90),
  tier_labels = c("Lower reported activity", "Typical reported activity",
                  "Higher reported activity", "Highest reported activity"),
  # OSM highway values that count as a street. Footways, paths, service roads
  # and motorways are left out so park interiors and expressway-only water
  # crossings don't enter the index. Bridges and tunnels are dropped too.
  street_types = c("trunk", "primary", "secondary", "tertiary", "unclassified",
                   "residential", "living_street", "pedestrian",
                   "trunk_link", "primary_link", "secondary_link", "tertiary_link"),
  # Points are placed this far apart along each street to find the hexes it crosses.
  street_sample_m = 25,
  # Attractions within this distance of a result are listed on its card ("about a mile").
  attraction_radius_m = 1609
)

# Standard file layout for a city. A city file can override any entry.
city_paths <- function(slug) {
  list(
    raw        = here("data", "raw", slug, "violent_extract.csv"),
    total      = here("data", "raw", slug, "citywide_total.json"),
    call_types = here("data", "processed", slug, "call_type_counts.csv"),
    filter     = here("pipeline", paste0("violent_types_", slug, ".csv")),
    streets    = here("data", "processed", slug, "osm_streets.rds"),
    boundary   = here("data", "processed", slug, "boundary.geojson"),
    check      = here("data", "processed", slug, "phase0_check.csv"),
    out_dir    = here("app", "public", "data", slug),
    boundary_out = "boundary.geojson"
  )
}

load_city <- function(slug) {
  file <- here("pipeline", "cities", paste0(slug, ".R"))
  if (!file.exists(file)) {
    have <- sub("\\.R$", "", list.files(here("pipeline", "cities"), pattern = "\\.R$"))
    stop("No city config for '", slug, "'. Available: ", paste(have, collapse = ", "))
  }
  env <- new.env()
  sys.source(file, envir = env)
  city <- env$city
  city$paths <- modifyList(city_paths(slug), if (is.null(city$paths)) list() else city$paths)
  modifyList(shared, city)
}

city_arg <- commandArgs(trailingOnly = TRUE)[1]
cfg <- load_city(if (is.na(city_arg)) "nyc" else city_arg)
message("City: ", cfg$name)

# Month windows covering the date range. The Socrata server times out on
# aggregates over a full year, but a month at a time works.
month_windows <- function(start = cfg$start_date, end = cfg$end_date) {
  starts <- seq(start, end, by = "month")
  ends <- c(starts[-1], end + 1)
  tibble(from = starts, to = ends)
}

# One SoQL request with retries. Returns parsed JSON (data frame) or CSV text.
soql <- function(query, format = c("json", "csv"), tries = 5) {
  format <- match.arg(format)
  url <- paste0(cfg$base_url, ".", format)
  headers <- if (nzchar(cfg$app_token)) add_headers(`X-App-Token` = cfg$app_token) else NULL
  for (i in seq_len(tries)) {
    resp <- tryCatch(
      GET(url, query = list(`$query` = query), headers, timeout(300)),
      error = function(e) NULL
    )
    if (!is.null(resp) && status_code(resp) == 200) {
      txt <- content(resp, as = "text", encoding = "UTF-8")
      return(if (format == "json") fromJSON(txt) else txt)
    }
    code <- if (is.null(resp)) "no response" else status_code(resp)
    message("  request failed (", code, "), retry ", i, "/", tries)
    Sys.sleep(5 * i)
  }
  stop("Socrata request failed after ", tries, " tries:\n", query)
}

date_where <- function(from, to) {
  f <- cfg$fields$incident_date
  sprintf("%s >= '%s' AND %s < '%s'", f, from, f, to)
}

# A source field in a SELECT, renamed to the pipeline's standard name when the
# city's source calls it something else. NULL when the city has no such field.
select_as <- function(std) {
  src <- cfg$fields[[std]]
  if (is.null(src) || identical(src, std)) src else paste(src, "AS", std)
}

# Split a WKT point column ("POINT (lng lat)") into latitude and longitude, for
# sources that publish one geometry field instead of two coordinates.
split_point <- function(df, col = "point") {
  xy <- stringr::str_match(df[[col]], "POINT \\(([-0-9.]+) ([-0-9.]+)\\)")
  df$longitude <- xy[, 2]
  df$latitude <- xy[, 3]
  df[[col]] <- NULL
  df
}
