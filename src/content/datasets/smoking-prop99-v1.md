---
title: "California Proposition 99 smoking panel, 1970–2000"
authors: ["Alberto Abadie", "Alexis Diamond", "Jens Hainmueller"]
blurb: "A 39-state annual panel of per-capita cigarette sales and predictors used to study California’s Proposition 99 tobacco-control program."
year: 2026
status: released
repo: "https://cran.r-project.org/web/packages/tidysynth/refman/tidysynth.html"
size: "1,209 state-years · 39 states · 7 variables"
license: "CRAN tidysynth package: MIT + file LICENSE; independent upstream data reuse terms not separately verified"
citation: "Abadie, Alberto, Alexis Diamond, and Jens Hainmueller. 2010. Synthetic Control Methods for Comparative Case Studies: Estimating the Effect of California’s Tobacco Control Program. Journal of the American Statistical Association 105(490): 493–505. DOI: 10.1198/jasa.2009.ap08746."
tags: ["causal inference", "synthetic control", "tobacco policy", "California", "real data"]
---

This 1,209-row balanced panel contains California and 38 control states from 1970 through 2000. It reproduces the `smoking` data object distributed by `tidysynth` 0.2.1. The package documents the original data source as the MIT tobacco-control file. The CRAN archive checksum and extraction steps are recorded in the machine-readable [manifest](/data/causal-practice/smoking-prop99-v1.json); the [source extraction script](/data/causal-practice/build-prop99-data.R) checks the archive hash, dimensions, state-year uniqueness, and complete sales outcomes.

The outcome, `cigsale`, is per-capita cigarette sales in packs, built from tax-revenue data. Sales are not identical to smoking prevalence and may reflect cross-border purchases or smuggling. Missing source values for log income, beer consumption, and the population share ages 15–24 are preserved. This set uses the donor weights published in Table 2 of Abadie, Diamond, and Hainmueller (2010); the interactive does not re-estimate their nested predictor-weight optimization or recompute the paper’s in-space placebo p-value.

Use the [interactive synthetic-control set](/econometrics/practice/prop99-synthetic-control/) to explore the published donor mix, pre-treatment fit, post-treatment gaps, and causal limitations, then load the [CSV](/data/causal-practice/smoking-prop99-v1.csv) and [analysis script](/data/causal-practice/smoking-prop99-v1.do) in browser Econometrics Kit. The MIT package mirror identifies a source data location but does not state a separate upstream data license; original terms were not independently verified here.
