import { studentTwoSidedP } from './bdm-inference.mjs';
import { makeRng } from '../distributions.mjs';

export const SMALL_CLUSTER_DEFAULTS = Object.freeze({
  clusters: 8,
  studentsPerCluster: 20,
  treatedClusters: 3,
  clusterShockSd: 1.5,
  studentShockSd: 4,
  seed: 4,
  outcomeMean: 50,
});

export const SMALL_CLUSTER_DEFAULT_ASSIGNMENT = Object.freeze([1, 4, 5]);

export function generateSmallClusterData(options = {}) {
  const p = { ...SMALL_CLUSTER_DEFAULTS, ...options };
  for (const key of ['clusters', 'studentsPerCluster', 'treatedClusters', 'seed']) {
    if (!Number.isInteger(p[key])) throw new TypeError(`${key} must be an integer.`);
  }
  if (p.clusters < 4 || p.studentsPerCluster < 2 || p.treatedClusters < 1 || p.treatedClusters >= p.clusters) {
    throw new RangeError('Use at least four clusters, at least two students per cluster, and leave one cluster in each assignment arm.');
  }
  if (!(p.clusterShockSd >= 0) || !(p.studentShockSd > 0) || !Number.isFinite(p.outcomeMean)) {
    throw new RangeError('Shock scales must be finite and nonnegative; student-level variation must be positive.');
  }
  const rng = makeRng(p.seed);
  const rows = [];
  for (let school = 1; school <= p.clusters; school++) {
    const sharedShock = p.clusterShockSd * rng.normal();
    for (let student = 1; student <= p.studentsPerCluster; student++) {
      rows.push({
        student_id: (school - 1) * p.studentsPerCluster + student,
        school_id: school,
        treated: school <= p.treatedClusters ? 1 : 0,
        outcome: p.outcomeMean + sharedShock + p.studentShockSd * rng.normal(),
      });
    }
  }
  return rows;
}

export function parseSmallClusterCsv(csv) {
  const lines = String(csv).trim().split(/\r?\n/);
  if (lines.shift() !== 'student_id,school_id,treated,outcome') throw new Error('Unexpected small-cluster CSV header.');
  const rows = lines.map((line) => {
    const values = line.split(',').map(Number);
    if (values.length !== 4 || values.some((value) => !Number.isFinite(value))) throw new Error('Invalid small-cluster CSV row.');
    const [student_id, school_id, treated, outcome] = values;
    if (!Number.isInteger(student_id) || !Number.isInteger(school_id) || ![0, 1].includes(treated)) throw new Error('Invalid student, school, or assignment value.');
    return { student_id, school_id, treated, outcome };
  });
  if (!rows.length) throw new Error('The small-cluster CSV is empty.');
  return rows;
}

export function csvForSmallCluster(rows, treatedSchools) {
  const selected = new Set(treatedSchools.map(Number));
  const columns = 'student_id,school_id,treated,outcome';
  return `${columns}\n${rows.map((row) => [row.student_id, row.school_id, selected.has(Number(row.school_id)) ? 1 : 0, Number(row.outcome).toFixed(9)].join(',')).join('\n')}\n`;
}

export function enumerateClusterAssignments(clusterIds, treatedCount) {
  const ids = [...clusterIds].map(Number).sort((a, b) => a - b);
  if (new Set(ids).size !== ids.length || ids.some((id) => !Number.isInteger(id))) throw new TypeError('Cluster IDs must be unique integers.');
  if (!Number.isInteger(treatedCount) || treatedCount < 1 || treatedCount >= ids.length) throw new RangeError('Treated cluster count must leave at least one cluster in each arm.');
  const result = [];
  const choose = (start, picked) => {
    if (picked.length === treatedCount) { result.push([...picked]); return; }
    const needed = treatedCount - picked.length;
    for (let i = start; i <= ids.length - needed; i++) {
      picked.push(ids[i]);
      choose(i + 1, picked);
      picked.pop();
    }
  };
  choose(0, []);
  return result;
}

export function drawClusterAssignment(clusterIds, treatedCount, seed = 1) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seed must be an integer from 0 to 4,294,967,295.');
  const ids = [...clusterIds].map(Number);
  if (new Set(ids).size !== ids.length) throw new TypeError('Cluster IDs must be unique.');
  if (!Number.isInteger(treatedCount) || treatedCount < 1 || treatedCount >= ids.length) throw new RangeError('Treated cluster count must leave at least one cluster in each arm.');
  const random = makeRng(seed).next;
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, treatedCount).sort((a, b) => a - b);
}

