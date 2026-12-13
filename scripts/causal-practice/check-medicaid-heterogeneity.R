#!/usr/bin/env Rscript
# Independent reference for the exact public CSV and four Console models.
args <- commandArgs(trailingOnly = TRUE)
path <- if (length(args)) args[[1]] else
  "public/data/causal-practice/medicaid-baseline-heterogeneity-v1.csv"
post_year <- if (length(args) >= 2L) as.integer(args[[2]]) else 2014L
stopifnot(!is.na(post_year), post_year >= 2014L, post_year <= 2019L)
data <- read.csv(path)
stopifnot(nrow(data) == 24200L, length(unique(data$county_id)) == 2200L)
analysis <- subset(data, year %in% c(2013L, post_year))
pre <- subset(data, year %in% c(2012L, 2013L))
pre$pre_2013 <- as.integer(pre$year == 2013L)
pre$treat_pre <- pre$treatment_2014 * pre$pre_2013
pre$treat_high <- pre$treatment_2014 * pre$high_baseline
pre$pre_high <- pre$pre_2013 * pre$high_baseline
pre$triple_pre <- pre$treat_pre * pre$high_baseline
analysis$treat_post <- analysis$treatment_2014 * analysis$post_2014
analysis$treat_high <- analysis$treatment_2014 * analysis$high_baseline
analysis$post_high <- analysis$post_2014 * analysis$high_baseline
analysis$triple <- analysis$treat_post * analysis$high_baseline
models <- list(
  pretrend = list(data = pre,
    formula = mortality_rate ~ treatment_2014 + pre_2013 + high_baseline +
      treat_pre + treat_high + pre_high + triple_pre),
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
  for (term in intersect(c("treat_pre", "triple_pre", "treat_post", "triple"), names(coef(fit))))
    cat(sprintf("%s,%s,%d,%d,%.15g,%.15g\n", name, term, nobs(fit),
      length(unique(item$data$state_fips)), coef(fit)[[term]],
      sqrt(variance[term, term])))
}
