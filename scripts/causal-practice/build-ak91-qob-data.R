#!/usr/bin/env Rscript

# Rebuild the 1930–39 AK quarter-of-birth teaching file from the minimal
# ASCII sample in the official MIT Angrist data archive.

args <- commandArgs(trailingOnly = TRUE)
source_url <- "https://economics.mit.edu/sites/default/files/publications/asciiqob.zip"
expected_zip_sha256 <- "0b6c505e52fd6c9f6194c356c91688acf2f8937b5023a84e754e942c9a2f2dcc"
root <- normalizePath(file.path(dirname(sub("^--file=", "", grep("^--file=", commandArgs(), value = TRUE)[1])), "../.."), mustWork = TRUE)
source_zip <- if (length(args) >= 1L) args[[1L]] else tempfile(fileext = ".zip")
output_dir <- if (length(args) >= 2L) args[[2L]] else file.path(root, "public/data/causal-practice")

if (length(args) < 1L) {
  download.file(source_url, source_zip, mode = "wb", quiet = TRUE)
}
archive_sha <- system2("shasum", c("-a", "256", shQuote(source_zip)), stdout = TRUE)
archive_sha <- strsplit(archive_sha[[1L]], "[[:space:]]+")[[1L]][1L]
if (!identical(archive_sha, expected_zip_sha256)) {
  stop("The official source archive checksum changed; inspect it before rebuilding.")
}

unpacked <- tempfile("ak91-qob-")
dir.create(unpacked)
on.exit(unlink(unpacked, recursive = TRUE), add = TRUE)
unzip(source_zip, files = "asciiqob.txt", exdir = unpacked)
source_text <- file.path(unpacked, "asciiqob.txt")
source_text_sha <- system2("shasum", c("-a", "256", shQuote(source_text)), stdout = TRUE)
source_text_sha <- strsplit(source_text_sha[[1L]], "[[:space:]]+")[[1L]][1L]
source <- read.table(
  source_text,
  header = FALSE,
  col.names = c("lwklywge", "educ", "yob", "qob", "pob"),
  colClasses = c("numeric", "numeric", "integer", "integer", "integer")
)

if (nrow(source) != 329509L || anyNA(source) ||
    !all(source$yob %in% 30:39) || !all(source$qob %in% 1:4)) {
  stop("The source no longer has the documented 1930–39 cohort structure.")
}

# In this 1980 Census sample, AGEQ is the age in quarter-year units. The
# transformation below matches AGEQ - 1900 in the larger QOB archive for all
# 40 birth-year × birth-quarter cells.
data <- data.frame(
  lwklywge = source$lwklywge,
  educ = source$educ,
  yob = source$yob,
  qob = source$qob,
  ageq = 80 - source$yob - 0.25 * (source$qob - 1L)
)

dir.create(output_dir, recursive = TRUE, showWarnings = FALSE)
csv_path <- file.path(output_dir, "ak91-qob-1930-39-v1.csv")
write.csv(data, csv_path, row.names = FALSE, quote = FALSE, na = "")

stata_do <- c(
  "* Angrist–Krueger quarter-of-birth sample, 1930–1939 cohort",
  "* Keep this file beside ak91-qob-1930-39-v1.csv.",
  'import delimited using "ak91-qob-1930-39-v1.csv", clear asdouble',
  "generate double ageqsq = ageq^2",
  "* Three common quarter-of-birth instruments; birth-year effects.",
  "ivregress 2sls lwklywge i.yob (educ = ib4.qob)",
  "estat firststage",
  "* Thirty quarter-by-birth-year interactions; birth-year effects.",
  "ivregress 2sls lwklywge i.yob (educ = ibn.yob#ib4.qob)",
  "estat firststage",
  "* Age-adjusted specification corresponding to the 1930–39 QOB Table V column.",
  "regress lwklywge educ i.yob c.ageq c.ageqsq",
  "ivregress 2sls lwklywge i.yob c.ageq c.ageqsq (educ = ibn.yob#ib4.qob)",
  "estat firststage",
  "* An overidentification test is not a test that the instruments are valid.",
  "estat overid"
)
writeLines(stata_do, file.path(output_dir, "ak91-qob-1930-39-v1.do"), useBytes = TRUE)
writeLines(c(
  "* Robust Anderson–Rubin test of the candidate return beta = 0.08.",
  "* The candidate is not selected from the reported 2SLS estimate.",
  'import delimited using "ak91-qob-1930-39-v1.csv", clear asdouble',
  'generate double ageq_centered = ageq - 45',
  'generate double ageq_centered_sq = ageq_centered^2',
  "generate double y_beta_0_08 = lwklywge - (0.08)*educ",
  "regress y_beta_0_08 i.yob c.ageq_centered c.ageq_centered_sq ibn.yob#ib4.qob, vce(robust)",
  "testparm ibn.yob#ib4.qob",
  "* Repeat for other candidate coefficients to trace a confidence set."
), file.path(output_dir, "ak91-qob-ar-beta-008-v1.do"), useBytes = TRUE)

