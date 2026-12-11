---
title: "CPS MORG state-year earnings panel for a serial-correlation DiD exercise"
authors: ["National Bureau of Economic Research", "Andreas Olden"]
blurb: "A transparent age-adjusted aggregation of CPS MORG wages for a hypothetical placebo-law assignment experiment."
year: 2026
status: released
doi: "10.60592/qr2p-hf06"
size: "1,050 state-year rows · 50 states · 1979–1999 · 6 columns"
license: "Derived aggregate from public-use CPS MORG records; upstream redistribution permission documented in the manifest"
citation: "National Bureau of Economic Research, Current Population Survey Merged Outgoing Rotation Groups, 1979–1999; prepared sample from Olden and Møen's simulate_triple_difference repository, pinned commit 3803fef98c1355c0e1d5402ffbbd8b4df86216a9."
tags: ["causal inference", "difference-in-differences", "serial correlation", "CPS", "labor economics", "replication"]
---

The hosted file aggregates 490,509 women ages 25–50 in the fourth outgoing rotation month with positive usual weekly earnings into 1,050 state-year cells. It contains the unweighted mean log weekly earnings and the unweighted mean of individual residuals from a pooled age-quartic regression. The baseline exercise gives every state-year cell equal regression weight; `women_in_cell` is descriptive and is not used as an analytic weight.

The pinned upstream repository states that the public CPS MORG sample is available for redistribution with the authors' permission. The manifest records its repository commit, archive and prepared-file checksums, sample rules, variables, and the hosted CSV checksum. This derived dataset is not labeled CC0. It contains aggregated state-year statistics, not microdata.

This is a methodological adaptation of Bertrand, Duflo, and Mullainathan (2004), not a reproduction of their Table II. The prepared microdata omit education and CPS earnings weights used in the paper. The exercise applies a hypothetical random law to fixed observed wage histories; this is not the historical policy assignment process. See the [interactive exercise](/econometrics/practice/bdm-inference/), [CSV](/data/causal-practice/bdm-cps-state-year-v1.csv), and [manifest and codebook](/data/causal-practice/bdm-cps-state-year-v1.json).
