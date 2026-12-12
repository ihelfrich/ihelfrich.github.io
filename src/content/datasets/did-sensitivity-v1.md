---
title: "DiD sensitivity: known-truth synthetic panel"
authors: ["Ian Helfrich"]
blurb: "A reproducible two-period panel for teaching bounded-bias sensitivity to departures from parallel trends."
year: 2026
status: released
size: "480 synthetic county-period observations · 40 states · 2 periods"
license: "CC0-1.0; generated synthetic teaching data, not observed units or policy outcomes."
citation: "Helfrich, Ian. DiD sensitivity: known-truth synthetic panel, v1.0 (2026)."
tags: ["causal inference", "difference-in-differences", "sensitivity analysis", "synthetic data", "econometrics"]
---

This original synthetic dataset follows 240 counties in 40 states over a pre and post period. Sixteen states are designated treated. The generator sets a known constant treatment effect and includes a treated-specific departure from parallel trends, state trend shocks, and period noise. The units and outcomes do not represent observed places or policies.

The [machine-readable manifest and codebook](/data/causal-practice/did-sensitivity-v1.json) document the generator, estimand, inference, file hashes, and limitations. The [CSV](/data/causal-practice/did-sensitivity-v1.csv) contains observed outcomes; its unobserved untreated post-treatment outcomes are not included. Download the [analysis script](/data/causal-practice/did-sensitivity-v1.do) and run it in the site's browser Console.

Open the [interactive practice set](/econometrics/practice/did-sensitivity/), its [student worksheet](/econometrics/practice/did-sensitivity-handout/), and the separate [worked key](/econometrics/practice/did-sensitivity-key/). The lesson illustrates an elementary symmetric bounded-bias interval; it does not implement Rambachan and Roth's formal HonestDiD method.
