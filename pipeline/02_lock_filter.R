# Step 2: lock the violent-call filter to exact typ_desc values.
# The rule for which types count, and why, is each city's violent_types() in
# pipeline/cities/<city>.R.
# Output: cfg$paths$filter (committed, so the filter is reviewable)

source(here::here("pipeline", "config.R"))

counts <- read_csv(cfg$paths$call_types, show_col_types = FALSE)

violent <- cfg$violent_types(counts)

stopifnot(identical(names(violent), c("typ_desc", "category", "n_2025")),
          !anyNA(violent$category))
write_csv(violent, cfg$paths$filter)
message("Locked ", nrow(violent), " call types (", format(sum(violent$n_2025), big.mark = ","),
        " calls) to ", cfg$paths$filter)
print(count(violent, category, wt = n_2025, name = "calls"))
