// Topic tags and guided routes for the site map at /field/.
// Topics are assigned by keyword and corrected by hand in OVERRIDES. Every route page
// listed in ROUTES must exist, or scripts/build-field-data.mjs fails the build.

export const TOPIC_ORDER = Object.freeze(["trade", "measurement", "place", "teaching", "profile"]);

export const TOPIC_NAMES = Object.freeze({
  trade: "International trade",
  measurement: "Measurement",
  place: "Place-based policy",
  teaching: "Teaching",
  profile: "Profile and contact",
});

export const TOPIC_SHORT = Object.freeze({
  trade: "Trade",
  measurement: "Measurement",
  place: "Place",
  teaching: "Teaching",
  profile: "Profile",
});

const KEYWORDS = [
  ["trade", /trade|gravity|distance|effdist|effective|crude|import/],
  ["place", /nmtc|spatial|st-louis|gis|investment|place|property|lidar|terrain|atlas|hidden|ocean|policy-atlas|county/],
  ["measurement", /measure|penumbra|observ|occlusion|ukraine|missing|satellite|hidden-rivers|oceanograph|identif/],
  ["teaching", /teach|econometric|statistic|calculus|macro|practice|ols|market-mechanics|inference|pictures|counting|econometrics-kit|course|tutor|lab\//],
  ["profile", /job-market|\/cv|contact|book|about|people|\/now|third-space|work\/|colophon|writing|reading/],
];

// Hand-set topics, path to topic list. The first topic is the primary one. A page missing from this
// list takes its section's topics (SECTION_TOPICS, below) or, outside those sections, falls back to the
// keyword rules above, so new pages appear on the map with a provisional tag.
export const OVERRIDES = Object.freeze({
  "/": ["profile"],
  "/about/": ["profile"],
  "/book/": ["profile", "teaching"],
  "/calculus/": ["teaching"],
  "/colophon/": ["profile"],
  "/contact/": ["profile"],
  "/cv/": ["profile"],
  "/datasets/": ["measurement"],
  "/datasets/counterfactuals-data-lab/": ["teaching", "measurement"],
  "/datasets/effdist-v2026/": ["trade", "measurement"],
  "/datasets/lee08-close-election-v1/": ["teaching", "measurement"],
  "/datasets/card-proximity-v1/": ["teaching", "measurement"],
  "/datasets/small-cluster-rct-known-truth-v1/": ["teaching", "measurement"],
  "/datasets/acs-wage-selection-v1/": ["teaching", "measurement"],
  "/datasets/did-sensitivity-v1/": ["teaching", "measurement"],
  "/datasets/did-rm-sensitivity-v1/": ["teaching", "measurement"],
  "/datasets/nmtc-national-atlas/": ["place"],
  "/datasets/us-nmtc-panel/": ["place"],
  "/econometrics/": ["teaching"],
  "/econometrics/06-measurement/": ["teaching", "measurement"],
  "/econometrics/measurement/": ["teaching", "measurement"],
  "/econometrics/measurement/field-guide/": ["teaching", "measurement"],
  "/econometrics/measurement/story/": ["teaching", "measurement"],
  "/econometrics/measurement/technical/": ["teaching", "measurement"],
  "/econometrics/practice/card-proximity-iv/": ["teaching", "measurement"],
  "/econometrics/practice/small-cluster-rct/": ["teaching", "measurement"],
  "/econometrics/practice/did-sensitivity/": ["teaching", "measurement"],
  "/econometrics/practice/did-rm-sensitivity/": ["teaching", "measurement"],
  "/econometrics/practice/acs-wage-selection/": ["teaching", "measurement"],
  "/econometrics/practice/network-interference/": ["teaching", "measurement"],
  "/datasets/network-interference-v1/": ["teaching", "measurement"],
  "/economics-practice/": ["teaching"],
  "/economics-practice/curriculum/": ["teaching"],
  "/gis-portfolio/": ["place", "measurement"],
  "/gis/": ["place", "measurement"],
  "/handbook/": ["teaching"],
  "/handbook/02-measurement/": ["teaching", "measurement"],
  "/hidden-rivers/": ["measurement", "place"],
  "/hidden-rivers/folio/": ["measurement", "place"],
  "/hidden-rivers/prints/": ["measurement", "place"],
  "/hidden-rivers/research/": ["measurement", "place"],
  "/hidden-rivers/tank/": ["measurement", "place"],
  "/job-market/": ["profile"],
  "/lab/": ["teaching"],
  "/learn/econometrics-kit/": ["teaching"],
  "/library/": ["profile"],
  "/macroeconomics/": ["teaching"],
  "/now/": ["profile"],
  "/people/": ["profile"],
  "/people/elizaveta-gonchar/": ["profile", "trade"],
  "/people/ian-helfrich/": ["profile"],
  "/projects/": ["profile"],
  "/projects/american-policy-atlas/": ["teaching", "place"],
  "/projects/applied-statistics/": ["teaching"],
  "/projects/climfinrisk/": ["place", "measurement"],
  "/projects/counting-factually/": ["teaching"],
  "/projects/econometric-argument/": ["teaching"],
  "/projects/effdist-v2026/": ["trade", "measurement"],
  "/projects/gis-portfolio/": ["place", "measurement"],
  "/projects/hidden-rivers/": ["measurement", "place"],
  "/projects/macro-research-tools/": ["teaching", "measurement"],
  "/projects/oceanographic-systems/": ["measurement", "place"],
  "/projects/pictures-of-inference/": ["teaching"],
  "/projects/spatial-investment-lab/": ["place"],
  "/projects/st-louis-property-lab/": ["place"],
  "/projects/econometrics-kit/": ["teaching"],
  "/projects/teaching-notes/": ["teaching"],
  "/projects/us-nmtc-viewer/": ["place"],
  "/projects/yellowjacket/": ["measurement"],
  "/reading/": ["profile"],
  "/research/": ["trade", "place", "measurement"],
  "/research/gonchar-helfrich-2025-spotlight/": ["trade"],
  "/research/gonchar-helfrich-2026-effective-distance-panel/": ["trade", "measurement"],
  "/research/gonchar-helfrich-2026-ukraine/": ["measurement"],
  "/research/helfrich-2024-dissertation/": ["trade"],
  "/research/helfrich-2024-ssrn-4772016/": ["trade"],
  "/research/helfrich-2026-human-or-machine/": ["measurement"],
  "/research/helfrich-2026-nmtc-rural-gap/": ["place"],
  "/research/helfrich-2026-penumbra/": ["measurement", "trade"],
  "/research/helfrich-2026-russian-crude/": ["trade", "measurement"],
  "/research/helfrich-vardanyan-2026-ai-entry-level-labor/": ["measurement"],
  "/search/": ["profile"],
  "/spatial/": ["place"],
  "/spatial-economics/": ["place"],
  "/spatial-economics/national/": ["place"],
  "/st-louis/": ["place"],
  "/st-louis/license/": ["place"],
  "/teaching/": ["teaching"],
  "/teaching/market-mechanics/": ["teaching"],
  "/teaching/distributions/": ["teaching", "measurement"],
  "/teaching/spring-lab/": ["teaching"],
  "/teaching/flubber/": ["teaching", "measurement"],
  "/teaching/ols-assumptions/": ["teaching"],
  "/third-space/": ["profile"],
  "/time-series/": ["teaching"],
  "/view-from-somewhere/": ["teaching", "measurement"],
  "/work/": ["profile"],
  "/writing/": ["profile"],
  "/writing/hello-from-the-hub/": ["profile"],
  "/writing/welcome-to-plot-and-policy/": ["profile"],
});


// Short names for the map's labels and lists. A page missing here uses its full title.
export const LABELS = Object.freeze({
  "/": "Home",
  "/about/": "About",
  "/book/": "Book a time",
  "/calculus/": "Calculus in motion",
  "/colophon/": "Colophon",
  "/contact/": "Contact",
  "/cv/": "CV",
  "/datasets/": "Datasets",
  "/datasets/counterfactuals-data-lab/": "Counterfactuals data lab",
  "/datasets/effdist-v2026/": "EffDist V2026 data",
  "/datasets/lee08-close-election-v1/": "Lee close-election data",
  "/datasets/nmtc-national-atlas/": "NMTC national atlas data",
  "/datasets/us-nmtc-panel/": "NMTC project panel",
  "/econometrics/": "Econometric Argument",
  "/econometrics/01-argument/": "Ch. 1: Argument",
  "/econometrics/02-probability/": "Ch. 2: Probability",
  "/econometrics/03-projection/": "Ch. 3: Projection",
  "/econometrics/04-uncertainty/": "Ch. 4: Uncertainty",
  "/econometrics/05-design/": "Ch. 5: Design",
  "/econometrics/06-measurement/": "Ch. 6: Measurement",
  "/econometrics/07-instruments/": "Ch. 7: Instruments",
  "/econometrics/08-panels/": "Ch. 8: Panels",
  "/econometrics/09-local-designs/": "Ch. 9: Local designs",
  "/econometrics/10-learning/": "Ch. 10: Learning",
  "/econometrics/11-dependence/": "Ch. 11: Dependence",
  "/econometrics/12-decisions/": "Ch. 12: Decisions",
  "/econometrics/edition/": "Edition and methods",
  "/econometrics/lab/": "Econometrics experiments",
  "/econometrics/measurement/": "Measurement thread",
  "/econometrics/measurement/field-guide/": "Measurement field guide",
  "/econometrics/measurement/story/": "Measurement: the story",
  "/econometrics/measurement/technical/": "Measurement: technical companion",
  "/econometrics/readings/": "Econometrics reading room",
  "/econometrics/teach/": "Teach and apply",
  "/economics-practice/": "Economics practice",
  "/economics-practice/curriculum/": "Economics curriculum",
  "/econometrics/practice/card-proximity-iv/": "Card IV practice",
  "/econometrics/practice/small-cluster-rct/": "Few-cluster practice",
  "/econometrics/practice/did-sensitivity/": "DiD trend sensitivity practice",
  "/econometrics/practice/did-rm-sensitivity/": "DiD relative-magnitude sensitivity",
  "/econometrics/practice/acs-wage-selection/": "ACS wage-selection practice",
  "/econometrics/practice/network-interference/": "Network spillover practice",
  "/datasets/network-interference-v1/": "Network spillover sample",
  "/datasets/did-sensitivity-v1/": "DiD sensitivity sample",
  "/datasets/did-rm-sensitivity-v1/": "Relative-magnitude DiD sample",
  "/datasets/acs-wage-selection-v1/": "ACS wage-selection sample",
  "/gis-portfolio/": "LiDAR and 3D GIS",
  "/gis/": "Spatial and GIS record",
  "/handbook/": "Econometrics Across Disciplines",
  "/hidden-rivers/": "Hidden Rivers",
  "/job-market/": "Job market",
  "/lab/": "Lab",
  "/library/": "Public index",
  "/macroeconomics/": "Macroeconomics suite",
  "/now/": "Now",
  "/people/": "People",
  "/people/elizaveta-gonchar/": "Elizaveta Gonchar",
  "/people/ian-helfrich/": "Ian Helfrich",
  "/projects/": "Projects",
  "/projects/american-policy-atlas/": "American Policy Atlas",
  "/projects/applied-statistics/": "Applied Statistics",
  "/projects/climfinrisk/": "ClimFinRisk",
  "/projects/counting-factually/": "Counting, Factually",
  "/projects/econometric-argument/": "Econometric Argument, project record",
  "/projects/effdist-v2026/": "EffDist V2026, project record",
  "/projects/gis-portfolio/": "LiDAR and 3D GIS, project record",
  "/projects/hidden-rivers/": "Hidden Rivers, project record",
  "/projects/macro-research-tools/": "MacroResearchTools",
  "/projects/oceanographic-systems/": "Oceanographic systems",
  "/projects/pictures-of-inference/": "Pictures of Inference",
  "/projects/spatial-investment-lab/": "Spatial Investment Lab, project record",
  "/projects/st-louis-property-lab/": "St. Louis Property Lab",
  "/projects/econometrics-kit/": "Econometrics Kit",
  "/projects/teaching-notes/": "TeachingNotes",
  "/projects/us-nmtc-viewer/": "NMTC viewer",
  "/projects/yellowjacket/": "Yellowjacket",
  "/reading/": "Reading list",
  "/research/": "Research",
  "/research/gonchar-helfrich-2025-spotlight/": "Trade in the spotlight (2025)",
  "/research/gonchar-helfrich-2026-effective-distance-panel/": "Effective-distance panel",
  "/research/gonchar-helfrich-2026-ukraine/": "Ukraine occlusion model",
  "/research/helfrich-2024-dissertation/": "Dissertation (2024)",
  "/research/helfrich-2024-ssrn-4772016/": "Equilibrium and optimal transport",
  "/research/helfrich-2026-nmtc-rural-gap/": "NMTC rural gap (2026)",
  "/research/helfrich-2026-penumbra/": "Penumbra",
  "/research/helfrich-2026-russian-crude/": "Russian seaborne crude",
  "/research/helfrich-vardanyan-2026-ai-entry-level-labor/": "AI and entry-level labor",
  "/search/": "Search",
  "/spatial/": "Spatial and 3D GIS",
  "/spatial-economics/": "Spatial Investment Lab",
  "/spatial-economics/national/": "National Investment Atlas",
  "/st-louis/": "St. Louis lab",
  "/st-louis/license/": "Property Lab licensing",
  "/teaching/": "Teaching",
  "/teaching/distributions/": "Distribution Lab",
  "/teaching/spring-lab/": "Spring Lab",
  "/teaching/flubber/": "Probability Flubber",
  "/teaching/market-mechanics/": "Market Mechanics Lab",
  "/teaching/ols-assumptions/": "OLS assumptions lab",
  "/third-space/": "Third Space Labs",
  "/time-series/": "Time-Series Econometrics",
  "/view-from-somewhere/": "The View from Somewhere",
  // its chapters are labeled with their titles by scripts/build-field-data.mjs, from the export
  "/learn/econometrics-kit/": "Econometrics Kit practice",
  "/work/": "Work",
  "/writing/": "Writing",
  "/writing/hello-from-the-hub/": "Rebuilding the research site",
  "/writing/welcome-to-plot-and-policy/": "Plot and Policy",
});

export const labelFor = (path, title = "") => LABELS[path] ?? title;

// Sections tagged as a whole, route pattern to topic list. A page under one of these takes the section's
// topics unless OVERRIDES names it, as it names the measurement chapters of the course texts.
const SECTION_TOPICS = [
  // Course chapters are teaching pages whatever their titles say; "ARMA models" matches no keyword.
  // So are the pages of Econometrics Kit. Its routes have capitals (/learn/econometrics-kit/Labs/IV/), which the keys of
  // OVERRIDES may not, and none of its pages has measurement, trade or place as its subject.
  [/^\/(econometrics|time-series|handbook|learn\/econometrics-kit)\//, ["teaching"]],
  // The View from Somewhere is a textbook about measurement: price indexes, overlapping surveys, inference.
  [/^\/view-from-somewhere\//, ["teaching", "measurement"]],
];

const sectionTopics = (path) => SECTION_TOPICS.find(([section]) => section.test(path))?.[1];

export function topicsFor(path, title = "", description = "") {
  if (OVERRIDES[path]) return [...OVERRIDES[path]];
  const section = sectionTopics(path);
  if (section) return [...section];
  const haystack = `${path} ${title} ${description}`.toLowerCase();
  const found = KEYWORDS.filter(([, pattern]) => pattern.test(haystack)).map(([topic]) => topic);
  const ordered = TOPIC_ORDER.filter((topic) => found.includes(topic));
  return ordered.length ? ordered : ["profile"];
}

// True when a page's topics come from the keyword rules: OVERRIDES does not name it and no section covers it.
// scripts/build-field-data.mjs prints these pages so that they can be given topics by hand.
export const isProvisional = (path) => !OVERRIDES[path] && !sectionTopics(path);

export function typeFor(path) {
  if (/^\/research\/./.test(path)) return "paper";
  if (/^\/datasets\/./.test(path)) return "data";
  if (/^\/(projects\/.|spatial|hidden-rivers|st-louis|gis-portfolio|spatial-economics)/.test(path)) return "tool";
  if (/^\/(learn\/econometrics-kit|econometrics\/.|time-series\/.|handbook\/.|view-from-somewhere\/.|teaching\/.|macroeconomics|calculus|economics-practice)/.test(path)) return "course";
  return "page";
}

// Display names for the page types above, shared by the site map, the home map and the connected-pages strip.
export const KIND_NAMES = Object.freeze({ paper: "Paper", data: "Dataset", tool: "Tool", course: "Course", page: "Page" });

export const ROUTES = Object.freeze({
  "Hiring committee": {
    summary: "Job market page, dissertation, a current paper and its data, teaching record and open courses, CV.",
    steps: [
      ["/job-market/", "Candidate page: field, job market paper, availability."],
      ["/research/helfrich-2024-dissertation/", "Dissertation, Georgia Tech, 2024."],
      ["/research/helfrich-2026-nmtc-rural-gap/", "Current paper on the rural gap in New Markets Tax Credit financing."],
      ["/datasets/us-nmtc-panel/", "Project-level data used in that paper."],
      ["/spatial-economics/national/", "Interactive map of the same financing data."],
      ["/teaching/", "Teaching record: appointments, award, course evaluations and open courses."],
      ["/time-series/", "Time-Series Econometrics, a graduate course: fifteen lectures, lecture summaries, practice and projects."],
      ["/handbook/", "Econometrics Across Disciplines: foundation chapters with complete proofs and checked calculations."],
      ["/cv/", "CV and contact information."],
    ],
  },
  Student: {
    summary: "Econometrics courses, the handbook, a textbook with live figures, interactive labs, booking.",
    steps: [
      ["/teaching/", "Courses and teaching tools."],
      ["/teaching/spring-lab/", "Spring motion, damping, resonance, and the differential equations behind them."],
      ["/teaching/flubber/", "Probability pinball, the distribution tank, and statistical experiments with optional math."],
      ["/learn/econometrics-kit/", "analysis commands, data preparation and inference in the browser."],
      ["/econometrics/", "Open course in applied econometrics."],
      ["/econometrics/01-argument/", "Chapter 1."],
      ["/time-series/", "Graduate course in time-series econometrics, with lecture summaries, practice and code."],
      ["/handbook/", "Working handbook, marked at four reading levels from orientation to proof."],
      ["/view-from-somewhere/", "Textbook on local views of data and the loops that test them, with figures to operate."],
      ["/teaching/market-mechanics/", "Interactive supply and demand lab."],
      ["/teaching/distributions/", "Distributions, test power and model fitting."],
      ["/teaching/ols-assumptions/", "Companion to the classical OLS assumptions."],
      ["/book/", "Book a tutoring session."],
    ],
  },
  "Industry and policy": {
    summary: "Selected cases, place-based policy models, the GIS portfolio, Third Space Labs, booking.",
    steps: [
      ["/work/", "Selected cases in applied economics, measurement, spatial analysis, and policy."],
      ["/spatial-economics/national/", "National map of New Markets Tax Credit financing."],
      ["/spatial-economics/", "Scenario model for investment incentives in Asheville, North Carolina."],
      ["/gis-portfolio/", "LiDAR and 3D GIS portfolio."],
      ["/third-space/", "Third Space Labs, with Elizaveta Gonchar."],
      ["/book/", "Book a consulting introduction."],
      ["/contact/", "Contact."],
    ],
  },
  Collaborator: {
    summary: "Research program, data, tools, Third Space Labs, contact.",
    steps: [
      ["/research/", "Research questions, by current stage."],
      ["/research/helfrich-2026-penumbra/", "Draft on measurement gaps in cross-border trade data."],
      ["/datasets/", "Public datasets."],
      ["/hidden-rivers/", "Ocean transport and satellite imagery project."],
      ["/third-space/", "Third Space Labs, with Elizaveta Gonchar."],
      ["/contact/", "Contact."],
    ],
  },
});
