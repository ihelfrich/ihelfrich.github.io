#!/usr/bin/env python3
"""Build the documented ACDC corn-weather teaching extracts."""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
import urllib.request
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE_URL = "https://purr.purdue.edu/publications/2730/serve/1?render=archive"
SOURCE_SHA256 = "3dd06ea6a68103f973e0243fcc871704d812a6837428900733616c8cbada3068"
SOURCE_DOI = "10.4231/R72F7KK2"
OUT = ROOT / "public/data/causal-practice"
N_COUNTIES = 180
FIELDS = [
    "county_fips", "state_fips", "year", "corn_yield_bu_acre", "ln_corn_yield",
    "heat_20p5_28p5_days", "heat_28p5_29p5_days", "heat_29p5_30p5_days",
    "heat_ge30p5_days", "precip_mm", "late_period",
]


def digest(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            hasher.update(block)
    return hasher.hexdigest()


def parse_num(value: str) -> float | None:
    if value in {"", "NA", "N/A", "NULL"}:
        return None
    number = float(value)
    return number if math.isfinite(number) else None


def member_rows(zf: zipfile.ZipFile, member: str):
    with zf.open(member) as stream:
        return list(csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline="")))


def read_source(archive_path: Path):
    outer = zipfile.ZipFile(archive_path)
    nested_name = next(name for name in outer.namelist() if name.endswith("/bundle.zip"))
    nested = zipfile.ZipFile(io.BytesIO(outer.read(nested_name)))
    names = nested.namelist()
    prefix = "Agro-Climatic Data by County/"
    yields = member_rows(nested, prefix + "yielddata.csv")
    weather = member_rows(nested, prefix + "gddAprOct.csv")
    rain = member_rows(nested, prefix + "pptAprOct.csv")
    gdd_fields = [key for key in weather[0] if key.startswith(("gddm", "gdd0", "gddp"))]
    if len(gdd_fields) != 121:
        raise ValueError(f"Expected 121 one-degree exposure bins, found {len(gdd_fields)}")
    yields = [row for row in yields if row["year"].isdigit()]
    rain = [row for row in rain if row["year"].isdigit()]
    weather = [row for row in weather if row["year"].isdigit()]
    yield_map = {(row["stco"], row["year"]): row for row in yields}
    rain_map = {(row["stco"], row["year"]): row for row in rain}
    if len(yield_map) != len(yields) or len(rain_map) != len(rain):
        raise ValueError("Duplicate county-year keys in the source package")
    rows = []
    dropped = Counter()
    counties_by_state: dict[str, set[str]] = defaultdict(set)
    exposure_totals = []
    for item in weather:
        key = (item["stco"], item["year"])
        yield_row = yield_map.get(key)
        rain_row = rain_map.get(key)
        if yield_row is None or rain_row is None:
            dropped["missing_join"] += 1
            continue
        corn = parse_num(yield_row["corn"])
        precipitation = parse_num(rain_row["ppt"])
        bins = {name: parse_num(item[name]) for name in gdd_fields}
        if corn is None:
            dropped["missing_corn_yield"] += 1
            continue
        if corn < 0:
            dropped["negative_corn_yield"] += 1
            continue
        if precipitation is None or any(value is None for value in bins.values()):
            dropped["missing_weather"] += 1
            continue
        def center(name: str) -> int:
            if name == "gdd0":
                return 0
            return (-1 if name.startswith("gddm") else 1) * int(name[4:])
        selected = {
            "county_fips": int(item["stco"]),
            "state_fips": int(item["stco"]) // 1000,
            "year": int(item["year"]),
            "corn_yield_bu_acre": corn,
            "ln_corn_yield": math.log(corn) if corn > 0 else "",
            "heat_20p5_28p5_days": sum(value for name, value in bins.items() if name.startswith("gddp") and 21 <= center(name) <= 28),
            "heat_28p5_29p5_days": bins["gddp29"],
            "heat_29p5_30p5_days": bins["gddp30"],
            "heat_ge30p5_days": sum(value for name, value in bins.items() if name.startswith("gddp") and center(name) >= 31),
            "precip_mm": precipitation,
            "late_period": int(int(item["year"]) >= 1998),
        }
        total_exposure = sum(bins.values())
        exposure_totals.append(total_exposure)
        rows.append(selected)
        dropped["reported_zero_corn_yield_retained"] += int(corn == 0)
        counties_by_state[str(selected["state_fips"])].add(str(selected["county_fips"]))

    if not rows:
        raise ValueError("No valid corn county-year observations were produced")
    return rows, counties_by_state, dropped, names, exposure_totals


