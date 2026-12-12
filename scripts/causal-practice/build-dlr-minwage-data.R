#!/usr/bin/env Rscript

# Build the compact county-quarter teaching extract from the authors' CC0
# replication archive. Usage:
#   Rscript build-dlr-minwage-data.R QCEWindustry_minwage_all.dta out.csv
#
# The output is the balanced 1990q1–2006q2 sample used in the all-county
# QCEW specifications, restricted to counties observed in all 66 quarters.

args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 2L) {
  stop(
    "Usage: Rscript build-dlr-minwage-data.R ",
    "QCEWindustry_minwage_all.dta output.csv",
    call. = FALSE
  )
}

source_file <- normalizePath(args[[1]], mustWork = TRUE)
output_file <- args[[2]]

needed <- c(
  "countyreal", "county_fips", "state_fips", "period", "year", "quarter",
  "lnMW", "lnemp_rest_both", "lnAWW_rest_both", "lnpop", "lnemp_TOT",
  "lnAWW_TOT", "nonmissing_rest_both"
)

data <- haven::read_dta(
  source_file,
  col_select = dplyr::all_of(needed),
  .name_repair = "minimal"
)

keep <- !is.na(data$nonmissing_rest_both) &
  !is.na(data$period) &
  data$nonmissing_rest_both == 66 &
  data$period >= 25 &
  data$period <= 90
sample <- data[keep, needed]

sample$county_id <- as.integer(sample$countyreal)
sample$state_fips <- as.integer(sample$state_fips)
sample$period <- as.integer(sample$period)
sample$year <- as.integer(sample$year)
sample$quarter <- as.integer(sample$quarter)
sample$nonmissing_rest_both <- as.integer(sample$nonmissing_rest_both)
sample$countyreal <- NULL
sample <- sample[c(
  "county_id", "county_fips", "state_fips", "period", "year", "quarter",
  "lnMW", "lnemp_rest_both", "lnAWW_rest_both", "lnpop", "lnemp_TOT",
  "lnAWW_TOT", "nonmissing_rest_both"
)]

counts <- table(sample$county_id)
periods <- sort(unique(sample$period))
if (nrow(sample) != 91080L || length(counts) != 1380L ||
    any(counts != 66L) ||
    !all(periods == 25:90) ||
    !all(stats::complete.cases(sample[c(
      "county_id", "county_fips", "state_fips", "period", "year", "quarter",
      "lnMW", "lnemp_rest_both", "lnAWW_rest_both", "lnpop",
      "nonmissing_rest_both"
    )])) ||
    sum(is.na(sample$lnemp_TOT)) != 19L ||
    sum(is.na(sample$lnAWW_TOT)) != 19L) {
  stop("The selected extract does not match the documented 91,080-row sample.")
}

dir.create(dirname(output_file), recursive = TRUE, showWarnings = FALSE)
readr::write_csv(sample, output_file, na = "")

cat(sprintf(
  "Wrote %s rows for %s counties, %s quarters (1990q1–2006q2).\n",
  format(nrow(sample), big.mark = ","),
  format(length(counts), big.mark = ","),
  length(unique(sample$period))
))
cat(sprintf(
  "The two private-sector controls each have %s missing values; the analysis omits these rows only in models that use those controls.\n",
  sum(is.na(sample$lnemp_TOT))
))
