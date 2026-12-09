# Step 3: download only the violent calls for the date range, a month at a time,
# paging 50,000 rows per request. Also records the citywide total call count.
# Output: data/raw/nyc_nypd_calls_for_service_year_extract.csv
#         data/raw/citywide_total.json

source(here::here("pipeline", "config.R"))

types <- read_csv(cfg$paths$filter, show_col_types = FALSE)$typ_desc
type_in <- paste0("typ_desc IN (", paste0("'", gsub("'", "''", types), "'", collapse = ", "), ")")
cols <- "cad_evnt_id, incident_date, incident_time, boro_nm, typ_desc, latitude, longitude"
page_size <- 50000

windows <- month_windows()
chunks <- list()
total_calls <- 0

for (i in seq_len(nrow(windows))) {
  from <- windows$from[i]
  to <- windows$to[i]
  where <- date_where(from, to)

  total_calls <- total_calls + as.numeric(soql(sprintf("SELECT count(*) AS n WHERE %s", where))$n)

  offset <- 0
  repeat {
    message("Downloading ", format(from, "%Y-%m"), " offset ", offset)
    txt <- soql(sprintf(
      "SELECT %s WHERE %s AND %s ORDER BY cad_evnt_id LIMIT %d OFFSET %d",
      cols, where, type_in, page_size, offset
    ), format = "csv")
    page <- read_csv(I(txt), col_types = cols(.default = col_character()))
    chunks[[length(chunks) + 1]] <- page
    if (nrow(page) < page_size) break
    offset <- offset + page_size
  }
}

calls <- bind_rows(chunks) |> distinct(cad_evnt_id, .keep_all = TRUE)

dir.create(dirname(cfg$paths$raw), showWarnings = FALSE, recursive = TRUE)
write_csv(calls, cfg$paths$raw)
write_json(
  list(start_date = cfg$start_date, end_date = cfg$end_date, total_calls = total_calls,
       downloaded_at = format(Sys.time(), tz = "UTC", usetz = TRUE)),
  here("data", "raw", "citywide_total.json"), auto_unbox = TRUE, pretty = TRUE
)
message("Wrote ", format(nrow(calls), big.mark = ","), " violent calls; citywide total ",
        format(total_calls, big.mark = ","))
