suppressPackageStartupMessages(library(fixest))
suppressPackageStartupMessages(library(jsonlite))

args <- commandArgs(trailingOnly = TRUE)
input <- if (length(args) >= 1) args[[1]] else "public/data/causal-practice/acdc-corn-heat-full-v1.csv"
output <- if (length(args) >= 2) args[[2]] else "work/set22-acdc/output"
dir.create(output, recursive = TRUE, showWarnings = FALSE)
d <- read.csv(input)
d$precip_100 <- d$precip_mm / 100
d$precip_100_sq <- d$precip_100^2
d$hot_295 <- d$heat_29p5_30p5_days + d$heat_ge30p5_days
d$warm_295 <- d$heat_20p5_28p5_days + d$heat_28p5_29p5_days
d$hot_285 <- d$heat_28p5_29p5_days + d$hot_295
d$warm_285 <- d$heat_20p5_28p5_days
d$hot_305 <- d$heat_ge30p5_days
d$warm_305 <- d$warm_295 + d$heat_29p5_30p5_days
console <- read.csv("public/data/causal-practice/acdc-corn-heat-v1.csv")
console$precip_100 <- console$precip_mm / 100
console$precip_100_sq <- console$precip_100^2
console$hot_295 <- console$heat_29p5_30p5_days + console$heat_ge30p5_days
console$warm_295 <- console$heat_20p5_28p5_days + console$heat_28p5_29p5_days
console$hot_285 <- console$heat_28p5_29p5_days + console$hot_295
console$warm_285 <- console$heat_20p5_28p5_days
console$hot_305 <- console$heat_ge30p5_days
console$warm_305 <- console$warm_295 + console$heat_29p5_30p5_days

fit_spec <- function(data, hot, warm, outcome = "corn_yield_bu_acre") {
  formula <- as.formula(paste0(outcome, " ~ ", hot, " + ", warm,
    " + precip_100 + precip_100_sq + ", hot, ":late_period + ", warm,
    ":late_period | county_fips + year"))
  feols(formula, data = data, cluster = ~state_fips, warn = FALSE, notes = FALSE)
}

summarize_fit <- function(model, name, hot, warm, outcome) {
  b <- coef(model)
  v <- vcov(model)
  hot_int <- paste0(hot, ":late_period")
  warm_int <- paste0(warm, ":late_period")
  late_hot <- unname(b[[hot]] + b[[hot_int]])
  late_var <- v[hot, hot] + v[hot_int, hot_int] + 2 * v[hot, hot_int]
  data.frame(
    specification = name,
    outcome = outcome,
    n = nobs(model),
    counties = length(unique(model$fixef_id$county_fips)),
    state_clusters = length(unique(d$state_fips)),
    hot_slope_1981_1997 = unname(b[[hot]]),
    hot_se_1981_1997 = sqrt(v[hot, hot]),
    hot_slope_change_1998_2015 = unname(b[[hot_int]]),
    hot_change_se = sqrt(v[hot_int, hot_int]),
    hot_slope_1998_2015 = late_hot,
    hot_se_1998_2015 = sqrt(late_var),
    warm_slope_1981_1997 = unname(b[[warm]]),
    warm_slope_change_1998_2015 = unname(b[[warm_int]]),
    stringsAsFactors = FALSE
  )
}

fits <- list(
  primary_295 = fit_spec(d, "hot_295", "warm_295"),
  lower_cut_285 = fit_spec(d, "hot_285", "warm_285"),
  upper_cut_305 = fit_spec(d, "hot_305", "warm_305"),
  positive_yield_log = fit_spec(d[d$corn_yield_bu_acre > 0, ], "hot_295", "warm_295", "ln_corn_yield"),
  console_sample = fit_spec(console, "hot_295", "warm_295")
)

balanced <- do.call(rbind, lapply(split(d, d$county_fips), function(x) {
  if (length(unique(x$year)) == 35) x else NULL
}))
if (!is.null(balanced) && nrow(balanced) > 0) {
  fits$balanced_counties <- fit_spec(balanced, "hot_295", "warm_295")
}

result <- do.call(rbind, Map(function(m, nm) {
  if (nm == "lower_cut_285") summarize_fit(m, nm, "hot_285", "warm_285", "corn_yield_bu_acre")
  else if (nm == "upper_cut_305") summarize_fit(m, nm, "hot_305", "warm_305", "corn_yield_bu_acre")
  else if (nm == "positive_yield_log") summarize_fit(m, nm, "hot_295", "warm_295", "ln_corn_yield")
  else summarize_fit(m, nm, "hot_295", "warm_295", "corn_yield_bu_acre")
}, fits, names(fits)))

write.csv(result, file.path(output, "acdc-corn-heat-models-v1.csv"), row.names = FALSE)
primary <- fits$primary_295
capture.output(etable(fits[1:3], tex = FALSE), file = file.path(output, "acdc-corn-heat-models-v1.txt"))
write_json(list(
  source = "Yun and Gramig (2017), ACDC version 1.0; PURR DOI 10.4231/R72F7KK2",
  design = "Original applied panel analysis; not a replication. Outcome is corn yield in bushels per acre. County and year fixed effects; state-clustered CR1 standard errors.",
  split = "Late period is fixed ex ante at 1998, the first year after the midpoint of 1981-2015; it is a descriptive period comparison, not an estimated adaptation treatment.",
  primary_formula = "yield_ct = beta_h hot_ct + beta_w warm_ct + gamma1 precip_ct/100 + gamma2 (precip_ct/100)^2 + delta_h (hot_ct x late_t) + delta_w (warm_ct x late_t) + county FE + year FE + error_ct",
  temperature_bins = "Primary hot exposure is ACDC April-October exposure days at >=29.5 C (sum of bins centered >=30 C); warm exposure is 20.5-29.5 C. The omitted exposure category is <20.5 C. Bin temperatures approximate each one-degree interval; this is not a daily station temperature series.",
  full_extract = list(rows = nrow(d), counties = length(unique(d$county_fips)), states = length(unique(d$state_fips)), zero_yield_rows = sum(d$corn_yield_bu_acre == 0)),
  console_extract = list(rows = nrow(console), counties = length(unique(console$county_fips)), states = length(unique(console$state_fips))),
  estimates = result,
  cluster_warning = "There are 41 state clusters in the source sample. Conventional cluster-robust inference can be unreliable with limited clusters; teach this as a sensitivity, not a precision guarantee.",
  interpretation_limit = "The heat response is a within-county, common-year-adjusted association. A causal weather-shock interpretation requires conditional exogeneity of heat exposure given these effects and precipitation; the period interaction cannot identify farmer adaptation separately from technology, crop composition, reporting, or other changing response factors."
), file.path(output, "acdc-corn-heat-analysis-v1.json"), auto_unbox = TRUE, pretty = TRUE)

cat(capture.output(etable(fits[1:3], tex = FALSE)), sep = "\n")
cat("\nResults written to ", normalizePath(output), "\n", sep = "")
