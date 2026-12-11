import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import {
  DID_RM_DEFAULTS,
  csvForDidRm,
  didRmDoFile,
  generateDidRmData,
  summarizeDidRmData,
} from "../../src/lib/causal-practice/did-relative-magnitude.mjs";

const prefix = "public/data/causal-practice/did-rm-sensitivity-v1";
const data = generateDidRmData();
const csv = csvForDidRm(data);
const doFile = didRmDoFile("did-rm-sensitivity-v1.csv");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const generator = await readFile("src/lib/causal-practice/did-relative-magnitude.mjs");
const builder = await readFile("scripts/causal-practice/build-did-rm-data.mjs");
const states = [...new Set(data.map((row) => row.state_id))];
const counties = [...new Set(data.map((row) => row.county_id))];
const means = summarizeDidRmData(data);
const manifest = {
  schemaVersion: 1,
  id: "did-rm-sensitivity-v1",
  title: "Relative-magnitude sensitivity in a known-truth event study",
  version: "1.0.0",
  dataClass: "Original synthetic teaching data; no observed people, states, counties, or policies",
  license: "CC0-1.0",
  created: "2026-12-11",
  source: "Generated deterministically by scripts/causal-practice/build-did-rm-data.mjs from src/lib/causal-practice/did-relative-magnitude.mjs.",
  researchQuestion: "How much larger could post-treatment departures from parallel trends be than the pre-treatment departure before a dynamic DiD conclusion changes?",
  estimand: "Average treatment effect on treated units in the single post-treatment period; homogeneous by construction.",
  model: {
    equation: "change_y = intercept + post + treated + treated_post + error",
    mapping: "The coefficient on treated is the pre-treatment event-study coefficient. The post-treatment coefficient is lincom treated + treated_post.",
    identification: "The omitted reference period is event time 0. The pre event-study coefficient measures the treated-control difference in untreated changes from the reference period to event time -1; the post coefficient equals the post ATT plus the treated-control difference in untreated changes from the reference period to event time +1.",
    sensitivity: "The Rambachan-Roth relative-magnitude restriction with one pre and one post period is |delta_post| <= Mbar * |delta_pre|. The plug-in identified set is beta_post +/- Mbar*|beta_pre|.",
    inference: "A conservative 95% outer confidence set is formed by projecting a Bonferroni rectangle from two 97.5% marginal cluster-t intervals for beta_pre and beta_post. This is not the HonestDiD package's C-LF/ARP or FLCI procedure; the cluster-t approximation is asymptotic.",
    clustering: "CR1 standard errors clustered by state; t reference degrees of freedom equal the number of states minus one.",
    sampleTruth: means,
  },
  dataGeneratingProcess: {
    ...DID_RM_DEFAULTS,
    treatmentAssignment: "The first 20 of 48 synthetic states are assigned to treatment; five synthetic counties are nested in each state.",
    rows: "Each county contributes two observed changes, each measured relative to the omitted event-time-0 outcome. The student file contains no counterfactual or treatment-effect columns.",
  },
  sample: {
    observations: data.length,
    counties: counties.length,
    states: states.length,
    treatedStates: DID_RM_DEFAULTS.treatedStates,
    comparisonStates: states.length - DID_RM_DEFAULTS.treatedStates,
    rowsPerCounty: 2,
    eventPeriods: ["pre (event time -1)", "post (event time +1)"],
    referencePeriod: "event time 0, omitted from the change file",
  },
  variables: [
    { name: "state_id", description: "Synthetic state cluster identifier." },
    { name: "county_id", description: "Synthetic panel-unit identifier; two event-period changes per county." },
    { name: "treated", description: "Indicator for membership in one of the 20 assigned treatment states." },
    { name: "post", description: "Indicator for the post event-time change; zero identifies the pre event-time change." },
    { name: "treated_post", description: "Product treated*post; the event-study interaction." },
    { name: "change_y", description: "Outcome change from the omitted event-time-0 reference period." },
  ],
  csv: "did-rm-sensitivity-v1.csv",
  doFile: "did-rm-sensitivity-v1.do",
  generator: "src/lib/causal-practice/did-relative-magnitude.mjs",
  extractionScript: "scripts/causal-practice/build-did-rm-data.mjs",
  sha256: {
    csv: hash(csv),
    doFile: hash(doFile),
    generator: hash(generator),
    extractionScript: hash(builder),
  },
  references: [
    { citation: "Rambachan, Ashesh, and Jonathan Roth. 2023. A More Credible Approach to Parallel Trends. Review of Economic Studies 90(5): 2555–2591.", doi: "10.1093/restud/rdad018", url: "https://doi.org/10.1093/restud/rdad018" },
    { citation: "HonestDiD R package, version 0.2.8; used as a methodological reference, not as this browser calculation's engine.", url: "https://cran.r-project.org/package=HonestDiD" },
  ],
  limitations: [
    "Synthetic data are not a replication or an estimate about any actual state or policy.",
    "The exercise uses one pre event period and one post event period, so it teaches the relative-magnitude restriction only; it does not implement smoothness restrictions.",
    "The confidence set is a transparent Bonferroni projection and can be wider than the paper's recommended procedures. It is explicitly not the official HonestDiD package result.",
    "The Mbar restriction is a substantive assumption selected by the analyst. A pre-treatment estimate does not validate that restriction.",
  ],
};

await Promise.all([
  writeFile(`${prefix}.csv`, csv),
  writeFile(`${prefix}.do`, doFile),
  writeFile(`${prefix}.json`, `${JSON.stringify(manifest, null, 2)}\n`),
]);
console.log(JSON.stringify({ observations: data.length, states: states.length, counties: counties.length, truth: means, hashes: manifest.sha256 }, null, 2));
