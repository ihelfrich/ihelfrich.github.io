# Applied causal inference practice series

## Program brief

The project is an applied econometrics curriculum built around the Econometrics Kit command workspace. It teaches students to move from a substantive question to an estimand, a design or regression, an explicit identifying argument, a diagnostic or sensitivity analysis, and a defensible written interpretation. The interactive makes assumptions and consequences visible; the worksheet gives students room to reason before the answer key explains the evidence.

### The learning architecture

Every short set follows the same intellectual arc: **question → estimand → design → model → evidence → inference → claim**. Students first say what they want to learn and from which population. They then identify the variation that could answer the question, write down the model that uses it, inspect the actual observations and diagnostics, and state what the result does and does not establish.

Each set carries three entry points through the same evidence:

- **Undergraduate:** draw or narrate the causal story, compute the contrast, read the coefficient in the units of the problem, and identify the assumption doing the work.
- **Graduate:** derive the estimating equation, connect its coefficient to the estimand, examine the relevant sampling and covariance structure, and explain why alternative specifications change the answer.
- **PhD:** audit identification and inference, probe threats with diagnostics or sensitivity analysis, distinguish point identification from bounds or partial identification, and defend the scope of the empirical claim.

The sequence is cross-linked by method and by threat. Sets 01–08 establish core regression threats, randomized assignment, DiD, RDD, reverse causality, bad controls, and measurement error. Sets 09–18 extend the argument to attrition, staggered adoption, policy replication, design-specific inference, historical cutoffs, synthetic controls, matching, few clusters, and modern IV. Sets 19–23 deepen sensitivity analysis and add original applied-data and design-based investigations; Sets 24 and 25 examine how weighting changes the target and how few treated policy changes affect inference. The next sets should fill named gaps in the roadmap rather than grow the catalogue for its own sake.

The platform has four connected parts: interactive experiments where parameters or samples can change; source-led data studios tied to published papers; student worksheets paired with worked instructor keys; and reusable datasets with manifests, codebooks, and analysis scripts. A dataset enters the public library only after its source, transformation, reuse terms, target population, and limits are documented. A paper-reading exercise, an adaptation, a replication, and an original analysis are labeled distinctly.

A set may use a known-truth simulation, a public replication extract, or an original empirical analysis. Those categories must be labeled accurately. A teaching adaptation is not a full replication. A fitted coefficient is not automatically a causal effect. The level of the claim must match the data, design, and inference that were actually implemented.

## Release contract

Each complete set should provide:

1. A short research question, named estimand, units, population, treatment, outcome, and timing.
2. The causal graph or design logic, estimating equation, identification assumptions, and a plain-language interpretation.
3. An interactive that changes a meaningful design or data feature and updates estimates, diagnostics, or graphs from the actual rows.
4. A downloadable student worksheet and a separate worked key, with undergraduate, graduate, and PhD prompts that deepen the same evidence rather than inventing additional data.
5. A dataset, machine-readable codebook/manifest, source citation, source-to-release transformation, hash, reproducible extraction code when practical, and a candid account of reuse terms.
6. A Console handoff that loads the matching data and do-file, followed by actual execution of the supplied analysis commands in the browser tool.
7. Independent numerical checks, accessible controls and graphs, mobile layout, the canonical sequence and dataset catalog, sitemap inclusion, and successful production deployment.

Use synthetic data when it makes a mechanism inspectable or supplies a known answer. Use real data when it adds substantive context or lets students reconstruct published work. Never call synthetic data real, call an adaptation a replication, infer a data license from a software-package license, or imply that matching a published estimate validates a design generally.

## Current curriculum map

The public sequence contains twenty-five short sets. All interactive routes include undergraduate, graduate, and PhD prompts. Sets can support more than one course strand.

| Strand | Sets | Current emphasis |
| --- | --- | --- |
| Regression threats and adjustment | 01, 06, 07, 08, 22 | Omitted-variable bias, simultaneous treatment, bad controls, measurement error, and nonlinear panel response |
| Experiments and selection | 02, 09, 16, 18, 21 | Assignment versus take-up, attrition bounds, matching, few-cluster inference, and wage-sample selection |
| DiD, timing, and policy panels | 03, 10, 11, 12, 19, 20, 24, 25 | Two-period DiD, staggered adoption, minimum-wage and Medicaid comparisons, serial-correlation inference, few treated states, population weighting, and absolute and relative trend sensitivity |
| Threshold designs | 04, 05, 14 | Sharp/fuzzy RDD, bandwidth, real applications, and validity challenges |
| Instrumental variables | 02, 06, 08, 13, 17 | Encouragement, endogeneity, measurement-error IV, QOB, weak instruments, robust inference, and Card’s college-proximity design |
| Comparative counterfactuals | 11, 15, 16 | Comparison-group choice, synthetic control, and propensity-score matching |
| Interference and spillovers | 23 | Exposure mappings, direct effects at different peer exposures, spillover effects, and design-based exposure means |
| Target populations and weights | 24, 25 | How county and adult-population weighting change a Medicaid comparison, and how person-weighted and equal-state estimators target different summaries |
| Few treated policy changes | 12, 18, 25 | Serial correlation, exact inference under a known cluster lottery, and distributional inference with one policy-changing state |

