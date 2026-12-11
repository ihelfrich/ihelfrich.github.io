* Synthetic cluster-randomized trial: zero treatment effect by construction.
* Treatment is assigned to schools; do not count student rows as assignment units.
import delimited using "small-cluster-rct-known-truth-v1.csv", clear asdouble
count
tabulate school_id
regress outcome treated
regress outcome treated, vce(robust)
regress outcome treated, vce(cluster school_id)
