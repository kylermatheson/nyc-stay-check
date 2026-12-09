# Shared settings and helpers for the NYC Stay Check data pipeline.
# Every script sources this file. Change the date range or filter here, not in
# the scripts (PRD P2: keep the pipeline parameterized).

suppressPackageStartupMessages({
  library(dplyr)
  library(readr)
  library(httr)
  library(jsonlite)
  library(here)
})

cfg <- list(
  dataset_id = "d6zx-ckhd",
  base_url   = "https://data.cityofnewyork.us/resource/d6zx-ckhd",
  start_date = as.Date("2025-01-01"),
  end_date   = as.Date("2025-12-31"),
  h3_res     = 9L,
  k_ring     = 1L,
  # Tiers come from the citywide distribution of area values (PRD P0-1).
  # A hex's tier is set by its percentile rank among all indexed hexes:
  # below p25 = Lower, p25 to p75 = Typical (the middle half), p75 to p90 =
  # Higher, p90 and up = Highest.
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
  # Map context carried over from report.qmd (PRD P0-5). Attractions within
  # attraction_radius_m of a result are listed on its card ("about a mile").
  attraction_radius_m = 1609,
  attractions = tibble::tribble(
    ~name, ~borough, ~lng, ~lat,
    "Empire State Building", "Manhattan", -73.9857, 40.7484,
    "Central Park", "Manhattan", -73.9654, 40.7829,
    "Statue of Liberty", "Manhattan", -74.0445, 40.6892,
    "9/11 Memorial", "Manhattan", -74.0134, 40.7115,
    "Times Square", "Manhattan", -73.9851, 40.7580,
    "Brooklyn Bridge Park", "Brooklyn", -73.9969, 40.7023,
    "Prospect Park", "Brooklyn", -73.9693, 40.6602,
    "Coney Island Boardwalk", "Brooklyn", -74.0017, 40.5755,
    "Yankee Stadium", "Bronx", -73.9262, 40.8296,
    "Bronx Zoo", "Bronx", -73.8770, 40.8506,
    "Flushing Meadows Corona Park", "Queens", -73.8448, 40.7411,
    "Citi Field", "Queens", -73.8466, 40.7571,
    "Queens Museum", "Queens", -73.8466, 40.7457,
    "Staten Island Ferry Terminal", "Staten Island", -74.0133, 40.6437,
    "Snug Harbor Cultural Center", "Staten Island", -74.1021, 40.6437
  ),
  borough_labels = tibble::tribble(
    ~name, ~lng, ~lat,
    "Bronx", -73.87, 40.85,
    "Manhattan", -73.97, 40.78,
    "Brooklyn", -73.94, 40.65,
    "Queens", -73.82, 40.73,
    "Staten Island", -74.15, 40.58
  ),
  boroughs_url = "https://data.cityofnewyork.us/resource/gthc-hcne.geojson",
  # Optional free app token from NYC Open Data, read from the environment so it
  # never lands in the repo. Without one, requests may be throttled.
  app_token  = Sys.getenv("SOCRATA_APP_TOKEN", unset = ""),
  paths = list(
    raw        = here("data", "raw", "nyc_nypd_calls_for_service_year_extract.csv"),
    call_types = here("data", "processed", "call_type_counts.csv"),
    filter     = here("pipeline", "violent_call_types.csv"),
    streets    = here("data", "processed", "nyc_osm_streets.rds"),
    boroughs   = here("data", "processed", "nyc_borough_boundaries.geojson"),
    total      = here("data", "raw", "citywide_total.json"),
    out_dir    = here("app", "public", "data")
  )
)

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
  sprintf("incident_date >= '%s' AND incident_date < '%s'", from, to)
}
