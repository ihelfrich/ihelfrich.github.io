---
title: "ACDC U.S. corn yields and heat exposure, 1981–2015"
authors: ["Seong Do Yun", "Benjamin M. Gramig", "Ian Helfrich (teaching analysis)"]
blurb: "County-year corn yields, April–October temperature-exposure bins, and precipitation for an original panel analysis of functional form and changing heat sensitivity."
year: 2026
status: released
size: "70,721 county-years · 2,644 counties · 41 states · 1981–2015 · separate 4,768-row browser panel"
license: "Source data bundle and PURR record identify Creative Commons Attribution 3.0 Unported (CC BY 3.0). Reuse requires attribution to Yun and Gramig and the DOI."
citation: "Yun, Seong Do, and Benjamin M. Gramig. 2017. Agro-Climatic Data by County, 1981–2015. Purdue University Research Repository. https://doi.org/10.4231/R72F7KK2."
tags: ["causal inference", "functional form", "corn yields", "weather", "fixed effects", "panel data", "agricultural economics"]
---

This released teaching extract combines the source bundle's county-level corn yields (`yielddata.csv`), April–October temperature exposure bins (`gddAprOct.csv`), and precipitation (`pptAprOct.csv`). It retains all 70,721 non-missing corn-yield rows, including 501 reported zero yields, and joins the source tables by state-county FIPS and year. The full extract covers 2,644 counties across 41 states from 1981 through 2015.

The temperature fields aggregate estimated exposure time into one-degree Celsius intervals. The primary high-heat measure sums intervals centered at 30°C or warmer, corresponding approximately to exposure at or above 29.5°C. The moderate measure sums intervals centered from 21°C to 29°C (20.5–29.5°C). They are derived county area-weighted exposures, not station readings or farm-level measurements. The weather source is PRISM; precipitation is in millimeters. ACDC documents crop yield in bushels per acre and its data paper explains the PRISM, agricultural mask, and county aggregation methods.

The interactive provides a deterministic sample of 180 county panels (4,768 rows) allocated approximately proportional to the source count of corn-producing counties by state. The sample lets students hand the selected rows to Econometrics Kit command workspace quickly; its estimates are teaching estimates and are not presented as national probability-sample estimates. The full CSV remains available for replication of the full-sample estimates.

The associated analysis asks whether the within-county corn-yield slope on high-heat exposure differed before and after 1998. The pre-specified model includes county and year effects, moderate and high exposure, quadratic precipitation controls, and state-clustered standard errors. This is original applied research using public data, not a replication of Schlenker and Roberts (2009). A related paper benchmark does not make the estimates equivalent.

The source bundle is distributed under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Attribution: Yun and Gramig (2017), DOI [10.4231/R72F7KK2](https://doi.org/10.4231/R72F7KK2). The associated data paper is Yun, Gramig, and Albrecht (2019), DOI [10.3390/data4020066](https://doi.org/10.3390/data4020066).

Files: [browser panel CSV](/data/causal-practice/acdc-corn-heat-v1.csv), [full extract CSV](/data/causal-practice/acdc-corn-heat-full-v1.csv), [manifest and codebook](/data/causal-practice/acdc-corn-heat-v1.json), [analysis script](/data/causal-practice/acdc-corn-heat-v1.do), [extraction script](/scripts/causal-practice/build-acdc-corn-heat-data.py), and [analysis script](/scripts/causal-practice/analyze-acdc-corn-heat.R). See the [interactive practice set](/econometrics/practice/corn-heat/), [student worksheet](/econometrics/practice/corn-heat-handout/), and [worked key](/econometrics/practice/corn-heat-key/).
