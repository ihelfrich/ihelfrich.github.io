* Angrist–Krueger quarter-of-birth sample, 1930–1939 cohort
* Keep this file beside ak91-qob-1930-39-v1.csv.
import delimited using "ak91-qob-1930-39-v1.csv", clear asdouble
generate double ageqsq = ageq^2
* Three common quarter-of-birth instruments; birth-year effects.
ivregress 2sls lwklywge i.yob (educ = ib4.qob)
estat firststage
* Thirty quarter-by-birth-year interactions; birth-year effects.
ivregress 2sls lwklywge i.yob (educ = ibn.yob#ib4.qob)
estat firststage
* Age-adjusted specification corresponding to the 1930–39 QOB Table V column.
regress lwklywge educ i.yob c.ageq c.ageqsq
ivregress 2sls lwklywge i.yob c.ageq c.ageqsq (educ = ibn.yob#ib4.qob)
estat firststage
* An overidentification test is not a test that the instruments are valid.
estat overid
