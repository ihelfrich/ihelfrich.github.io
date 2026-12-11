source_url <- "https://davidcard.berkeley.edu/data_sets/proximity.zip"
source_sha256 <- "0e9b2ad4182ea631ca3dd8a5fff6c1b0ab86b56c6a3fa868870f716e8d82691f"
args <- commandArgs(trailingOnly = TRUE)
source_zip <- if (length(args) >= 1) args[[1]] else tempfile("card-proximity-", fileext = ".zip")
csv_path <- if (length(args) >= 2) args[[2]] else "public/data/causal-practice/card-proximity-v1.csv"

if (!file.exists(source_zip)) {
  status <- utils::download.file(source_url, source_zip, mode = "wb", quiet = TRUE)
  if (status != 0L) stop("Could not download the author-hosted Card data archive.")
}
hash_line <- system2("shasum", c("-a", "256", source_zip), stdout = TRUE)
if (length(hash_line) != 1L || !grepl(paste0("^", source_sha256, "\\s"), hash_line)) {
  stop("Card source archive checksum does not match the pinned author-hosted file.")
}

variables <- c(
  "id", "nearc2", "nearc4", "nearc4a", "nearc4b", "ed76", "ed66", "age76",
  "daded", "nodaded", "momed", "nomomed", "weight", "momdad14", "sinmom14", "step14",
  paste0("reg66", 1:9), "south66", "work76", "work78", "lwage76", "lwage78", "famed",
  "black", "smsa76r", "smsa78r", "reg76r", "reg78r", "reg80r", "smsa66r", "wage76",
  "wage78", "wage80", "noint78", "noint80", "enroll76", "enroll78", "enroll80",
  "kww", "iq", "marsta76", "marsta78", "marsta80", "libcrd14"
)
records <- read.table(
  unz(source_zip, "nls.dat"), header = FALSE, col.names = variables,
  na.strings = ".", strip.white = TRUE, comment.char = "", check.names = FALSE
)
if (nrow(records) != 3613L || ncol(records) != 52L || anyDuplicated(records$id)) {
  stop("Unexpected Card source dimensions or identifiers.")
}
if (sum(!is.na(records$lwage76)) != 3010L || sum(!is.na(records$wage76)) != 3017L) {
  stop("Unexpected 1976 wage/log-wage observation counts.")
}
if (abs(mean(records$nearc4) - 0.6781068) > 1e-7 || abs(mean(records$ed76) - 13.2252975) > 1e-6 || abs(mean(records$lwage76, na.rm = TRUE) - 6.2618319) > 1e-6) {
  stop("Source summary checks do not match the author codebook.")
}
dir.create(dirname(csv_path), recursive = TRUE, showWarnings = FALSE)
write.csv(records, csv_path, row.names = FALSE, na = "", fileEncoding = "UTF-8")
cat("Source SHA-256:", sub("\\s+.*$", "", hash_line), "\n")
cat("Rows:", nrow(records), "Columns:", ncol(records), "\n")
cat("Complete 1976 log-wage analysis sample:", sum(!is.na(records$lwage76)), "\n")
cat("CSV:", normalizePath(csv_path), "\n")
