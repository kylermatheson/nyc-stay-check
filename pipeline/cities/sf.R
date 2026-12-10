# San Francisco. Everything the pipeline needs to know that is specific to this
# city's data. Shared method settings live in config.R.

city <- list(
  slug       = "sf",
  name       = "San Francisco",
  short_name = "SF",
  source = list(
    name      = "Law Enforcement Dispatched Calls for Service: Closed",
    publisher = "DataSF",
    url       = "https://data.sf.gov/d/2zdj-bwza"
  ),
  dataset_id = "2zdj-bwza",
  base_url   = "https://data.sf.gov/resource/2zdj-bwza",
  # Calls are counted by their original call type, the one the dispatcher
  # picked from the 911 call, which is what NYC's typ_desc records. The final
  # type reflects what officers found and is kept in the raw extract only.
  # Locations are snapped to the nearest intersection (intersection_point), so
  # 03 splits that point into latitude and longitude. Sensitive calls carry no
  # location and drop out as missing coordinates.
  fields = list(
    id            = "cad_number",
    incident_date = "received_datetime",
    typ_desc      = "call_type_original_desc",
    point         = "intersection_point",
    extra         = c("call_type_original", "call_type_final_desc", "agency",
                      "onview_flag", "dup_cad_number", "intersection_name")
  ),
  app_token = Sys.getenv("SOCRATA_APP_TOKEN", unset = ""),
  utm_epsg = 32610,
  # Analysis Neighborhoods are clipped to the shoreline and cover the city
  # limits including Treasure Island, without the Farallon Islands. No parts:
  # the city is small enough to fetch OSM streets in one request.
  boundary = list(
    url    = "https://data.sf.gov/resource/j2bu-swwd.geojson?$limit=1000",
    source = "DataSF, Analysis Neighborhoods (j2bu-swwd), merged; water areas excluded"
  ),

  # Step 2 decision (Dec 2026), matched to NYC's five categories from the 2025
  # original call types:
  # - assault: assault and battery, aggravated assault / ADW, the small assault
  #   variants, and FIGHT W/WEAPONS (NYC counts disputes with a knife or gun).
  #   FIGHT NO WEAPON is left out, as NYC leaves out disputes without a weapon.
  # - robbery: ROBBERY and STRONGARM ROBBERY. SILENT HOLDUP ALARM is an alarm,
  #   not a reported robbery, so it is left out.
  # - firearm: PERSON W/GUN, SHOTS FIRED, SHOOTING. knife: PERSON W/KNIFE and
  #   the stabbing types. shotspotter: SHOT SPOTTER.
  # - Left out like NYC's FAMILY and CHILD ABUSE types: domestic (DV), child
  #   abuse (CA) and elder abuse (EA) variants. Sexual assault is left out too:
  #   SF withholds its locations, so it can't be placed on the map.
  violent_types = function(counts) {
    domestic <- "( DV| CA| EA)$"
    counts |>
      filter(!stringr::str_detect(typ_desc, domestic),
             !stringr::str_detect(typ_desc, "SEXUAL")) |>
      mutate(category = case_when(
        typ_desc == "SHOT SPOTTER"                                         ~ "shotspotter",
        typ_desc %in% c("PERSON W/GUN", "SHOTS FIRED", "SHOOTING")         ~ "firearm",
        stringr::str_detect(typ_desc, "KNIFE|STAB(?!LE)")                      ~ "knife",
        typ_desc %in% c("ROBBERY", "STRONGARM ROBBERY")                    ~ "robbery",
        stringr::str_detect(typ_desc, "ASSAULT|BATTERY|\\bADW\\b") |
          typ_desc == "FIGHT W/WEAPONS"                                    ~ "assault"
      )) |>
      filter(!is.na(category)) |>
      select(typ_desc, category, n_2025 = n) |>
      arrange(category, desc(n_2025))
  },
  filter_description = paste(
    "Violent-call proxy: assault, robbery, firearm, knife and ShotSpotter call types,",
    "by the call type the dispatcher first recorded. Fights without a weapon and",
    "domestic, child-abuse and elder-abuse call types are left out. Sexual assault",
    "calls are left out because San Francisco does not publish their locations."
  ),

  attractions = tibble::tribble(
    ~name, ~borough, ~lng, ~lat,
    "Union Square", "Downtown", -122.4075, 37.7880,
    "Fisherman's Wharf", "North Beach", -122.4177, 37.8080,
    "Pier 33 (Alcatraz ferry)", "North Beach", -122.4057, 37.8076,
    "Coit Tower", "North Beach", -122.4058, 37.8024,
    "Lombard Street", "Russian Hill", -122.4187, 37.8021,
    "Chinatown Dragon Gate", "Chinatown", -122.4058, 37.7908,
    "Ferry Building", "Embarcadero", -122.3937, 37.7955,
    "Oracle Park", "South Beach", -122.3893, 37.7786,
    "Alamo Square (Painted Ladies)", "Western Addition", -122.4346, 37.7764,
    "Golden Gate Park (de Young)", "Golden Gate Park", -122.4687, 37.7715,
    "Palace of Fine Arts", "Marina", -122.4484, 37.8029
  ),
  # No district labels on the map: a city overview is a non-goal for this release.
  borough_labels = tibble::tibble(name = character(), lng = numeric(), lat = numeric()),

  # Phase 0 test locations: tourist areas, quiet residential streets, the
  # Daly City edge, a park interior and three points outside the city.
  tests = tibble::tribble(
    ~label,                                 ~lat,     ~lng,       ~expect,
    "Union Square",                         37.7880,  -122.4075,  "indexed",
    "Fisherman's Wharf, Jefferson St",      37.8080,  -122.4156,  "indexed",
    "Ferry Building, Embarcadero",          37.7955,  -122.3937,  "indexed",
    "16th St & Mission St",                 37.7650,  -122.4194,  "indexed",
    "Castro St & Market St",                37.7625,  -122.4351,  "indexed",
    "Haight St & Ashbury St",               37.7700,  -122.4469,  "indexed",
    "46th Ave & Noriega St, Outer Sunset",  37.7531,  -122.5048,  "indexed",
    "West Portal Ave & Ulloa St",           37.7406,  -122.4659,  "indexed",
    "Mission St & Geneva Ave, city edge",   37.7164,  -122.4404,  "indexed",
    # Indexed through the Polo Field's OSM street, so it has 0 calls but stays
    # in the index (like NYC's Great Lawn).
    "Golden Gate Park, Polo Field",         37.7685,  -122.4925,  "indexed",
    # Island with no street: falls back to the nearest street hex.
    "Strawberry Hill, Stow Lake",           37.7686,  -122.4756,  "nearest",
    "SF Bay (open water)",                  37.7850,  -122.3700,  "outside",
    "Westlake, Daly City",                  37.6993,  -122.4787,  "outside",
    "Lake Merritt, Oakland",                37.8030,  -122.2580,  "outside"
  )
)
