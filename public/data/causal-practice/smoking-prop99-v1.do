* California Proposition 99 synthetic-control teaching exercise.
* Uses the five donor weights published in Abadie, Diamond, and Hainmueller (2010), Table 2, unless changed in the interactive.
* This is not a re-estimation of the predictor-weight optimization or the paper placebo tests.
import delimited using "smoking-prop99-v1.csv", clear stringcols(1) asdouble
generate double donor_weight = 0
replace donor_weight = 0.164000000000 if state == "Colorado"
replace donor_weight = 0.069000000000 if state == "Connecticut"
replace donor_weight = 0.199000000000 if state == "Montana"
replace donor_weight = 0.234000000000 if state == "Nevada"
replace donor_weight = 0.334000000000 if state == "Utah"
generate double weighted_sales = donor_weight * cigsale
bysort year: egen double synthetic_cigsale = total(weighted_sales)
generate double ca_sales = cigsale if state == "California"
bysort year: egen double california = max(ca_sales)
generate double gap = california - synthetic_cigsale
keep if state == "California"
list year california synthetic_cigsale gap
summarize gap if year < 1989
summarize gap if year >= 1989
