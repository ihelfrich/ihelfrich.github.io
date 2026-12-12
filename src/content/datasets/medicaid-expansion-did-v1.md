---
title: "County mortality and Medicaid expansion: teaching extract"
authors: ["Andrew Baker", "Brantly Callaway", "Scott Cunningham", "Andrew Goodman-Bacon", "Pedro H. C. Sant’Anna"]
blurb: "A paper-guided county-year extract for studying difference-in-differences, weighting, and the population represented by an estimate."
year: 2026
status: released
doi: "10.3886/E239070V1"
size: "2,200 counties · 24,200 county-year rows · 2009–2019"
license: "Author materials state permission to redistribute included public-source replication data; no separate data license is supplied."
citation: "Baker, Andrew, Brantly Callaway, Scott Cunningham, Andrew Goodman-Bacon, and Pedro H. C. Sant’Anna. 2026. “Difference-in-Differences Designs: A Practitioner’s Guide.” Journal of Economic Literature 64(2): 498–557. doi:10.1257/jel.20251650."
tags: ["causal inference", "difference-in-differences", "Medicaid", "mortality", "county panel", "replication", "weights"]
---

This teaching extract follows the paper’s county mortality and Medicaid expansion example. It retains 2,200 counties with complete 2009–2019 mortality outcomes and complete specified covariates in 2013 and 2014. Its two-period comparison includes 978 counties in states expanding in 2014 and 1,222 counties in comparison states that had not expanded by 2019.

The unweighted contrast gives every county equal influence. The alternative uses the county’s 2013 population ages 20–64 as a fixed weight. In the 2013–2014 sample, the point estimates are 0.12 and −2.56 deaths per 100,000 adults, respectively. They are distinct target-population summaries, and neither is automatically causal. The accompanying practice set shows the longer trends, reconstructs the contrasts, and distinguishes them from the paper’s separate multi-period estimate.

The author README describes 3,143 counties, while the linked CSV contains 3,064 county identifiers. The manifest reports the linked file’s count and does not claim that the discrepancy is reconciled. The author materials state that the authors have permission to redistribute the included public-source replication data; a separate data-license file was not located. The upstream paper archive remains the authority for provenance and sample details.

See the [interactive practice set](/econometrics/practice/medicaid-did/), [student worksheet](/econometrics/practice/medicaid-did-handout/), [worked key](/econometrics/practice/medicaid-did-key/), and [machine-readable manifest](/data/causal-practice/medicaid-expansion-did-v1.json). Download the [selected analysis panel](/data/causal-practice/medicaid-expansion-did-v1.csv) or [linked author CSV](/data/causal-practice/medicaid-expansion-source-v1.csv).

Sources: [article](https://doi.org/10.1257/jel.20251650), [author materials](https://psantanna.com/JEL-DiD/), [official data archive](https://doi.org/10.3886/E239070V1).