export function fitSmallClusterRegression(rows, treatedSchools) {
  const treatedSet = new Set(treatedSchools.map(Number));
  const clusters = [...new Set(rows.map((row) => Number(row.school_id)))].sort((a, b) => a - b);
  if (clusters.length < 3 || treatedSet.size < 1 || [...treatedSet].some((id) => !clusters.includes(id)) || treatedSet.size === clusters.length) {
    throw new RangeError('The treatment assignment must include observed clusters and leave both arms nonempty.');
  }
  const clusterRows = clusters.map((id) => rows.filter((row) => Number(row.school_id) === id));
  const m = clusterRows[0].length;
  if (m < 2 || clusterRows.some((group) => group.length !== m)) throw new Error('This teaching estimator requires the supplied balanced cluster sizes.');
  const ys = rows.map((row) => Number(row.outcome));
  if (ys.some((value) => !Number.isFinite(value))) throw new TypeError('Every outcome must be finite.');
  const n = rows.length;
  const G = clusters.length;
  const treatedN = treatedSet.size * m;
  const p = treatedN / n;
  const yT = rows.filter((row) => treatedSet.has(Number(row.school_id))).map((row) => Number(row.outcome));
  const yC = rows.filter((row) => !treatedSet.has(Number(row.school_id))).map((row) => Number(row.outcome));
  const meanT = yT.reduce((a, b) => a + b, 0) / yT.length;
  const meanC = yC.reduce((a, b) => a + b, 0) / yC.length;
  const estimate = meanT - meanC;
  const sxx = n * p * (1 - p);
  let rss = 0;
  let hcMeat = 0;
  const clusterScores = new Map(clusters.map((id) => [id, 0]));
  for (const row of rows) {
    const t = treatedSet.has(Number(row.school_id)) ? 1 : 0;
    const residual = Number(row.outcome) - (t ? meanT : meanC);
    rss += residual * residual;
    hcMeat += (t - p) ** 2 * residual ** 2;
    clusterScores.set(Number(row.school_id), clusterScores.get(Number(row.school_id)) + (t - p) * residual);
  }
  const df = n - 2;
  const dfCluster = G - 1;
  const iidVariance = (rss / df) / sxx;
  const hc1Variance = (n / df) * hcMeat / (sxx * sxx);
  const clusterMeat = [...clusterScores.values()].reduce((sum, score) => sum + score * score, 0);
  const clusterCorrection = (G / dfCluster) * ((n - 1) / df);
  const clusterVariance = clusterCorrection * clusterMeat / (sxx * sxx);
  const iidSe = Math.sqrt(iidVariance);
  const hc1Se = Math.sqrt(hc1Variance);
  const clusterSe = Math.sqrt(clusterVariance);
  return {
    estimate, iidSe, iidP: studentTwoSidedP(estimate / iidSe, df),
    hc1Se, hc1P: studentTwoSidedP(estimate / hc1Se, df),
    clusterSe, clusterP: studentTwoSidedP(estimate / clusterSe, dfCluster),
    observations: n, clusters: G, treatedClusters: treatedSet.size, controlClusters: G - treatedSet.size,
    df, dfCluster, residualSumsByCluster: [...clusterScores.values()],
  };
}

export function analyzeSmallClusterExperiment(rows, treatedSchools, alpha = 0.05) {
  if (!(alpha > 0 && alpha < 1)) throw new RangeError('The rejection threshold must lie between zero and one.');
  const clusters = [...new Set(rows.map((row) => Number(row.school_id)))].sort((a, b) => a - b);
  const assignments = enumerateClusterAssignments(clusters, treatedSchools.length);
  const fits = assignments.map((assignment) => ({ assignment, ...fitSmallClusterRegression(rows, assignment) }));
  const selected = fits.find((fit) => fit.assignment.join(',') === [...treatedSchools].map(Number).sort((a, b) => a - b).join(','));
  if (!selected) throw new Error('Selected assignment is outside the complete-randomization support.');
  for (const fit of fits) {
    fit.riP = fits.filter((candidate) => Math.abs(candidate.estimate) + 1e-12 >= Math.abs(fit.estimate)).length / fits.length;
  }
  const rate = (predicate) => fits.filter(predicate).length / fits.length;
  return {
    ...selected,
    assignments: fits,
    assignmentCount: fits.length,
    riP: selected.riP,
    rejectionRates: {
      iid: rate((fit) => fit.iidP <= alpha),
      hc1: rate((fit) => fit.hc1P <= alpha),
      clusterCR1: rate((fit) => fit.clusterP <= alpha),
      exactRI: rate((fit) => fit.riP <= alpha),
    },
    exactNull: 'sharp no-effect null for every student in every cluster',
    alpha,
  };
}

export function smallClusterDoFile(fileName = 'small-cluster-rct-assignment.csv') {
  return [
    '* Synthetic cluster-randomized trial: zero treatment effect by construction.',
    '* Treatment is assigned to schools; do not count student rows as assignment units.',
    `import delimited using "${fileName}", clear asdouble`,
    'count',
    'tabulate school_id',
    'regress outcome treated',
    'regress outcome treated, vce(robust)',
    'regress outcome treated, vce(cluster school_id)',
    '',
  ].join('\n');
}

export function summarizeSmallClusterData(rows) {
  const clusters = [...new Set(rows.map((row) => Number(row.school_id)))].sort((a, b) => a - b);
  const sizes = clusters.map((cluster) => rows.filter((row) => Number(row.school_id) === cluster).length);
  if (!rows.length || sizes.some((size) => size !== sizes[0])) throw new Error('Expected a nonempty balanced cluster sample.');
  const outcomeMean = rows.reduce((sum, row) => sum + Number(row.outcome), 0) / rows.length;
  return {
    observations: rows.length,
    clusters: clusters.length,
    studentsPerCluster: sizes[0],
    treatedClusters: new Set(rows.filter((row) => Number(row.treated) === 1).map((row) => Number(row.school_id))).size,
    outcomeMean,
    outcomeSd: Math.sqrt(rows.reduce((sum, row) => sum + (Number(row.outcome) - outcomeMean) ** 2, 0) / (rows.length - 1)),
    clusterMeans: clusters.map((school_id) => {
      const group = rows.filter((row) => Number(row.school_id) === school_id);
      return { school_id, n: group.length, outcomeMean: group.reduce((sum, row) => sum + Number(row.outcome), 0) / group.length };
    }),
  };
}
