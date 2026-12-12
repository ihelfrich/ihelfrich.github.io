---
title: "Network interference and spillover exposure: known-truth synthetic experiment"
authors: ["Ian Helfrich"]
blurb: "A small, fully reproducible randomized network experiment for separating own-treatment effects from peer spillovers under a stated exposure mapping."
year: 2026
status: released
size: "96 synthetic units · 12 communities · 8 units per community · 4 treated per community"
license: "CC0-1.0; generated synthetic teaching data, not observed participants."
citation: "Helfrich, Ian. Network interference and spillover exposure: known-truth synthetic experiment, v1.0 (2026)."
tags: ["causal inference", "interference", "spillovers", "randomized experiment", "synthetic data", "econometrics"]
---

This original synthetic design assigns exactly four of eight units to treatment within each of 12 communities. Each unit has three prespecified peers in a cube graph. The exposure mapping marks a unit as high-exposure when at least two peers are assigned treatment. The potential outcome depends on own treatment, this peer-exposure category, and their interaction; all baseline outcomes are fixed before the assignment draw.

The experiment demonstrates four finite-population targets: the direct effect under low peer exposure, the direct effect under high peer exposure, the spillover effect among untreated units, and the total contrast between high-exposure treated and low-exposure control units. The interactive uses Horvitz–Thompson exposure means with exact probabilities from the lottery. It does not report confidence intervals because valid design-based uncertainty requires the joint exposure probabilities; the small-community regression output is not presented as that variance estimator.

All rows are synthetic and released under CC0. The design assumes partial interference across communities and the stated peer-exposure mapping within each community. It is not an empirical study or a replication.

See the [practice set](/econometrics/practice/network-interference/), [student worksheet](/econometrics/practice/network-interference-handout/), [worked key](/econometrics/practice/network-interference-key/), and [machine-readable manifest and codebook](/data/causal-practice/network-interference-v1.json). Method references: Hudgens and Halloran (2008), [doi:10.1198/016214508000000292](https://doi.org/10.1198/016214508000000292); Aronow and Samii (2017), [doi:10.1214/16-AOAS1005](https://doi.org/10.1214/16-AOAS1005).
