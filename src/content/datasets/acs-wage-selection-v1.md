---
title: "Minnesota ACS wage selection, 2020–2024"
authors: ["U.S. Census Bureau", "Ian Helfrich (teaching analysis)"]
blurb: "An age-restricted Minnesota ACS Public Use Microdata extract for studying selection into observed wage-and-salary income with OLS and Heckman models."
year: 2026
status: released
size: "97,714-person full extract · 5,000-person browser sample · ages 25–54 · Minnesota"
license: "Public-use U.S. Census microdata; the cited public catalog record provides no separate dataset license statement. No CC0 or other separate open-data license is claimed."
citation: "U.S. Census Bureau. 2020–2024 American Community Survey 5-year PUMS, Minnesota person records. Derived teaching extract by Ian Helfrich (2026)."
tags: ["causal inference", "sample selection", "Heckman", "wages", "ACS PUMS", "labor economics", "econometrics"]
---

This original teaching analysis uses the U.S. Census Bureau's Minnesota person-level 2020–2024 ACS 5-year PUMS file. The full extract contains 97,714 people ages 25–54 with a valid education code. The browser sample is a deterministic 5,000-row simple random subsample without replacement, selected by SHA-256 ranks of the source household and person identifiers. Its sample weights scale the ACS person weight by the inverse second-stage sampling fraction.

Wage-and-salary income is reported for the past 12 months and adjusted with `ADJINC`. The exercise sets the log wage outcome missing unless a person is currently employed in a wage-and-salary class of worker and reports positive wages. This is an outcome-observation rule; it does not imply that every unselected person has zero earnings or no latent wage.

The comparison is descriptive: the bachelor’s-versus-high-school coefficient is a conditional association, not a causal return to college. Heckman specifications illustrate how nonrandom outcome observation can change a modeled wage relationship, and why a credible exclusion restriction matters. Marriage is included as a contestable sensitivity restriction, not endorsed as an instrument. The extract omits ACS replicate weights; its weighted model standard errors are not design-based ACS inference.

The cited Data.gov catalog record marks the PUMS data public but provides no separate dataset license statement. This record does not assign CC0 or another separate license. See the [Census PUMS source files](https://www2.census.gov/programs-surveys/acs/data/pums/2024/5-Year/), [2024 documentation](https://www.census.gov/programs-surveys/acs/microdata/documentation/2024.html), [5-year user guide](https://www2.census.gov/programs-surveys/acs/tech_docs/pums/2020_2024ACS_PUMS_User_Guide.pdf), and [Data.gov catalog record](https://catalog.data.gov/dataset/2024-american-community-survey-5-year-estimates-public-use-microdata-sample).

Files: [5,000-row browser CSV](/data/causal-practice/acs-wage-selection-v1.csv), [full 97,714-row extract](/data/causal-practice/acs-wage-selection-full-v1.csv), [manifest and codebook](/data/causal-practice/acs-wage-selection-v1.json), [analysis script](/data/causal-practice/acs-wage-selection-v1.do), and [extraction script](/scripts/causal-practice/build-acs-wage-selection-data.py). Open the [interactive practice set](/econometrics/practice/acs-wage-selection/), [student worksheet](/econometrics/practice/acs-wage-selection-handout/), or [worked key](/econometrics/practice/acs-wage-selection-key/).
