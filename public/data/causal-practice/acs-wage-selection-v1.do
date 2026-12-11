import delimited using "acs-wage-selection-v1.csv", clear asdouble
isid obs_id
assert inrange(age,25,54)
assert selected == (ln_wage < .)
generate age_c = (age - 40) / 10
generate age_c_sq = age_c^2
regress ln_wage age_c age_c_sq i.education female [pweight=sample_weight] if selected
regress ln_wage age_c age_c_sq i.education female if selected
heckman ln_wage age_c age_c_sq i.education female, select(selected = age_c age_c_sq i.education female) twostep
heckman ln_wage age_c age_c_sq i.education female, select(selected = age_c age_c_sq i.education female married) twostep
heckman ln_wage age_c age_c_sq i.education female [pweight=sample_weight], select(selected = age_c age_c_sq i.education female married)
