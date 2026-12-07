// Pick a readout with a single numerical interpretation for each prediction.
const readout = {
  bandwidth: 1,
  clusters: 2,
  allocation: 1,
  vif: 0,
  pooling: 0,
  validation: 1,
  predictive: 1,
  peeking: 0,
  calibration: 0,
  missingness: 1,
  agreement: 1,
  pvalue: 1,
  bayes: 2,
  quantile: 1,
  binning: 0,
  galton: 1,
  bootstrap: 1,
  paired: 0,
  "ci-proportion": 1,
  welch: 2,
  "degrees-freedom": 2,
  "monte-carlo": 2,
  poisson: 2,
  quartiles: 1,

  ecdf: 1,
  birthday: 0,
  conditional: 1,
  urn: 1,
  coverage: 2,
  likelihood: 0,
  power: 1,
  multiplicity: 1,
  permutation: 1,
  posterior: 0,
  correlation: 2,
  "least-squares": 0,
  leverage: 1,
  noise: 2,
  prediction: 0,
  simpson: null,
  randomize: 2,

  anova: 2,
  survival: 0,
  persistence: 1,
  "regression-mean": 0,
  collider: 0,
  poststratify: 0,
  trim: 0,
};
const pairMetric = (v) =>
  Number.parseFloat(v.split(" / ")[0]) - Number.parseFloat(v.split(" / ")[1]);
function extract(room, data) {
  if (room.id === "simpson") {
    const text = data.metrics[2][1],
      n = pairMetric(text);
    return { label: "A’s overall lead over B", text: n.toFixed(1) + " pp", n };
  }
  const index = readout[room.id] ?? 0,
    [label, raw] = data.metrics[index],
    text = String(raw),
    n = Number.parseFloat(text.replace("±", ""));
  return { label, text, n };
}
export function nextPrediction(room, values, seed, rngFactory, turn) {
  const before = extract(room, room.run(values, rngFactory(seed)));
  if (!Number.isFinite(before.n)) return null;
  for (let attempt = 0; attempt < room.knobs.length * 3; attempt++) {
    const i = (turn + attempt) % room.knobs.length,
      k = room.knobs[i],
      v = values[i];
    const offset =
      Math.max(1, Math.round((k.max - k.min) / k.step / (3 + (turn % 3)))) *
      k.step;
    const tryHigher = (turn + attempt) % 2 === 0;
    const high = +(v + offset).toFixed(6),
      low = +(v - offset).toFixed(6);
    const next =
      (tryHigher && high <= k.max) || low < k.min
        ? Math.min(k.max, high)
        : Math.max(k.min, low);
    if (next === v) continue;
    const changed = values.slice();
    changed[i] = next;
    const after = extract(room, room.run(changed, rngFactory(seed)));
    if (!Number.isFinite(after.n)) continue;
    return {
      before,
      after,
      changed,
      knob: k.label,
      from: v,
      to: next,
      direction: Math.sign(after.n - before.n),
    };
  }
  return null;
}
