#!/usr/bin/env Rscript

# Independent base-R point-estimate check for the Econometrics Kit exercise.
args <- commandArgs(trailingOnly = TRUE)
data_path <- if (length(args)) args[[1]] else "public/data/causal-practice/acs-wage-selection-v1.csv"
d <- read.csv(data_path)
d$age_c <- (d$age - 40) / 10
d$age_c_sq <- d$age_c^2
d$education <- factor(d$education)
selected <- d[d$selected == 1, ]

ols_unweighted <- lm(ln_wage ~ age_c + age_c_sq + education + female, data = selected)
ols_weighted <- lm(ln_wage ~ age_c + age_c_sq + education + female, data = selected, weights = sample_weight)

heckman_two_step <- function(exclude_married) {
  selection_formula <- if (exclude_married) selected ~ age_c + age_c_sq + education + female + married else selected ~ age_c + age_c_sq + education + female
  first <- glm(selection_formula, family = binomial(link = "probit"), data = d)
  eta <- predict(first, type = "link")
  mills <- dnorm(eta) / pmax(pnorm(eta), 1e-12)
  selected$mills <- mills[d$selected == 1]
  second <- lm(ln_wage ~ age_c + age_c_sq + education + female + mills, data = selected)
  list(first = first, second = second)
}

two_step_no_exclusion <- heckman_two_step(FALSE)
two_step_married <- heckman_two_step(TRUE)
gap <- function(model) unname(coef(model)[["education5"]] - coef(model)[["education2"]])

# Weighted full-information likelihood, optimized independently of the browser runtime.
x <- model.matrix(~ age_c + age_c_sq + education + female, data = d)
z <- model.matrix(~ age_c + age_c_sq + education + female + married, data = d)
s <- d$selected
w <- d$sample_weight / mean(d$sample_weight)
y <- d$ln_wage
beta0 <- coef(ols_weighted)
gamma0 <- coef(two_step_married$first)
resid0 <- y[s == 1] - drop(x[s == 1, , drop = FALSE] %*% beta0)
sigma0 <- sqrt(weighted.mean(resid0^2, w[s == 1]))
n_beta <- ncol(x)
n_gamma <- ncol(z)
negative_loglik <- function(par) {
  beta <- par[seq_len(n_beta)]
  gamma <- par[n_beta + seq_len(n_gamma)]
  sigma <- exp(par[n_beta + n_gamma + 1])
  rho <- tanh(par[n_beta + n_gamma + 2])
  eta <- drop(z %*% gamma)
  outcome_index <- which(s == 1)
  standardized_residual <- (y[outcome_index] - drop(x[outcome_index, , drop = FALSE] %*% beta)) / sigma
  conditional_selection <- (eta[outcome_index] + rho * standardized_residual) / sqrt(1 - rho^2)
  contribution <- numeric(length(s))
  contribution[outcome_index] <- dnorm(standardized_residual, log = TRUE) - log(sigma) + pnorm(conditional_selection, log.p = TRUE)
  nonselected <- which(s == 0)
  contribution[nonselected] <- pnorm(-eta[nonselected], log.p = TRUE)
  -sum(w * contribution)
}
starts <- lapply(c(-0.95, -0.6, -0.2, 0.05, 0.3, 0.6, 0.95), function(rho0) {
  optim(c(beta0, gamma0, log(sigma0), atanh(rho0)), negative_loglik,
        method = "BFGS", control = list(maxit = 1000, reltol = 1e-11))
})
weighted_mle <- starts[[which.min(vapply(starts, `[[`, numeric(1), "value"))]]
weighted_mle_beta <- weighted_mle$par[seq_len(n_beta)]
names(weighted_mle_beta) <- colnames(x)
weighted_mle_gap <- unname(weighted_mle_beta[["education5"]] - weighted_mle_beta[["education2"]])
summary <- list(
  n = nrow(d), selected = nrow(selected),
  unweighted_ols_ba_minus_hs = gap(ols_unweighted),
  weighted_ols_ba_minus_hs = gap(ols_weighted),
  two_step_no_exclusion_ba_minus_hs = gap(two_step_no_exclusion$second),
  two_step_no_exclusion_lambda = unname(coef(two_step_no_exclusion$second)[["mills"]]),
  two_step_married_ba_minus_hs = gap(two_step_married$second),
  two_step_married_lambda = unname(coef(two_step_married$second)[["mills"]]),
  two_step_married_selection_married = unname(coef(two_step_married$first)[["married"]]),
  weighted_mle_ba_minus_hs = weighted_mle_gap,
  weighted_mle_rho = tanh(weighted_mle$par[n_beta + n_gamma + 2]),
  weighted_mle_objective = weighted_mle$value,
  weighted_mle_starts = paste(vapply(seq_along(starts), function(i) {
    fit <- starts[[i]]
    b <- fit$par[seq_len(n_beta)]
    sprintf("rho0=%+.2f:rho=%+.5f:sigma=%.4f:BAminusHS=%+.5f:objective=%.6f",
            c(-0.95, -0.6, -0.2, 0.05, 0.3, 0.6, 0.95)[i],
            tanh(fit$par[n_beta + n_gamma + 2]),
            exp(fit$par[n_beta + n_gamma + 1]),
            b[which(colnames(x) == "education5")] - b[which(colnames(x) == "education2")],
            fit$value)
  }, character(1)), collapse = " | "),
  weighted_mle_convergence = weighted_mle$convergence,
  selection_no_exclusion_converged = two_step_no_exclusion$first$converged,
  selection_married_converged = two_step_married$first$converged
)
for (name in names(summary)) {
  value <- summary[[name]]
  if (is.character(value)) cat(name, "=", value, "\n", sep = "")
  else if (is.logical(value)) cat(name, "=", as.integer(value), "\n", sep = "")
  else cat(name, "=", sprintf("%.10f", value), "\n", sep = "")
}
