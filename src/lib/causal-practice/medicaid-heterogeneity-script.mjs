/** The selected-year analysis sent from the county interactive to Console. */
export function medicaidHeterogeneityDoFile(year) {
  if (!Number.isInteger(year) || year < 2014 || year > 2019)
    throw new RangeError('Choose a post year from 2014 through 2019.');
  return [
    '* Exploratory county subgroup contrast. The high group uses 2009-2011 outcomes.',
    'import delimited using "medicaid-baseline-heterogeneity-v1.csv", clear asdouble',
    '* Check the 2012-2013 change after the baseline years but before expansion.',
    'generate pre_2013 = year == 2013',
    'generate treat_pre = treatment_2014 * pre_2013',
    'generate treat_high = treatment_2014 * high_baseline',
    'generate pre_high = pre_2013 * high_baseline',
    'generate triple_pre = treat_pre * high_baseline',
    'regress mortality_rate treatment_2014 pre_2013 high_baseline treat_pre treat_high pre_high triple_pre if year == 2012 | year == 2013, vce(cluster state_fips)',
    'estimates store pretrend',
    '* This pre-period contrast does not establish the later counterfactual trend.',
    `keep if year == 2013 | year == ${year}`,
    `generate post_selected = year == ${year}`,
    'generate treat_post = treatment_2014 * post_selected',
    'regress mortality_rate treatment_2014 post_selected treat_post, vce(cluster state_fips)',
    'estimates store pooled',
    'generate post_high = post_selected * high_baseline',
    'generate triple = treat_post * high_baseline',
    'regress mortality_rate treatment_2014 post_selected high_baseline treat_post treat_high post_high triple, vce(cluster state_fips)',
    'estimates store subgroup',
    'regress mortality_rate treatment_2014 post_selected treat_post if high_baseline == 1, vce(cluster state_fips)',
    'estimates store high',
    '* triple is the high-baseline DiD minus the low-baseline DiD.',
    '* A state-clustered standard error does not establish conditional parallel trends.',
    '',
  ].join('\n');
}
