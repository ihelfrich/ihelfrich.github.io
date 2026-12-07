import { applied } from "./applied.mjs";
export const hints = {
  ...Object.fromEntries(applied.map(room => [room.id, room.hint])),
  standardize:
    "Start with the distance from 50 to your score. Divide that distance by the SD on your second dial.",
  quartiles:
    "The smallest bead stays at 2. The range is the distance from that bead to the largest one.",
  binning: "Divide the ten-unit horizontal span by the number of bins.",
  ecdf: "Three quarters of eight is six. Look for the sixth ordered bead, then check whether the next bead also fits.",
  mixture:
    "The left bowl is centered at −2 and the right at +2. One quarter of the weight on the right would move the mean one unit to the right of −2.",
  quantile:
    "Leave five percentage points outside the middle. The model splits them equally between the two tails.",
  "degrees-freedom":
    "The two free deviations must add to 3. Try different pairs with that sum and watch what their squares do.",
  robust:
    "First find Q3 + 1.5 × IQR. A bead exactly on that fence still counts as an inlier.",
  galton:
    "For n rows and right chance p, the mean is np and the variance is np(1−p). Divide the target variance by the target mean to find 1−p.",
  bayes:
    "Compare the gold count with the green count. Four true positives for every false positive would give exactly 80%.",
  conditional:
    "The patch outside A reaches a height of 30%. If both patches reach that height, knowing the group cannot change the chance of B.",
  birthday:
    "Move upward one person at a time near the 50% crossing. Check the room with one fewer person too.",
  dice: "The smallest possible sum is n and the largest is 6n. Count both endpoints when you count possible totals.",
  poisson:
    "The chance of an empty window is exp(−rate × minutes). Try a product near three.",
  waiting:
    "Move only the first dial and watch the conditional readout. Then move the extra-time dial by one mean waiting time.",
  urn: "Count how many nonpurple beads could possibly come out before the first purple one is forced.",
  union:
    "Compare the combined bright area with the sum of the two individual probabilities. The difference counts the overlap twice.",
  "monte-carlo":
    "The area is one third, so the model SE is the square root of (1/3)(2/3) divided by the number of drops, with the division inside the square root.",
  "family-uniform":
    "The gate is two units from zero. Place it halfway along the flat top.",
  "family-geometric":
    "The mean number of trials through the first success is the reciprocal of the success probability.",
  "family-negbin":
    "At even odds, each success comes with one failure on average.",
  "family-gamma": "The total wait adds three individual mean waits.",
  "family-weibull":
    "The exponential is the Weibull with shape one. Its hazard stays constant with age.",
  "family-lognormal":
    "The arithmetic mean is exp(σ²/2) here. The median stays at exp(0).",
  "family-pareto":
    "The first moment requires an exponent above one. The second requires an exponent above two.",
  "family-cauchy":
    "The Cauchy is symmetric about its location, so half its mass sits on either side of that dial value.",
  "family-f":
    "Inspect what happens to the variance as the denominator degrees of freedom cross four.",
  "family-t":
    "Try one, two, then three degrees of freedom and watch the variance readout.",
  "family-chisq": "Each added squared shock contributes two units of variance.",
  lln: "At a 50% heads chance the model SD is 0.5 divided by the square root of the number of flips. Convert it to percentage points.",
  clt: "A single exponential drop has skewness 2. The skewness of its sample mean is 2 divided by the square root of the group size.",
  bootstrap:
    "Larger original samples usually have a smaller SE. Keep the same original-sample seed while you explore.",
  response:
    "Try lowering the two response rates together. Compare the relative areas of returned surveys.",
  shrinkage:
    "With four observations the sample mean has variance 1. Squared bias equals (1−w)² and variance equals w².",
  coverage: "At 95% confidence the half-width is approximately 1.96 × 2 / √n.",
  pvalue:
    "A two-sided 5% test leaves about 2.5% in each tail. Look near two standard deviations from zero.",
  power:
    "Keep the effect at 0.35. Increase the sample size until four fifths of the alternative clears the fixed rejection gate.",
  multiplicity:
    "The Bonferroni divisor counts the tests in the family. Check the per-test cutoff after choosing twenty.",
  permutation:
    "There are 70 assignments. A two-sided p-value under 0.05 can include at most three equally or more extreme assignments.",
  posterior:
    "With 15 heads and prior counts k on each side, the posterior mean is (15+k)/(20+2k).",
  likelihood:
    "Write down the observed heads fraction. The binomial likelihood peaks at that fraction.",
  "ci-proportion":
    "First set yes votes to zero. Now leave twenty no votes and inspect the upper endpoint.",
  welch:
    "With equal variances and equal sample sizes, both terms contribute equally to the squared standard error.",
  correlation:
    "A perfect descending relationship gives a lower y for every increase in x, all along one straight line.",
  "least-squares":
    "Turn the slope a little in either direction. Follow the direction that makes the total squared string length smaller.",
  leverage:
    "Pull the bead far to the right, where it has high leverage. Drag it down from the old line.",
  noise:
    "Variance is squared SD. A fourfold increase in variance takes a twofold increase in SD.",
  prediction:
    "Try predicting near the center of a large training sample. Only the individual interval includes a fresh outcome’s error.",
  auc: "Move the threshold near the midpoint between the two centers, then increase their separation.",
  simpson:
    "Give A predominantly hard cases and B predominantly easy ones. Watch the rightmost pair of bars.",
  confounding:
    "Keep the direct effect at zero while strengthening the common cause. Compare the raw fit with its population counterpart.",
  randomize:
    "Forty beads split equally leave twenty per group. The second dial changes the individual effect.",
  paired:
    "The paired-to-independent SE ratio equals the square root of 1 minus the within-pair correlation.",
  anova:
    "Separate the group centers or shrink spread within each group. Compare the two mean squares.",
  did: "The untreated trend difference is the bias. First bring that difference to zero, then move the effect dial.",
  persistence:
    "For this stationary AR(1), the first lag is ρ and the second lag is ρ². Check the sign needed for an alternating echo.",
  smoothing:
    "A trailing average of k independent unit-variance errors has SD 1/√k.",
  survival:
    "Move the censoring mark before time 2. Follow the five remaining beads through the four failures at 2, 4, 6 and 8.",
  attenuation:
    "The true predictor has unit variance. Equal signal and measurement-error variances halve its slope.",
  "regression-mean":
    "Use the first dial to set the selection gate. The second dial controls how much of the first score carries into the next.",
  collider:
    "Raise the combined-score cutoff until the admitted cloud is triangular. Notice what must compensate for a low first skill.",
  entropy:
    "An evenly balanced coin makes each outcome carry one bit of surprise.",
  markov:
    "At equilibrium, flow from A to B equals the return flow. Compare a system with three quarters of its mass in B against that condition.",
  pca: "Follow the long axis of the bead ellipse. It contributes four of the five total variance units.",
  ridge: "The fitted slope is 12/(6+λ). The unpenalized fit is two.",
  odds: "At 50% baseline risk, the odds are one to one. Double those odds and convert back to a probability.",
  contingency:
    "Independence gives the same expected count in every cell because both margins are evenly split.",
  poststratify:
    "The two group rates differ by 50 percentage points. A 50-point composition error creates a 25-point support error.",
  trim: "Move the high bead to 60. Trim the lowest and highest bead once each, then look at the new average.",
  bandwidth:
    "Increase the bandwidth until the gully between the two main peaks fills. Check the visible-peak count.",
  ranks:
    "Increase the curvature. Watch the ranks stay fixed while the Pearson readout responds.",
  clusters:
    "For cluster size m, the design effect is 1+(m−1)ρ. Set the size first.",
  allocation:
    "Allocate in proportion to stratum size times SD. Here the sizes match and the SDs have a three-to-one ratio.",
  vif: "With two predictors the variance multiplier is 1/(1−r²). Positive and negative r of equal magnitude produce the same VIF.",
  pooling:
    "Give the town mean variance 4/n equal to the prior variance τ². Then neither source outweighs the other.",
  validation:
    "Raise the degree one step at a time and compare held-out errors. The smallest training error can occur at another degree.",
  predictive:
    "With n future flips and symmetric beta parameter a, the variance ratio is (2a+n)/(2a+1).",
  peeking:
    "Look at the green curve across horizons. A path gets one chance to enter the alarm count, even if it would cross again.",
  calibration:
    "Look for the forecast confidence that puts both group points on the diagonal.",
  missingness:
    "At 20% missing, the observed group contributes 0.8 × 0.6 = 0.48 to overall support. The missing group must supply the rest.",
  agreement:
    "First center the difference cloud by removing the offset. Then shrink the difference noise until 1.96 times its SD is below 0.5.",
};
