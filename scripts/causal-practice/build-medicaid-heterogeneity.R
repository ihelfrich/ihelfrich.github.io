#!/usr/bin/env Rscript
args <- commandArgs(trailingOnly = TRUE)
source_path <- if (length(args)) args[[1]] else "public/data/causal-practice/medicaid-expansion-did-v1.csv"
output_path <- "public/data/causal-practice/medicaid-baseline-heterogeneity-v1.csv"
source <- read.csv(source_path)
stopifnot(nrow(source) == 24200L, length(unique(source$county_id)) == 2200L)
stopifnot(!anyNA(source), all(is.finite(source$mortality_rate)),
  all(table(source$county_id) == 11L),
  all(vapply(split(source$year, source$county_id),
    function(years) identical(sort(years), 2009:2019), logical(1))),
  all(vapply(split(source$treatment_2014, source$county_id),
    function(treatment) length(unique(treatment)) == 1L, logical(1))))
baseline <- aggregate(mortality_rate ~ county_id,
  data = source[source$year %in% 2009:2011, ], FUN = mean)
names(baseline)[2] <- "baseline_mortality_2009_2011"
cutoff <- median(baseline$baseline_mortality_2009_2011)
stopifnot(nrow(baseline) == 2200L, is.finite(cutoff))
data <- merge(source, baseline, by = "county_id", sort = FALSE)
data <- data[order(data$county_id, data$year), ]
data$high_baseline <- as.integer(data$baseline_mortality_2009_2011 > cutoff)
data <- data[, c("county_id", "state_fips", "year", "mortality_rate",
  "treatment_2014", "post_2014", "treated_post", "population_weight_2013",
  "baseline_mortality_2009_2011", "high_baseline")]
write.csv(data, output_path, row.names = FALSE, na = "")
analysis <- data[data$year %in% c(2013L, 2014L), ]
fit <- lm(mortality_rate ~ treatment_2014 * post_2014 * high_baseline,
  data = analysis)
variance <- sandwich::vcovCL(fit, cluster = analysis$state_fips, type = "HC1")
terms <- c("treatment_2014:post_2014", "treatment_2014:post_2014:high_baseline")
estimate <- coef(fit)[terms]
se <- sqrt(diag(variance))[terms]
print(list(source_rows = nrow(source), output_rows = nrow(data),
  counties = nrow(baseline), states = length(unique(data$state_fips)),
  median_baseline = cutoff, low_did = estimate[[1]],
  high_did = sum(estimate), subgroup_difference = estimate[[2]],
  low_cluster_se = se[[1]], difference_cluster_se = se[[2]]))
