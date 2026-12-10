# Step 1 (PRD Data source): list every typ_desc value and its count for the
# date range, so the violent-call filter can be locked to exact values.
# Output: cfg$paths$call_types (NYC: data/processed/call_type_counts.csv)

source(here::here("pipeline", "config.R"))

windows <- month_windows()

counts <- purrr::map2_dfr(windows$from, windows$to, function(from, to) {
  message("Counting call types ", from, " to ", to - 1)
  soql(sprintf(
    "SELECT %s, count(*) AS n WHERE %s GROUP BY %s LIMIT 10000",
    select_as("typ_desc"), date_where(from, to), cfg$fields$typ_desc
  ))
}) |>
  mutate(n = as.integer(n)) |>
  group_by(typ_desc) |>
  summarise(n = sum(n), .groups = "drop") |>
  arrange(desc(n))

dir.create(dirname(cfg$paths$call_types), showWarnings = FALSE, recursive = TRUE)
write_csv(counts, cfg$paths$call_types)
message("Wrote ", nrow(counts), " call types (", format(sum(counts$n), big.mark = ","),
        " calls) to ", cfg$paths$call_types)
