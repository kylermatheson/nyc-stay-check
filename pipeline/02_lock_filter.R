# Step 2: lock the violent-call filter to exact typ_desc values.
# Decision (Dec 2026): the report.qmd regex, plus "SHOTS FIRED" investigations,
# minus FAMILY and CHILD ABUSE types (domestic calls, mostly inside homes, say
# little to a traveler about street conditions).
# Output: pipeline/violent_call_types.csv (committed, so the filter is reviewable)

source(here::here("pipeline", "config.R"))

counts <- read_csv(cfg$paths$call_types, show_col_types = FALSE)

violent <- counts |>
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

stopifnot(!anyNA(violent$category))
write_csv(violent, cfg$paths$filter)
message("Locked ", nrow(violent), " call types (", format(sum(violent$n_2025), big.mark = ","),
        " calls) to ", cfg$paths$filter)
print(count(violent, category, wt = n_2025, name = "calls"))
