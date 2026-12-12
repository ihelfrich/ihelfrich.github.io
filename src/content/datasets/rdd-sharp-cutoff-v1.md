---
title: "Sharp regression discontinuity: known-truth sample"
authors: ["Ian Helfrich"]
blurb: "A fixed-seed synthetic dataset for local linear sharp RDD around a known cutoff."
year: 2026
status: released
size: "500 synthetic observations · 5 variables"
license: "CC0-1.0"
citation: "Helfrich, Ian. Sharp regression discontinuity: known-truth sample, v1.0 (2026)."
tags: ["causal inference","regression discontinuity","synthetic data","econometrics"]
---

The original synthetic sample draws a continuous running variable around zero, assigns treatment sharply at the cutoff, and sets the outcome jump to 3. The CSV and manifest document the generator, assumptions, schema, runtime verification, and checksum. The [CSV](/data/causal-practice/rdd-sharp-cutoff-v1.csv) can be loaded directly in browser Econometrics Kit, and the [manifest](/data/causal-practice/rdd-sharp-cutoff-v1.json) gives machine-readable provenance and file integrity.
