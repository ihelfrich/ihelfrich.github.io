* Set 16: NSW randomized benchmark and a nonexperimental CPS-3 comparison.
* These are separate analysis samples. Never stack them as one treatment-control regression.
* RCT rows: 185 assigned to NSW and 260 randomized controls.
* CPS-3 rows: the same NSW treated sample and 429 external survey controls.
* Treatment is program assignment for the RCT; the CPS comparison is observational.
import delimited using "nsw-matching-v1.csv", clear stringcols(1 3) asdouble
keep if sample == "NSW_CPS3"
tabulate treat
summarize re78 re74 re75 if treat == 1
summarize re78 re74 re75 if treat == 0
regress re78 treat
logit treat age educ black hisp married nodegree re74 re75
predict double propensity, pr
summarize propensity if treat == 1
summarize propensity if treat == 0
regress re78 treat age educ black hisp married nodegree re74 re75
* The page computes nearest-neighbor matches with replacement and a caliper on logit propensity.
* Use common support and balance diagnostics; the propensity model alone does not identify a causal effect.
