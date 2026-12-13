* Exploratory subgroup DiD: counties split at the pooled 2009-2011 baseline median.
import delimited using "medicaid-baseline-heterogeneity-v1.csv", clear asdouble
* The baseline split uses 2009-2011. Check the later untreated 2012-2013 change.
generate pre_2013 = year == 2013
generate treat_pre = treatment_2014 * pre_2013
generate treat_high = treatment_2014 * high_baseline
generate pre_high = pre_2013 * high_baseline
generate triple_pre = treat_pre * high_baseline
regress mortality_rate treatment_2014 pre_2013 high_baseline treat_pre treat_high pre_high triple_pre if year == 2012 | year == 2013, vce(cluster state_fips)
estimates store pretrend
* This pre-period contrast is a diagnostic, not a test of later parallel trends.
keep if year == 2013 | year == 2014
generate treat_post = treatment_2014 * post_2014
regress mortality_rate treatment_2014 post_2014 treat_post, vce(cluster state_fips)
estimates store pooled
generate post_high = post_2014 * high_baseline
generate triple = treat_post * high_baseline
regress mortality_rate treatment_2014 post_2014 high_baseline treat_post treat_high post_high triple, vce(cluster state_fips)
estimates store subgroup
regress mortality_rate treatment_2014 post_2014 treat_post if high_baseline == 1, vce(cluster state_fips)
estimates store high
* treat_post is the lower-baseline DiD. triple is the high-minus-low DiD.
* Compare pretrend, pooled, subgroup, and high in the Models drawer.
* Neither coefficient is causal without conditional parallel trends.