The live page gives the clickable strand map and the numbered sequence. The complete short-set titles, data descriptions, and current outputs live with the sets and their manifests; do not maintain a second copied list here.

Set 18, **Few clusters in a cluster-randomized experiment**, uses 160 generated student rows in eight equal-size schools, with exactly three schools assigned under uniform complete randomization. Its outcomes are generated before assignment, with a sharp zero treatment effect. Students compare IID, HC1, and school-clustered CR1 regression inference with an exact Fisher randomization test over all 56 assignments. The exact test targets the sharp null under the stated lottery; it is not presented as an exact test of the weak average-effect null under heterogeneous effects. The exercise is a known-truth simulation, not real school data or a replication. The do-file is executed in the Econometrics Kit command workspace, and the interactive recomputes the realized allocation, p-values, and allocation-support rejection frequencies from the hosted rows.

Set 19, **How sensitive is DiD to trend departures?**, uses an original synthetic two-period county panel with a known treatment effect and a known untreated trend gap. Students compare the conventional state-clustered interval with the union over an explicit symmetric bias bound and calculate the tipping point at which zero enters. The worksheet asks what evidence could defend the bound and why two periods cannot validate parallel trends. This transparent bounded-bias exercise is not the formal HonestDiD procedure. Rambachan and Roth’s French VAT application supplies a real-data reading; its Amadeus firm data are not redistributed here. The hosted synthetic CSV, do-file, manifest, student PDF, and key PDF all have an explicit generator and provenance record.

Set 20, **How large could the post-treatment trend break be?**, uses an original synthetic three-period event study represented by two changes from an omitted reference period. It estimates one pre-treatment and one post-treatment event coefficient, imposes Rambachan and Roth’s relative-magnitude restriction, and compares the plug-in identified set with a conservative outer confidence set formed by Bonferroni projection of two marginal, state-clustered t intervals. The confidence display is not the authors’ C-LF, ARP, or FLCI procedure or a full HonestDiD implementation. With only one pre-period coefficient, this exercise does not implement smoothness restrictions that require multiple pre-periods. Its hosted rows are CC0 synthetic data with known treatment and trend-gap paths.

Set 21, **Who is missing from the wage regression?**, uses an original teaching extract from the 2020–2024 ACS five-year Minnesota person PUMS. Students compare selected-worker OLS with Heckman’s two-step estimator and weighted full-information maximum likelihood, then vary age and challenge marriage as an exclusion from the wage equation. The data are cross-sectional survey microdata, not an experiment: the education coefficients describe conditional wage differences and do not identify causal returns to education. The supplied person weights combine ACS person weights with the browser subsample expansion factor; ACS replicate weights are not included, so reported uncertainty is not design-based ACS inference. The public Census catalog does not specify a separate data license, and the release makes no stronger license claim. Independent likelihood checks also find distinct converged modes for the weighted selection model, so the numerical maximum is sensitive to initialization and must be treated as a model-diagnostic result rather than a uniquely settled correction.

Set 22, **Did U.S. corn yields become less sensitive to extreme heat?**, is an original applied county-panel analysis of Yun and Gramig’s ACDC version 1.0. Its 70,721 county-years retain the source’s reported zeros and use one-degree April–October temperature-exposure bins, precipitation, county and year effects, and state-clustered inference. The pre-specified comparison allows the hot- and moderate-exposure slopes to differ after 1998. Across 28.5°C, 29.5°C, and 30.5°C boundaries, the high-heat slope is negative; the period interaction is imprecise and close to zero. The result does not identify farmer adaptation separately from technology, crop composition, or reporting. The browser panel is a deterministic 180-county teaching sample, and its estimates are not presented as national estimates. PURR and its bundled README state CC BY 3.0. This is a related empirical exercise, not a replication of Schlenker and Roberts (2009), whose weather construction and sample period differ.

Set 23 uses a synthetic network with 12 communities of eight units. Within each community, four units are randomized to treatment. Outcomes depend on own assignment and a predeclared peer exposure mapping (at least two of three peers treated). The exercise shows direct effects at low and high peer exposure, spillovers among untreated units, and the total contrast between high-exposure treated and low-exposure untreated units. It computes Horvitz–Thompson exposure means from the exact lottery probabilities and compares them with the naive own-treatment contrast. The sample is synthetic and deliberately known-truth; the bundled cluster regression is a workspace exercise, not design-based inference. No confidence interval is claimed.

