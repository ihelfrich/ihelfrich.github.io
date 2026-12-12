"""Rebuild the Minnesota ACS wage-selection extracts and their manifest."""
import argparse, csv, hashlib, json, math, urllib.request, zipfile
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parents[2]
SOURCE_URL = "https://www2.census.gov/programs-surveys/acs/data/pums/2024/5-Year/csv_pmn.zip"
SOURCE_SHA256 = "4722313956b1a6ad1c45f790d3c6703b9cdddf93267d81b733f283bc245df16e"
parser = argparse.ArgumentParser()
parser.add_argument("--input-zip", type=Path, help="Use a previously downloaded Census csv_pmn.zip archive.")
args = parser.parse_args()
ARCHIVE = args.input_zip or ROOT / "tmp/acs-pums/csv_pmn.zip"
if not ARCHIVE.exists():
  ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
  urllib.request.urlretrieve(SOURCE_URL, ARCHIVE)
archive_digest = hashlib.sha256(ARCHIVE.read_bytes()).hexdigest()
if archive_digest != SOURCE_SHA256:
  raise ValueError(f"Census source archive hash mismatch: {archive_digest}")
OUTDIR = ROOT / "public/data/causal-practice"
OUTDIR.mkdir(parents=True, exist_ok=True)
FULL = OUTDIR / "acs-wage-selection-full-v1.csv"
SAMPLE = OUTDIR / "acs-wage-selection-v1.csv"
SAMPLE_N = 5000
PAID_COW = {"1", "2", "3", "4", "5"}
EDU = {
  **{str(i): 1 for i in range(1, 16)}, "16": 2, "17": 2,
  "18": 3, "19": 3, "20": 4, "21": 5, "22": 6, "23": 6, "24": 6,
}
COLUMNS = ["obs_id", "age", "age_sq", "female", "education", "married", "selected", "wage_2024", "ln_wage", "person_weight", "sample_weight"]
counts = Counter()
rows = []
with zipfile.ZipFile(ARCHIVE) as zf:
  source_name = next(name for name in zf.namelist() if name.endswith(".csv"))
  with zf.open(source_name) as raw:
    reader = csv.DictReader(line.decode("utf-8-sig") for line in raw)
    for row in reader:
      age = int(row["AGEP"])
      if not 25 <= age <= 54: continue
      edu = EDU.get(str(int(row["SCHL"])))
      if edu is None: raise ValueError(f"Unexpected SCHL value: {row['SCHL']}")
      wage_raw = int(row["WAGP"])
      wage = wage_raw * (int(row["ADJINC"]) / 1_000_000)
      selected = int(row["ESR"] in {"1", "2"} and row["COW"] in PAID_COW and wage_raw > 0)
      obs_id = len(rows) + 1
      person_weight = int(row["PWGTP"])
      sample_key = f"acs2024mn:{row['SERIALNO']}:{row['SPORDER']}".encode()
      rank = hashlib.sha256(sample_key).digest()
      values = {
        "obs_id": obs_id, "age": age, "age_sq": age * age,
        "female": int(row["SEX"] == "2"), "education": edu,
        "married": int(row["MAR"] == "1"), "selected": selected,
        "wage_2024": f"{wage:.6f}" if selected else "",
        "ln_wage": f"{math.log(wage):.9f}" if selected else "",
        "person_weight": person_weight, "sample_weight": person_weight,
      }
      rows.append((rank, values))
      counts["age_25_54"] += 1
      counts["selected_paid_wage_salary_employees"] += selected

N = len(rows)
if N < SAMPLE_N: raise ValueError(f"Expected at least {SAMPLE_N} rows; got {N}")
selected_rows = sorted(rows, key=lambda pair: pair[0])[:SAMPLE_N]
expansion = N / SAMPLE_N
for _, row in selected_rows:
  row["sample_weight"] = f"{float(row['person_weight']) * expansion:.9f}"

