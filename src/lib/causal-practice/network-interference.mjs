const DESIGN = Object.freeze({
  clusters: 12,
  clusterSize: 8,
  treatedPerCluster: 4,
  peersPerUnit: 3,
  highPeerThreshold: 2,
  seed: 2301,
  assignmentSeed: 2302,
  intercept: 10,
  directEffect: 2,
  spilloverEffect: 1.5,
  interaction: 0.75,
  clusterShockSd: 0.8,
  unitShockSd: 1,
});

function randomSource(seed) {
  let value = Number(seed) >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function standardNormal(random) {
  const u = Math.max(random(), Number.EPSILON);
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function checkedSettings(options = {}) {
  const settings = { ...DESIGN, ...options };
  for (const key of ["clusters", "seed", "assignmentSeed"]) {
    if (!Number.isInteger(settings[key]) || settings[key] < 1) {
      throw new RangeError(`${key} must be a positive integer.`);
    }
  }
  if (settings.clusters > 100) throw new RangeError("Use at most 100 communities.");
  if (
    settings.clusterSize !== 8 ||
    settings.treatedPerCluster !== 4 ||
    settings.peersPerUnit !== 3 ||
    settings.highPeerThreshold !== 2
  ) {
    throw new RangeError("This version requires 8 units, 4 assignments, and the three-peer cube mapping in each community.");
  }
  for (const key of ["intercept", "directEffect", "spilloverEffect", "interaction", "clusterShockSd", "unitShockSd"]) {
    if (!Number.isFinite(settings[key])) throw new TypeError(`${key} must be finite.`);
  }
  if (settings.clusterShockSd < 0 || settings.unitShockSd < 0) {
    throw new RangeError("Shock standard deviations cannot be negative.");
  }
  return settings;
}

/** A cube graph: each of eight units has three prespecified peers. */
export function networkPeers(unitIndex) {
  if (!Number.isInteger(unitIndex) || unitIndex < 0 || unitIndex > 7) {
    throw new RangeError("A cube unit index must be between 0 and 7.");
  }
  return [1, 2, 4].map((bit) => unitIndex ^ bit).sort((a, b) => a - b);
}

export function enumerateWithinClusterAssignments() {
  const assignments = [];
  for (let a = 0; a < 8; a++) {
    for (let b = a + 1; b < 8; b++) {
      for (let c = b + 1; c < 8; c++) {
        for (let d = c + 1; d < 8; d++) {
          const treated = new Set([a, b, c, d]);
          assignments.push(Array.from({ length: 8 }, (_, unit) => Number(treated.has(unit))));
        }
      }
    }
  }
  return assignments;
}

/** Exact design probability for one unit's own treatment and binary peer exposure. */
export function exposureProbability(treated, highPeerExposure) {
  if (![0, 1].includes(treated) || ![0, 1].includes(highPeerExposure)) {
    throw new TypeError("Treatment and peer exposure must be binary.");
  }
  const highGivenTreated = treated === 1 ? 13 / 35 : 22 / 35;
  const probability = (treated === 1 ? 0.5 : 0.5) *
    (highPeerExposure ? highGivenTreated : 1 - highGivenTreated);
  return probability;
}

/** Potential outcomes are fixed before assignment and depend on own and mapped peer exposure. */
export function generatePotentialOutcomes(options = {}) {
  const settings = checkedSettings(options);
  const random = randomSource(settings.seed);
  const panel = [];
  for (let cluster = 1; cluster <= settings.clusters; cluster++) {
    const clusterShock = settings.clusterShockSd * standardNormal(random);
    for (let unitIndex = 0; unitIndex < 8; unitIndex++) {
      const unitShock = settings.unitShockSd * standardNormal(random);
      panel.push({
        cluster_id: cluster,
        unit_id: unitIndex + 1,
        peers: networkPeers(unitIndex).map((peer) => peer + 1),
        baseline: settings.intercept + clusterShock + unitShock,
        outcomes: {
          "0:0": settings.intercept + clusterShock + unitShock,
          "1:0": settings.intercept + clusterShock + unitShock + settings.directEffect,
          "0:1": settings.intercept + clusterShock + unitShock + settings.spilloverEffect,
          "1:1": settings.intercept + clusterShock + unitShock + settings.directEffect + settings.spilloverEffect + settings.interaction,
        },
      });
    }
  }
  return panel;
}

export function drawWithinClusterAssignment(seed = DESIGN.assignmentSeed, clusters = DESIGN.clusters) {
  if (!Number.isInteger(seed) || seed < 1) throw new RangeError("Assignment seed must be a positive integer.");
  if (!Number.isInteger(clusters) || clusters < 1 || clusters > 100) throw new RangeError("Communities must be an integer from 1 to 100.");
  const random = randomSource(seed);
  const assignments = new Map();
  for (let cluster = 1; cluster <= clusters; cluster++) {
    const order = Array.from({ length: 8 }, (_, unit) => unit);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const treated = new Set(order.slice(0, 4));
    assignments.set(cluster, Array.from({ length: 8 }, (_, unit) => Number(treated.has(unit))));
  }
  return assignments;
}

/** Generate the observed rows for one fixed potential-outcome panel and lottery draw. */
export function generateNetworkInterferenceData(options = {}) {
  const settings = checkedSettings(options);
  const panel = generatePotentialOutcomes(settings);
  const assignment = drawWithinClusterAssignment(settings.assignmentSeed, settings.clusters);
  return panel.map((unit) => {
    const clusterAssignment = assignment.get(unit.cluster_id);
    const treated = clusterAssignment[unit.unit_id - 1];
    const peerCount = unit.peers.reduce((total, peer) => total + clusterAssignment[peer - 1], 0);
    const highPeer = Number(peerCount >= settings.highPeerThreshold);
    const outcome = unit.outcomes[`${treated}:${highPeer}`];
    return {
      cluster_id: unit.cluster_id,
      unit_id: unit.unit_id,
      peer1: unit.peers[0],
      peer2: unit.peers[1],
      peer3: unit.peers[2],
      treated,
      treated_peers: peerCount,
      high_peer: highPeer,
      outcome: Number(outcome.toFixed(10)),
    };
  });
}

export function analyzeNetworkInterference(rows) {
  if (!Array.isArray(rows) || rows.length < 8 || rows.length % 8 !== 0) {
    throw new RangeError("Supply complete eight-unit communities.");
  }
  const clusters = new Set(rows.map((row) => Number(row.cluster_id)));
  const ids = new Set(rows.map((row) => `${row.cluster_id}:${row.unit_id}`));
  if (ids.size !== rows.length || rows.some((row) => !clusters.has(Number(row.cluster_id)))) {
    throw new TypeError("Rows must have unique community and unit identifiers.");
  }
  for (const cluster of clusters) {
    const units = rows.filter((row) => Number(row.cluster_id) === cluster);
    if (units.length !== 8 || units.reduce((sum, row) => Number(row.treated) + sum, 0) !== 4) {
      throw new TypeError(`Community ${cluster} must contain eight units and four assigned treatments.`);
    }
  }
  const means = {};
  const cells = {};
  for (const treated of [0, 1]) {
    for (const highPeer of [0, 1]) {
      const key = `${treated}:${highPeer}`;
      const probability = exposureProbability(treated, highPeer);
      const selected = rows.filter((row) => Number(row.treated) === treated && Number(row.high_peer) === highPeer);
      cells[key] = { count: selected.length, probability };
      means[key] = selected.reduce((sum, row) => sum + Number(row.outcome) / probability, 0) / rows.length;
    }
  }
  const average = (condition) => {
    const selected = rows.filter(condition);
    return selected.length ? selected.reduce((sum, row) => sum + Number(row.outcome), 0) / selected.length : NaN;
  };
  return {
    observations: rows.length,
    clusters: clusters.size,
    exposureMeans: means,
    exposureCells: cells,
    contrasts: {
      directLow: means["1:0"] - means["0:0"],
      directHigh: means["1:1"] - means["0:1"],
      spilloverAmongUntreated: means["0:1"] - means["0:0"],
      totalHighVsLow: means["1:1"] - means["0:0"],
    },
    naiveOwnTreatmentDifference: average((row) => Number(row.treated) === 1) - average((row) => Number(row.treated) === 0),
  };
}

export function networkInterferenceCsv(rows) {
  const columns = ["cluster_id", "unit_id", "peer1", "peer2", "peer3", "treated", "treated_peers", "high_peer", "outcome"];
  return `${columns.join(",")}\n${rows.map((row) => columns.map((column) => Number(row[column]).toFixed(column === "outcome" ? 10 : 0)).join(",")).join("\n")}\n`;
}

export function networkInterferenceDoFile(csvName = "network-interference-v1.csv") {
  return [
    `import delimited using "${csvName}", clear`,
    "label variable treated \"Own randomized treatment\"",
    "label variable high_peer \"At least two of three peers treated\"",
    "regress outcome i.treated##i.high_peer, vce(cluster cluster_id)",
    "margins treated#high_peer",
    "* The four fitted cell means are observed-exposure summaries, not the design-unbiased HT estimates.",
    "* The interactive estimates HT exposure means using the known lottery probabilities.",
    "* Twelve communities are few for cluster-robust asymptotics; no confidence claim is made here.",
  ].join("\n") + "\n";
}

export const DEFAULT_NETWORK_INTERFERENCE = DESIGN;