Set 24, **Who counts in a Medicaid expansion DiD?**, adapts the county mortality and Medicaid expansion example in Baker, Callaway, Cunningham, Goodman-Bacon, and Sant’Anna’s 2026 *Journal of Economic Literature* guide. It retains 2,200 complete counties from the linked author CSV, 978 in states expanding in 2014 and 1,222 comparison counties, over 2009–2019. The interactive displays county means over time and recalculates two-period contrasts for 2013 and a selected post year, with or without fixed 2013 adult-population weights. In the 2013–2014 contrast, the unweighted estimate is 0.12 deaths per 100,000 adults; the weighted estimate is −2.56. They target different weighted summaries and are not, by themselves, causal effects. The article’s separate multi-period estimate (−2.25, standard error 4.05, 95% interval [−10.19, 5.69]) is clearly distinguished from the teaching contrast. The linked README describes 3,143 counties, while the CSV has 3,064 county identifiers; the release documents the mismatch and does not claim reconciliation. The authors’ materials state that they have permission to redistribute the included public-source replication data; no separate data license is supplied. The exercise includes the upstream CSV, a 24,200-row analysis panel, a hash-bearing manifest, an analysis script, student and instructor PDFs, and a Console handoff that builds commands from the selected year and target population.

Set 25, **Can 41 control states replace more treated states?**, reconstructs selected person-weighted and equal-state estimators from Conley and Taber’s 2011 Georgia HOPE illustration. Its 34,907 complete archive observations cover 42 states and 12 years; Georgia is the only policy-changing state. The person-weighted frequency-cell regression estimates 0.0722, with a conventional state-clustered 95% interval of [0.0505, 0.0938]. The authors’ control-state placebo procedure gives [−0.0149, 0.2123]. The equal-state reconstruction estimates 0.0778, with a conventional interval of [0.0581, 0.0975] and a few-policy-change interval of [−0.0105, 0.2067]. The hosted files contain 2,108 frequency cells and 504 demographic-adjusted state-year outcomes; frequency weighting preserves the individual-level point estimate and cluster score. The article reports 34,902 observations in the displayed table, and the raw archive contains 34,907 complete records; the five-observation difference is disclosed. This is a selected Table I reconstruction, not a full replication. Conley–Taber inference is distributional, not policy randomization, and does not establish identification. The official Harvard Dataverse metadata records CC0-1.0. The set includes the original-source transformation, hashes, a codebook, a student worksheet and key, and a command-workspace handoff.

## Future modules to research

Sets 22 and 24 completed source-data, rights, research-design, and command-workspace audits for applied studies. Set 23 adds a design-based synthetic experiment. Future empirical releases still need their own audit of source data, target population, identification problem, reuse terms, and command-workspace commands; the candidates below are possibilities, not findings or promises.

1. **Deeper trend-sensitivity methods.** Extend Set 20 only when the event-study design has enough pre-periods and a reviewed implementation of the intended restriction and inference procedure; pair it with an applied case whose data rights permit redistribution or a reproducible remote load.

2. **Unequal cluster sizes and few treated clusters in quasi-experiments.** Set 25 now addresses the single-treated-state case with an established small-policy-change method. A later module could investigate how unequal cluster sizes change effective information, and when alternative bootstrap or randomization methods are justified by the actual assignment mechanism. Select a data source only after checking its treatment timing, source terms, and feasible inference methods.

Other candidates include multiple testing, treatment-effect heterogeneity, and post-selection inference. They should enter the sequence when the existing course map reveals a real instructional gap and a suitable, teachable dataset is available.

## Course paths

- **First causal-design course:** Sets 01–05, then 07 and 09; use 06 and 08 when introducing endogeneity and measurement error, and 18 and 23 when teaching assignment-level inference and spillovers.
- **Applied DiD course:** Sets 03, 10, 11, 12, 24, and 25; use Set 24 to compare county and adult-population targets, Set 25 to examine one treated state, and add 15 for comparative case construction, 16 for observed-covariate adjustment, and 18 for a cluster-randomized inference contrast.
- **IV/econometric methods:** Sets 02, 06, 08, 13, and 17; Set 17 connects the binary encouragement LATE theorem to continuous-treatment IV and external validity.
- **Selection and labor-market applications:** Sets 01, 06–08, and 21; use the ACS set to distinguish selection into observed wages from confounding in the education equation, and to challenge the exclusion restriction and likelihood specification.
- **Research-design seminar:** Select cases across 05, 09–18 and 21–24 and require each student to defend the estimand, assumptions, data provenance, and limits of inference.

These are suggested routes through a cross-linked library, not requirements that every instructor use one fixed order.
