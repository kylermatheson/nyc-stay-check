# Step 3: download only the violent calls for the date range, a month at a time,
# paging 50,000 rows per request. Also records the citywide total call count.
# Source fields are renamed to the standard names in cfg$fields.
# Output: cfg$paths$raw and cfg$paths$total (git-ignored)

source(here::here("pipeline", "config.R"))

types <- read_csv(cfg$paths$filter, show_col_types = FALSE)$typ_desc
type_in <- paste0(cfg$fields$typ_desc, " IN (", paste0("'", gsub("'", "''", types), "'", collapse = ", "), ")")
location <- if (is.null(cfg$fields$point)) c(select_as("latitude"), select_as("longitude")) else
  paste(cfg$fields$point, "AS point")
cols <- paste(c(cfg$fields$id, select_as("incident_date"), select_as("incident_time"),
                cfg$fields$extra, select_as("typ_desc"), location), collapse = ", ")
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
      "SELECT %s WHERE %s AND %s ORDER BY %s LIMIT %d OFFSET %d",
      cols, where, type_in, cfg$fields$id, page_size, offset
    ), format = "csv")
    page <- read_csv(I(txt), col_types = cols(.default = col_character()))
    chunks[[length(chunks) + 1]] <- page
    if (nrow(page) < page_size) break
    offset <- offset + page_size
  }
}

calls <- bind_rows(chunks) |> distinct(.data[[cfg$fields$id]], .keep_all = TRUE)
if (!is.null(cfg$fields$point)) calls <- split_point(calls)

dir.create(dirname(cfg$paths$raw), showWarnings = FALSE, recursive = TRUE)
dir.create(dirname(cfg$paths$total), showWarnings = FALSE, recursive = TRUE)
write_csv(calls, cfg$paths$raw)
write_json(
  list(start_date = cfg$start_date, end_date = cfg$end_date, total_calls = total_calls,
       downloaded_at = format(Sys.time(), tz = "UTC", usetz = TRUE)),
  cfg$paths$total, auto_unbox = TRUE, pretty = TRUE
)
message("Wrote ", format(nrow(calls), big.mark = ","), " violent calls; citywide total ",
        format(total_calls, big.mark = ","))
