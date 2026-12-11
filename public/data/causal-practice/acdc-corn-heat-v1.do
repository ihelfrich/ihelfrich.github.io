* Set 22: county panel of U.S. corn yields and growing-season heat.
* Source: Yun and Gramig (2017), ACDC v1.0, DOI 10.4231/R72F7KK2 (CC BY 3.0).
* This is an original applied analysis, not a replication of Schlenker and Roberts (2009).
* The 29.5 C boundary corresponds to bins centered at 30 C or above.
* The late period starts in 1998; this split is fixed for a descriptive comparison.

import delimited using "acdc-corn-heat-v1.csv", clear asdouble
isid county_fips year
assert inrange(year, 1981, 2015)
generate hot_days = heat_29p5_30p5_days + heat_ge30p5_days
generate warm_days = heat_20p5_28p5_days + heat_28p5_29p5_days
generate precip_100 = precip_mm / 100
generate precip_100_sq = precip_100^2

* Primary level-yield specification; errors clustered by state.
areg corn_yield_bu_acre c.hot_days c.warm_days precip_100 precip_100_sq ///
    c.hot_days#i.late_period c.warm_days#i.late_period i.year, ///
    absorb(county_fips) vce(cluster state_fips)

* Sensitivity: log yield is defined only for positive reported yields.
generate ln_corn_yield = ln(corn_yield_bu_acre) if corn_yield_bu_acre > 0
areg ln_corn_yield c.hot_days c.warm_days precip_100 precip_100_sq ///
    c.hot_days#i.late_period c.warm_days#i.late_period i.year ///
    if corn_yield_bu_acre > 0, absorb(county_fips) vce(cluster state_fips)
