---
title: "Card college proximity, schooling, and wages"
authors: ["David Card"]
blurb: "The author-hosted NLS Young Men extract used to reconstruct Card’s OLS and college-proximity IV return-to-schooling estimates."
year: 1995
status: released
size: "3,613 source rows · 52 variables · 3,010 nonmissing 1976 log-wage observations"
license: "The author-hosted data page states no separate data-reuse license. No open-data license is claimed."
citation: "Card, David. 1995. Using Geographic Variation in College Proximity to Estimate the Return to Schooling. In Aspects of Labor Market Behaviour: Essays in Honour of John Vanderkamp, pp. 201–222. Earlier version: NBER Working Paper 4483 (1993)."
tags: ["causal inference", "instrumental variables", "local effects", "returns to education", "NLS Young Men", "replication"]
---

The CSV preserves all 3,613 rows in Card’s author-hosted NLS extract. Card’s 1976 log-wage analysis sample contains 3,010 rows; a row-level comparison verified that these IDs, in the same order, are the same wage-observed records represented by the `card` teaching extract documented in the `wooldridge` package. The author extract also retains variables that the teaching extract omits, including family-education imputation flags needed for the published controls.

The source readme associates the paper with NBER Working Paper 4832. The NBER catalogue identifies 4832 as Card’s distinct “Earnings, Schooling, and Ability Revisited”; the title-matched college-proximity paper is NBER Working Paper 4483 (1993), later published in 1995. The [manifest](/data/causal-practice/card-proximity-v1.json) records this discrepancy, the sample audit, source hashes, model specification, estimates, and limits. The author’s data page gives no separate license for reuse, so this catalog record does not label the data open-licensed.

The [interactive practice set](/econometrics/practice/card-proximity-iv/), [student worksheet](/econometrics/practice/card-proximity-iv-handout/), [worked key](/econometrics/practice/card-proximity-iv-key/), [CSV](/data/causal-practice/card-proximity-v1.csv), and [analysis script](/data/causal-practice/card-proximity-v1.do) are available online.
