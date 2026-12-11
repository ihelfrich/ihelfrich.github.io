---
title: "Two noisy measures of a causal exposure"
authors: ["Ian Helfrich"]
blurb: "Seeded synthetic data for attenuation, repeated-measurement IV, and correlated-error exclusion failure."
year: 2026
status: released
size: "600 synthetic observations · 4 observed variables"
license: "CC0-1.0"
citation: "Helfrich, Ian. Two noisy measures of a causal exposure, v1.0 (2026)."
tags: ["causal inference", "measurement error", "instrumental variables", "synthetic data"]
---

Class: Original synthetic teaching data
License: CC0-1.0
Observations: 600
Source: `scripts/causal-practice/build-measurement-error-data.mjs` and `src/lib/causal-practice/measurement-error.mjs`

The CSV contains two noisy exposure measures and an outcome. It omits latent exposure and both measurement errors. The base release uses independent measurement errors; the browser generator varies the measurement-error variance and correlation. Under classical errors, the OLS treatment slope is attenuated and the second measure is a valid instrument. Correlated measurement errors invalidate the second measure's exclusion restriction. See the JSON manifest for equations, population targets, variable definitions, and SHA-256.

The applied reading prompt links to Griliches and Hausman (1986), a panel-data measurement-error paper. This dataset is a teaching simulation, not a replication of that paper's data or estimates.
