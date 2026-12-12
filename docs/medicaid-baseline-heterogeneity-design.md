# Baseline mortality and Medicaid expansion: Set 26 research design

This candidate extends the released Medicaid expansion teaching panel. It asks whether the 2013–2014 county mortality contrast differs between counties with lower and higher mortality before expansion. The split uses each county's mean mortality rate in 2009–2011 and the pooled median, 422.9617 deaths per 100,000 adults. The 2012 and 2013 outcomes do not determine group membership. The source panel has 2,200 counties, 39 states, and 11 years per county; the derived panel preserves all 24,200 rows.

The two-period analysis uses 2013 and 2014. There are 590 expansion and 510 comparison counties below the median, and 388 expansion and 712 comparison counties above it. With each county receiving equal weight, the low-baseline DiD is −6.7262 deaths per 100,000 adults, and the high-baseline DiD is 10.1502. Their difference is 16.8764. A saturated regression of mortality on expansion, post, high-baseline status, and every interaction gives the same three-way coefficient. Its state-clustered HC1 standard error is 7.0363. The low-baseline DiD has a state-clustered HC1 standard error of 3.9004.

This is an exploratory subgroup contrast in an existing teaching extract, not an estimated treatment-effect heterogeneity claim. A causal interpretation of each subgroup contrast requires a credible untreated counterfactual trend within that subgroup. A causal interpretation of their difference requires the corresponding difference in untreated trends to be zero. Baseline mortality can predict later mean reversion and can correlate with expansion decisions, so comparing pre-period paths, geography, and group composition matters. The interactive displays all four group trends and lets students inspect the two DiD contrasts; its Console handoff fits pooled, subgroup, and high-baseline models. State-clustered standard errors do not establish the identifying assumption.

The input is `public/data/causal-practice/medicaid-expansion-did-v1.csv`, SHA-256 `3d6bd1b362ab9970e9554d79191a72196a60ad220e37ff0d9a0b4128e3e18bae`. Run `Rscript scripts/causal-practice/build-medicaid-heterogeneity.R` from the site root. The derived CSV SHA-256 is `0af864573706d6d609d0e4d31191a1fbc827c7e192ac96d3cddfe99130eda693`. The Set 24 dataset entry and manifest document the underlying author archive, transformation, and redistribution statement; retain those links in the public lesson.

## Numerical and sample audit

The downloadable do-file and interactive handoff import the CSV with `asdouble`. The default float import rounds mortality values and moves coefficients by roughly one millionth relative to R's double-precision calculation. The independent R script reads the exact distributed CSV, fits the same equations with `lm`, and computes state-clustered HC1 standard errors with `sandwich::vcovCL`. `scripts/causal-practice/check-medicaid-console-numerics.mjs` compares that reference with the Console at relative tolerance `1e-9`, using unit scale near zero. Run it locally with `ECONOMETRICS_KIT_SOURCE_DIR=/path/to/econometrics-kit npm run practice:verify-numerics`; CI can use its checked-out source under `.sources/econometrics-kit`. Its local check passed on the 24,200-row CSV at the SHA-256 above; the package revision and dirty state are printed in the check receipt.

| Model | Estimation rows | State clusters | Term | Estimate | Clustered HC1 SE |
| --- | ---: | ---: | --- | ---: | ---: |
| Pooled | 4,400 | 39 | Expansion × post | 0.1216302634 | 3.7227998314 |
| Subgroup | 4,400 | 39 | Expansion × post, lower baseline | −6.7261532895 | 3.9003837881 |
| Subgroup | 4,400 | 39 | Expansion × post × high baseline | 16.8763717010 | 7.0363434752 |
| High baseline | 2,200 | 36 | Expansion × post | 10.1502184115 | 5.4125198845 |

The pooled and subgroup models use the same 4,400 observations but different terms. The high-baseline model uses 2,200 of those observations. The Models drawer makes both distinctions visible; a changed coefficient alone does not identify which distinction caused it. The interactive, worksheet, key, PDFs, manifest, and handoff are built locally. They remain unpublished pending the application release and site deployment checks.