for path, content in ((FULL, (pair[1] for pair in rows)), (SAMPLE, (pair[1] for pair in selected_rows))):
  with path.open("w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=COLUMNS, lineterminator="\n")
    writer.writeheader(); writer.writerows(content)

def info(path):
  return {"path": str(path), "rows": sum(1 for _ in path.open(encoding="utf-8")) - 1, "bytes": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest()}
summary = {
  "source_archive": SOURCE_URL, "source_archive_bytes": ARCHIVE.stat().st_size,
  "source_archive_sha256": archive_digest, "source_file": source_name,
  "period": "2020-2024", "state": "Minnesota",
  "population_extract": {"age_25_54": N, "selected_paid_wage_salary_employees": counts["selected_paid_wage_salary_employees"], "unselected": N-counts["selected_paid_wage_salary_employees"], **info(FULL)},
  "console_sample": {"sampling": "Fixed-size 5,000-row simple random subsample using the 5,000 smallest SHA-256 ranks of ACS serial number and person number; deterministic and without replacement.", "sampling_fraction": SAMPLE_N/N, "expansion_factor": expansion, **info(SAMPLE)},
}
manifest = {
  "id": "acs-wage-selection-v1", "title": "Minnesota ACS wage selection: 2020–2024", "version": "1.0.0",
  "classification": "Original applied teaching analysis of public-use survey microdata; not a paper replication and not a causal estimate of education.",
  "source": {
    "publisher": "U.S. Census Bureau", "survey": "2020–2024 American Community Survey 5-year Public Use Microdata Sample",
    "url": SOURCE_URL, "archive_sha256": archive_digest, "source_member": source_name,
    "retrieved": "2026-12-11",
    "documentation": "https://www.census.gov/programs-surveys/acs/microdata/documentation/2024.html",
    "user_guide": "https://www2.census.gov/programs-surveys/acs/tech_docs/pums/2020_2024ACS_PUMS_User_Guide.pdf",
    "data_catalog": "https://catalog.data.gov/dataset/2024-american-community-survey-5-year-estimates-public-use-microdata-sample",
    "license": "The cited public catalog record marks access public but provides no separate dataset license statement. This release does not label the extracts CC0 or claim a separate open-data license."
  },
  "population": "Minnesota residents ages 25–54 represented in the 2020–2024 ACS 5-year person PUMS, with a valid PUMS education code.",
  "selection_rule": "selected=1 when ESR is 1 or 2 (employed civilian, at work or absent), COW is 1–5 (wage-and-salary class of worker), and WAGP is positive. Wage outcome is intentionally missing when selected=0.",
  "outcome": "ln_wage = ln(WAGP × ADJINC / 1,000,000), for positive wages only. ACS WAGP is wage or salary income during the past 12 months; the adjustment factor expresses it in the 2024 source dollar basis.",
  "analysis": {
    "question": "How does the adjusted annual wage association between bachelor's and high-school education compare under selected-sample OLS and a Heckman outcome-selection model?",
    "estimand": "Conditional associational contrast in the latent log-wage equation, not a causal return to college.",
    "wage_equation": "ln_wage = β0 + f(age) + education-group indicators + female + ε",
    "selection_equation": "selected = 1[γ0 + g(age) + education-group indicators + female (+ optional married) + u > 0]",
    "assumptions": ["Heckman two-step and maximum likelihood assume the stated functional forms and a joint-normal wage/selection error structure.", "An excluded selection predictor must affect whether wages are observed but have no direct effect on latent wages and be otherwise independent of the wage error.", "Marriage is included only as a deliberately contestable sensitivity exclusion; it is not asserted to be valid."],
    "weights": "PWGTP is the ACS person weight. The 5,000-row browser sample uses PWGTP × 97,714/5,000 to account for its second-stage fixed-size random subsampling. The 80 ACS replicate weights are omitted, so the supplied standard errors are not design-based ACS inference."
  },
  "extract": summary,
  "transformations": [
    "Read Minnesota person file psam_p27.csv from the official 2024 5-year PUMS state ZIP.",
    "Keep ages 25–54 with valid SCHL codes; map SCHL 1–15 to less than high school, 16–17 to high-school diploma or GED, 18–19 to some college, 20 to associate degree, 21 to bachelor's degree, and 22–24 to graduate/professional degree.",
    "Construct adjusted annual wage, log wage for selected records, female indicator from SEX=2, married indicator from MAR=1, and selection indicator from ESR, COW, and WAGP.",
    "Create the 5,000-row browser sample by sorting the full target extract on SHA-256 of a fixed prefix, SERIALNO, and SPORDER; retain the 5,000 lowest ranks without replacement. Scale PWGTP by the inverse inclusion probability."
  ],
  "variables": [
    {"name":"obs_id","type":"integer","definition":"Stable row order in the age-restricted source extract; not a source person identifier."},
    {"name":"age","type":"integer","definition":"Age in completed years (AGEP)."},
    {"name":"age_sq","type":"integer","definition":"Age squared; do-file uses centered age and its square for numerical stability."},
    {"name":"female","type":"binary","definition":"1 if SEX=2; 0 otherwise."},
    {"name":"education","type":"categorical 1–6","definition":"Grouped SCHL: less than high school; high-school diploma/GED; some college; associate degree; bachelor's degree; graduate/professional degree."},
    {"name":"married","type":"binary","definition":"1 if MAR=1; 0 otherwise. Used only in selection equation in the exclusion sensitivity model."},
    {"name":"selected","type":"binary","definition":"1 under the positive wage-observation rule documented above; 0 otherwise."},
    {"name":"wage_2024","type":"numeric, adjusted dollars","definition":"WAGP × ADJINC/1,000,000 for selected rows; blank otherwise."},
    {"name":"ln_wage","type":"numeric","definition":"Natural log of wage_2024 for selected rows; blank otherwise."},
    {"name":"person_weight","type":"integer","definition":"Original ACS PUMS person weight PWGTP."},
    {"name":"sample_weight","type":"numeric","definition":"PWGTP in full extract; PWGTP multiplied by 97,714/5,000 in the fixed browser subsample."}
  ],
  "files": {
    "console_csv": "/data/causal-practice/acs-wage-selection-v1.csv",
    "full_csv": "/data/causal-practice/acs-wage-selection-full-v1.csv",
    "stata_do_file": "/data/causal-practice/acs-wage-selection-v1.do",
    "extraction_script": "/scripts/causal-practice/build-acs-wage-selection-data.py",
    "practice_set": "/econometrics/practice/acs-wage-selection/",
    "student_worksheet": "/econometrics/practice/acs-wage-selection-handout/",
    "worked_key": "/econometrics/practice/acs-wage-selection-key/"
  },
  "sha256": {
    "console_csv": info(SAMPLE)["sha256"],
    "full_csv": info(FULL)["sha256"],
    "stata_do_file": hashlib.sha256((OUTDIR / "acs-wage-selection-v1.do").read_bytes()).hexdigest(),
    "extraction_script": hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
  },
  "reproducible_command": "uv run --offline python scripts/causal-practice/build-acs-wage-selection-data.py",
  "runtime_verification": {
    "product": "Econometrics Kit browser Console, pinned release 7f342244131c4d5f54834953e59dde8bf9bab70f",
    "date": "2026-12-11", "status": "Ran 11 commands in 0.67 seconds",
    "observations": 5000, "selected": 3767, "nonselected": 1233,
    "estimates": {
      "unweighted_ols_ba_minus_hs": 0.6937975,
      "person_weighted_ols_ba_minus_hs": 0.7199176,
      "two_step_no_exclusion_ba_minus_hs": 1.4377455,
      "two_step_no_exclusion_lambda": 2.409514,
      "two_step_no_exclusion_rho_truncated": 1.0,
      "two_step_married_exclusion_ba_minus_hs": -1.2055936,
      "two_step_married_exclusion_lambda": -6.155389,
      "two_step_married_exclusion_rho_truncated": -1.0,
      "person_weighted_mle_married_exclusion_ba_minus_hs": 0.7341324,
      "person_weighted_mle_married_exclusion_rho": 0.065718,
      "person_weighted_mle_married_exclusion_lambda": 0.0533954
    },
    "independent_check": {
      "software": "R base glm/lm plus an explicitly coded weighted bivariate-normal likelihood",
      "point_estimates": "Weighted and unweighted OLS and both unweighted two-step education contrasts agree with the browser Console to within 0.000005.",
      "maximum_likelihood": "Seven R starting values found a competing solution with rho=-0.92862 and a lower normalized negative log likelihood than the browser default solution at rho=0.06572. The displayed browser MLE is therefore not asserted to be the unique or global optimum; multiple starting values and sensitivity analysis are essential."
    },
    "inference_limit": "The extract omits ACS replicate weights; person-weighted standard errors are not design-based ACS variance estimates."
  }
}
manifest_path = OUTDIR / "acs-wage-selection-v1.json"
manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
summary["manifest"] = info(manifest_path)
print(json.dumps(summary, indent=2, sort_keys=True))
