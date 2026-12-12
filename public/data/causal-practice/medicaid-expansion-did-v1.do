* Average county and average adult are different targets.
import delimited using "medicaid-expansion-did-v1.csv", clear
keep if year == 2013 | year == 2014
regress mortality_rate i.treatment_2014##i.post_2014, vce(cluster state_fips)
regress mortality_rate i.treatment_2014##i.post_2014 [pweight=population_weight_2013], vce(cluster state_fips)
* Point estimates reproduce the paper's rounded 2x2 contrast.
* State-clustered uncertainty follows the policy-assignment level; it is not the paper's complete multi-period analysis.
