args <- commandArgs(trailingOnly = TRUE)
output_dir <- if (length(args) >= 1) args[[1]] else "public/data/causal-practice"

sources <- list(
  causaldata = list(
    url = "https://cran.r-project.org/src/contrib/causaldata_0.1.4.tar.gz",
    sha256 = "a3cf626e92fc1d173ffac0287dfa1b2069958395cbab91e8b555540a89b06549",
    member = "causaldata/data/nsw_mixtape.rda"
  ),
  MatchIt = list(
    url = "https://cran.r-project.org/src/contrib/MatchIt_4.8.2.tar.gz",
    sha256 = "7e23548ed4c1250a2965b0b44e18d2e2c9885c3884778b0b7b936e8107da6c8a",
    member = "MatchIt/data/lalonde.tab"
  )
)

sha_tool <- Sys.which("shasum")
if (identical(sha_tool, "")) stop("Install shasum to verify the source archives.")
work <- tempfile("nsw-matching-source-")
dir.create(work)
archives <- list()
for (name in names(sources)) {
  source <- sources[[name]]
  archive <- file.path(work, paste0(name, ".tar.gz"))
  utils::download.file(source$url, archive, mode = "wb", quiet = TRUE)
  observed <- strsplit(system2(sha_tool, c("-a", "256", archive), stdout = TRUE)[[1]], "[[:space:]]+")[[1]][1]
  if (!identical(observed, source$sha256)) stop(paste(name, "source archive SHA-256 mismatch"))
  utils::untar(archive, files = source$member, exdir = work)
  archives[[name]] <- list(path = archive, sha256 = observed)
}

data_env <- new.env(parent = baseenv())
load(file.path(work, sources$causaldata$member), envir = data_env)
rct_source <- data_env$nsw_mixtape
if (!identical(dim(rct_source), c(445L, 11L))) stop("Unexpected causaldata::nsw_mixtape dimensions")

observational_source <- utils::read.table(
  file.path(work, sources$MatchIt$member),
  header = TRUE,
  stringsAsFactors = FALSE,
  check.names = FALSE,
)
if (!identical(dim(observational_source), c(614L, 9L))) stop("Unexpected MatchIt::lalonde dimensions")

make_sample <- function(data, sample_name, group_name, treatment, columns) {
  out <- data.frame(
    sample = sample_name,
    record_id = seq_len(nrow(data)),
    comparison_source = group_name,
    treat = as.integer(data[[treatment]]),
    age = as.numeric(data[[columns$age]]),
    educ = as.numeric(data[[columns$educ]]),
    black = as.integer(data[[columns$black]]),
    hisp = as.integer(data[[columns$hisp]]),
    married = as.integer(data[[columns$married]]),
    nodegree = as.integer(data[[columns$nodegree]]),
    re74 = as.numeric(data[[columns$re74]]),
    re75 = as.numeric(data[[columns$re75]]),
    re78 = as.numeric(data[[columns$re78]]),
    stringsAsFactors = FALSE
  )
  out
}

rct <- make_sample(
  rct_source,
  sample_name = "NSW_RCT",
  group_name = "National Supported Work randomized experiment",
  treatment = "treat",
  columns = list(age = "age", educ = "educ", black = "black", hisp = "hisp", married = "marr", nodegree = "nodegree", re74 = "re74", re75 = "re75", re78 = "re78")
)

if (!"race" %in% names(observational_source)) stop("Expected the current MatchIt lalonde race variable")
observational_source$black <- as.integer(observational_source$race == "black")
observational_source$hispan <- as.integer(observational_source$race == "hispan")
observational <- make_sample(
  observational_source,
  sample_name = "NSW_CPS3",
  group_name = "NSW treated plus external CPS-3 controls",
  treatment = "treat",
  columns = list(age = "age", educ = "educ", black = "black", hisp = "hispan", married = "married", nodegree = "nodegree", re74 = "re74", re75 = "re75", re78 = "re78")
)

rows <- rbind(rct, observational)
rows <- rows[order(rows$sample, rows$record_id), ]
if (nrow(rows) != 1059L || anyNA(rows) || anyDuplicated(rows[c("sample", "record_id")])) stop("Invalid combined teaching extract")
if (!identical(as.integer(table(rct$treat)), c(260L, 185L))) stop("Unexpected randomized sample arm sizes")
if (!identical(as.integer(table(observational$treat)), c(429L, 185L))) stop("Unexpected observational sample arm sizes")
if (!all(rct$treat[1:185] == 1L) || !all(observational$treat[1:185] == 1L)) stop("Expected the shared NSW treated participants first in both source samples")
treated_fields <- c("age", "educ", "black", "hisp", "married", "nodegree", "re74", "re75", "re78")
if (max(abs(as.matrix(rct[1:185, treated_fields]) - as.matrix(observational[1:185, treated_fields]))) > 0.002) stop("The treated records do not align across the two samples")

dir.create(output_dir, recursive = TRUE, showWarnings = FALSE)
csv_path <- file.path(output_dir, "nsw-matching-v1.csv")
utils::write.csv(rows, csv_path, row.names = FALSE, quote = TRUE, na = "")
script_path <- "scripts/causal-practice/build-nsw-matching-data.R"
if (file.exists(script_path)) file.copy(script_path, file.path(output_dir, "build-nsw-matching-data.R"), overwrite = TRUE)

cat("Extracted", nrow(rows), "rows:", nrow(rct), "randomized NSW and", nrow(observational), "treated + CPS-3 observations.\n")
cat("RCT arm sizes:", paste(names(table(rct$treat)), as.integer(table(rct$treat)), collapse = "; "), "\n")
cat("CPS-3 sample sizes:", paste(names(table(observational$treat)), as.integer(table(observational$treat)), collapse = "; "), "\n")
cat("RCT re78 difference:", mean(rct$re78[rct$treat == 1]) - mean(rct$re78[rct$treat == 0]), "\n")
cat("CPS-3 raw difference:", mean(observational$re78[observational$treat == 1]) - mean(observational$re78[observational$treat == 0]), "\n")
cat("CSV:", normalizePath(csv_path), "\n")
for (name in names(archives)) cat(name, "archive SHA-256:", archives[[name]]$sha256, "\n")
unlink(work, recursive = TRUE)
