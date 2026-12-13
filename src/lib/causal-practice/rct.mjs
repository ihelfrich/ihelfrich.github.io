export const DEFAULT_RCT = Object.freeze({ n: 300, tau: 4, selection: 0.9, seed: 20919 });

function makeDraws(seed) {
  let state = seed >>> 0;
  let spare = null;
  const uniform = () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  const normal = () => {
    if (spare !== null) { const value = spare; spare = null; return value; }
    const radius = Math.sqrt(-2 * Math.log(uniform()));
    const angle = 2 * Math.PI * uniform();
    spare = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  };
  return { uniform, normal };
}

export function generateRctData({ n = DEFAULT_RCT.n, tau = DEFAULT_RCT.tau, selection = DEFAULT_RCT.selection, seed = DEFAULT_RCT.seed } = {}) {
  if (!Number.isInteger(n) || n < 40) throw new RangeError('Use at least 40 observations.');
  const draws = makeDraws(seed);
  const rows = [];
  for (let i = 0; i < n; i += 1) {
    const assigned = draws.uniform() < 0.5 ? 1 : 0;
    const ability = draws.normal();
    const complianceNoise = draws.normal();
    const error = draws.normal();
    const complier = selection * ability + complianceNoise > 0 ? 1 : 0;
    const received = assigned * complier;
    const outcome = 10 + tau * received + 2 * ability + error;
    rows.push({ id: i + 1, assigned, received, complier, ability, outcome });
  }
  return rows;
}

export function csvForRct(rows) {
  const fixed = value => Number(value).toFixed(8);
  return ['id,assigned,received,ability,outcome', ...rows.map(row => `${row.id},${row.assigned},${row.received},${fixed(row.ability)},${fixed(row.outcome)}`)].join('\n') + '\n';
}

function regression(rows, y, x) {
  const n = rows.length;
  const mx = rows.reduce((sum, row) => sum + row[x], 0) / n;
  const my = rows.reduce((sum, row) => sum + row[y], 0) / n;
  let xx = 0, xy = 0;
  for (const row of rows) { const dx = row[x] - mx; xx += dx * dx; xy += dx * (row[y] - my); }
  const b = xy / xx;
  const a = my - b * mx;
  const rss = rows.reduce((sum, row) => sum + (row[y] - a - b * row[x]) ** 2, 0);
  const variance = rss / (n - 2);
  const se = Math.sqrt(variance / xx);
  return { estimate: b, se, lower: b - 1.96 * se, upper: b + 1.96 * se };
}

export function summarizeRct(rows, parameters) {
  const complierShare = rows.reduce((sum, row) => sum + row.complier, 0) / rows.length;
  const itt = regression(rows, 'outcome', 'assigned');
  const firstStage = regression(rows, 'received', 'assigned');
  const asTreated = regression(rows, 'outcome', 'received');
  return {
    n: rows.length,
    complierShare,
    finiteIttTruth: parameters.tau * complierShare,
    populationIttTruth: parameters.tau * 0.5,
    lateTruth: parameters.tau,
    itt,
    firstStage,
    asTreated,
    wald: itt.estimate / firstStage.estimate,
  };
}

export function stataDoFile(parameters) {
  return `* Random assignment with incomplete take-up\n* Synthetic assignment effect = treatment effect ${parameters.tau.toFixed(2)} times population take-up share 0.50.\n* Ability affects take-up, so assignment is randomized but treatment received is selected.\n* The CSV is loaded in the browser Console when this do-file is added.\n\nregress outcome assigned\nregress received assigned\nregress outcome received\n`;
}

function mean(rows, key) {
  return rows.reduce((sum, row) => sum + row[key], 0) / rows.length;
}
function groupMean(rows, key, value) {
  const group = rows.filter(row => row[key] === value);
  return group.length ? mean(group, 'outcome') : NaN;
}

export function plotRct(rows, summary) {
  const width = 660, height = 330, pad = { left: 56, right: 24, top: 26, bottom: 52 };
  const groups = [groupMean(rows, 'assigned', 0), groupMean(rows, 'assigned', 1), groupMean(rows, 'received', 0), groupMean(rows, 'received', 1)];
  const yMin = Math.floor(Math.min(...groups)) - 2, yMax = Math.ceil(Math.max(...groups)) + 2;
  const y = value => height - pad.bottom - (value - yMin) / (yMax - yMin) * (height - pad.top - pad.bottom);
  const x0 = pad.left + 70, x1 = width - pad.right - 70;
  const assignment = [groupMean(rows, 'assigned', 0), groupMean(rows, 'assigned', 1)];
  const receipt = [groupMean(rows, 'received', 0), groupMean(rows, 'received', 1)];
  const line = (values, color, dash, title) => `<g><title>${title}</title><line x1="${x0}" y1="${y(values[0])}" x2="${x1}" y2="${y(values[1])}" stroke="${color}" stroke-width="3" stroke-dasharray="${dash}"/><circle cx="${x0}" cy="${y(values[0])}" r="5" fill="${color}"/><circle cx="${x1}" cy="${y(values[1])}" r="5" fill="${color}"/></g>`;
  const zeroY = y(yMin);
  const range = yMax - yMin;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(part => yMin + range * part).map(value => `<g><line x1="${pad.left}" y1="${y(value)}" x2="${width-pad.right}" y2="${y(value)}" stroke="var(--kit-rule, #c9cdd1)"/><text x="${pad.left-8}" y="${y(value)+4}" text-anchor="end">${value.toFixed(0)}</text></g>`).join('');
  const legend = `<g font-size="12"><line x1="${pad.left+4}" y1="17" x2="${pad.left+34}" y2="17" stroke="var(--kit-ink, #202124)" stroke-width="3"/><text x="${pad.left+40}" y="21">Random assignment (ITT ${summary.itt.estimate.toFixed(2)})</text><line x1="${pad.left+300}" y1="17" x2="${pad.left+330}" y2="17" stroke="var(--kit-action, #b43e1c)" stroke-width="3" stroke-dasharray="6 4"/><text x="${pad.left+336}" y="21">Treatment received (as-treated ${summary.asTreated.estimate.toFixed(2)})</text></g>`;
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="rct-title rct-desc"><title id="rct-title">Mean outcome by randomized assignment and treatment received</title><desc id="rct-desc">Charcoal solid line compares randomized assignment groups; the difference is the intention-to-treat estimate ${summary.itt.estimate.toFixed(2)}. Vermilion dashed line compares treatment received groups; the difference is the selected as-treated estimate ${summary.asTreated.estimate.toFixed(2)}. These contrasts target different quantities.</desc>${legend}${ticks}<line x1="${pad.left}" y1="${zeroY}" x2="${width-pad.right}" y2="${zeroY}" stroke="var(--kit-ink, #202124)"/><text x="${x0}" y="${height-25}" text-anchor="middle">0</text><text x="${x1}" y="${height-25}" text-anchor="middle">1</text><text x="${(x0+x1)/2}" y="${height-5}" text-anchor="middle">Group indicator</text><text transform="translate(17 ${(height-pad.bottom+pad.top)/2}) rotate(-90)" text-anchor="middle">Mean outcome</text>${line(assignment,'var(--kit-ink, #202124)','','Random assignment')} ${line(receipt,'var(--kit-action, #b43e1c)','6 4','Treatment received')}</svg>`;
}