cell_key <- interaction(data$yob, data$qob, drop = TRUE, lex.order = TRUE)
# Use a direct cell loop so the hosted summaries remain ordinary, transparent
# sufficient statistics rather than an opaque serialized model object.
cells <- do.call(rbind, lapply(split(seq_len(nrow(data)), cell_key), function(i) {
  x <- data$educ[i]
  y <- data$lwklywge[i]
  data.frame(
    yob = data$yob[i[1L]],
    qob = data$qob[i[1L]],
    n = length(i),
    ageq = data$ageq[i[1L]],
    mean_educ = mean(x),
    mean_lwklywge = mean(y),
    sum_educ = sum(x),
    sum_lwklywge = sum(y),
    sum_educ_sq = sum(x^2),
    sum_lwklywge_sq = sum(y^2),
    sum_educ_lwklywge = sum(x * y)
  )
}))
cells <- cells[order(cells$yob, cells$qob), ]
rownames(cells) <- NULL
write.csv(cells, file.path(output_dir, "ak91-qob-1930-39-cells-v1.csv"), row.names = FALSE, quote = FALSE)

y <- data$lwklywge
x <- data$educ
year_factor <- factor(data$yob)
quarter_factor <- relevel(factor(data$qob), ref = "4")
quarter_dummies <- model.matrix(~ quarter_factor)[, -1L, drop = FALSE]
year_cells <- model.matrix(~ year_factor - 1L)
quarter_year <- do.call(cbind, lapply(seq_len(ncol(quarter_dummies)), function(j) {
  quarter_dummies[, j] * year_cells
}))

exog_year <- model.matrix(~ year_factor)
exog_age <- model.matrix(~ year_factor + data$ageq + I(data$ageq^2))

first_stage <- function(exog, excluded) {
  restricted <- lm.fit(exog, x)
  expanded <- cbind(exog, excluded)
  unrestricted <- lm.fit(expanded, x)
  q <- qr(expanded)$rank - qr(exog)$rank
  df <- length(x) - qr(expanded)$rank
  rss0 <- sum(restricted$residuals^2)
  rss1 <- sum(unrestricted$residuals^2)
  c(
    F = ((rss0 - rss1) / q) / (rss1 / df),
    partial_r2 = (rss0 - rss1) / rss0,
    excluded_df = q,
    denominator_df = df
  )
}

iv_fit <- function(exog, excluded) {
  instruments <- cbind(exog, excluded)
  first <- lm.fit(instruments, x)
  fitted_x <- first$fitted.values
  projected_x <- cbind(exog, fitted_x)
  coefficients <- lm.fit(projected_x, y)$coefficients
  structural_x <- cbind(exog, x)
  residual <- y - as.vector(structural_x %*% coefficients)
  sigma2 <- sum(residual^2) / (length(y) - qr(structural_x)$rank)
  covariance <- sigma2 * solve(crossprod(projected_x))
  estimate <- coefficients[length(coefficients)]
  se <- sqrt(diag(covariance))[length(coefficients)]
  c(estimate = unname(estimate), se = unname(se))
}

ols_fit <- function(exog) {
  X <- cbind(exog, x)
  fit <- lm.fit(X, y)
  sigma2 <- sum(fit$residuals^2) / (length(y) - qr(X)$rank)
  se <- sqrt(diag(sigma2 * solve(crossprod(X))))
  c(estimate = unname(fit$coefficients[length(fit$coefficients)]), se = unname(se[length(fit$coefficients)]))
}

models <- list(
  common_quarter = list(
    label = "Three common quarter-of-birth indicators; birth-year effects",
    excluded_instruments = 3L,
    first_stage = as.list(first_stage(exog_year, quarter_dummies)),
    iv = as.list(iv_fit(exog_year, quarter_dummies)),
    ols = as.list(ols_fit(exog_year))
  ),
  quarter_by_year = list(
    label = "Thirty quarter-by-birth-year interactions; birth-year effects",
    excluded_instruments = 30L,
    first_stage = as.list(first_stage(exog_year, quarter_year)),
    iv = as.list(iv_fit(exog_year, quarter_year)),
    ols = as.list(ols_fit(exog_year))
  ),
  table_v_age_adjusted = list(
    label = "AK Table V age-adjusted 1930–39 specification",
    excluded_instruments = 30L,
    first_stage = as.list(first_stage(exog_age, quarter_year)),
    iv = as.list(iv_fit(exog_age, quarter_year)),
    ols = as.list(ols_fit(exog_age))
  )
)

results <- list(
  n = nrow(data),
  sample = "1980 Census men born 1930–1939",
  ageq_definition = "80 - yob - 0.25 * (qob - 1)",
  source = list(
    archive_url = source_url,
    archive_sha256 = expected_zip_sha256,
    extracted_text_sha256 = source_text_sha
  ),
  models = models
)
jsonlite::write_json(
  results,
  file.path(output_dir, "ak91-qob-1930-39-results-v1.json"),
  auto_unbox = TRUE,
  pretty = TRUE,
  digits = 17,
  na = "null"
)

cat("Wrote", nrow(data), "observations and", nrow(cells), "birth-year × quarter cells to", csv_path, "\n")
