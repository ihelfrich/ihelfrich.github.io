---
title: "Relative-magnitude DiD sensitivity: known-truth synthetic event study"
authors: ["Ian Helfrich"]
blurb: "A three-period event-study teaching sample for relative-magnitude sensitivity restrictions and conservative projected confidence sets."
year: 2026
status: released
size: "480 synthetic changes · 240 units · 48 states · two event periods plus an omitted reference period"
license: "CC0-1.0; generated synthetic teaching data, not observed units or policy outcomes."
citation: "Helfrich, Ian. Relative-magnitude DiD sensitivity: known-truth synthetic event study, v1.0 (2026)."
tags: ["causal inference", "difference-in-differences", "event study", "sensitivity analysis", "synthetic data", "econometrics"]
---

This original synthetic dataset supplies two event-period changes for each of 240 synthetic counties nested in 48 synthetic states. Treatment is assigned to 20 states. Each change is measured relative to the omitted event-time-0 outcome. The generator has a known treatment effect and known pre- and post-treatment differences in untreated outcome changes; the student file contains observed outcomes only.

The exercise uses Rambachan and Roth's one-pre/one-post relative-magnitude restriction. Its plug-in identified set is paired with a conservative Bonferroni projection from two marginal cluster-t intervals. This is not the HonestDiD package's C-LF, ARP, or FLCI procedure. The event-study regression can be run in the hosted Econometrics Kit command workspace.

See the [practice set](/econometrics/practice/did-rm-sensitivity/), [student worksheet](/econometrics/practice/did-rm-sensitivity-handout/), [worked key](/econometrics/practice/did-rm-sensitivity-key/), and [machine-readable manifest and codebook](/data/causal-practice/did-rm-sensitivity-v1.json). The method reference is Rambachan and Roth (2023), [doi:10.1093/restud/rdad018](https://doi.org/10.1093/restud/rdad018).
