#!/usr/bin/env python3
"""Build the teaching panel from the paper authors' county-level CSV."""

import csv
import hashlib
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public/data/causal-practice"
SOURCE = DATA / "medicaid-expansion-source-v1.csv"
PANEL = DATA / "medicaid-expansion-did-v1.csv"
DOFILE = DATA / "medicaid-expansion-did-v1.do"
MANIFEST = DATA / "medicaid-expansion-did-v1.json"
EXCLUDED_STATE_FIPS = {10, 11, 25, 36, 50}  # DE, DC, MA, NY, VT
REQUIRED = (
    "population_20_64",
    "population_20_64_white",
    "population_20_64_hispanic",
    "population_20_64_female",
    "unemp_rate",
    "poverty_rate",
    "median_income",
    "crude_rate_20_64",
)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def present(value: str | None) -> bool:
    return value not in (None, "", "NA")


def load_source() -> dict[str, list[dict[str, str]]]:
    counties: dict[str, list[dict[str, str]]] = defaultdict(list)
    with SOURCE.open(newline="", encoding="utf-8-sig") as stream:
        for row in csv.DictReader(stream):
            counties[row["county_code"]].append(row)
    return counties


def make_panel(counties: dict[str, list[dict[str, str]]]) -> tuple[list[dict[str, str]], dict]:
    panel: list[dict[str, str]] = []
    county_info: dict[str, tuple[int, int, int]] = {}
    for county_id, rows in counties.items():
        rows.sort(key=lambda row: int(row["year"]))
        first = rows[0]
        state_fips = int(first["stfips"])
        yaca = first["yaca"]
        if state_fips in EXCLUDED_STATE_FIPS:
            continue
        if not (yaca == "2014" or yaca == "NA" or int(yaca) > 2019):
            continue
        if len(rows) != 11 or [int(row["year"]) for row in rows] != list(range(2009, 2020)):
            continue
        if any(not present(row["crude_rate_20_64"]) for row in rows):
            continue
        by_year = {int(row["year"]): row for row in rows}
        if any(year not in by_year for year in (2013, 2014)):
            continue
        if any(not present(by_year[year][name]) for year in (2013, 2014) for name in REQUIRED):
            continue
        population_2013 = by_year[2013]["population_20_64"]
        if not present(population_2013) or float(population_2013) <= 0:
            continue
        treated = int(yaca == "2014")
        county_info[county_id] = (state_fips, treated, int(float(population_2013)))
        for row in rows:
            year = int(row["year"])
            post = int(year >= 2014)
            panel.append(
                {
                    "county_id": str(int(county_id)),
                    "state_fips": str(state_fips),
                    "year": str(year),
                    "mortality_rate": row["crude_rate_20_64"],
                    "treatment_2014": str(treated),
                    "post_2014": str(post),
                    "treated_post": str(treated * post),
                    "population_weight_2013": str(int(float(population_2013))),
                }
            )
    panel.sort(key=lambda row: (int(row["county_id"]), int(row["year"])))
    return panel, {"county_info": county_info}


def table_two(panel: list[dict[str, str]]) -> dict:
    cells: dict[str, dict[str, float | int]] = {}
    for year in (2013, 2014):
        for treated in (0, 1):
            rows = [
                row
                for row in panel
                if int(row["year"]) == year and int(row["treatment_2014"]) == treated
            ]
            outcomes = [float(row["mortality_rate"]) for row in rows]
            weights = [float(row["population_weight_2013"]) for row in rows]
            cells[f"{year}:{treated}"] = {
                "counties": len(rows),
                "unweightedMean": sum(outcomes) / len(outcomes),
                "populationWeightedMean": sum(y * w for y, w in zip(outcomes, weights)) / sum(weights),
            }
    results = {}
    for estimator, index in (("unweighted", "unweightedMean"), ("populationWeighted", "populationWeightedMean")):
        change_treated = cells[f"2014:1"][index] - cells[f"2013:1"][index]
        change_control = cells[f"2014:0"][index] - cells[f"2013:0"][index]
        results[estimator] = change_treated - change_control
    return {"cells": cells, "did": results}


