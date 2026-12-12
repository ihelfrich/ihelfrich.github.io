#!/usr/bin/env Rscript
# Independent reference for the exact public CSV and the three Console models.
args <- commandArgs(trailingOnly = TRUE)
path <- if (length(args)) args[[1]] else
  "public/data/causal-practice/medicaid-baseline-heterogeneity-v1.csv"
data <- read.csv(path)
stopifnot(nrow(data) == 24200L, length(unique(data$county_id)) == 2200L)
analysis <- subset(data, year %in% c(2013L, 2014L))
analysis$treat_post <- analysis$treatment_2014 * analysis$post_2014
analysis$treat_high <- analysis$treatment_2014 * analysis$high_baseline
analysis$post_high <- analysis$post_2014 * analysis$high_baseline
analysis$triple <- analysis$treat_post * analysis$high_baseline
models <- list(
  pooled = list(data = analysis,
    formula = mortality_rate ~ treatment_2014 + post_2014 + treat_post),
  subgroup = list(data = analysis,
    formula = mortality_rate ~ treatment_2014 + post_2014 + high_baseline +
      treat_post + treat_high + post_high + triple),
  high = list(data = subset(analysis, high_baseline == 1L),
    formula = mortality_rate ~ treatment_2014 + post_2014 + treat_post)
)
cat("model,term,N,clusters,estimate,clustered_HC1_se\n")
for (name in names(models)) {
  item <- models[[name]]
  fit <- lm(item$formula, data = item$data)
  variance <- sandwich::vcovCL(fit, cluster = item$data$state_fips,
    type = "HC1", cadjust = TRUE)
  for (term in intersect(c("treat_post", "triple"), names(coef(fit))))
    cat(sprintf("%s,%s,%d,%d,%.15g,%.15g\n", name, term, nobs(fit),
      length(unique(item$data$state_fips)), coef(fit)[[term]],
      sqrt(variance[term, term])))
}
