* Synthetic two-period panel with known treatment effect and trend violation.
* This regression estimates the four-cell DID contrast and clusters by state.
import delimited using "did-sensitivity-v1.csv", clear asdouble
count
xtset county_id period
regress outcome treated period treated_post, vce(cluster state_id)