def write_csv(path: Path, rows: list[dict[str, str]]) -> None:
    fields = list(rows[0])
    with path.open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    counties = load_source()
    panel, details = make_panel(counties)
    result = table_two(panel)
    write_csv(PANEL, panel)
    dofile = "\n".join(
        (
            "* Average county and average adult are different targets.",
            'import delimited using "medicaid-expansion-did-v1.csv", clear',
            "keep if year == 2013 | year == 2014",
            "regress mortality_rate i.treatment_2014##i.post_2014, vce(cluster state_fips)",
            "regress mortality_rate i.treatment_2014##i.post_2014 [pweight=population_weight_2013], vce(cluster state_fips)",
            "* Point estimates reproduce the paper's rounded 2x2 contrast.",
            "* State-clustered uncertainty follows the policy-assignment level; it is not the paper's complete multi-period analysis.",
            "",
        )
    )
    DOFILE.write_text(dofile, encoding="utf-8")
    info = details["county_info"]
    manifest = {
        "schema": "causal-practice-dataset-v1",
        "id": "medicaid-expansion-did-v1",
        "title": "County mortality and Medicaid expansion",
        "version": 1,
        "dataClass": "Author-published public-source replication data; paper-guided teaching extract",
        "observationUnit": "U.S. county-year",
        "geography": "United States",
        "years": [2009, 2019],
        "sample": {
            "sourceRows": sum(len(rows) for rows in counties.values()),
            "sourceCountyIdentifiers": len(counties),
            "analysisCounties": len(info),
            "analysisRows": len(panel),
            "twoByTwoRows": 2 * len(info),
            "treatedCounties": sum(value[1] for value in info.values()),
            "comparisonCounties": sum(not value[1] for value in info.values()),
            "treatedStates": len({value[0] for value in info.values() if value[1]}),
            "comparisonStates": len({value[0] for value in info.values() if not value[1]}),
        },
        "estimand": "2013-to-2014 difference in mean county mortality rates for counties in states that expanded adult Medicaid eligibility in 2014 versus states that had not expanded by 2019.",
        "outcome": "Crude mortality rate among adults ages 20-64, per 100,000 adults.",
        "treatment": "State adult-Medicaid expansion implemented in 2014; treatment status is shared by counties in that state.",
        "weights": "Population weights use each county's 2013 population ages 20-64; unweighted estimates average counties, and weighted estimates average adults represented by those counties.",
        "selection": {
            "excludedStateFips": sorted(EXCLUDED_STATE_FIPS),
            "expansionTiming": "Keep counties with yaca=2014 or yaca missing or greater than 2019; comparison states had not expanded by 2019.",
            "panel": "Keep counties with one complete row for every year 2009-2019, complete mortality outcomes throughout, complete outcome and covariates in 2013 and 2014, and positive 2013 adult population.",
            "upstreamCountDiscrepancy": f"The author README describes 3,143 counties, while the linked CSV has {len(counties)} county identifiers. This release records the CSV count and does not claim it covers a reconciled official archive snapshot.",
        },
        "rights": {
            "statement": "The authors' repository README says they have permission to redistribute the included public-source data for replication. No separate data-license file is provided; the MIT code license is not applied to the data here.",
            "sources": ["CDC WONDER", "U.S. Bureau of Labor Statistics", "U.S. Census Bureau", "Kaiser Family Foundation"],
        },
        "sources": [
            {
                "citation": "Baker, Andrew, Brantly Callaway, Scott Cunningham, Andrew Goodman-Bacon, and Pedro H. C. Sant’Anna. 2026. ‘Difference-in-Differences Designs: A Practitioner’s Guide.’ Journal of Economic Literature 64(2): 498-557.",
                "doi": "10.1257/jel.20251650",
                "url": "https://doi.org/10.1257/jel.20251650",
            },
            {"name": "Author replication materials", "url": "https://psantanna.com/JEL-DiD/"},
            {"name": "Official AEA/ICPSR archive", "doi": "10.3886/E239070V1", "url": "https://doi.org/10.3886/E239070V1"},
        ],
        "publishedComparison": {
            "estimate": -2.25,
            "standardError": 4.05,
            "confidenceInterval95": [-10.19, 5.69],
            "description": "Published population-weighted group-time/event-study summary for event times 0 through 5 in the paper's broader staggered design; this is not the two-by-two estimate computed from this teaching panel.",
        },
        "recomputedTwoByTwo": result,
        "files": {
            "sourceCsv": "/data/causal-practice/medicaid-expansion-source-v1.csv",
            "analysisCsv": "/data/causal-practice/medicaid-expansion-did-v1.csv",
            "doFile": "/data/causal-practice/medicaid-expansion-did-v1.do",
            "studentPdf": "/data/causal-practice/medicaid-expansion-student-v1.pdf",
            "keyPdf": "/data/causal-practice/medicaid-expansion-key-v1.pdf",
        },
        "sha256": {
            "sourceCsv": sha256(SOURCE),
            "analysisCsv": sha256(PANEL),
            "doFile": sha256(DOFILE),
        },
    }
    MANIFEST.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"sourceRows": manifest["sample"]["sourceRows"], "sourceCountyIdentifiers": len(counties), "analysisCounties": len(info), "analysisRows": len(panel), "twoByTwo": result["did"], "sha256": manifest["sha256"]}, indent=2))


if __name__ == "__main__":
    main()
