#!/usr/bin/env python3
"""Assemble the public manifest from the deterministic build and analysis receipts."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "public/data/causal-practice"
SUMMARY_PATH = PUBLIC / "acdc-corn-heat-build-summary-v1.json"
ANALYSIS_PATH = ROOT / "work/set22-acdc/output/acdc-corn-heat-analysis-v1.json"
MANIFEST_PATH = PUBLIC / "acdc-corn-heat-v1.json"


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def file_record(path: str) -> dict[str, object]:
    absolute = ROOT / path.lstrip("/") if path.startswith("/") else ROOT / path
    return {"path": path, "bytes": absolute.stat().st_size, "sha256": sha256(absolute)}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--analysis", type=Path, default=ANALYSIS_PATH)
    args = parser.parse_args()
    build = json.loads(SUMMARY_PATH.read_text(encoding="utf-8"))
    analysis = json.loads(args.analysis.read_text(encoding="utf-8"))
    full = PUBLIC / "acdc-corn-heat-full-v1.csv"
    console = PUBLIC / "acdc-corn-heat-v1.csv"
    source_script = ROOT / "scripts/causal-practice/build-acdc-corn-heat-data.py"
    analysis_script = ROOT / "scripts/causal-practice/analyze-acdc-corn-heat.R"
    manifest = {
        "id": "acdc-corn-heat-v1",
        "title": "Did U.S. corn yields become less sensitive to extreme heat?",
        "version": "1.0.0",
        "created": "2026-12-11",
        "classification": "Original applied teaching analysis of public county-level data; not a replication.",
        "source": {
            "authors": ["Seong Do Yun", "Benjamin M. Gramig"],
            "title": "Agro-Climatic Data by County, 1981-2015",
            "publisher": "Purdue University Research Repository",
            "doi": "10.4231/R72F7KK2",
            "record": "https://purr.purdue.edu/publications/2730/1",
            "archive_url": build["source_archive"],
            "archive_bytes": build["source_archive_bytes"],
            "archive_sha256": build["source_archive_sha256"],
            "source_version": "1.0 / archived 2018-08-07",
            "source_members_used": [
                "Agro-Climatic Data by County/yielddata.csv",
                "Agro-Climatic Data by County/gddAprOct.csv",
                "Agro-Climatic Data by County/pptAprOct.csv",
            ],
            "source_members_available": build["source_members"],
            "retrieved": "2026-12-11",
            "license": "Creative Commons Attribution 3.0 Unported (CC BY 3.0), confirmed on the PURR record and the bundled README. Attribute Yun and Gramig (2017) and DOI 10.4231/R72F7KK2.",
            "license_url": "https://creativecommons.org/licenses/by/3.0/",
            "related_data_paper": "Yun, Gramig, and Albrecht (2019), DOI 10.3390/data4020066. Its journal page was not directly fetchable by Spider; the archived full text and the official data repository were checked.",
        },
        "population": "County-years in the contiguous United States with a reported corn yield and complete April-October ACDC weather variables, 1981-2015.",
        "source_extract": build["population_extract"],
        "console_sample": build["console_sample"],
        "source_row_accounting": build["source_row_accounting"],
        "temperature_exposure_duration_diagnostic_days": build["temperature_exposure_duration_diagnostic_days"],
        "analysis": {
            "question": "Did the within-county association between very hot growing-season exposure and corn yield differ between 1981-1997 and 1998-2015?",
            "status": "Original applied analysis; estimates describe a conditional panel relationship. The period split does not identify adaptation separately.",
            "outcome": "Annual corn yield in bushels per acre; reported zeros are retained.",
            "primary_estimand": "Within-county change in reported corn yield associated with an additional ACDC estimated exposure day in the selected high-temperature interval, relative to omitted exposure below 20.5 C, conditional on moderate exposure, precipitation, county effects, and year effects.",
            "period_contrast": "The high-heat slope difference between 1998-2015 and 1981-1997; the 1998 split was chosen as the midpoint boundary before fitting the full-sample analysis model. This is not an externally registered pre-analysis plan.",
            "primary_formula": "Yield_ct = alpha_c + lambda_t + beta_H H_ct + beta_W W_ct + gamma_1 P_ct + gamma_2 P_ct^2 + delta_H (H_ct x Late_t) + delta_W (W_ct x Late_t) + epsilon_ct",
            "primary_heat_definition": "H is the sum of exposure bins centered at 30 C or above, approximating exposure at or above 29.5 C. W sums bins centered at 21 C through 29 C (20.5-29.5 C). Adjacent sensitivity boundaries use bins centered at 29 C and 31 C. Bins are estimated exposure times, not station temperatures.",
            "controls": "April-October precipitation divided by 100 and its square.",
            "fixed_effects": ["county", "year"],
            "inference": "Standard errors clustered by state (41 clusters) in R fixest and statistical package browser Console. Finite-cluster inference remains a concern; the browser's interactive readout uses CR0 without finite-sample correction.",
            "pre_estimation_note": "The outcome, heat bins, controls, fixed effects, 1998 split, and nearby cutoff sensitivities were fixed in the analysis code before the full-sample response regressions were run. No external registry preregistration was performed.",
            "identification_assumption": "A causal weather-shock reading requires residual within-county heat deviations to be independent of other yield determinants conditional on county effects, year effects, and precipitation. Heat can covary with humidity, pests, irrigation, soil moisture, and local shocks; those are not all observed.",
            "limitations": [
                "The county panel is observational and the causal interpretation requires conditional weather-shock exogeneity.",
                "Period interaction cannot separate adaptation from technology, crop composition, reporting, or other changing conditions.",
                "Temperature is county-level area-weighted estimated exposure, not farm-level observed temperature.",
                "Boundary cutoffs approximate the one-degree bins and do not establish a biological threshold.",
                "The browser county-panel sample is deterministic and designed for Console performance; its estimates are not national probability-sample estimates.",
                "Only 41 states contribute corn yields; conventional cluster-robust inference may be unreliable with a limited cluster count.",
                "No weather-yield table is redistributed beyond the source-derived CSV; the original source bundle is linked and hashed.",
            ],
            "full_sample_estimates": analysis["estimates"],
            "model_fit_note": "R fixest drops 67 singleton county observations in the two-way fixed-effects regression; the primary model uses 70,654 of the 70,721 source-derived rows.",
        },
        "transformations": [
            "Join yielddata.csv, gddAprOct.csv, and pptAprOct.csv by source stco and year.",
            "Drop source rows with missing year, missing corn yield, or missing April-October weather; retain reported zero corn yields.",
            "Map source stco to county_fips and derive state_fips as integer(stco) // 1000.",
            "Sum April-October heat exposure bins centered at 21-28 C, 29 C, 30 C, and 31-60 C into the four disclosed interval variables; retain the source exposure units (estimated exposure days).",
            "Set late_period = 1 for 1998-2015 and 0 for 1981-1997.",
            "Build a deterministic 180-county panel by SHA-256 county ranking and state-stratified allocations approximately proportional to the source corn-county counts; retain every eligible year in selected counties.",
        ],
        "variables": [
            {"name": "county_fips", "type": "integer", "definition": "Source ACDC stco: state FIPS followed by county FIPS."},
            {"name": "state_fips", "type": "integer", "definition": "First two FIPS digits, derived as floor(county_fips / 1000). Used for clustered inference."},
            {"name": "year", "type": "integer", "definition": "Calendar year from 1981 through 2015."},
            {"name": "corn_yield_bu_acre", "type": "numeric", "definition": "Reported USDA-NASS county corn yield in bushels per acre. The 501 source zero values are retained."},
            {"name": "ln_corn_yield", "type": "numeric or blank", "definition": "Natural log of corn yield, defined only for positive-yield sensitivity models."},
            {"name": "heat_20p5_28p5_days", "type": "numeric", "definition": "Sum of ACDC gddAprOct bins centered at 21 C through 28 C, approximately 20.5-28.5 C exposure."},
            {"name": "heat_28p5_29p5_days", "type": "numeric", "definition": "ACDC gddAprOct bin centered at 29 C, approximately 28.5-29.5 C exposure."},
            {"name": "heat_29p5_30p5_days", "type": "numeric", "definition": "ACDC gddAprOct bin centered at 30 C, approximately 29.5-30.5 C exposure."},
            {"name": "heat_ge30p5_days", "type": "numeric", "definition": "Sum of ACDC bins centered at 31-60 C, approximately 30.5 C and higher."},
            {"name": "precip_mm", "type": "numeric", "definition": "April-October total precipitation in millimeters."},
            {"name": "late_period", "type": "binary", "definition": "1 for 1998-2015; 0 for 1981-1997."},
        ],
        "files": {
            "browser_csv": file_record("/public/data/causal-practice/acdc-corn-heat-v1.csv"),
            "full_csv": file_record("/public/data/causal-practice/acdc-corn-heat-full-v1.csv"),
            "stata_do_file": file_record("/public/data/causal-practice/acdc-corn-heat-v1.do"),
            "extraction_script": file_record("/scripts/causal-practice/build-acdc-corn-heat-data.py"),
            "analysis_script": file_record("/scripts/causal-practice/analyze-acdc-corn-heat.R"),
            "manifest_script": file_record("/scripts/causal-practice/build-acdc-corn-heat-manifest.py"),
            "practice_set": "/econometrics/practice/corn-heat/",
            "student_worksheet": "/econometrics/practice/corn-heat-handout/",
            "worked_key": "/econometrics/practice/corn-heat-key/",
            "student_pdf": "/data/causal-practice/acdc-corn-heat-student-v1.pdf",
            "key_pdf": "/data/causal-practice/acdc-corn-heat-key-v1.pdf",
        },
        "reproducible_commands": [
            "uv run --offline python scripts/causal-practice/build-acdc-corn-heat-data.py",
            "Rscript scripts/causal-practice/analyze-acdc-corn-heat.R",
            "uv run --offline python scripts/causal-practice/build-acdc-corn-heat-manifest.py",
        ],
        "runtime_verification": {
            "status": "Executed in the built site preview; imported the hosted sample, ran the supplied do-file, and inspected the statistical package output.",
            "product": "Econometrics Kit browser Console, pinned release 7f342244131c4d5f54834953e59dde8bf9bab70f",
            "date": "2026-12-11",
            "target_observations": build["console_sample"]["observations"],
            "commands": [
                "import delimited using \"acdc-corn-heat-current.csv\", clear asdouble",
                "isid county_fips year",
                "areg corn_yield_bu_acre c.hot_days c.warm_days precip_100 precip_100_sq c.hot_days#i.late_period c.warm_days#i.late_period i.year, absorb(county_fips) vce(cluster state_fips)",
            ],
            "results": {
                "observations": 4768,
                "county_effects": 180,
                "state_clusters": 41,
                "hot_days_1981_1997": {"estimate": -1.000103, "clustered_se_cr1": 0.1278807},
                "hot_days_period_change": {"estimate": 0.0473765, "clustered_se_cr1": 0.159925},
                "interpretation": "The estimated hot-exposure slope is negative before 1998; the period interaction is imprecise. This comparison does not isolate farmer adaptation.",
            },
            "cross_check": "The browser interaction's CR0 estimates on the same sample were -1.000 and 0.047; its state-cluster CR0 standard errors were 0.123 and 0.154. statistical package's CR1 standard errors are slightly larger because of its finite-sample correction.",
        },
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"manifest": str(MANIFEST_PATH), "bytes": MANIFEST_PATH.stat().st_size, "sha256": sha256(MANIFEST_PATH)}, indent=2))


if __name__ == "__main__":
    main()
