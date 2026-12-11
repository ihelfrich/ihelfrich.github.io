# Applied causal inference practice series

## Program brief

The project is a browser-first, applied econometrics curriculum built around the site's Stata Console. It should teach students to move from a substantive question to an estimand, a design or regression, an explicit identifying argument, a diagnostic or sensitivity analysis, and a defensible written interpretation. The interface makes assumptions and consequences visible; the worksheet gives students room to reason before the answer key explains the evidence.

A set may use a known-truth simulation, a public replication extract, or an original empirical analysis. Those categories must be labeled accurately. A teaching adaptation is not a full replication. A fitted coefficient is not automatically a causal effect. The level of the claim must match the data, design, and inference that were actually implemented.

## Release contract

Each complete set should provide:

1. A short research question, named estimand, units, population, treatment, outcome, and timing.
2. The causal graph or design logic, estimating equation, identification assumptions, and a plain-language interpretation.
3. An interactive that changes a meaningful design or data feature and updates estimates, diagnostics, or graphs from the actual rows.
4. A downloadable student worksheet and a separate worked key, with undergraduate, graduate, and PhD prompts that deepen the same evidence rather than inventing additional data.
5. A dataset, machine-readable codebook/manifest, source citation, source-to-release transformation, hash, reproducible extraction code when practical, and a candid account of reuse terms.
6. A Console handoff that loads the matching data and do-file, followed by actual execution of the supplied Stata commands in the browser tool.
7. Independent numerical checks, accessible controls and graphs, mobile layout, the canonical sequence and dataset catalog, sitemap inclusion, and successful production deployment.

Use synthetic data when it makes a mechanism inspectable or supplies a known answer. Use real data when it adds substantive context or lets students reconstruct published work. Never call synthetic data real, call an adaptation a replication, infer a data license from a software-package license, or imply that matching a published estimate validates a design generally.

## Current curriculum map

The public sequence contains sixteen short sets. All sixteen interactive routes currently include undergraduate, graduate, and PhD prompts. Sets can support more than one course strand.

| Strand | Sets | Current emphasis |
| --- | --- | --- |
| Regression threats and adjustment | 01, 06, 07, 08 | Omitted-variable bias, simultaneous treatment, bad controls, and measurement error |
| Experiments and selection | 02, 09, 16 | Assignment versus take-up, attrition and partial identification, and experimental-versus-observational matching |
| DiD, timing, and policy panels | 03, 10, 11, 12 | Two-period DiD, staggered adoption, minimum-wage comparisons, and serial-correlation inference |
| Threshold designs | 04, 05, 14 | Sharp/fuzzy RDD, bandwidth, real applications, and validity challenges |
| Instrumental variables | 02, 06, 08, 13 | Encouragement, endogeneity, measurement-error IV, QOB, weak instruments, and robust inference |
| Comparative counterfactuals | 11, 15, 16 | Comparison-group choice, synthetic control, and propensity-score matching |

The live page gives the clickable strand map and the numbered sequence. The complete short-set titles, data descriptions, and current outputs live with the sets and their manifests; do not maintain a second copied list here.

## Next modules to research

These are candidates, not findings or promises. Choose the next release only after checking the actual source data, target population, identification problem, and whether the browser Stata engine supports the required commands.

1. **Local effects and external validity in IV.** Card's [author-hosted *Proximity.zip*](https://davidcard.berkeley.edu/data_sets/proximity.zip) contains a codebook, an ASCII NLS extract with 3,613 observations, an example SAS program, and a [readme](https://davidcard.berkeley.edu/readme/proximity-readme.txt). The `wooldridge` package's [CRAN reference manual](https://cran.r-project.org/web/packages/wooldridge/refman/wooldridge.html) documents a separate `card` teaching extract with 3,010 observations and 34 variables, citing the same 1995 paper. These files cannot be treated as identical replications: identify the sample construction and reproduce selected results in each before choosing one. The fetched author documentation does not state data-reuse terms; the package's GPL-3 license does not establish a separate license for the historical records. This remains a strong candidate because it can connect OLS/IV differences, the first stage, LATE, exclusion, and population-specific interpretation, if redistribution terms can be resolved or a permitted release form selected.
2. **Few-cluster inference.** Extend the existing CPS-state/year inference lesson toward treatment assigned at a small number of clusters, showing why the effective assignment count matters and which procedures are defensible in the stated design.
3. **DiD sensitivity to trend departures.** Go beyond a single simulated trend violation by showing what sensitivity bounds can and cannot recover under explicit restrictions, with one carefully sourced applied case if data rights allow.
4. **A new applied study.** Select an original question only after an open-data audit. Separate descriptive evidence from identification, prerecord the analysis decisions in the release notes, report diagnostics and sensitivity analyses, and publish reproducible code and a claim-limited conclusion.

Other candidates include nonlinear functional form and extrapolation, clustered assignment, multiple testing, treatment-effect heterogeneity, and post-selection inference. They should enter the sequence when the existing course map reveals a real instructional gap and a suitable, teachable dataset is available.

## Course paths

- **First causal-design course:** Sets 01–05, then 07 and 09; use 06 and 08 when introducing endogeneity and measurement error.
- **Applied DiD course:** Sets 03, 10, 11, and 12; add 15 for comparative case construction and 16 for observed-covariate adjustment.
- **IV/econometric methods:** Sets 02, 06, 08, and 13; the proposed LATE module would extend the interpretation of heterogeneous treatment effects.
- **Research-design seminar:** Select cases across 05, 09–16 and require each student to defend the estimand, assumptions, data provenance, and limits of inference.

These are suggested routes through a cross-linked library, not requirements that every instructor use one fixed order.
