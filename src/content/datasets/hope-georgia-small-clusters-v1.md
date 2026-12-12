---
title: "Georgia HOPE scholarship and few-policy-change inference · dataset"
authors: ["Timothy G. Conley", "Christopher R. Taber"]
blurb: "Source-derived CPS enrollment cells and selected Table I reconstructions for a one-treated-state DiD exercise."
year: 2011
status: released
doi: "10.7910/DVN/GCBK24"
size: "2,108 frequency cells · 504 equal-state-year cells · 34,907 complete source records"
license: "CC0-1.0, as recorded by the official Harvard Dataverse metadata"
citation: "Conley, Timothy G., and Christopher R. Taber. 2011. Inference with Difference in Differences with a Small Number of Policy Changes. Review of Economics and Statistics 93(1): 113–125. Replication data: Harvard Dataverse, doi:10.7910/DVN/GCBK24."
tags: ["causal inference", "difference-in-differences", "few treated clusters", "HOPE scholarship", "college enrollment", "replication adaptation"]
---

The hosted source-derived cells reconstruct selected person-weighted and equal-state estimators from Conley and Taber’s Georgia HOPE illustration. The frequency-cell file retains the binary outcome means and integer person counts, which reproduce the main linear-probability coefficient and the state-clustered score sandwich. The equal-state file contains demographic-adjusted state-year coefficients for an unweighted second stage.

The official archive records CC0-1.0. Its raw `reg.raw` file contains 34,907 complete observations, while the paper’s displayed table reports 34,902. The transformation keeps all complete archived rows and records the discrepancy. State identifiers follow the authors’ archive convention; code 58 is Georgia, and these identifiers are not modern FIPS codes.

This is a reconstruction of selected Table I methods, not a complete replication. One state changes policy. The Conley–Taber interval uses the 41 control-state slopes to estimate a small-policy-change error distribution; it is not randomization inference and does not establish that the policy assignment or comparison group identifies a causal effect. See the [interactive practice set](/econometrics/practice/hope-small-clusters/), [frequency cells](/data/causal-practice/hope-georgia-frequency-cells-v1.csv), [equal-state cells](/data/causal-practice/hope-georgia-equal-state-v1.csv), and [manifest and codebook](/data/causal-practice/hope-georgia-small-clusters-v1.json).
