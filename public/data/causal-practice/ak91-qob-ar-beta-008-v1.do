* Robust Anderson–Rubin test of the candidate return beta = 0.08.
* The candidate is not selected from the reported 2SLS estimate.
import delimited using "ak91-qob-1930-39-v1.csv", clear asdouble
generate double ageq_centered = ageq - 45
generate double ageq_centered_sq = ageq_centered^2
generate double y_beta_0_08 = lwklywge - (0.08)*educ
regress y_beta_0_08 i.yob c.ageq_centered c.ageq_centered_sq ibn.yob#ib4.qob, vce(robust)
testparm ibn.yob#ib4.qob
* Repeat for other candidate coefficients to trace a confidence set.
