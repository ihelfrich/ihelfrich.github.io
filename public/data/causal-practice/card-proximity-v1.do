* Set 17: David Card's college-proximity IV design.
* Author data: 3,613 men; wage-observed 1976 analysis sample: 3,010.
* Do not read the continuous-schooling estimate as the binary-treatment LATE.
import delimited using "card-proximity-v1.csv", clear asdouble
count
count if !missing(lwage76)
generate double exp76 = age76 - ed76 - 6
generate double exp762 = exp76^2
generate double age762 = age76^2
forvalues j = 1/8 {
    generate byte f`j' = famed == `j'
}
local geography black smsa76r reg76r smsa66r reg662-reg669
local family daded momed nodaded nomomed f1-f8 momdad14 sinmom14
* OLS benchmark, with all included variables observed for all 3,010 wage records.
regress lwage76 ed76 exp76 exp762 `geography' `family'
* Card's Panel A: schooling alone is endogenous; the Wald ratio equals this 2SLS coefficient.
regress ed76 nearc4 exp76 exp762 `geography' `family' if !missing(lwage76)
test nearc4
regress lwage76 nearc4 exp76 exp762 `geography' `family' if !missing(lwage76)
ivregress 2sls lwage76 (ed76 = nearc4) exp76 exp762 `geography' `family'
* Card's published basic IV specification: experience and its square are also endogenous.
ivregress 2sls lwage76 (ed76 exp76 exp762 = nearc4 age76 age762) `geography' `family'
* Source-defined age-14-to-19 sensitivity sample; age in 1966 = age76 - 10.
generate byte age1419_1966 = inrange(age76 - 10, 14, 19)
ivregress 2sls lwage76 (ed76 exp76 exp762 = nearc4 age76 age762) `geography' `family' if age1419_1966
