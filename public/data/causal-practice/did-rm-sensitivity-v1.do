* Synthetic three-period event study represented as changes from the omitted reference period.
* The treated coefficient is the pre-period event-study coefficient; the post coefficient is their sum.
import delimited using "did-rm-sensitivity-v1.csv", clear asdouble
isid county_id post
assert treated_post == treated * post
regress change_y treated post treated_post, vce(cluster state_id)
lincom treated + treated_post
