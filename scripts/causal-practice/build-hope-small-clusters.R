#!/usr/bin/env Rscript

# Rebuild the teaching extracts for Set 25 from the official Conley–Taber
# Harvard Dataverse file reg.raw. Pass a local source path to run offline, or
# omit it to download and checksum the official archive file.

args <- commandArgs(trailingOnly = TRUE)
if (length(args) > 1L) stop("Pass at most one path to the official Dataverse reg.raw file.")
source_path <- if (length(args) == 1L) args[[1]] else tempfile(fileext = ".raw")
if (!file.exists(source_path)) {
  download.file(
    "https://dataverse.harvard.edu/api/access/datafile/2408173?gbrecs=true",
    source_path,
    mode = "wb",
    quiet = FALSE
  )
}
expected_md5 <- "48f43499c8ed4fa3b4ca7f00c2ed9012"
actual_md5 <- unname(tools::md5sum(source_path))
if (!identical(tolower(actual_md5), expected_md5)) {
  stop(sprintf("The source reg.raw checksum does not match the official Dataverse file: %s", actual_md5))
}
output_dir <- "public/data/causal-practice"
dir.create(output_dir, recursive = TRUE, showWarnings = FALSE)
raw <- read.table(source_path, header = FALSE, col.names = c(
  "college", "hope", "male", "black", "asian", "year", "state"
), fill = TRUE)
raw <- raw[complete.cases(raw), ]
raw$year <- as.integer(raw$year)
raw$state <- as.integer(raw$state)
raw$hope <- as.integer(raw$hope)

# Population-weighted person-level LPM. Frequency-weighted cell means exactly
# reproduce the point estimate and cluster-score sandwich of the microdata.
cells <- aggregate(
  college ~ state + year + hope + male + black + asian,
  data = raw,
  FUN = mean
)
counts <- aggregate(
  college ~ state + year + hope + male + black + asian,
  data = raw,
  FUN = length
)
names(cells)[names(cells) == "college"] <- "college_rate"
names(counts)[names(counts) == "college"] <- "cell_n"
cells <- merge(cells, counts, by = c("state", "year", "hope", "male", "black", "asian"), sort = FALSE)
cells <- cells[c("state", "year", "hope", "male", "black", "asian", "college_rate", "cell_n")]
cells <- cells[order(cells$state, cells$year, cells$male, cells$black, cells$asian), ]
frequency_cells <- cells

micro_fit <- lm(
  college_rate ~ hope + male + black + asian + factor(year) + factor(state),
  data = cells,
  weights = cell_n
)

cluster_vcov <- function(model, cluster, weights) {
  x <- model.matrix(model)
  residual <- residuals(model)
  # With frequency weights, score sums equal the sum over the original records.
  score <- x * as.numeric(residual * weights)
  grouped <- rowsum(score, cluster, reorder = TRUE)
  bread <- solve(crossprod(x, x * weights))
  n <- sum(weights)
  k <- ncol(x)
  g <- nrow(grouped)
  meat <- crossprod(grouped)
  (g / (g - 1)) * ((n - 1) / (n - k)) * bread %*% meat %*% bread
}

weighted_beta <- unname(coef(micro_fit)["hope"])
weighted_se <- sqrt(cluster_vcov(micro_fit, cells$state, cells$cell_n)["hope", "hope"])
weighted_ci <- weighted_beta + c(-1, 1) * qt(.975, 41) * weighted_se

# Equal-state outcome: absorb shared demographic slopes, then give each
# observed state-year cell one vote, following the authors' ga_ew.do procedure.
cells$state_year <- factor(paste(cells$state, cells$year, sep = "_"))
cell_fit <- lm(
  college_rate ~ male + black + asian + state_year - 1,
  data = cells,
  weights = cell_n
)
demo <- model.matrix(~ male + black + asian - 1, data = cells)
demo_slopes <- coef(cell_fit)[c("male", "black", "asian")]
cells$adjusted_beta <- fitted(cell_fit) - as.numeric(demo %*% demo_slopes)
equal_cells <- aggregate(
  cbind(adjusted_beta, hope) ~ state + year,
  data = cells,
  FUN = mean
)
equal_cells$state <- as.integer(equal_cells$state)
equal_cells$year <- as.integer(equal_cells$year)
equal_cells <- equal_cells[order(equal_cells$state, equal_cells$year), ]
equal_fit <- lm(adjusted_beta ~ hope + factor(year) + factor(state), data = equal_cells)
equal_beta <- unname(coef(equal_fit)["hope"])
equal_se <- sqrt(cluster_vcov(equal_fit, equal_cells$state, rep(1, nrow(equal_cells)))["hope", "hope"])
equal_ci <- equal_beta + c(-1, 1) * qt(.975, 41) * equal_se

