---
title: "National Supported Work experiment and CPS-3 comparison sample"
authors: ["Robert J. LaLonde", "Rajeev H. Dehejia", "Sadek Wahba"]
blurb: "A paired teaching extract that keeps the 185-person NSW randomized treatment group distinct when compared with randomized controls and an external CPS-3 survey sample."
year: 2026
status: released
size: "1,059 rows in two alternative samples · NSW RCT: 185 treated + 260 controls · CPS-3 comparison: 185 treated + 429 survey controls"
license: "Underlying historical data terms are not stated separately in the source data page; CRAN package code is GPL-3 (causaldata) and GPL-2/GPL-3 (MatchIt)"
citation: "LaLonde, Robert J. 1986. Evaluating the Econometric Evaluations of Training Programs with Experimental Data. American Economic Review 76(4): 604–620. Dataset adaptation uses causaldata 0.1.4 and MatchIt 4.8.2."
tags: ["causal inference", "propensity scores", "matching", "common support", "RCT benchmark", "training programs", "real data"]
---

The extract combines two separately analyzed samples. `NSW_RCT` contains the National Supported Work randomized treatment and control groups. `NSW_CPS3` contains the same 185 NSW-treated records and 429 external comparison records from CPS-3. Treated records are intentionally repeated across samples because each sample asks a different comparison question; the two samples must not be pooled into one regression.

The files are extracted from the randomized sample in `causaldata` 0.1.4 and the `lalonde` data object in MatchIt 4.8.2. The MatchIt paper identifies that comparison sample as `CPS3_CONTROLS.TXT`; its current help text describes the source as PSID. The manifest preserves this inconsistency and records the NBER source page, archive checksums, transformation, variables, and computed results.

Package licenses cover their software distributions and do not establish separate reuse terms for the underlying historical data. The NBER data page documents the files and acknowledgements but does not state a distinct data license. This page does not label the records CC0 or open-licensed. See the [manifest and codebook](/data/causal-practice/nsw-matching-v1.json), [CSV](/data/causal-practice/nsw-matching-v1.csv), [interactive exercise](/econometrics/practice/nsw-matching/), [student worksheet](/econometrics/practice/nsw-matching-handout/), and [worked key](/econometrics/practice/nsw-matching-key/).

The matching estimate is a transparent teaching implementation, not a full replication of LaLonde (1986), Dehejia and Wahba (1999, 2002), or Smith and Todd (2005). It reports the overlap-restricted treated sample, balance diagnostics, and point estimates without matched standard errors. Matching uses measured pretreatment covariates and cannot establish selection on observables by itself.
