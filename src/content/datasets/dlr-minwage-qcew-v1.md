---
title: "Dube, Lester, and Reich minimum-wage county-quarter extract"
authors: ["Arindrajit Dube", "T. William Lester", "Michael Reich"]
blurb: "A balanced county-quarter extract from the authors' QCEW replication archive for reproducing their all-county fixed-effects estimate."
year: 2010
status: released
doi: "10.7910/DVN/L4DUZ7"
size: "91,080 county-quarter rows · 1,380 counties · 66 quarters · 13 columns"
license: "CC0-1.0"
citation: "Dube, Arindrajit, T. William Lester, and Michael Reich. 2010. Minimum Wage Effects Across State Borders: Estimates Using Contiguous Counties. Review of Economics and Statistics 92(4): 945–964. Replication archive version 2, Harvard Dataverse DOI 10.7910/DVN/L4DUZ7."
tags: ["causal inference", "minimum wage", "panel data", "fixed effects", "replication", "labor economics"]
---

The public CSV is a 13-column extract from the authors' all-county Quarterly Census of Employment and Wages replication file. It keeps counties observed for all 66 quarters from 1990-Q1 through 2006-Q2. The hosted file preserves all 91,080 sample rows; 19 observations lack each of the two total private-sector controls, so the controlled models use 91,061 rows. The manifest records the source archive and source-file checksums, extraction script, sample rule, variable definitions, and hosted SHA-256.

The CC0 license is stated in the authors' Harvard Dataverse archive. The extract is not the paper's contiguous-border county-pair sample. The interactive practice set reproduces the all-county Table 2 specification with browser `areg`; the paper's two-way clustered border estimates are quoted from the article and are not presented as re-estimated. The browser Console's clustered standard errors differ slightly from native reference runtime version 19 because its finite-sample adjustment differs. See the [interactive exercise](/econometrics/practice/dlr-minwage/), [CSV](/data/causal-practice/dlr-minwage-qcew-v1.csv), and [manifest and codebook](/data/causal-practice/dlr-minwage-qcew-v1.json).