# The authors' finite-support placebo procedure: use Georgia's policy-time
# path, demean it within each state, and compare its slope in Georgia with the
# slopes in the 41 control states. This is distributional inference under
# stated assumptions; it does not randomize or validate Georgia's policy choice.
placebo_slopes <- function(model, frame, outcome_name, beta) {
  eta <- residuals(model) + beta * frame$hope
  time_path <- as.numeric(frame$year >= 1993)
  if ("cell_n" %in% names(frame)) {
    means <- tapply(time_path * frame$cell_n, frame$state, sum) /
      tapply(frame$cell_n, frame$state, sum)
  } else {
    means <- tapply(time_path, frame$state, mean)
  }
  dtil <- time_path - unname(means[as.character(frame$state)])
  states <- sort(unique(frame$state))
  slopes <- vapply(states, function(s) {
    at <- frame$state == s
    if ("cell_n" %in% names(frame)) {
      sum(eta[at] * dtil[at] * frame$cell_n[at]) / sum(dtil[at]^2 * frame$cell_n[at])
    } else {
      sum(eta[at] * dtil[at]) / sum(dtil[at]^2)
    }
  }, numeric(1))
  names(slopes) <- as.character(states)
  slopes
}

weighted_slopes <- placebo_slopes(micro_fit, cells, "college_rate", weighted_beta)
equal_slopes <- placebo_slopes(equal_fit, equal_cells, "adjusted_beta", equal_beta)
finite_ci <- function(beta, slopes, level = .95) {
  controls <- sort(slopes[names(slopes) != "58"])
  n_controls <- length(controls)
  n_states <- n_controls + 1L
  lower_index <- floor((1 - level) / 2 * (n_states - 1))
  upper_index <- ceiling((1 + level) / 2 * (n_states - 1))
  # Match the one-based order indices in the authors' Stata do-file.
  lower_index <- max(1L, min(n_controls, lower_index))
  upper_index <- max(1L, min(n_controls, upper_index))
  c(beta - controls[upper_index], beta - controls[lower_index])
}

weighted_ct95 <- finite_ci(weighted_beta, weighted_slopes, .95)
weighted_ct90 <- finite_ci(weighted_beta, weighted_slopes, .90)
equal_ct95 <- finite_ci(equal_beta, equal_slopes, .95)
equal_ct90 <- finite_ci(equal_beta, equal_slopes, .90)

write.csv(frequency_cells, file.path(output_dir, "hope-georgia-frequency-cells-v1.csv"), row.names = FALSE, na = "")
write.csv(equal_cells, file.path(output_dir, "hope-georgia-equal-state-v1.csv"), row.names = FALSE, na = "")
comparison <- list(
  source_rows = nrow(raw),
  weighted = list(
    estimate = weighted_beta, cluster_se = weighted_se,
    conventional_95 = as.numeric(weighted_ci),
    conley_taber_95 = as.numeric(weighted_ct95), conley_taber_90 = as.numeric(weighted_ct90),
    placebo_slopes = as.list(weighted_slopes)
  ),
  equal_state = list(
    estimate = equal_beta, cluster_se = equal_se,
    conventional_95 = as.numeric(equal_ci),
    conley_taber_95 = as.numeric(equal_ct95), conley_taber_90 = as.numeric(equal_ct90),
    placebo_slopes = as.list(equal_slopes)
  ),
  provenance_note = "Reconstruction of selected Table I methods, not a complete replication. The policy was not randomized."
)
jsonlite_missing <- !requireNamespace("jsonlite", quietly = TRUE)
if (jsonlite_missing) stop("Install jsonlite in your R environment to write the machine-readable comparison.")
jsonlite::write_json(comparison, file.path(output_dir, "hope-georgia-inference-v1.json"), auto_unbox = TRUE, pretty = TRUE, digits = 12, null = "null")

cat(sprintf("Rows=%d; cells=%d; state-year cells=%d\n", nrow(raw), nrow(cells), nrow(equal_cells)))
cat(sprintf("Weighted: beta=%.8f, CR1 SE=%.8f, conventional 95%%=[%.6f, %.6f], C-T 95%%=[%.6f, %.6f]\n", weighted_beta, weighted_se, weighted_ci[1], weighted_ci[2], weighted_ct95[1], weighted_ct95[2]))
cat(sprintf("Equal state: beta=%.8f, CR1 SE=%.8f, conventional 95%%=[%.6f, %.6f], C-T 95%%=[%.6f, %.6f]\n", equal_beta, equal_se, equal_ci[1], equal_ci[2], equal_ct95[1], equal_ct95[2]))
