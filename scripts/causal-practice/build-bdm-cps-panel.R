#!/usr/bin/env Rscript

# Build the Set 12 state-year panel from Olden and Møen's prepared MORG sample.
# This is a transparent age-only adaptation, not the BDM Table II outcome:
# the prepared source file does not retain education or CPS earnings weights.

args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 2L) {
  stop("Usage: Rscript build-bdm-cps-panel.R df_strip.rds output.csv", call. = FALSE)
}

input_file <- normalizePath(args[[1]], mustWork = TRUE)
output_file <- args[[2]]
data <- readRDS(input_file)
needed <- c("state", "age", "uearnwk", "year", "luearnwk", "female")
if (!all(needed %in% names(data))) {
  stop("Prepared MORG file is missing required variables: ",
       paste(setdiff(needed, names(data)), collapse = ", "), call. = FALSE)
}
if (any(data$age < 25 | data$age > 50, na.rm = TRUE) ||
    any(data$uearnwk <= 0, na.rm = TRUE) ||
    !all(1979:1999 %in% unique(data$year))) {
  stop("Prepared source does not match the documented age, wage, and year sample.", call. = FALSE)
}

state_names <- c(
  `63`="Alabama", `94`="Alaska", `86`="Arizona", `71`="Arkansas",
  `93`="California", `84`="Colorado", `16`="Connecticut", `51`="Delaware",
  `59`="Florida", `58`="Georgia", `95`="Hawaii", `82`="Idaho",
  `33`="Illinois", `32`="Indiana", `42`="Iowa", `47`="Kansas",
  `61`="Kentucky", `72`="Louisiana", `11`="Maine", `52`="Maryland",
  `14`="Massachusetts", `34`="Michigan", `41`="Minnesota", `64`="Mississippi",
  `43`="Missouri", `81`="Montana", `46`="Nebraska", `88`="Nevada",
  `12`="New Hampshire", `22`="New Jersey", `85`="New Mexico", `21`="New York",
  `56`="North Carolina", `44`="North Dakota", `31`="Ohio", `73`="Oklahoma",
  `92`="Oregon", `23`="Pennsylvania", `15`="Rhode Island", `57`="South Carolina",
  `45`="South Dakota", `62`="Tennessee", `74`="Texas", `87`="Utah",
  `13`="Vermont", `54`="Virginia", `91`="Washington", `55`="West Virginia",
  `35`="Wisconsin", `83`="Wyoming"
)

women <- data[data$female == 1 & data$state != 53 & data$year >= 1979 & data$year <= 1999, ]
if (nrow(women) == 0L || length(unique(women$state)) != 50L) {
  stop("Expected the 50 U.S. states after excluding the District of Columbia.", call. = FALSE)
}
women$age_adjusted_log_weekly_earnings <- stats::residuals(
  stats::lm(luearnwk ~ age + I(age^2) + I(age^3) + I(age^4), data = women)
)

state_year <- aggregate(
  cbind(mean_log_weekly_earnings = women$luearnwk,
        age_adjusted_log_weekly_earnings = women$age_adjusted_log_weekly_earnings),
  by = list(state = as.integer(women$state), year = as.integer(women$year)),
  FUN = mean
)
counts <- aggregate(women$year, by = list(state = as.integer(women$state),
                                          year = as.integer(women$year)), FUN = length)
names(counts)[3] <- "women_in_cell"
state_year <- merge(state_year, counts, by = c("state", "year"), sort = TRUE)
state_year$state_name <- unname(state_names[as.character(state_year$state)])
state_year <- state_year[c("state", "state_name", "year", "women_in_cell",
                           "mean_log_weekly_earnings", "age_adjusted_log_weekly_earnings")]

if (nrow(state_year) != 1050L || anyNA(state_year) ||
    anyDuplicated(state_year[c("state", "year")]) ||
    any(table(state_year$state) != 21L) ||
    any(table(state_year$year) != 50L)) {
  stop("Expected a balanced 50-state by 21-year panel with complete cells.", call. = FALSE)
}

dir.create(dirname(output_file), recursive = TRUE, showWarnings = FALSE)
utils::write.csv(state_year, output_file, row.names = FALSE, na = "", fileEncoding = "UTF-8")
cat(sprintf("Wrote %s rows (%s states x %s years) to %s\n",
            nrow(state_year), length(unique(state_year$state)),
            length(unique(state_year$year)), output_file))
cat(sprintf("Source records: %s women, unweighted; age-quartic residualization only.\n",
            format(nrow(women), big.mark = ",")))
