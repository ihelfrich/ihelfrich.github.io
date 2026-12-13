args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 1L) stop("Pass the released county-panel CSV.")
d <- read.csv(args[[1]])
stopifnot(nrow(d) == 24200L, length(unique(d$county_id)) == 2200L)

cell <- function(year, treated, weighted) {
  rows <- d[d$year == year & d$treatment_2014 == treated, ]
  if (weighted) weighted.mean(rows$mortality_rate, rows$population_weight_2013)
  else mean(rows$mortality_rate)
}

cat("year,target,exp_pre,exp_post,comp_pre,comp_post,did\n")
for (year in 2014:2019) for (weighted in c(FALSE, TRUE)) {
  values <- c(cell(2013, 1, weighted), cell(year, 1, weighted),
              cell(2013, 0, weighted), cell(year, 0, weighted))
  did <- (values[2] - values[1]) - (values[4] - values[3])
  cat(year, if (weighted) "adults" else "counties",
      paste(format(c(values, did), digits = 16, scientific = FALSE, trim = TRUE), collapse = ","),
      sep = ",")
  cat("\n")
}
