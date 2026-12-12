* Exploratory subgroup DiD: counties split at the pooled 2009-2011 baseline median.
import delimited using "medicaid-baseline-heterogeneity-v1.csv", clear asdouble
keep if year == 2013 | year == 2014
generate treat_post = treatment_2014 * post_2014
regress mortality_rate treatment_2014 post_2014 treat_post, vce(cluster state_fips)
estimates store pooled
generate treat_high = treatment_2014 * high_baseline
generate post_high = post_2014 * high_baseline
generate triple = treat_post * high_baseline
regress mortality_rate treatment_2014 post_2014 high_baseline treat_post treat_high post_high triple, vce(cluster state_fips)
estimates store subgroup
regress mortality_rate treatment_2014 post_2014 treat_post if high_baseline == 1, vce(cluster state_fips)
estimates store high
* treat_post is the lower-baseline DiD. triple is the high-minus-low DiD.
* Compare pooled, subgroup, and high in the Console's Models drawer.
* Neither coefficient is causal without conditional parallel trends.
