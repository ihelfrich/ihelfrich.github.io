import {
  DID_RM_DEFAULTS,
  analyzeDidRm,
  csvForDidRm,
  didRmDoFile,
  generateDidRmData,
  summarizeDidRmData,
} from "../../lib/causal-practice/did-relative-magnitude.mjs";
import { studentTwoSidedP } from "../../lib/causal-practice/bdm-inference.mjs";

const root = document.querySelector("[data-did-rm]");
if (root) {
  const query = (selector) => root.querySelector(selector);
  const format = (value, digits = 3) => Number(value).toFixed(digits);
  const intervalText = (interval) => `[${format(interval.lower)}, ${format(interval.upper)}]`;
  const parameters = { ...DID_RM_DEFAULTS };
  let mbar = 1.5;
  let seed = DID_RM_DEFAULTS.seed;
  let rows = [];

  function eventStudyPlot(result) {
    const width = 720, height = 300, left = 78, right = 25, top = 38, bottom = 62;
    const intervals = [
      { label: "Pre period", estimate: result.betaPre, se: result.sePre },
      { label: "Post period", estimate: result.betaPost, se: result.sePost },
    ].map((item) => ({ ...item, lower: item.estimate - result.conventionalCritical * item.se, upper: item.estimate + result.conventionalCritical * item.se }));
    const min = Math.min(0, ...intervals.map((x) => x.lower)) - 0.15;
    const max = Math.max(0, ...intervals.map((x) => x.upper)) + 0.15;
    const x = (v) => left + ((v - min) / (max - min)) * (width - left - right);
    const y = [120, 205];
    const ticks = Array.from({ length: 5 }, (_, i) => min + (max - min) * i / 4);
    const grid = ticks.map((value) => `<g><line x1="${x(value)}" y1="${top}" x2="${x(value)}" y2="${height - bottom}" stroke="var(--line)"/><text x="${x(value)}" y="${height - bottom + 24}" text-anchor="middle">${value.toFixed(2)}</text></g>`).join("");
    const marks = intervals.map((item, i) => `<g><line x1="${x(item.lower)}" y1="${y[i]}" x2="${x(item.upper)}" y2="${y[i]}" stroke="${i ? "var(--orange)" : "var(--blue)"}" stroke-width="4"/><line x1="${x(item.lower)}" y1="${y[i] - 8}" x2="${x(item.lower)}" y2="${y[i] + 8}" stroke="${i ? "var(--orange)" : "var(--blue)"}"/><line x1="${x(item.upper)}" y1="${y[i] - 8}" x2="${x(item.upper)}" y2="${y[i] + 8}" stroke="${i ? "var(--orange)" : "var(--blue)"}"/><circle cx="${x(item.estimate)}" cy="${y[i]}" r="6" fill="${i ? "var(--orange)" : "var(--blue)"}"/><text x="${left - 10}" y="${y[i] + 4}" text-anchor="end">${item.label}</text></g>`).join("");
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Pre- and post-period event-study estimates with state-clustered 95 percent confidence intervals"><title>Dynamic DiD estimates around the omitted event-time-zero period</title>${grid}<line x1="${x(0)}" y1="${top}" x2="${x(0)}" y2="${height - bottom}" stroke="var(--ink)" stroke-dasharray="5 4"/><text x="${x(0) + 5}" y="${top + 14}">zero</text>${marks}<text x="${left}" y="${height - 16}" fill="var(--ink-muted)">Coefficient relative to the omitted event-time-0 period · clustered 95% intervals</text></svg>`;
  }

  function intervalPlot(result, truth) {
    const width = 760, height = 300, left = 190, right = 25;
    const values = [0, truth.sampleTreatmentEffect, result.conventional.lower, result.conventional.upper, result.plugIn.lower, result.plugIn.upper, result.projected.lower, result.projected.upper];
    const span = Math.max(...values) - Math.min(...values) || 1;
    const min = Math.min(...values) - span * 0.08, max = Math.max(...values) + span * 0.08;
    const x = (value) => left + ((value - min) / (max - min)) * (width - left - right);
    const rowsAt = [82, 145, 208];
    const rows = [
      { interval: result.conventional, label: "Usual 95% CI", color: "var(--blue)" },
      { interval: result.plugIn, label: "Plug-in identified set", color: "var(--orange)" },
      { interval: result.projected, label: "Bonferroni outer set", color: "var(--rust)" },
    ];
    const tickValues = Array.from({ length: 5 }, (_, i) => min + (max - min) * i / 4);
    const ticks = tickValues.map((value) => `<g><line x1="${x(value)}" y1="42" x2="${x(value)}" y2="248" stroke="var(--line)"/><text x="${x(value)}" y="274" text-anchor="middle">${value.toFixed(2)}</text></g>`).join("");
    const bars = rows.map((row, i) => `<g><text x="${left - 12}" y="${rowsAt[i] + 4}" text-anchor="end">${row.label}</text><line x1="${x(row.interval.lower)}" y1="${rowsAt[i]}" x2="${x(row.interval.upper)}" y2="${rowsAt[i]}" stroke="${row.color}" stroke-width="8" stroke-linecap="round"/><line x1="${x(row.interval.lower)}" y1="${rowsAt[i] - 10}" x2="${x(row.interval.lower)}" y2="${rowsAt[i] + 10}" stroke="${row.color}" stroke-width="2"/><line x1="${x(row.interval.upper)}" y1="${rowsAt[i] - 10}" x2="${x(row.interval.upper)}" y2="${rowsAt[i] + 10}" stroke="${row.color}" stroke-width="2"/></g>`).join("");
    return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Three post-treatment effect intervals under different trend assumptions"><title>Conventional, identified, and projected confidence sets</title>${ticks}<line x1="${x(0)}" y1="32" x2="${x(0)}" y2="248" stroke="var(--ink)" stroke-dasharray="5 4"/><text x="${x(0) + 4}" y="26">zero effect</text><line x1="${x(truth.sampleTreatmentEffect)}" y1="32" x2="${x(truth.sampleTreatmentEffect)}" y2="248" stroke="var(--teal)" stroke-width="2"/><text x="${x(truth.sampleTreatmentEffect) + 4}" y="40" fill="var(--teal)">known effect</text>${bars}<text x="${left}" y="296" fill="var(--ink-muted)">Effect in outcome-index points</text></svg>`;
  }

  function download(name, content, type) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([content], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function render() {
    rows = generateDidRmData({ ...parameters, seed });
    const truth = summarizeDidRmData(rows);
    const result = analyzeDidRm(rows, mbar, 0.05);
    const p = studentTwoSidedP(result.betaPost / result.sePost, result.df);
    query("[data-drm-event-study]").innerHTML = eventStudyPlot(result);
    query("[data-drm-intervals]").innerHTML = intervalPlot(result, truth);
    query("[data-drm-pre]").textContent = format(result.betaPre);
    query("[data-drm-pre-se]").textContent = format(result.sePre);
    query("[data-drm-post]").textContent = format(result.betaPost);
    query("[data-drm-post-se]").textContent = format(result.sePost);
    query("[data-drm-conventional]").textContent = intervalText(result.conventional);
    query("[data-drm-plugin]").textContent = intervalText(result.plugIn);
    query("[data-drm-projected]").textContent = intervalText(result.projected);
    query("[data-drm-tipping]").textContent = format(result.tippingPoint);
    query("[data-drm-truth]").textContent = format(truth.sampleTreatmentEffect);
    query("[data-drm-truth-m]").textContent = format(truth.sampleMbarTruth);
    const restrictionHolds = mbar + 1e-10 >= truth.sampleMbarTruth;
    const pointContainsTruth = truth.sampleTreatmentEffect >= result.plugIn.lower - 1e-10 && truth.sampleTreatmentEffect <= result.plugIn.upper + 1e-10;
    query("[data-drm-calibration]").textContent = restrictionHolds
      ? `At M̄ = ${format(mbar, 2)}, the generated untreated-trend path obeys the selected relative-magnitude restriction. The plug-in set ${pointContainsTruth ? "contains" : "does not contain"} the known treatment effect in this sample.`
      : `At M̄ = ${format(mbar, 2)}, the restriction is too tight for the generated path: its true relative magnitude is ${format(truth.sampleMbarTruth)}. A sensitivity restriction can be inspected, but the data cannot validate it in an applied study.`;
    const includesZero = result.projected.lower <= 0 && result.projected.upper >= 0;
    query("[data-drm-feedback]").textContent = `The pre coefficient is ${format(result.betaPre)} and the post coefficient is ${format(result.betaPost)}. The post coefficient combines the known treatment effect ${format(truth.sampleTreatmentEffect)} with an untreated trend gap of ${format(truth.samplePostTrendGap)}. ${includesZero ? "The conservative outer set includes zero at this M̄." : `The conservative outer set excludes zero; it first reaches zero at M̄ ≈ ${format(result.tippingPoint)}.`} This is a simulated truth check, not evidence that the same M̄ would be credible with real outcomes.`;
    const pValue = p < 0.001 ? "<0.001" : format(p, 3);
    query("[data-drm-p]").textContent = pValue;
  }

  root.querySelectorAll("[data-drm-control]").forEach((input) => input.addEventListener("input", () => {
    const key = input.dataset.drmControl;
    const value = Number(input.value);
    if (key === "mbar") mbar = value;
    else parameters[key] = value;
    const output = query(`[data-drm-value="${key}"]`);
    if (output) output.textContent = format(value, 2);
    render();
  }));
  query("[data-drm-resample]").addEventListener("click", () => { seed = (seed + 1) >>> 0; render(); });
  query("[data-drm-csv]").addEventListener("click", () => download("did-rm-sensitivity-current.csv", csvForDidRm(rows), "text/csv"));
  query("[data-drm-do]").addEventListener("click", () => download("did-rm-sensitivity-current.do", didRmDoFile("did-rm-sensitivity-current.csv"), "text/plain"));
  query("[data-drm-console]").addEventListener("click", () => {
    sessionStorage.setItem("causal-practice.console.transfer", JSON.stringify({
      id: "did-rm-sensitivity",
      csvName: "did-rm-sensitivity-current.csv",
      csv: csvForDidRm(rows),
      doName: "did-rm-sensitivity-current.do",
      doFile: didRmDoFile("did-rm-sensitivity-current.csv"),
    }));
    location.href = "/learn/econometrics-kit/Console/?practice=did-rm-sensitivity";
  });
  render();
}
