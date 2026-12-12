// Each expression uses the room's dial order. statistical package evaluates it independently.
const lessons = {
  standardize: [
    "Subtract the population mean 50, then divide by the population SD. The resulting z measures distance in units of one SD.",
    "z-score",
    "(@1-50)/@2",
  ],
  quartiles: [
    "With nine ordered values, Q₁ and Q₃ are the third and seventh. IQR = Q₃ − Q₁ = 8 − 4. Range uses the endpoints instead.",
    "Range",
    "@1-2",
  ],
  binning: [
    "Split the interval [0,10] into k equal bins. Width = 10/k. Each observed bead adds one to exactly one bin.",
    "Bin width",
    "10/@1",
  ],
  ecdf: [
    "Count the observations at or below the gate x, including ties. Divide by eight to get Fₙ(x). Two beads at 2 produce a jump of 2/8.",
    "Fraction caught",
    "((1<=@1)+2*(2<=@1)+(3<=@1)+(5<=@1)+(6<=@1)+(8<=@1)+(9<=@1))/8",
  ],
  mixture: [
    "The component means are −2 and 2. Weight them by 1−w and w. Adding within-component variance 1 to between-component variance gives 1 + 16w(1−w).",
    "Mixture mean",
    "4*@1/100-2",
  ],
  quantile: [
    "For symmetric middle mass m, each tail holds (1−m)/2. The upper gate is the standard normal quantile with cumulative probability (1+m)/2.",
    "Upper gate",
    "invnormal((1+@1/100)/2)",
  ],
  "degrees-freedom": [
    "Centering forces c = −a−b. Square all three deviations and divide by the two free dimensions.",
    "Sample variance",
    "(@1^2+@2^2+(@1+@2)^2)/2",
  ],
  robust: [
    "The upper fence is Q₃ + 1.5(Q₃−Q₁) = 7 + 1.5(7−3). The whisker ends at the largest observed value still inside that fence.",
    "Flagged bead count",
    "(@1>13)",
  ],
  bandwidth: [
    "Place a normal kernel of width h on each observation. At x, add their densities and divide by n: f̂(x) = Σφ((x−xᵢ)/h)/(nh). Each kernel contributes area 1/n.",
  ],
  galton: [
    "A pocket counts right bounces. Add n independent Bernoulli variables, each with mean p and variance p(1−p). Exactly k right bounces can occur in C(n,k) orders.",
    "Pocket variance",
    "@2*(@1/100)*(1-@1/100)",
  ],
  bayes: [
    "The positive pool contains true cases with probability 0.9p and false alarms with probability f(1−p). Divide true positives by the sum to get the share of positives who have the condition.",
    "True among positives (%)",
    "100*0.9*@1/(0.9*@1+@2*(1-@1/100))",
  ],
  conditional: [
    "Weight the two conditional rates by the shares in A and outside A. The rate outside A stays at 30%.",
    "Marginal P(B), percent",
    "@1*@2/100+30*(1-@2/100)",
  ],
  birthday: [
    "All birthdays differ with probability (365/365)(364/365)…((366−n)/365). Subtract that product from one. The number of distinct pairs alone is n(n−1)/2.",
    "Pairs",
    "@1*(@1-1)/2",
  ],
  dice: [
    "One fair die has mean 3.5 and variance 35/12. Independent dice add variances. Take the square root to return to units of pips.",
    "SD of the total",
    "sqrt(@1*35/12)",
  ],
  poisson: [
    "Multiply arrival rate by elapsed time to get λ. The Poisson probability at zero is exp(−λ)λ⁰/0! = exp(−λ).",
    "Chance of zero arrivals",
    "exp(-@1*@2)",
  ],
  waiting: [
    "Survival for t units is exp(−t/2). Divide survival to t+s by survival to t. The common factor cancels, leaving exp(−s/2).",
    "Conditional survival",
    "exp(-@2/2)",
  ],
  urn: [
    "Each draw has purple probability 8/20. Sampling without replacement multiplies the independent-draw variance by (20−n)/19.",
    "SD",
    "sqrt(@1*0.4*0.6*(20-@1)/19)",
  ],
  union: [
    "Adding P(A) and P(B) counts the overlap twice. Subtract P(A ∩ B) once to get P(A ∪ B). The remaining area is one minus the union.",
  ],
  "monte-carlo": [
    "Count independent uniform points below y = x² in the unit square. Their expected fraction is ∫₀¹x²dx = 1/3. Bernoulli sampling gives variance (1/3)(2/3)/n.",
    "Model SE",
    "sqrt(2/(9*@1))",
  ],
  "family-uniform": [
    "A rectangle from 0 to b needs height 1/b for unit area. Its midpoint divides the probability in half.",
    "Mean and median",
    "@1/2",
  ],
  "family-geometric": [
    "A wait longer than three requires three consecutive failures. Independent trials give (1−p)³. Summing the survival probabilities yields mean wait 1/p.",
    "Mean trials",
    "100/@1",
  ],
  "family-negbin": [
    "Each success requires an average (1−p)/p failures. Waiting for three independent successes adds those expectations.",
    "Mean failures",
    "3*(1-@1/100)/(@1/100)",
  ],
  "family-gamma": [
    "Three independent exponential waits of mean θ each have variance θ². Adding them gives a gamma total with mean 3θ and variance 3θ².",
    "Variance",
    "3*@1^2",
  ],
  "family-weibull": [
    "Survival to t is exp[−(t/2)ᵏ]. Solving S(t)=½ gives median 2(log 2)^(1/k). The hazard is (k/2)(t/2)^(k−1).",
    "Median",
    "2*ln(2)^(1/@1)",
  ],
  "family-lognormal": [
    "When log X is normal with mean zero and SD σ, the median is exp(0)=1. The normal moment-generating function gives E[X]=exp(σ²/2).",
    "Mean",
    "exp(@1^2/2)",
  ],
  "family-pareto": [
    "For x ≥ 1, P(X>x)=x^(−α). Integrating this tail gives a finite mean only for α>1. Integrating 2x times the tail requires α>2 for a finite second moment.",
    "Probability above four",
    "4^(-@1)",
  ],
  "family-cauchy": [
    "With location c and scale one, F(x)=½+atan(x−c)/π. Symmetry locates the median at c. The tail integral for the mean diverges.",
    "Probability above two",
    "0.5-atan(2-@1)/_pi",
  ],
  "family-f": [
    "F = (U/6)/(V/ν), where U and V are independent chi-squares with 6 and ν degrees of freedom. A small denominator produces the long right tail.",
    "Mean",
    "@1/(@1-2)",
  ],
  "family-t": [
    "Write T = Z/√(V/ν), with Z standard normal and V an independent chi-square. The random denominator fattens both tails. When ν>2, Var(T)=ν/(ν−2).",
    "Probability above two",
    "ttail(@1,2)",
  ],
  "family-chisq": [
    "Each squared standard normal has mean 1 and variance 2. Adding k independent squares gives mean k and variance 2k.",
    "Variance",
    "2*@1",
  ],
  lln: [
    "A heads fraction averages n independent zero-one draws. Its variance is p(1−p)/n and its standard deviation falls with √n.",
    "Model SD in percentage points",
    "100*sqrt((@2/100)*(1-@2/100)/@1)",
  ],
  clt: [
    "Independent exponential drops each have mean and SD one. Their average keeps mean one, has SD 1/√n, and has skewness 2/√n.",
    "Model skewness",
    "2/sqrt(@1)",
  ],
  bootstrap: [
    "Resample n times with replacement from the original n observations. Conditional on the sample, variance of one resampled value is (n−1)s²/n. Divide again by n for the variance of its resampled mean.",
  ],
  response: [
    "Supporters and opponents start equally numerous. Respondents come from the two groups in proportion to their response rates a and b. The support fraction among respondents is a/(a+b).",
    "Respondent support (%)",
    "100*@1/(@1+@2)",
  ],
  shrinkage: [
    "Multiply the sample mean by w. With true mean 1 and SD 2, bias is w−1 and variance is 4w²/n. Squared bias plus variance is the mean squared error.",
    "MSE",
    "(@1/100-1)^2+4*(@1/100)^2/@2",
  ],
  clusters: [
    "Summing m unit-variance measurements adds m variance terms and m(m−1) covariance terms. Relative to independent sampling the variance multiplier is 1+(m−1)ρ.",
    "Design effect",
    "1+(@2-1)*@1",
  ],
  allocation: [
    "Each equally weighted stratum contributes its squared weight times its mean variance. Here SE² = (9/n₁+1/n₂)/4 with n₁+n₂=60.",
    "Model SE",
    "sqrt((9/@1+1/(60-@1))/4)",
  ],
  missingness: [
    "Combine the observed and missing groups with their population shares. If m is missing and q is the assumed yes rate there, overall support is 0.6(1−m)+qm.",
    "Overall support (%)",
    "60*(1-@2/100)+@1*@2/100",
  ],
  coverage: [
    "A sample mean has standard error 2/√n. For central coverage c, find the normal quantile at (1+c)/2 and extend that many standard errors on both sides of each mean.",
    "Interval half-width",
    "invnormal((1+@1/100)/2)*2/sqrt(@2)",
  ],
  pvalue: [
    "Under the standard normal null, count the upper tail beyond |z| and double it to include equally extreme negative results.",
    "Two-sided p",
    "2*normal(-abs(@1))",
  ],
  power: [
    "Under the alternative, the test statistic shifts by δ√n. Rejection occurs above the null 95th percentile, so power is Φ(δ√n−z₀.₉₅).",
    "Power",
    "normal(@1*sqrt(@2)-invnormal(0.95))",
  ],
  multiplicity: [
    "With independent null tests, the probability of no false alarms is (1−α)ᵐ. Its complement gives the familywise error probability.",
    "Any false alarm",
    "1-(1-0.05/@2)^@1",
  ],
  permutation: [
    "Four of eight labels can be assigned in 8!/(4!4!)=70 ways. Compute the treated-minus-control mean in each assignment under the sharp null. The fraction with |difference| at least the observed value is the exact p-value.",
  ],
  posterior: [
    "Start with a Beta(k,k) prior. Adding h heads and 20−h tails gives Beta(k+h,k+20−h). Divide the first updated shape by the sum for the posterior mean.",
    "Posterior mean",
    "(@2+@1)/(2*@2+20)",
  ],
  likelihood: [
    "Across b batches the likelihood is proportional to p^(7b)(1−p)^(3b). Divide it by the likelihood at p=0.7 to put the peak at one.",
    "Relative likelihood",
    "((@1/100)/0.7)^(7*@2)*((1-@1/100)/0.3)^(3*@2)",
  ],
  "ci-proportion": [
    "For n>0, invert |p̂−p| ≤ z√[p(1−p)/n]. Solving the quadratic gives Wilson center (p̂+z²/(2n))/(1+z²/n) and half-width z√[p̂(1−p̂)/n+z²/(4n²)]/(1+z²/n). With zero observations there is no interval.",
  ],
  welch: [
    "Independent mean variances add: SE² = 1/20 + s₂²/n₂. Welch uses df = (v₁+v₂)²/[v₁²/19+v₂²/(n₂−1)], where vᵢ = sᵢ²/nᵢ.",
    "Welch SE",
    "sqrt(1/20+@1^2/@2)",
  ],
  peeking: [
    "After each flip, split the probability of each surviving path equally between heads and tails. Remove paths whose one-sided exact binomial p-value reaches 0.05. Summing removed mass gives the probability of ever crossing.",
  ],
  pooling: [
    "Town means have sampling variance 4/n and latent town effects have variance τ². Normal updating gives weight τ²/(τ²+4/n) to the town mean and the remaining weight to the grand mean.",
    "Town weight",
    "@2^2/(@2^2+4/@1)",
  ],
  predictive: [
    "For p drawn from Beta(a,a), apply Var(K)=E[Var(K|p)]+Var(E[K|p]). Relative to a binomial at p=½, predictive variance grows by (2a+n)/(2a+1).",
    "Predictive variance",
    "@2*0.25*(2*@1+@2)/(2*@1+1)",
  ],
  correlation: [
    "Center x and y. Pearson r is Σ(x−x̄)(y−ȳ) divided by the square root of Σ(x−x̄)²Σ(y−ȳ)². In simple regression with an intercept, R² = r².",
    "R-squared",
    "@1^2",
  ],
  "least-squares": [
    "At slope b the line through (x̄,ȳ) leaves residual eᵢ=yᵢ−ȳ−b(xᵢ−x̄). Minimize Σeᵢ². The first-order condition gives b̂=Σ(x−x̄)(y−ȳ)/Σ(x−x̄)².",
  ],
  leverage: [
    "With an intercept, hᵢ=1/n+(xᵢ−x̄)²/Σ(xⱼ−x̄)². A point far from x̄ has leverage. Moving its y value changes the slope in proportion to its horizontal distance from the center.",
  ],
  noise: [
    "The error SD is 0.5+kx. Square it to get conditional variance. The ratio between x=1 and x=0 is (0.5+k)²/0.5².",
    "Variance ratio",
    "(0.5+@1)^2/0.25",
  ],
  prediction: [
    "At x, leverage is h=1/n+(x−x̄)²/Σ(xᵢ−x̄)². With known unit error variance the mean half-width is 1.96√h. A new observation adds its own error, giving 1.96√(1+h).",
  ],
  auc: [
    "AUC is P(a randomly chosen positive outranks a negative). Their independent normal scores differ by a normal with mean d and variance 2, giving Φ(d/√2).",
    "AUC",
    "normal(@2/sqrt(2))",
  ],
  ranks: [
    "Pearson compares centered numeric values. Spearman computes Pearson correlation after replacing values by ranks. A strictly increasing transformation preserves all ranks even when it bends the scatterplot.",
  ],
  vif: [
    "Removing the part of x explained by another predictor leaves variance proportional to 1−r². The slope variance therefore increases by its reciprocal.",
    "VIF",
    "1/(1-@1^2)",
  ],
  agreement: [
    "For each pair, plot its difference against its average. With normal differences the population limits of agreement are the mean difference ±1.96 times the difference SD.",
    "Upper population limit",
    "@1+1.96*@2",
  ],
  simpson: [
    "Within each treatment, weight the easy and hard success rates by the corresponding case shares. A's overall probability is 0.9a+0.45(1−a) and B's is 0.8b+0.35(1−b).",
    "A minus B, percentage points",
    "10+0.45*(@1-@2)",
  ],
  confounding: [
    "Here x=kz+u and y=bx+1.5z+e, with independent unit-variance shocks. Omitting z adds 1.5 Cov(x,z)/Var(x)=1.5k/(1+k²) to the population slope.",
    "Population raw slope",
    "@2+1.5*@1/(1+@1^2)",
  ],
  randomize: [
    "A constant treatment effect cancels from the randomization variance. With 40 fixed units and n treated, SE is S₀√[1/n+1/(40−n)], using the finite-population baseline SD.",
  ],
  paired: [
    "Subtract the first score from the second within each pair. Their unit variances add and twice their covariance is subtracted. Divide by 24 independent pairs.",
    "Paired SE",
    "sqrt(2*(1-@1)/24)",
  ],
  anova: [
    "Split the sum of squares into variation between group means and variation around them. With three groups of twelve, F = (SSbetween/2)/(SSwithin/33).",
  ],
  did: [
    "Subtract the comparison group's change from the treated group's change. Common trends cancel. The estimate retains the treatment effect plus the treated group's extra untreated trend.",
    "Difference in differences",
    "@2+@1",
  ],
  persistence: [
    "With xₜ=ρxₜ₋₁+√(1−ρ²)εₜ and independent standard normal shocks, stationary variance solves V=ρ²V+1−ρ². Lag-k correlation is ρᵏ.",
    "Lag-two correlation",
    "@1^2",
  ],
  smoothing: [
    "A trailing average puts weight 1/k on each of k independent unit-variance errors. Its variance is k(1/k)²=1/k.",
    "Smoothed noise SD",
    "1/sqrt(@1)",
  ],
  survival: [
    "At each event time multiply current survival by (1−d/r), where d events occur among r still at risk. A censoring time removes a subject from later risk sets and leaves survival unchanged at that instant.",
  ],
  attenuation: [
    "Independent measurement error adds its variance to Var(x) and leaves Cov(x,y) unchanged. True predictor variance is one, so the measured slope equals 2/(1+σᵤ²).",
    "Population observed slope",
    "2/(1+@1^2)",
  ],
  "regression-mean": [
    "For standardized bivariate normal scores correlated at r, E[Y|X=x]=rx. Averaging over scores above the gate gives E[Y|X>c]=r E[X|X>c].",
  ],
  collider: [
    "The gate keeps pairs satisfying x+y≥c (boundary ties have probability zero). Within that subset, a smaller x requires a larger y to pass. Recompute centered covariance and variances using only retained pairs.",
  ],
  entropy: [
    "Weight each surprise, −log₂p, by its probability and sum. For a coin, H=−p log₂p−(1−p)log₂(1−p), with a zero-probability term contributing zero.",
  ],
  markov: [
    "Write the next B share as q′=(1−q)a+q(1−b). At equilibrium q′=q, so q=a/(a+b). Deviations shrink each step by 1−a−b.",
    "Equilibrium share in B",
    "@1/(@1+@2)",
  ],
  pca: [
    "Project the covariance ellipse onto a direction at angle θ. Its axes sit at 30° and 120° with variances 4 and 1. Projection variance is 4cos²(θ−30°)+sin²(θ−30°).",
    "Projected variance",
    "1+3*cos((@1-30)*_pi/180)^2",
  ],
  ridge: [
    "Differentiate the objective 2+6(b−2)²+λb². Setting 12(b−2)+2λb=0 gives the fitted slope.",
    "Penalized slope",
    "12/(6+@1)",
  ],
  odds: [
    "Convert baseline risk p to odds p/(1−p), multiply by R, then convert back. Exposed risk is Rp/(1−p+Rp).",
    "Exposed risk",
    "@2*@1/(100-@1+@2*@1)",
  ],
  contingency: [
    "Row total × column total / grand total gives 25 expected in each cell. Sum (observed−25)²/25 across all four cells.",
    "Pearson chi-square",
    "4*(@1-25)^2/25",
  ],
  poststratify: [
    "Within-group support is 0.75 in A and 0.25 in B. Reweight using population share q, giving 0.75q+0.25(1−q).",
    "Population-weighted support",
    "0.25+0.5*@2/100",
  ],
  trim: [
    "Sort the n observations, discard k from each end, and divide the remaining sum by n−2k. Compare with the ordinary mean, where the extreme bead keeps its full weight.",
  ],
  validation: [
    "For polynomial degree d, fit coefficients on the training points by minimizing Σ(y−ŷ)². Evaluate the fitted polynomial on untouched points. Divide each sum of squared errors by the size of its own set.",
  ],
  calibration: [
    "For a group with event rate p and forecast q, expected squared probability error equals p(1−p)+(q−p)². Both equally weighted groups here have the same error.",
    "Expected Brier score",
    "0.75*0.25+(@1/100-0.75)^2",
  ],
};
export function notebook(room, values) {
  if (room.equation)
    return {
      explanation: room.equation,
      label: room.runLabel ?? "Current curve value",
      expression: room.stata(...values),
    };
  const [explanation, label, template] = lessons[room.id];
  const expression = template?.replace(
    /@([12])/g,
    (_, n) => "(" + values[Number(n) - 1] + ")",
  );
  return { explanation, label, expression };
}
