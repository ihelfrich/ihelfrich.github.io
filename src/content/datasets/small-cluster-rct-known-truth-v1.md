---
title: "Few clusters in a cluster-randomized experiment"
authors: ["Ian Helfrich"]
blurb: "Known-truth synthetic cluster trial for comparing CR1 and exact randomization inference when treatment is assigned to only three of eight schools."
year: 2026
status: released
size: "160 synthetic students · 8 schools · 20 students per school · 3 treated schools"
license: "CC0-1.0; generated synthetic teaching data, not observed participants."
citation: "Helfrich, Ian. 2026. Few clusters in a cluster-randomized experiment: known-truth teaching data, v1.0."
tags: ["causal inference", "cluster randomized trial", "few clusters", "randomization inference", "synthetic data"]
---

This original synthetic dataset has eight clusters with 20 rows each. Exactly three schools are assigned treatment under a uniform complete-randomization design. The outcomes were generated before assignment and have a zero treatment effect for every student; shared school shocks make within-school dependence visible. It is not real school data and does not replicate a published study.

The [manifest and codebook](/data/causal-practice/small-cluster-rct-known-truth-v1.json) record the seed, assignment mechanism, DGP, hashes, Econometrics Kit command workspace commands, and inferential limits. The exact interactive test enumerates all treatment allocations and tests the Fisher sharp null. Its p-value is not automatically an exact test of zero average effect under heterogeneous effects.

Open the [interactive practice set](/econometrics/practice/small-cluster-rct/), [student worksheet](/econometrics/practice/small-cluster-rct-handout/), or [worked key](/econometrics/practice/small-cluster-rct-key/). The [CSV](/data/causal-practice/small-cluster-rct-known-truth-v1.csv) and [analysis script](/data/causal-practice/small-cluster-rct-v1.do) can be loaded in the site's browser Console.
