args <- commandArgs(trailingOnly = TRUE)
archive <- if (length(args) >= 1) args[[1]] else tempfile("RDHonest_1.0.3_", fileext = ".tar.gz")
output_dir <- if (length(args) >= 2) args[[2]] else "public/data/causal-practice"
archive_url <- "https://cran.r-project.org/src/contrib/Archive/RDHonest/RDHonest_1.0.3.tar.gz"
expected_sha256 <- "0a1e370e1300b9d5a2771b71ffd8eed8c17d3bf5e777839a872e96fd36e3d73e"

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
if (!identical(observed_sha256, expected_sha256)) stop("RDHonest 1.0.3 archive checksum mismatch.")

extract_dir <- tempfile("lee08-extract-")
dir.create(extract_dir)
utils::untar(archive, files = "RDHonest/data/lee08.rda", exdir = extract_dir)
data_env <- new.env(parent = emptyenv())
load(file.path(extract_dir, "RDHonest/data/lee08.rda"), envir = data_env)
lee08 <- data_env$lee08
if (!identical(names(lee08), c("voteshare", "margin"))) stop("Unexpected lee08 source columns.")
if (nrow(lee08) != 6558L || anyNA(lee08)) stop("Unexpected Lee data dimensions or missing values.")
if (!all(is.finite(lee08$voteshare)) || !all(is.finite(lee08$margin))) stop("Non-finite source values found.")
if (any(lee08$margin == 0)) stop("The source data changed: an exact-zero margin was not expected.")

dir.create(output_dir, recursive = TRUE, showWarnings = FALSE)
csv_path <- file.path(output_dir, "lee08-close-election-v1.csv")
utils::write.csv(lee08[c("margin", "voteshare")], csv_path, row.names = FALSE, quote = FALSE, na = "")
if (file.exists("scripts/causal-practice/build-lee08-data.R")) {
  file.copy("scripts/causal-practice/build-lee08-data.R", file.path(output_dir, "build-lee08-data.R"), overwrite = TRUE)
}
cat("Extracted", nrow(lee08), "rows and", ncol(lee08), "source columns to", csv_path, "\n")
cat("Source archive SHA-256:", observed_sha256, "\n")
unlink(extract_dir, recursive = TRUE)
