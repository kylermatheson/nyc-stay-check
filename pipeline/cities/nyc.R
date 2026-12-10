# New York City. Everything the pipeline needs to know that is specific to this
# city's data. Shared method settings (date range, H3 resolution, tiers, street
# types) live in config.R.

city <- list(
  slug       = "nyc",
  name       = "New York City",
  short_name = "NYC",
  source = list(
    name      = "NYPD Calls for Service (Historic)",
    publisher = "NYC Open Data",
    url       = "https://data.cityofnewyork.us/d/d6zx-ckhd"
  ),
  dataset_id = "d6zx-ckhd",
  base_url   = "https://data.cityofnewyork.us/resource/d6zx-ckhd",
  # Source field for each column the pipeline uses. The raw extract stores them
  # under the standard names (the names on the left), so 04 and 05 read every
  # city the same way. `id` is only used to page and dedupe in 03.
  fields = list(
    id            = "cad_evnt_id",
    incident_date = "incident_date",
    incident_time = "incident_time",
    typ_desc      = "typ_desc",
    latitude      = "latitude",
    longitude     = "longitude",
    extra         = "boro_nm"
  ),
  # Optional free app token from NYC Open Data, read from the environment so it
  # never lands in the repo. Without one, requests may be throttled.
  app_token = Sys.getenv("SOCRATA_APP_TOKEN", unset = ""),
  # UTM zone used for metric work (street sampling, simplification, hex area).
  utm_epsg = 32618,
  # City limits, split into parts (boroughs) so OSM streets are fetched and
  # cached one part at a time.
  boundary = list(
    url       = "https://data.cityofnewyork.us/resource/gthc-hcne.geojson",
    part_id   = "borocode",
    part_name = "boroname",
    source    = "NYC Open Data, Borough Boundaries (gthc-hcne), water areas excluded"
  ),

  # Step 2 decision (Dec 2026): the report.qmd regex, plus "SHOTS FIRED"
  # investigations, minus FAMILY and CHILD ABUSE types (domestic calls, mostly
  # inside homes, say little to a traveler about street conditions).
  # Takes the type counts from 01 and returns typ_desc, category, n_2025.
  violent_types = function(counts) {
    counts |>
      filter(
        stringr::str_detect(typ_desc, "ASSAULT|ROBBERY|FIREARM|KNIFE|SHOT SPOTTER|SHOTS FIRED"),
        !stringr::str_detect(typ_desc, "FAMILY|CHILD")
      ) |>
      mutate(category = case_when(
        typ_desc == "SHOT SPOTTER"                         ~ "shotspotter",
        stringr::str_detect(typ_desc, "SHOTS|FIREARM")     ~ "firearm",
        stringr::str_detect(typ_desc, "KNIFE")             ~ "knife",
        stringr::str_detect(typ_desc, "ROBBERY")           ~ "robbery",
        stringr::str_detect(typ_desc, "ASSAULT")           ~ "assault"
      )) |>
      select(typ_desc, category, n_2025 = n) |>
      arrange(category, desc(n_2025))
  },
  filter_description = paste(
    "Violent-call proxy: assault, robbery, firearm, knife and ShotSpotter call types,",
    "including shots-fired investigations. Domestic call types (FAMILY, CHILD ABUSE)",
    "are left out because they mostly happen inside homes."
  ),

  # Map context carried over from report.qmd (PRD P0-5). Attractions within
  # attraction_radius_m of a result are listed on its card.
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

  # Phase 0 test locations for 05_check.R. Coordinates are fixed (no geocoding)
  # so the check is reproducible. expect: indexed, nearest or outside.
  tests = tibble::tribble(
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
  ),

  # NYC keeps the file names it had before other cities were added, so the app
  # (which reads app/public/data/ directly) keeps working until it loads data
  # per city (P0-4). New cities use city_paths() in config.R unchanged.
  paths = list(
    raw        = here("data", "raw", "nyc_nypd_calls_for_service_year_extract.csv"),
    total      = here("data", "raw", "citywide_total.json"),
    call_types = here("data", "processed", "call_type_counts.csv"),
    filter     = here("pipeline", "violent_call_types.csv"),
    streets    = here("data", "processed", "nyc_osm_streets.rds"),
    boundary   = here("data", "processed", "nyc_borough_boundaries.geojson"),
    check      = here("data", "processed", "phase0_check.csv"),
    out_dir    = here("app", "public", "data"),
    boundary_out = "nyc_boundary.geojson"
  )
)
