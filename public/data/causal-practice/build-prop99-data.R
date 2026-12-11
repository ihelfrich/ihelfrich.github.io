args <- commandArgs(trailingOnly = TRUE)
archive <- if (length(args) >= 1) args[[1]] else tempfile("tidysynth_0.2.1_", fileext = ".tar.gz")
output_dir <- if (length(args) >= 2) args[[2]] else "public/data/causal-practice"
archive_url <- "https://cran.r-project.org/src/contrib/tidysynth_0.2.1.tar.gz"
expected_sha256 <- "046b416b437dd2f3d5610ac6a594db1c941c3cf9c208becfdfed0a76ce553281"

if (!file.exists(archive)) {
  dir.create(dirname(archive), recursive = TRUE, showWarnings = FALSE)
  utils::download.file(archive_url, archive, mode = "wb", quiet = TRUE)
}

sha_tool <- Sys.which("sha256sum")
sha_args <- archive
if (identical(sha_tool, "")) {
  sha_tool <- Sys.which("shasum")
  sha_args <- c("-a", "256", archive)
}
if (identical(sha_tool, "")) stop("Install sha256sum or shasum to verify the source archive.")
sha_line <- system2(sha_tool, args = sha_args, stdout = TRUE, stderr = TRUE)
observed_sha256 <- strsplit(sha_line[[1]], "[[:space:]]+")[[1]][1]
if (!identical(observed_sha256, expected_sha256)) stop("tidysynth 0.2.1 archive checksum mismatch.")

extract_dir <- tempfile("prop99-extract-")
dir.create(extract_dir)
utils::untar(archive, files = "tidysynth/data/smoking.rda", exdir = extract_dir)
data_env <- new.env(parent = emptyenv())
load(file.path(extract_dir, "tidysynth/data/smoking.rda"), envir = data_env)
smoking <- data_env$smoking
expected_names <- c("state", "year", "cigsale", "lnincome", "beer", "age15to24", "retprice")
if (!identical(names(smoking), expected_names)) stop("Unexpected smoking source columns.")
if (nrow(smoking) != 1209L || length(unique(smoking$state)) != 39L) stop("Unexpected state panel dimensions.")
if (!setequal(smoking$year, rep(1970:2000, times = 39))) stop("Unexpected year coverage in smoking data.")
if (anyNA(smoking[c("state", "year", "cigsale")])) stop("State, year, and outcome must be complete.")
if (!all(is.finite(smoking$cigsale)) || anyDuplicated(smoking[c("state", "year")])) stop("Invalid or duplicate state-year outcomes.")
if (!"California" %in% smoking$state) stop("California is missing from the panel.")

smoking$state <- as.character(smoking$state)
smoking <- smoking[order(smoking$state, smoking$year), expected_names]
dir.create(output_dir, recursive = TRUE, showWarnings = FALSE)
csv_path <- file.path(output_dir, "smoking-prop99-v1.csv")
utils::write.csv(smoking, csv_path, row.names = FALSE, quote = TRUE, na = "")
script_path <- "scripts/causal-practice/build-prop99-data.R"
if (file.exists(script_path)) file.copy(script_path, file.path(output_dir, "build-prop99-data.R"), overwrite = TRUE)
cat("Extracted", nrow(smoking), "rows and", ncol(smoking), "source columns to", csv_path, "\n")
cat("State-year panel:", length(unique(smoking$state)), "states,", min(smoking$year), "–", max(smoking$year), "\n")
cat("Missing covariates (preserved):", paste(names(which(colSums(is.na(smoking)) > 0)), colSums(is.na(smoking))[colSums(is.na(smoking)) > 0], collapse = "; "), "\n")
cat("Source archive SHA-256:", observed_sha256, "\n")
unlink(extract_dir, recursive = TRUE)
