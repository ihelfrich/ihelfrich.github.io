---
title: "Lee (2008) close U.S. House election sample"
authors: ["David S. Lee"]
blurb: "A reduced two-variable real-data sample for studying close-election regression discontinuity and bandwidth sensitivity."
year: 2026
status: released
repo: "https://cran.r-project.org/package=RDHonest"
size: "6,558 elections · 2 source variables"
license: "GPL-3 (RDHonest package distribution; no separate upstream license identified)"
citation: "Lee, David S. 2008. Randomized Experiments from Non-Random Selection in U.S. House Elections. Journal of Econometrics 142(2): 675–697. Data object lee08 distributed in RDHonest 1.0.3."
tags: ["causal inference", "regression discontinuity", "elections", "replication", "real data"]
---

This public file retains the two documented variables from lee08 in RDHonest 1.0.3: the Democratic margin of victory and Democratic vote share in the next election. The package documents the Mostly Harmless Econometrics data archive as its upstream source. The package archive is distributed under GPL-3; the original upstream archive's independent reuse terms were not established here.

This reduced teaching extract is not a full reproduction of Lee (2008). It omits covariates, district identifiers, and election identifiers, so it cannot reproduce the paper's full specification or clustered inference. The manifest records checksums, variable definitions, extraction code, estimates, and these limits. Use the [interactive bandwidth exercise](/econometrics/practice/lee08-close-elections/) to examine local-window and polynomial sensitivity, then load the data and do-file in browser Econometrics Kit.
