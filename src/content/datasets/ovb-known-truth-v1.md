---
title: "Omitted-variable bias: known-truth sample"
authors: ["Ian Helfrich"]
blurb: "A fixed-seed synthetic teaching dataset for comparing a regression that omits a confounder with one that controls for it."
year: 2026
status: released
size: "180 synthetic observations · 4 variables"
license: "CC0-1.0"
citation: "Helfrich, Ian. Omitted-variable bias: known-truth sample, v1.0 (2026)."
tags: ["causal inference", "omitted-variable bias", "synthetic data", "econometrics"]
---

This is original synthetic teaching data generated from known equations. The true treatment effect is 2; the omitted-regression population slope is 3.2. The CSV, generator, variable definitions, parameter values, and SHA-256 checksum are documented in the [machine-readable manifest](/data/causal-practice/ovb-known-truth-v1.json). The [CSV file](/data/causal-practice/ovb-known-truth-v1.csv) can be loaded directly into browser Econometrics Kit or any statistical package.

The exercise uses the same generator to make alternative samples when its controls change. Those sample records are produced locally in the browser; the fixed CSV is the reference sample.