def county_sample(rows, counties_by_state, n_counties: int):
    """Take a reproducible, approximately proportional sample of county panels."""
    ranked = {
        state: sorted(counties, key=lambda county: hashlib.sha256(f"acdc-county-panel-v1:{county}".encode()).digest())
        for state, counties in counties_by_state.items()
    }
    groups = sorted(ranked)
    target = min(n_counties, sum(map(len, ranked.values())))
    allocations = {state: min(1, len(ranked[state])) for state in groups}
    remaining = target - sum(allocations.values())
    while remaining > 0:
        eligible = [state for state in groups if allocations[state] < len(ranked[state])]
        if not eligible:
            break
        total_counties = sum(len(ranked[state]) for state in eligible)
        quotas = {state: remaining * len(ranked[state]) / total_counties for state in eligible}
        whole = {state: min(len(ranked[state]) - allocations[state], int(quotas[state])) for state in eligible}
        awarded = sum(whole.values())
        for state, number in whole.items():
            allocations[state] += number
        remaining -= awarded
        if remaining <= 0:
            break
        priority = sorted(eligible, key=lambda state: (-(quotas[state] % 1), state))
        for state in priority:
            if remaining == 0:
                break
            if allocations[state] < len(ranked[state]):
                allocations[state] += 1
                remaining -= 1
        if awarded == 0 and not priority:
            break
    keep = {county for state, number in allocations.items() for county in ranked[state][:number]}
    sample = [row for row in rows if str(row["county_fips"]) in keep]
    return sorted(sample, key=lambda row: (row["county_fips"], row["year"])), sorted(keep)


def write_csv(path: Path, rows):
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input-zip", type=Path, help="Use an already downloaded PURR archival package.")
    parser.add_argument("--sample-counties", type=int, default=N_COUNTIES)
    args = parser.parse_args()
    if args.sample_counties < 48:
        raise ValueError("The browser sample must include at least one county from each represented state")
    archive = args.input_zip or ROOT / "tmp/acdc/10_4231_R72F7KK2.zip"
    if not archive.exists():
        archive.parent.mkdir(parents=True, exist_ok=True)
        urllib.request.urlretrieve(SOURCE_URL, archive)
    archive_sha = digest(archive)
    if archive_sha != SOURCE_SHA256:
        raise ValueError(f"PURR source archive hash mismatch: {archive_sha}")

    rows, counties_by_state, dropped, source_members, exposure_totals = read_source(archive)
    sample, sample_counties = county_sample(rows, counties_by_state, args.sample_counties)
    OUT.mkdir(parents=True, exist_ok=True)
    full_path = OUT / "acdc-corn-heat-full-v1.csv"
    sample_path = OUT / "acdc-corn-heat-v1.csv"
    write_csv(full_path, rows)
    write_csv(sample_path, sample)
    states = sorted({row["state_fips"] for row in rows})
    summary = {
        "source_archive": SOURCE_URL,
        "source_archive_bytes": archive.stat().st_size,
        "source_archive_sha256": archive_sha,
        "source_members": source_members,
        "license": "Creative Commons Attribution 3.0 Unported (CC BY 3.0), as stated on PURR record and bundled README.",
        "population_extract": {
            "observations": len(rows),
            "counties": len({row["county_fips"] for row in rows}),
            "states": len(states),
            "years": [min(row["year"] for row in rows), max(row["year"] for row in rows)],
            "zero_yield_observations_retained": sum(row["corn_yield_bu_acre"] == 0 for row in rows),
            "log_yield_sensitivity_positive_yield_only": sum(row["corn_yield_bu_acre"] > 0 for row in rows),
            "output": {"file": full_path.name, "bytes": full_path.stat().st_size, "sha256": digest(full_path)},
        },
        "console_sample": {
            "sampling": f"Deterministic county-panel sample of {len(sample_counties)} counties, allocated approximately proportional to the source number of corn-producing counties by state; every available year for selected counties is retained. County IDs are ranked by SHA-256('acdc-county-panel-v1:' + county FIPS).",
            "counties": len(sample_counties),
            "observations": len(sample),
            "states": len({row["state_fips"] for row in sample}),
            "output": {"file": sample_path.name, "bytes": sample_path.stat().st_size, "sha256": digest(sample_path)},
        },
        "source_row_accounting": dict(dropped),
        "temperature_exposure_duration_diagnostic_days": {
            "min": min(exposure_totals),
            "max": max(exposure_totals),
            "outside_200_to_230_days": sum(total < 200 or total > 230 for total in exposure_totals),
            "rule": "Diagnostic only; no otherwise complete county-year observation is dropped because of exposure duration.",
        },
        "analysis_sample_states": states,
    }
    (OUT / "acdc-corn-heat-build-summary-v1.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
