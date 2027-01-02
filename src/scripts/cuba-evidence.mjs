import { mountEvidenceGraph } from "./cuba-evidence-graph.mjs";
import { renderQuantitative } from "./cuba-evidence-data.mjs";
import {
  documentExcerpt, documentHighlights, documentPassageMatches, documentTerms, prepareDocuments, resolveDocumentPassage,
  searchDocuments, searchSourceCatalog,
} from "../lib/cuba-evidence-documents.mjs";
import {
  claimRequirements, entityName, evidenceCsv, filteredLedger, formatCase,
  prepareLedger, relationshipGraph, shortestEvidencePath, sourceNames, stateNames,
} from "../lib/cuba-evidence.mjs";

const presets = {
  moa: { focus: "sherritt", caseId: "cuba", item: "gillon-nominee" },
  strike: { focus: "donald-trump", caseId: "cuba", item: "strike-motive" },
  market: { focus: "polymarket", caseId: "cuba", item: "cuba-strike-market-gain" },
  korea: { focus: "base-co", caseId: "south-korea", item: "korea-base-foil-influence" },
};
const pageSize = 18;
const passagesPerView = 16;
const matchesPerView = 12;
const documentStart = { passage: "", passageLines: "", passageCitation: "", documentEdition: "", matchPage: "", pdfPage: "" };
const crsEditions = new Set(["cuba-crs-dec02-pdf", "cuba-crs-dec30-pdf"]);
const coverageOptions = [
  ["all", "All coverage"], ["pdf", "Archived PDF"], ["full", "Document text"],
  ["sections", "Selected sections"], ["citation", "Publisher link only"],
];
const displayCount = new Intl.NumberFormat("en-US");

const dates = new Intl.DateTimeFormat("en-US", {
  year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
});
const dateLabel = (date) => dates.format(new Date(date + "T00:00:00Z"));

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function button(label, action, id) {
  const node = element("button", label);
  node.type = "button";
  node.dataset.ceAction = action;
  node.dataset.id = id;
  return node;
}

function sourceLink(source) {
  const link = element("a", source.title);
  link.href = source.url;
  link.rel = "noopener";
  link.target = "_blank";
  return link;
}

function highlightText(node, text, terms) {
  let position = 0;
  for (const [start, end] of documentHighlights(text, terms)) {
    node.append(document.createTextNode(text.slice(position, start)), element("mark", text.slice(start, end)));
    position = end;
  }
  node.append(document.createTextNode(text.slice(position)));
}

function originalDocumentLink(document, passage) {
  if (passage?.image_url) return sourceLink({ title: "Open " + passage.section, url: passage.image_url });
  const url = new URL(document.url);
  if (passage?.pdf_page) url.hash = `page=${passage.pdf_page}`;
  return sourceLink({ title: passage?.pdf_page ? `Original PDF page ${passage.pdf_page}` : "Open original document", url: url.href });
}

function archivePdfLink(entry, page) {
  const copy = entry.archived_pdf;
  if (!copy) return null;
  if (page) return sourceLink({ title: `Archived PDF page ${page}`, url: `${copy.url}#page=${page}` });
  const link = element("a", `Download archived PDF (${copy.pages} ${copy.pages === 1 ? "page" : "pages"})`);
  link.href = copy.url;
  link.download = "";
  return link;
}

function textAvailability(entry, through) {
  if (!entry || entry.edition_date > through) return "citation";
  return entry.coverage === "selected sections" ? "sections" : "full";
}

function matchesCoverage(entry, through, choice) {
  const text = textAvailability(entry, through);
  if (choice === "pdf") return text !== "citation" && Boolean(entry.archived_pdf);
  return choice === "all" || choice === text;
}

function recordDetails(record, container) {
  container.append(element("p", record.observation));
  if (record.qualification) container.append(element("p", record.qualification, "ce-note"));
  const cite = element("p", null, "ce-source");
  cite.append(sourceLink(record.citation),
    document.createTextNode(` (${record.citation.publisher}, ${dateLabel(record.citation.published)})`));
  if (record.locator) cite.append(document.createElement("br"), document.createTextNode(record.locator));
  container.append(cite, button("Browse this document", "document", record.id));
  if (record.source === "cuba-joint-ic-letter") {
    container.append(button("Search the signed intelligence letter", "catalog-read", record.source));
  }
}

function claimDetails(claim, scoped, ledger, container) {
  container.append(element("h3", claim.question));
  const list = element("ol");
  for (const req of claimRequirements(claim, scoped.available)) {
    const item = element("li");
    item.append(element("strong", req.question));
    const status = req.direct
      ? (req.counter ? "Direct and conflicting evidence" : "Direct evidence linked")
      : (req.counter ? "No direct record. Counterevidence linked." : "Direct record outstanding");
    item.append(element("p", status, "ce-note"));
    if (!req.direct || req.counter) item.append(element("p", req.missing_record));
    for (const link of req.links) {
      const row = ledger.evidenceById.get(link.evidence);
      const name = link.relation === "counter" ? "Counterevidence" :
        (link.relation === "context" ? "Context" : "Direct");
      item.append(button(`${name} · ${row.citation.title}`, "record", row.id));
    }
    list.append(item);
  }
  container.append(list);
}

function populateOptions(select, rows, value) {
  select.replaceChildren(...rows.map(([id, label]) => new Option(label, id, false, id === value)));
}

function initialize(root, raw) {
  const ledger = prepareLedger(raw);
  const claimById = new Map(ledger.claims.map((claim) => [claim.id, claim]));
  const edgeById = new Map(ledger.relationships.map((edge) => [edge.id, edge]));
  const form = root.querySelector("[data-ce-filters]");
  const controls = form.elements;
  const searchLabel = form.querySelector("[data-ce-search-label]");
  const graphCaption = root.querySelector("[data-ce-map-caption]");
  const mapSlot = root.querySelector("[data-ce-map-slot]");
  const map = mapSlot.querySelector(".ce-map");
  const expanded = root.querySelector("[data-ce-expanded]");
  const expand = map.querySelector("[data-ce-expand]");
  const currentFocus = root.querySelector("[data-ce-focus]");
  const currentContext = root.querySelector("[data-ce-focus-context]");
  const currentStatus = root.querySelector("[data-ce-focus-status]");
  const currentSummary = root.querySelector("[data-ce-focus-summary]");
  const cutoffButton = root.querySelector("[data-ce-cutoff]");
  const lede = root.querySelector(".ce-lede");
  const introduction = lede.textContent;
  const heading = root.querySelector("#ce-explorer");
  const cubaHeading = heading.textContent;
  const originalTitle = document.title;
  const caseHeadings = new Map([
    ["cuba", cubaHeading],
    ["greenland", "Who could profit from U.S. policy toward Greenland?"],
    ["all", "Who could profit from U.S. foreign policy?"],
  ]);
  const datedSource = root.querySelector("[data-ce-dates]");
  const eventDate = datedSource.querySelector("[data-ce-event-date]");
  const publicationDate = datedSource.querySelector("[data-ce-source-date]");
  const selectionSource = root.querySelector("[data-ce-focus-source]");
  const nearby = map.querySelector("[data-ce-nearby]");
  const nearbyTitle = nearby.querySelector("[data-ce-nearby-title]");
  const nearbyList = nearby.querySelector("[data-ce-nearby-list]");
  let nearbyKey = "";
  const statusButtons = [...map.querySelectorAll("[data-ce-status]")];
  const inspectorLink = root.querySelector("[data-ce-inspect]");
  const detail = root.querySelector("[data-ce-detail]");
  const detailTitle = root.querySelector("#ce-detail-title");
  const result = root.querySelector("[data-ce-results]");
  const registerTitle = root.querySelector("#ce-register-title");
  const documentFilter = root.querySelector("[data-ce-document]");
  const list = root.querySelector("[data-ce-list]");
  const entity = root.querySelector("[data-ce-entity]");
  const graphEmpty = root.querySelector("[data-ce-graph-empty]");
  const more = root.querySelector("[data-ce-more]");
  const feedback = root.querySelector("[data-ce-feedback]");
  const routeDetails = root.querySelector("[data-ce-trace]");
  const routeForm = root.querySelector("[data-ce-route]");
  const routeControls = routeForm.elements;
  const dataTab = root.querySelector('[data-ce-tab="data"]');
  const motion = root.querySelector("[data-ce-motion]");
  const csv = root.querySelector("[data-ce-csv]");
  const coverageLabel = root.querySelector("[data-ce-coverage]");
  const allCases = new Set(ledger.evidence.map(({ case_id }) => case_id));
  const caseOptions = [["all", "All cases"], ...[...allCases].sort((a, b) =>
    a === "cuba" ? -1 : (b === "cuba" ? 1 : formatCase(a).localeCompare(formatCase(b))))
    .map((id) => [id, formatCase(id)])];
  const state = { ...presets.moa, kind: "all", coverage: "all", through: ledger.as_of, query: "", tab: "records", visible: pageSize };
  let scoped;
  let paused;
  let graph;
  let highlightedStatus = "";
  let route = [];
  let inspectAfterClose = false;
  let documents = null;
  let documentsLoading = false;
  let documentsError = false;
  let documentHits = [];
  let archiveHits = [];
  let documentCases = new Map();
  let sourceHits = [];
  let sourceCounts = new Map();
  let indexedById = new Map();
  let eligibleDocuments = new Set();
  let terms = [];
  let jumpToPassage = false;
  let focusPassageMatches = false;
  const shortcuts = ["records", "documents"].map((tab) => ({
    tab, link: root.querySelector(`[data-ce-${tab}-link]`),
  }));
  const toolLinks = Array.from(root.querySelectorAll("[data-ce-tool]"), (link) => ({ link, url: new URL(link.href) }));
  let openingDataLink = Boolean(location.hash);
  controls.through.max = ledger.as_of;

  function readAddress() {
    const params = new URLSearchParams(location.search);
    const requestedItem = params.get("item");
    const requestedDocument = params.get("document");
    state.documentId = ledger.sourceById.has(requestedDocument) ? requestedDocument : "";
    const itemCase = claimById.get(requestedItem)?.case_id ?? ledger.evidenceById.get(requestedItem)?.case_id ??
      edgeById.get(requestedItem)?.record.case_id;
    const requestedCase = params.get("case") ?? (state.documentId ? "all" : itemCase ?? "cuba");
    state.caseId = allCases.has(requestedCase) || requestedCase === "all" ? requestedCase : "cuba";
    state.focus = params.get("entity") ?? (state.caseId === "cuba" ? "sherritt" : "");
    state.item = requestedItem ?? (state.caseId === "cuba" && !params.size ? presets.moa.item : "");
    state.kind = Object.hasOwn(sourceNames, params.get("kind")) ? params.get("kind") : "all";
    state.query = params.get("q")?.slice(0, 220) ?? "";
    const cutoff = params.get("through");
    state.through = /^\d{4}-\d{2}-\d{2}$/.test(cutoff) && cutoff <= ledger.as_of ? cutoff : ledger.as_of;
    state.tab = ["data", "questions", "documents", "sources"].includes(params.get("view")) ? params.get("view") : "records";
    if (state.tab === "sources") state.documentId = "";
    const coverage = params.get("coverage");
    state.coverage = coverageOptions.some(([value]) => value === coverage) ? coverage : "all";
    const citationField = (name, pattern) => {
      if (!state.documentId || !params.has(name)) return "";
      const value = params.get(name);
      return pattern.test(value) ? value : "invalid";
    };
    state.passage = citationField("passage", /^\d{1,5}$/);
    state.pdfPage = citationField("pdfpage", /^[1-9]\d{0,4}$/);
    state.passageLines = citationField("lines", /^\d{1,7}-\d{1,7}$/);
    state.passageCitation = citationField("citation", /^[a-f0-9]{64}$/);
    state.matchPage = state.documentId && /^\d{1,5}$/.test(params.get("matches") ?? "")
      ? params.get("matches") : "";
    state.documentEdition = citationField("edition", /^[a-f0-9]{64}$/);
    jumpToPassage = state.tab === "documents" && state.matchPage === "" &&
      Boolean(state.passage || state.passageLines || state.passageCitation || state.pdfPage);
    focusPassageMatches = state.tab === "documents" && state.matchPage !== "";
    state.destination = params.get("to") ?? "";
    state.directed = params.get("direction") === "forward";
    if (state.destination) routeDetails.open = true;
    state.visible = pageSize;
  }

  // One history entry per case change. Within a case, typing, orbiting and
  // navigating records still refine a single address.
  function startCase(id) {
    if (state.caseId === id) return;
    const url = new URL(location.href);
    url.hash = "";
    url.searchParams.set("case", id);
    history.pushState(null, "", url);
  }

  function writeAddress() {
    const url = new URL(location.href);
    const params = url.searchParams;
    const reading = state.tab === "documents" && state.documentId;
    const pinnedArchiveDate = params.has("through") && (state.tab === "documents" || state.documentId);
    for (const [key, value] of [
      ["case", state.caseId], ["entity", state.focus], ["item", state.item],
      ["kind", state.kind === "all" ? "" : state.kind], ["q", state.query], ["document", state.documentId],
      ["through", state.through === ledger.as_of && !pinnedArchiveDate && !(reading && state.documentEdition) ? "" : state.through],
      ["view", state.tab === "records" ? "" : state.tab],
      ["coverage", ["documents", "sources"].includes(state.tab) && state.coverage !== "all" ? state.coverage : ""],
      ["passage", reading ? state.passage : ""],
      ["pdfpage", reading ? state.pdfPage : ""],
      ["lines", reading ? state.passageLines : ""],
      ["citation", reading ? state.passageCitation : ""],
      ["edition", reading ? state.documentEdition : ""],
      ["matches", reading ? state.matchPage : ""],
      ["to", state.destination], ["direction", state.destination && state.directed ? "forward" : ""],
    ]) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    history.replaceState(null, "", url);
  }

  function syncForm() {
    populateOptions(controls.case, caseOptions, state.caseId);
    controls.kind.value = state.kind;
    controls.through.value = state.through;
    if (!controls.through.value) {
      controls.through.value = ledger.as_of;
      state.through = ledger.as_of;
    }
    controls.q.value = state.query;
    routeControls.directed.checked = state.directed;
  }

  // Small screens place the inspector after the results. Keep the return trip local.
  const back = root.querySelector("[data-ce-return]");
  let returnTo = inspectorLink;
  function focusDetail() {
    if (expanded.open) {
      inspectAfterClose = true;
      expanded.close();
      return;
    }
    const origin = document.activeElement;
    if (origin?.matches("[data-ce-route] button")) returnTo = origin;
    detailTitle.tabIndex = -1;
    detailTitle.focus({ preventScroll: true });
    const inspector = root.querySelector(".ce-inspector");
    inspector.scrollTop = 0;
    inspector.scrollIntoView({ block: "start" });
  }

  back.addEventListener("click", () => {
    const replacement = returnTo.dataset.id && list.querySelector(`[data-id="${CSS.escape(returnTo.dataset.id)}"]`);
    const target = returnTo.isConnected ? returnTo : replacement || controls.q;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  });

  function focusRegister() {
    registerTitle.tabIndex = -1;
    registerTitle.focus({ preventScroll: true });
    registerTitle.scrollIntoView({ block: "nearest" });
  }

  function showNearbyLinks(network) {
    const edges = network.edges.filter(({ from, to }) => from === state.focus || to === state.focus);
    nearby.hidden = !edges.length;
    const key = [state.focus, ...edges.map(({ id }) => id)].join("|");
    if (key !== nearbyKey) {
      nearbyKey = key;
      nearbyTitle.textContent = edges.length === 1 ? "1 link at this entity" : `${edges.length} links at this entity`;
      nearbyList.replaceChildren(...edges.map((edge) => {
        const row = element("li");
        const trigger = button("", "edge", edge.id);
        const other = edge.from === state.focus ? edge.toName : edge.fromName;
        trigger.append(
          element("span", other, "ce-nearby-entity"),
          element("span", `${edge.relation} · ${stateNames[edge.state]}`, "ce-nearby-relation"),
        );
        row.append(trigger);
        return row;
      }));
    }
    for (const trigger of nearbyList.querySelectorAll("button")) {
      trigger.setAttribute("aria-pressed", String(trigger.dataset.id === state.item));
    }
  }

  function showCurrentSelection() {
    const edge = edgeById.get(state.item);
    const record = ledger.evidenceById.get(state.item);
    const claim = claimById.get(state.item);
    let text = state.focus ? entityName(state.focus) : "No matching entities";
    let context = state.focus ? "Selected entity" : "";
    let status = "";
    if (edge && scoped.available.has(edge.evidence)) {
      text = `${edge.fromName} → ${edge.toName}`;
      context = edge.relation[0].toUpperCase() + edge.relation.slice(1);
      status = edge.state;
    } else if (record && scoped.available.has(record.id)) {
      text = record.citation.title;
      context = sourceNames[record.citation.kind];
    } else if (claim && (state.caseId === "all" || claim.case_id === state.caseId)) {
      text = claim.question;
      context = "Open question";
    } else if (state.item === "path" && state.destination) {
      text = `${entityName(state.focus)} to ${entityName(state.destination)}`;
      context = route.length ? `${route.length} links in the path` : "No path in this view";
    }
    currentFocus.textContent = text;
    currentContext.textContent = context;
    currentStatus.dataset.status = status;
    currentStatus.hidden = !status;
    currentStatus.textContent = stateNames[status] ?? "";
    for (const button of statusButtons) {
      button.toggleAttribute("data-ce-current", button.dataset.ceStatus === status);
    }
    currentSummary.hidden = !status || !edge.terms;
    currentSummary.textContent = currentSummary.hidden ? "" : edge.terms;
    const selectedRecord = status ? ledger.evidenceById.get(edge.evidence) : record;
    const citation = scoped.available.has(selectedRecord?.id) ? selectedRecord.citation : null;
    datedSource.hidden = !citation;
    eventDate.dateTime = citation ? selectedRecord.date : "";
    publicationDate.dateTime = citation?.published ?? "";
    eventDate.textContent = citation ? dateLabel(selectedRecord.date) : "";
    publicationDate.textContent = citation ? dateLabel(citation.published) : "";
    selectionSource.hidden = !citation?.url;
    if (!selectionSource.hidden) {
      selectionSource.href = citation.url;
      selectionSource.textContent = citation.title;
    }
    inspectorLink.disabled = !state.focus && !record && !claim;
    for (const shortcut of root.querySelectorAll("[data-ce-preset]")) {
      const preset = presets[shortcut.dataset.cePreset];
      shortcut.setAttribute("aria-pressed", String(state.caseId === preset.caseId && state.item === preset.item));
    }
  }

  function renderDetail() {
    feedback.textContent = "";
    detail.replaceChildren();
    if (state.item === "path" && state.destination) {
      detailTitle.textContent = "Path through the evidence";
      detail.append(element("p", `${entityName(state.focus)} to ${entityName(state.destination)}`));
      if (!route.length) {
        detail.append(element("p", "No path matches these filters and direction."));
        return;
      }
      const steps = element("ol");
      for (const { edge, reverse } of route) {
        const step = element("li");
        step.append(button(`${edge.fromName} → ${edge.toName}`, "edge", edge.id),
          element("p", `${edge.relation} · ${stateNames[edge.state]}`, "ce-note"));
        if (reverse) step.append(element("p", "This step runs against the recorded arrow.", "ce-note"));
        recordDetails(edge.record, step);
        steps.append(step);
      }
      detail.append(steps);
      return;
    }
    const edge = edgeById.get(state.item);
    const claim = claimById.get(state.item);
    const record = ledger.evidenceById.get(state.item);
    if (edge && scoped.available.has(edge.evidence)) {
      detailTitle.textContent = edge.relation.charAt(0).toUpperCase() + edge.relation.slice(1);
      detail.append(element("h3", `${edge.fromName} → ${edge.toName}`));
      detail.append(element("p", `${stateNames[edge.state]} · ${dateLabel(edge.record.date)}`, "ce-note"));
      detail.append(element("p", edge.terms));
      recordDetails(edge.record, detail);
      if (edge.id === "moa-dmp-134-public-call") {
        const comparison = element("a", "Model the federal and lender purchase rights");
        const params = new URLSearchParams({
          case: edge.record.case_id, entity: state.focus, item: edge.id, view: "data", through: state.through,
        });
        comparison.href = `?${params}#ce-moa-financing`;
        const navigation = element("p");
        navigation.append(comparison);
        detail.append(navigation);
      }
      const relevant = scoped.claims.filter((question) => question.links.some((link) => link.evidence === edge.evidence));
      for (const question of relevant) detail.append(button(question.question, "claim", question.id));
      return;
    }
    if (record && scoped.available.has(record.id)) {
      detailTitle.textContent = formatCase(record.case_id);
      detail.append(element("p", `${dateLabel(record.date)} · ${sourceNames[record.citation.kind]}`, "ce-note"));
      recordDetails(record, detail);
      if (record.origin && record.origin !== record.source) {
        const origin = ledger.sourceById.get(record.origin);
        if (origin) {
          const originLine = element("p", "Underlying source: ", "ce-note");
          originLine.append(sourceLink(origin));
          detail.append(originLine);
        }
      }
      return;
    }
    if (claim && (state.caseId === "all" || claim.case_id === state.caseId)) {
      detailTitle.textContent = "What would answer this?";
      for (const [recordId, panel, label] of [
        ["cuba-poly-both-sides-pre-impact", "ce-order-sides", "Compare the taker and resting orders"],
        ["cuba-poly-both-sides-comparison", "ce-order-sides", "See Yes buying before and after the statement"],
        ["cuba-poly-fresh-settlement-cash", "ce-fresh-settlement", "Compare verified sales and redemptions"],
        ["cuba-poly-fresh-settlement-clock", "ce-fresh-settlement", "Compare wallet balances at each checkpoint"],
        ["cuba-poly-fresh-settlement-press", "ce-fresh-settlement", "Compare the reported projection with observed payments"],
        ["cuba-poly-new-profile-cutoffs", "ce-fresh-cohort", "Compare profiles before impact and the statement"],
        ["cuba-poly-new-profile-coverage", "ce-fresh-cohort", "Inspect account coverage across comparison dates"],
        ["cuba-poly-retained-lot-bounds", "ce-fresh-cohort", "Try the floor on retained purchase lots"],
        ["cuba-poly-five-contract-profile-panel", "ce-profile-panel", "Compare activity across the five contracts"],
        ["copper-kalshi-daily-order-window", "ce-copper-venues", "Compare daily Kalshi trading before and after release"],
        ["copper-kalshi-daily-volume-rank", "ce-copper-venues", "Inspect matched overnight trading windows"],
        ["copper-poly-cable-dec2026", "ce-copper-venues", "Compare the insulated-conductor contract"],
        ["copper-susquehanna-order-report", "ce-copper-positioning", "Compare the July copper market and CFTC positions"],
        ["copper-cot-july8-open", "ce-copper-positioning", "Compare positions before and after the July tariff announcements"],
        ["copper-cot-december28-open", "ce-copper-positioning", "Read the last positions before the refined copper tariff"],
        ["copper-232-origins", "ce-copper-tariff", "Compare countries of origin and tariff rates"],
        ["copper-fcx-march23", "ce-copper-tariff", "Review the Freeport filings and market comparison"],
        ["asx-cuba-yearend-closes", "ce-asx-reopening", "Compare the Australian closing prices and volume"],
        ["sherritt-toronto-dec31-forecast", "ce-toronto-benchmark", "Check the Toronto close and earlier matched windows"],
        ["cuba-pmus-yearend-open-interest", "ce-yearend-trades", "Compare U.S. departure-contract volume and open interest"],
        ["copper-fcx-dec31-window", "ce-copper-tariff", "Compare the copper stocks with their prior sessions"],
        ["cuba-mesa-property-before-order", "ce-mesa-transactions", "Compare the acquisition dates with the fuel timeline"],
        ["cuba-mesa-property-before-magenta", "ce-mesa-transactions", "Compare the purchases and reported fuel sales"],
        ["cuba-mesa-later-mortgages", "ce-mesa-transactions", "Compare recorded mortgages and trustee deeds"],
        ["cuba-mesa-collier-later-financing", "ce-mesa-transactions", "See the Collier credit line and 2024 mortgage"],
        ["cuba-mesa-hmda-amount-bands", "ce-mesa-transactions", "Compare mortgage sizes in public lending data"],
        ["cuba-2710-sept-total", "ce-fuel-routes", "Compare the Census and CRS fuel values"],
        ["cuba-tbtm-manifest-public-match", "ce-fuel-routes", "Search tank numbers and customs bills"],
        ["cuba-magenta-tbtm-residue-returns", "ce-fuel-routes", "Search the Florida tank returns"],
        ["cuba-fuel-july-replay", "ce-fuel-trade", "Compare the July export volumes and Census corrections"],
        ["cuba-fuel-october-value", "ce-fuel-trade", "Search fuel exports by month, product and district"],
        ["texas-gillon-capital", "ce-gillon-ownership", "Browse Gillon’s Texas records and Glencore’s cobalt orders"],
        ["glencore-cobalt-vehicle", "ce-gillon-ownership", "Compare the cobalt vehicle and delivery orders"],
        ["sherritt-ciro-short-positions", "ce-short-exposure", "Compare short positions with marked trade volume"],
        ["1789-brochure-management-and-carry", "ce-adviser-register", "Compare 1789’s ownership, fund assets and fee disclosures"],
        ["ice-polymarket-series-d", "ce-platform-capital", "Compare the platform financing, holdings and disclosures"],
        ["ice-polymarket-remeasurement", "ce-platform-capital", "Follow the financing and carrying-value adjustment"],
        ["moa-market-milestones-overlap", "ce-moa-market-milestones", "Compare the Moa license and production markets"],
        ["tradegate-sherritt-dec28-late-preview", "ce-venue-timing", "See the exchange and announcement times together"],
        ["cuba-poly-followup-moa", "ce-polymarket-followup", "Compare the Moa license and other Cuba contracts"],
        ["caricom-dec27-conditional-mediation", "ce-diplomatic-alternatives", "Compare the mediation offer, contacts and trading"],
        ["caricom-offer-polymarket-comparison", "ce-diplomatic-alternatives", "Recalculate the Sunday trading comparison"],
        ["havana-docks-court-reconstruction", "ce-havana-docks", "Compare judgments, company filings and cruise-share trading"],
        ["havana-docks-landau-counsel", "ce-havana-docks", "Trace prior counsel and the ethics disclosure"],
        ["havana-docks-strike-equities", "ce-havana-docks", "Compare the cruise-share returns with Viking and the S&P 500 ETF"],
        ["mariel-workbook-matched-freight", "ce-mariel-freight", "Compare Mariel’s carriers and the Seaboard trading record"],
        ["carrier-crowley-fec-total", "ce-carrier-political", "Compare the carrier PAC and lobbying filings"],
        ["vca-chevron-license-change", "ce-chevron-timing", "Compare Chevron’s licenses, filings and share prices"],
        ["nabep-december-orders-record", "ce-nabep-suppliers", "Compare the supplier orders and linked records"],
        ["nabep-sulzer-petrocedeno-agreement", "ce-nabep-suppliers", "Trace Sulzer’s ownership and dividend records"],
        ["incanal-lake-maracaibo-agreement", "ce-nabep-suppliers", "Trace the dredging agreement and PAC filings"],
        ["vca-staged", "ce-venezuela-custody", "Explore the custody balances and payments"],
        ["pcec-operating-disclosure", "ce-pacific-coast", "Trace Pacific Coast’s oil-field transfers and finances"],
        ["bare-gilinski-control", "ce-bare-block", "Compare the GeoPark share issuance, tax clause and trading"],
        ["oge-trump-chevron-signing-buy", "ce-executive-trades", "Search the executive branch trade filings"],
        ["oge-trump-spacex-aug-bond", "ce-executive-trades", "Search the executive branch trade filings"],
        ["maralago-fec-operating-summary", "ce-maralago-payments", "Inspect the original campaign disbursements"],
        ["cuba-spacex-house-screen", "ce-house-trades", "Search the House trade disclosures"],
        ["cuba-spacex-market-dec28", "ce-spacex-strike", "Compare SpaceX trading around the strike"],
        ["herz-dec21-buy", "ce-herz-holdings", "Compare the Herzfeld portfolio and trading disclosures"],
        ["ceiba-grumasa-acquired-votes", "ce-ceiba-capital", "Trace the CEIBA stake and payments"],
        ["domh-warrant-cash-reconcile", "ce-dominari-capital", "Trace Dominari shares and cash"],
        ["cuba-poly-earlier-taker-days", "ce-polymarket-wave", "Compare Polymarket buying by day"],
        ["cuba-fcsc-decision-reconcile", "ce-fcsc-register", "Search the Commission’s claims workbook"],
        ["cuba-senate-trade-coverage", "ce-senate-trades", "Search the Senate trade reports"],
        ["moa-historical-termination", "ce-moa-financing", "Explore the historical nickel contracts and consent disclosures"],
        ["vn-hanoi-approval-delivered", "ce-vietnam-trade", "Follow the Hanoi approval and developer"],
        ["vn-oge-2026-fee", "ce-vietnam-trade", "Check the Hưng Yên fee disclosure"],
        ["vn-kbc-market-approval-day", "ce-vietnam-trade", "Compare KBC’s returns and trading volumes"],
        ["cayo-developer-land-letter", "ce-cayo-resort", "Inspect the reported land letter"],
        ["cayo-developer-brand-contact", "ce-cayo-resort", "Inspect the reported naming-rights approach"],
        ["cayo-developer-budget", "ce-cayo-resort", "Inspect the developer’s budget account"],
        ["cuba-starlink-state-confirmation", "ce-starlink-access", "Trace the offer and telecom licenses"],
        ["cuba-starlink-terminal-signed-jan8", "ce-starlink-access", "Compare signing, publication and operating authority"],
        ["cuba-krey-starlink-customer-claim", "ce-starlink-access", "Follow the reseller and payment records"],
        ["moa-2003-citibank-record", "ce-fcsc-register", "Compare Moa Bay and bank claims"],
        ["cuba-venue-timing-audit", "ce-venue-timing", "Compare U.S. and Australian trading"],
        ["cec-december-market-coverage", "ce-cuban-electric-assets", "Inspect the Cuban Electric holdings and market coverage"],
        ["cec-dtc-global-lock", "ce-cuban-electric-assets", "Compare clearing, settlement and holdings records"],
        ["cec-current-share-transfer-license-question", "ce-cuban-electric-assets", "Follow the separate unblocking case"],
        ["cec-frozen-account-sale-sources", "ce-cuban-electric-assets", "Compare the blocked balance with the certified claim"],
        ["herz-electric-holding", "ce-cuban-electric-assets", "Compare the fund’s quarterly Cuban Electric holdings"],
        ["nonobjection", "ce-licensing-clock", "Compare the bidders’ agency disclosures"],
        ["gillon-ld1-date-revision", "ce-gillon-transition", "Compare the original and amended dates"],
        ["mex-fuel-industrial-claim", "ce-mexico-fuel", "Compare the Pemex affiliate accounts"],
        ["mex-fuel-december-question", "ce-mexico-fuel", "Read the public fuel chronology"],
        ["mex-fuel-kalshi-daily", "ce-mexico-fuel", "Compare the three Kalshi cargo deadlines"],
        ["cuba-late-ap-trading", "ce-cuba-jan1-tape", "Compare the trades after AP’s report"],
        ["cuba-late-axios-trading", "ce-cuba-jan1-tape", "Compare the late market windows"],
        ["cuba-jan1-after-dj-volume", "ce-cuba-jan1-tape", "Compare the six follow-up strike deadlines"],
        ["cuba-jan1-nbc-market-followthrough", "ce-cuba-jan1-tape", "Compare trading around the NBC interview"],
        ["cuba-memo-threshold-comparison", "ce-cuba-memo-trading", "Compare the next-threshold trades"],
        ["cuba-memo-release-clock", "ce-cuba-memo-trading", "Read the White House publication clock"],
        ["sherritt-may7-rare-move", "ce-sherritt-may-trading", "Compare Toronto and U.S. OTC trading"],
        ["sherritt-may20-preopen-halt", "ce-sherritt-may-trading", "Read the announcement and halt clock"],
        ["sherritt-october-equity-reaction", "ce-sherritt-october-trading", "Compare price, volume and disclosure times"],
        ["sherritt-october-short-position-drop", "ce-sherritt-october-shorts", "Compare reported short positions and trade markers"],
        ["sherritt-rival-letter-aug7", "ce-licensing-clock", "Compare the bidders’ agency disclosures"],
        ["kyma-rival-nonobjection-letter", "ce-licensing-clock", "Read the negotiating-assurance chronology"],
        ["fuel", "ce-licensing-clock", "Compare fuel, consent and restart permissions"],
        ["antilles-ofac-negotiation", "ce-licensing-clock", "Follow the Antilles application and agency guidance"],
        ["chota-anchor-august-reporting", "ce-rival-capital", "Read the rival bid’s financing timeline"],
        ["jbic-aethon-committed-portion", "ce-rival-capital", "Trace the Aethon acquisition financing"],
        ["huddleston-contribution-records-net", "ce-rival-capital", "Compare the original campaign receipt records"],
        ["kyma-ontario-dismissal-reported", "ce-sherritt-governance", "Read the board dispute timeline"],
        ["kyma-settlement-expense-right", "ce-sherritt-governance", "Read what the settlement changed"],
        ["kyma-pala-put-converted-to-notes", "ce-sherritt-governance", "Compare the prior and amended note terms"],
        ["schulich-rrif-august-cost", "ce-sherritt-owners", "Compare the disclosed share costs and closing prices"],
        ["schulich-vote-undertaking", "ce-sherritt-owners", "Read the December voting undertakings"],
        ["schulich-sherritt-cost-and-mark", "ce-sherritt-owners", "Compare the disclosed share costs and closing prices"],
        ["kyma-sale-reconciled", "ce-kyma-exposure", "Inspect Kyma’s share dispositions"],
        ["washburne-fec-reconciled", "ce-washburne-fec", "Inspect Washburne’s FEC receipts"],
      ]) {
        if (!scoped.available.has(recordId) || !claim.links.some(({ evidence }) => evidence === recordId)) continue;
        const figures = element("a", label);
        const params = new URLSearchParams({
          case: claim.case_id, entity: state.focus, item: claim.id, view: "data", through: state.through,
        });
        if (recordId === "cuba-jan1-nbc-market-followthrough") params.set("news", "nbc");
        if (recordId === "vn-oge-2026-fee") params.set("vnsection", "fees");
        if (recordId === "vn-kbc-market-approval-day") {
          params.set("vnsection", "trading");
          params.set("vnevent", "approval");
        }
        if (panel === "ce-cayo-resort") {
          const section = recordId === "cayo-developer-brand-contact" ? "branding"
            : recordId === "cayo-developer-budget" ? "payments" : "land";
          params.set("resort", section);
        }
        if (panel === "ce-starlink-access") {
          const view = recordId === "cuba-starlink-terminal-signed-jan8" ? "authority"
            : recordId === "cuba-krey-starlink-customer-claim" ? "business" : "proposal";
          params.set("connectivity", view);
        }
        if (panel === "ce-nabep-suppliers") {
          const route = recordId === "incanal-lake-maracaibo-agreement" ? "dredging"
            : recordId === "nabep-sulzer-petrocedeno-agreement" ? "sulzer" : "orders";
          params.set("supplier", route);
        }
        if (recordId === "cuba-mesa-hmda-amount-bands") params.set("mortgage", "sizes");
        if (["cuba-mesa-later-mortgages", "cuba-mesa-collier-later-financing"].includes(recordId)) params.set("mortgage", "records");
        figures.href = `?${params}#${panel}`;
        const navigation = element("p");
        navigation.append(figures);
        detail.append(navigation);
      }
      claimDetails(claim, scoped, ledger, detail);
      return;
    }
    if (edge || record) {
      detailTitle.textContent = "Record outside these filters";
      detail.append(element("p", "Change the case, source, or date to see this record."));
      return;
    }
    if (state.focus) {
      const connected = scoped.relationships.filter(({ from, to }) => from === state.focus || to === state.focus);
      detailTitle.textContent = entityName(state.focus);
      detail.append(element("p", `${connected.length} matching connections`, "ce-note"));
      const items = element("ul");
      for (const edge of connected) {
        const other = edge.from === state.focus ? edge.toName : edge.fromName;
        const entry = element("li");
        entry.append(button(`${other} · ${edge.relation}`, "edge", edge.id));
        entry.append(element("p", `${stateNames[edge.state]} · ${dateLabel(edge.record.date)}`, "ce-note"));
        items.append(entry);
      }
      detail.append(items);
      return;
    }
    detailTitle.textContent = "Examine a connection";
    detail.append(element("p", "Choose a record below to see its source and what it can establish."));
  }

  function loadPublicDocuments() {
    if (documents || documentsLoading || documentsError) return;
    documentsLoading = true;
    const url = new URL("public-documents.json", new URL(root.dataset.ledger, location.href));
    fetch(url).then((response) => {
      if (!response.ok) throw new Error("Document index unavailable");
      return response.json();
    }).then(prepareDocuments).then((entries) => {
      documents = entries;
      indexedById = new Map(documents.map((entry) => [entry.source, entry]));
    }).catch(() => {
      documentsError = true;
    }).finally(() => {
      documentsLoading = false;
      if (state.tab === "documents" || state.tab === "sources") render();
    });
  }

  function copyCrsFilters(params) {
    const current = new URLSearchParams(location.search);
    for (const key of ["crstopic", "crstrack"]) {
      if (current.has(key)) params.set(key, current.get(key));
    }
  }

  function passageLink(entry, passage, label = `Archived text lines ${passage.extraction_lines.join("–")}`) {
    const url = new URL(location.pathname, location.origin);
    const params = new URLSearchParams({
      case: state.caseId, view: "documents", document: entry.source, through: state.through,
      edition: entry.text_sha256, citation: passage.citation,
      passage: String(passage.index), lines: passage.extraction_lines.join("-"),
    });
    if (state.kind !== "all") params.set("kind", state.kind);
    if (state.coverage !== "all") params.set("coverage", state.coverage);
    if (state.query) params.set("q", state.query);
    if (crsEditions.has(entry.source)) copyCrsFilters(params);
    url.search = params;
    url.hash = "ce-records";
    const link = element("a", label);
    link.href = url;
    link.dataset.cePassageLink = "";
    return link;
  }

  function passageLocator(entry, passage) {
    const locator = element("p", null, "ce-record-meta");
    if (passage.section && !passage.image_url) locator.append(document.createTextNode(passage.section + " · "));
    if (passage.pdf_page || passage.image_url) {
      const pageLink = passage.pdf_page && !passage.image_url ? archivePdfLink(entry, passage.pdf_page) : null;
      locator.append(pageLink ?? originalDocumentLink(entry, passage), document.createTextNode(" · "));
    }
    if (passage.citation) locator.append(passageLink(entry, passage));
    else locator.append(document.createTextNode(`Archived text lines ${passage.extraction_lines.join("–")}`));
    return locator;
  }

  function renderPassageMatches(reader, entry, matches) {
    const page = Math.floor(Number(state.matchPage) / matchesPerView) * matchesPerView;
    const lastPage = Math.floor(Math.max(0, matches.length - 1) / matchesPerView) * matchesPerView;
    const first = Math.min(page, lastPage);
    const end = Math.min(first + matchesPerView, matches.length);
    state.matchPage = String(first);
    const section = element("section", null, "ce-passage-matches");
    const title = element("h4", "Matches in this document");
    title.tabIndex = -1;
    section.append(title);
    if (!matches.length) {
      section.append(element("p", "No passages contain these search terms.", "ce-note"));
      result.textContent = "No matching passages";
    } else {
      result.textContent = `Matches ${first + 1}–${end} of ${displayCount.format(matches.length)}`;
      if (terms.length > 1) section.append(element("p", "Each result contains at least one search term.", "ce-note"));
      const items = element("ol", null, "ce-passage-matches-list");
      items.start = first + 1;
      for (const { passage } of matches.slice(first, end)) {
        const row = element("li");
        const excerpt = element("p", null, "ce-document-excerpt");
        highlightText(excerpt, documentExcerpt(passage.text, terms), terms);
        row.append(passageLocator(entry, passage), excerpt);
        items.append(row);
      }
      section.append(items);
      if (matches.length > matchesPerView) {
        const navigation = element("div", null, "ce-document-actions");
        navigation.setAttribute("role", "group");
        navigation.setAttribute("aria-label", "Browse matching passages");
        if (first > 0) navigation.append(button("Previous matches", "passage-matches", first - matchesPerView));
        if (end < matches.length) navigation.append(button("Next matches", "passage-matches", end));
        section.append(navigation);
      }
    }
    reader.append(section);
    list.append(reader);
    if (focusPassageMatches) {
      focusPassageMatches = false;
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "start" });
    }
  }

  function renderDocumentReader(entry, matches) {
    const anchor = Math.min(Number(state.passage || 0), entry.passages.length - 1);
    const first = Math.floor(anchor / passagesPerView) * passagesPerView;
    const end = Math.min(first + passagesPerView, entry.passages.length);
    result.textContent = `Passages ${first + 1}–${end} of ${entry.passages.length} · through ${dateLabel(state.through)}`;
    const reader = element("article", null, "ce-document-reader");
    const actions = element("div", null, "ce-document-actions");
    actions.append(button("Back to documents", "back-to-documents", ""),
      button("Browse linked evidence", "document-evidence", entry.source));
    let comparison;
    if (crsEditions.has(entry.source)) {
      const params = new URLSearchParams({ case: "cuba", view: "data", through: state.through });
      copyCrsFilters(params);
      comparison = element("a", "Return to the CRS comparison", "ce-crs-return");
      comparison.href = `?${params}#ce-cuba-crs`;
      actions.append(comparison);
    }
    const header = element("header");
    header.append(element("h3", entry.title), element("p",
      `${entry.publisher} · Text available by ${dateLabel(entry.edition_date)} · ${entry.coverage}`, "ce-record-meta"));
    if (entry.ocr) header.append(element("p", "Text extracted from a scan. Check the original for exact wording.", "ce-note"));
    const editionLinks = element("div", null, "ce-document-edition-links");
    editionLinks.append(originalDocumentLink(entry));
    if (entry.archived_pdf) editionLinks.append(archivePdfLink(entry));
    if (entry.edition) {
      header.append(element("p", entry.edition.note, "ce-note"));
      editionLinks.append(sourceLink({ title: "Publisher DOI", url: entry.edition.doi_url }));
      if (entry.edition.correction_date <= state.through) {
        editionLinks.append(sourceLink({ title: "Journal correction", url: entry.edition.correction_url }));
      }
      editionLinks.append(sourceLink({ title: "CC BY 4.0 license", url: entry.edition.license_url }));
    }
    header.append(editionLinks);
    if (entry.source === "fcscindex" && state.through >= "2026-12-31") {
      const link = element("a", "Compare the searchable workbook with final decisions");
      link.href = `?case=cuba&view=data&through=${state.through}#ce-fcsc-register`;
      actions.append(link);
    }
    reader.append(actions, header);
    const showingMatches = state.matchPage !== "" && terms.length > 0;
    if (terms.length) {
      const finder = element("div", null, "ce-passage-finder");
      finder.setAttribute("role", "group");
      finder.setAttribute("aria-label", "Document search results");
      const context = button("Document text", "passage-context", "");
      const count = displayCount.format(matches.length);
      const onlyMatches = button(matches.length === 1 ? "1 match" : `${count} matches`,
        "passage-matches", 0);
      context.setAttribute("aria-pressed", String(!showingMatches));
      onlyMatches.setAttribute("aria-pressed", String(showingMatches));
      finder.append(context, onlyMatches);
      reader.append(finder);
    }
    if (showingMatches) {
      renderPassageMatches(reader, entry, matches);
      return;
    }
    for (const passage of entry.passages.slice(first, end)) {
      const section = element("section", null, "ce-document-passage");
      section.dataset.cePassage = passage.index;
      section.tabIndex = -1;
      const copy = element("p");
      highlightText(copy, passage.text, terms);
      section.append(passageLocator(entry, passage));
      if (comparison && state.passage && passage.index === anchor) section.append(comparison);
      if (passage.index === anchor && matches.length > 1) {
        const related = element("div", null, "ce-document-actions ce-passage-return");
        related.append(button("Browse all matching passages", "passage-matches", 0));
        section.append(related);
      }
      section.append(copy);
      reader.append(section);
    }
    if (entry.passages.length > passagesPerView) {
      const navigation = element("div", null, "ce-document-actions");
      navigation.setAttribute("role", "group");
      navigation.setAttribute("aria-label", "Browse document passages");
      if (first > 0) navigation.append(button("Previous passages", "passage-page", first - passagesPerView));
      if (end < entry.passages.length) navigation.append(button("Next passages", "passage-page", end));
      reader.append(navigation);
    }
    list.append(reader);
    if (jumpToPassage) {
      jumpToPassage = false;
      const passage = reader.querySelector(`[data-ce-passage="${anchor}"]`);
      if (passage) {
        passage.focus({ preventScroll: true });
        const match = passage.querySelector("mark");
        if (match) match.scrollIntoView({ block: "center" });
        else passage.scrollIntoView({ block: "start" });
      }
    }
  }

  function renderPassageChoices(entry, alternatives) {
    result.textContent = `${alternatives.length} passages share the cited lines`;
    const reader = element("article", null, "ce-document-reader ce-passage-choices");
    const title = element("h3", "Choose the cited passage");
    title.tabIndex = -1;
    const items = element("ol", null, "ce-passage-matches-list");
    for (const passage of alternatives) {
      const row = element("li");
      const label = `Open passage ${passage.index + 1}`;
      const open = passage.citation ? passageLink(entry, passage, label) : button(label, "passage-page", passage.index);
      const excerpt = element("p", null, "ce-document-excerpt");
      highlightText(excerpt, documentExcerpt(passage.text, terms), terms);
      row.append(open, excerpt);
      items.append(row);
    }
    reader.append(title, element("p", entry.title, "ce-record-meta"), items,
      button("Back to documents", "back-to-documents", ""));
    list.append(reader);
    if (jumpToPassage) {
      jumpToPassage = false;
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "center" });
    }
  }

  function archiveCaseLink(id, label) {
    const params = new URLSearchParams({ case: id, view: "documents", through: state.through });
    if (state.query) params.set("q", state.query);
    if (state.kind !== "all") params.set("kind", state.kind);
    if (state.coverage !== "all") params.set("coverage", state.coverage);
    const link = element("a", label);
    link.href = `?${params}#ce-records`;
    link.dataset.ceArchiveCase = id;
    return link;
  }

  function renderArchiveCases() {
    if (state.caseId !== "all") {
      const count = archiveHits.length;
      if (count > documentHits.length) {
        const label = `Search all cases (${displayCount.format(count)} ${count === 1 ? "document" : "documents"})`;
        const scope = element("p", null, "ce-archive-scope");
        scope.append(archiveCaseLink("all", label));
        list.append(scope);
      }
      return;
    }
    const counts = new Map();
    for (const { document } of archiveHits) {
      for (const id of documentCases.get(document.source) ?? []) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    if (!counts.size) return;
    const view = element("details", null, "ce-archive-cases");
    view.append(element("summary", "Filter matches by case"));
    const choices = element("ul", null, "ce-archive-case-list");
    for (const [id, count] of [...counts].sort(([left, leftCount], [right, rightCount]) =>
      rightCount - leftCount || formatCase(left).localeCompare(formatCase(right)))) {
      const choice = element("li");
      choice.append(archiveCaseLink(id, `${formatCase(id)} (${displayCount.format(count)})`));
      choices.append(choice);
    }
    view.append(choices);
    list.append(view);
  }

  function renderDocuments() {
    list.replaceChildren();
    more.hidden = true;
    if (!documents) {
      result.textContent = documentsError ? "Document text unavailable" : "Loading document text…";
      if (documentsError) list.append(button("Retry document search", "retry-documents", ""));
      return;
    }
    if (state.documentId) {
      const document = indexedById.get(state.documentId);
      const available = document && eligibleDocuments.has(document.source) && document.edition_date <= state.through &&
        matchesCoverage(document, state.through, state.coverage);
      const editionMatches = available && (!state.documentEdition || state.documentEdition === document.text_sha256);
      const citation = editionMatches ? resolveDocumentPassage(document.passages, state) : {};
      if (citation.alternatives) {
        renderPassageChoices(document, citation.alternatives);
      } else if (editionMatches && !citation.missing) {
        const matches = documentPassageMatches(document, terms);
        if (citation.selected) state.passage = String(citation.selected.index);
        if (terms.length && !state.passage) {
          const best = matches.reduce((best, current) => current.found.length > (best?.found.length ?? 0) ? current : best, null);
          if (best) state.passage = String(best.passage.index);
        }
        renderDocumentReader(document, matches);
      } else {
        jumpToPassage = false;
        result.textContent = "Document text unavailable in this view";
        const source = ledger.sourceById.get(state.documentId);
        const missing = state.pdfPage && !state.passage && !state.passageLines && !state.passageCitation
          ? "This PDF page has no indexed text in this edition." : "The cited passage is unavailable in this text edition.";
        list.append(element("p", editionMatches ? missing
          : available ? "This link refers to a different text edition."
          : document ? "The archived edition is outside these filters."
          : "This source is linked in the ledger but has no text in the public document index."),
        button("Back to documents", "back-to-documents", ""));
        if (available) list.append(button("Read the available edition", "available-edition", ""));
        if (source?.published <= state.through) list.append(sourceLink(source));
      }
      return;
    }
    const count = documentHits.length;
    const copies = documentHits.filter(({ document }) => document.archived_pdf).length;
    result.textContent = `${displayCount.format(count)} ${count === 1 ? "document" : "documents"} · ${displayCount.format(copies)} archived ${copies === 1 ? "PDF" : "PDFs"} · through ${dateLabel(state.through)}`;
    renderArchiveCases();
    if (!count) {
      list.append(element("p", "No indexed documents match these filters."));
      return;
    }
    more.hidden = count <= state.visible;
    const items = element("ul", null, "ce-document-results");
    for (const { document, passage, matchCount } of documentHits.slice(0, state.visible)) {
      const row = element("li");
      const open = button(document.title, "read-document", document.source);
      if (passage) open.dataset.passage = passage.index;
      row.append(open, element("p", `${document.publisher} · ${document.coverage} · Text available by ${dateLabel(document.edition_date)}`, "ce-record-meta"));
      if (state.caseId === "all") {
        const cases = [...(documentCases.get(document.source) ?? [])].map(formatCase).sort((a, b) => a.localeCompare(b));
        row.append(element("p", cases.length ? cases.join(" · ") : "No case observations at this cutoff", "ce-record-meta"));
      }
      if (passage) {
        row.append(element("p", matchCount === 1 ? "1 matching passage" : `${displayCount.format(matchCount)} matching passages`, "ce-record-meta"));
        const snippet = element("p", null, "ce-document-excerpt");
        highlightText(snippet, documentExcerpt(passage.text, terms), terms);
        row.append(snippet);
      }
      if (document.archived_pdf) {
        const actions = element("div", null, "ce-catalog-actions");
        actions.append(archivePdfLink(document));
        row.append(actions);
      }
      items.append(row);
    }
    list.append(items);
  }

  function renderSources() {
    list.replaceChildren();
    if (!documents && state.coverage !== "all") {
      more.hidden = true;
      result.textContent = documentsError ? "Source coverage unavailable" : "Loading source coverage…";
      if (documentsError) list.append(button("Retry text index", "retry-documents", ""));
      return;
    }
    const count = sourceHits.length;
    const described = documents ? sourceHits.map((source) => indexedById.get(source.id))
      .filter((index) => textAvailability(index, state.through) !== "citation") : null;
    const status = described ? ` · ${displayCount.format(described.length)} with indexed text · ${displayCount.format(described.filter((entry) => entry.archived_pdf).length)} archived PDFs` : "";
    result.textContent = `${displayCount.format(count)} ${count === 1 ? "source" : "sources"}${status} · through ${dateLabel(state.through)}`;
    more.hidden = count <= state.visible;
    if (!count) {
      list.append(element("p", "No sources match these filters."));
      return;
    }
    if (documentsError) {
      list.append(element("p", "The text index could not load."),
        button("Retry text index", "retry-documents", ""));
    }
    const items = element("ul", null, "ce-document-results ce-source-catalog");
    for (const source of sourceHits.slice(0, state.visible)) {
      const index = indexedById.get(source.id);
      const text = textAvailability(index, state.through);
      const indexed = text !== "citation";
      const count = sourceCounts.get(source.id) ?? 0;
      const row = element("li");
      const title = sourceLink({ ...source, title: "" });
      highlightText(title, source.title, terms);
      row.append(title, element("p", `${source.publisher} · ${dateLabel(source.published)} · ${sourceNames[source.kind]}`, "ce-record-meta"));
      const availability = indexed
        ? (index.archived_pdf ? "Archived PDF and document text" : (text === "sections" ? "Selected sections indexed" : "Document text indexed"))
        : (documents ? "Publisher link" : "");
      if (availability) row.append(element("p", availability, "ce-record-meta"));
      const actions = element("div", null, "ce-catalog-actions");
      if (indexed) {
        actions.append(button("Read indexed text", "catalog-read", source.id));
        if (index.archived_pdf) actions.append(archivePdfLink(index));
      }
      if (count) actions.append(button(`${count} linked ${count === 1 ? "observation" : "observations"}`, "document-evidence", source.id));
      if (actions.childElementCount) row.append(actions);
      items.append(row);
    }
    list.append(items);
  }

  function renderRegister() {
    const showingClaims = state.tab === "questions";
    const showingDocuments = state.tab === "documents";
    const showingSources = state.tab === "sources";
    const total = showingClaims ? scoped.claims.length : scoped.evidence.length;
    result.textContent = `${total} ${showingClaims ? (total === 1 ? "question" : "questions") :
      (total === 1 ? "record" : "records")} · through ${dateLabel(state.through)}`;
    const source = ledger.sourceById.get(state.documentId);
    documentFilter.hidden = !source || showingDocuments;
    if (!documentFilter.hidden) {
      const label = source.published <= state.through
        ? source.title : "This document was unavailable on the selected date.";
      documentFilter.replaceChildren(element("p", label), button("Clear document", "clear-document", ""));
    }
    for (const tab of root.querySelectorAll("[data-ce-tab]")) {
      tab.setAttribute("aria-pressed", String(tab.dataset.ceTab === state.tab));
    }
    csv.disabled = scoped.evidence.length === 0;
    csv.hidden = state.tab === "data" || showingDocuments || showingSources;
    if (showingSources) {
      renderSources();
      return;
    }
    if (showingDocuments) {
      renderDocuments();
      return;
    }
    if (state.tab === "data") {
      result.textContent = `Figures through ${dateLabel(state.through)}`;
      more.hidden = true;
      const chart = element("div", "Loading figures…", "ce-quantitative");
      list.replaceChildren(chart);
      const requestedPanel = location.hash.slice(1);
      renderQuantitative(state.caseId, state.through, ledger, chart, requestedPanel, (id) => {
        openingDataLink = false;
        const url = new URL(location.href);
        if (url.hash === "#" + id) return;
        url.hash = id;
        history.pushState(null, "", url);
      }).then(() => {
        const heading = openingDataLink && requestedPanel
          ? chart.querySelector(`#${CSS.escape(requestedPanel)}`) : null;
        if (chart.isConnected && location.hash === "#" + requestedPanel && heading) {
          openingDataLink = false;
          (chart.querySelector(".ce-analysis-picker") || heading).scrollIntoView({ block: "start" });
        }
      }).catch(() => {
        chart.textContent = "The figures could not load. Use the data downloads below.";
      });
      return;
    }
    more.hidden = total <= state.visible;
    list.replaceChildren();
    if (!total) {
      list.append(element("p", "Nothing matches these filters."));
      return;
    }
    const items = element("ul");
    if (showingClaims) {
      for (const question of scoped.claims.slice(0, state.visible)) {
        const row = element("li");
        const gaps = claimRequirements(question, scoped.available).filter(({ direct, counter }) => !direct || counter);
        row.append(button(question.question, "claim", question.id));
        row.append(element("p", `${formatCase(question.case_id)} · ${gaps.length} open or contested requirements`, "ce-record-meta"));
        items.append(row);
      }
    } else {
      for (const record of scoped.evidence.slice(0, state.visible)) {
        const row = element("li");
        const label = source && record.locator ? record.locator : record.citation.title;
        row.append(button(label, "record", record.id));
        row.append(element("p", `${formatCase(record.case_id)} · ${dateLabel(record.date)} · ${sourceNames[record.citation.kind]}`, "ce-record-meta"));
        row.append(element("p", record.observation));
        items.append(row);
      }
    }
    list.append(items);
  }

  function render() {
    const caseHeading = caseHeadings.get(state.caseId) ?? formatCase(state.caseId);
    if (heading.textContent !== caseHeading) {
      heading.textContent = caseHeading;
      document.title = originalTitle.replace(cubaHeading, caseHeading);
    }
    cutoffButton.textContent = "Known by " + dateLabel(state.through);
    lede.textContent = state.caseId === "cuba" && state.through === ledger.as_of ? introduction
      : "The graph includes records only when both the event and the source publication fall on or before " +
        dateLabel(state.through) + ".";
    for (const { tab, link } of shortcuts) {
      const params = new URLSearchParams({ case: state.caseId });
      if (tab === "documents") params.set("view", tab);
      if (state.through !== ledger.as_of) params.set("through", state.through);
      if (state.kind !== "all") params.set("kind", state.kind);
      if (state.query) params.set("q", state.query);
      link.href = "?" + params + "#ce-records";
    }
    for (const { link, url } of toolLinks) {
      if (state.through === ledger.as_of) url.searchParams.delete("through");
      else url.searchParams.set("through", state.through);
      link.href = url.pathname + url.search + url.hash;
    }
    const searchingDocuments = state.tab === "documents";
    const searchingSources = state.tab === "sources";
    const searchingLibrary = searchingDocuments || searchingSources;
    coverageLabel.hidden = !searchingLibrary;
    form.classList.toggle("ce-library-filters", searchingLibrary);
    if (searchingDocuments && state.coverage === "citation") state.coverage = "all";
    if (searchingLibrary) {
      const choices = searchingSources ? coverageOptions : coverageOptions.filter(([value]) => value !== "citation");
      populateOptions(controls.coverage, choices, state.coverage);
      controls.coverage.disabled = !documents;
    }
    searchLabel.textContent = searchingSources ? "Search source citations" : (searchingDocuments ? "Search document text" : "Search evidence");
    controls.q.placeholder = searchingSources ? "Title, publisher, or URL" : (searchingDocuments ? 'Words or "an exact phrase"' : "Company, person, or document");
    if (searchingDocuments || searchingSources) {
      loadPublicDocuments();
      terms = documentTerms(state.query);
      if (!terms.length) state.matchPage = "";
      let documentSources;
      if (searchingSources) {
        const eligible = filteredLedger(ledger, { ...state, documentId: "", query: "" });
        sourceCounts = new Map();
        for (const { source } of eligible.evidence) sourceCounts.set(source, (sourceCounts.get(source) ?? 0) + 1);
        sourceHits = searchSourceCatalog(ledger.sources, sourceCounts, state, terms, indexedById);
        if (documents) sourceHits = sourceHits.filter(({ id }) => matchesCoverage(indexedById.get(id), state.through, state.coverage));
        if (terms.length || (documents && state.coverage !== "all")) documentSources = new Set(sourceHits.map(({ id }) => id));
      } else {
        const archiveSources = new Set(ledger.sources.filter(({ published, kind }) => published <= state.through &&
          (state.kind === "all" || state.kind === kind)).map(({ id }) => id));
        documentCases = new Map();
        for (const { source, case_id, date } of ledger.evidenceById.values()) {
          if (!archiveSources.has(source) || date > state.through) continue;
          if (!documentCases.has(source)) documentCases.set(source, new Set());
          documentCases.get(source).add(case_id);
        }
        eligibleDocuments = state.caseId === "all" ? archiveSources : new Set([...documentCases]
          .filter(([, cases]) => cases.has(state.caseId)).map(([id]) => id));
        archiveHits = documents && !state.documentId ? searchDocuments(documents, archiveSources, state.through, terms)
          .filter(({ document }) => matchesCoverage(document, state.through, state.coverage)) : [];
        documentHits = state.caseId === "all" ? archiveHits : archiveHits.filter(({ document }) => eligibleDocuments.has(document.source));
        if (documents && (terms.length || state.coverage !== "all") && !state.documentId) {
          documentSources = new Set(documentHits.map(({ document }) => document.source));
        }
      }
      scoped = filteredLedger(ledger, { ...state, query: "", documentSources });
      const selectedRecord = edgeById.get(state.item)?.evidence ?? ledger.evidenceById.get(state.item)?.id;
      if (selectedRecord && !scoped.evidenceIds.has(selectedRecord)) state.item = "";
    } else {
      scoped = filteredLedger(ledger, state);
    }
    const limit = root.querySelector("[data-ce-svg]").clientWidth < 520 ? 18 : 25;
    const initial = relationshipGraph(scoped.relationships, state.focus, limit, [], state.item);
    state.focus = initial.focusId;
    route = shortestEvidencePath(scoped.relationships, state.focus, state.destination, state.directed);
    const network = route.length ? relationshipGraph(scoped.relationships, state.focus, limit, route, state.item) : initial;
    dataTab.hidden = Boolean(state.documentId) || !["cuba", "iran", "south-korea", "vietnam", "venezuela", "copper-tariff", "canada-auto", "drc", "techmet", "kazakhstan", "vulcan", "hadrian", "ukraine", "greenland", "xwell", "uae"].includes(state.caseId);
    if (dataTab.hidden && state.tab === "data") state.tab = "records";
    state.focus = network.focusId;
    graphEmpty.hidden = network.nodes.length > 0;
    graphCaption.textContent = network.nodes.length
      ? `${network.nodes.length} of ${network.entities.length} entities · ${network.edges.length} links`
      : "";
    entity.disabled = !network.entities.length;
    populateOptions(entity, network.entities.length
      ? network.entities.map((id) => [id, entityName(id)])
      : [["", "No matching entities"]], state.focus);
    const destinations = network.entities.filter((id) => id !== state.focus);
    const suggested = destinations.includes("gillon-capital") ? "gillon-capital" : destinations[0];
    populateOptions(routeControls.destination, destinations.map((id) => [id, entityName(id)]), state.destination || suggested);
    routeForm.querySelector("button").disabled = !destinations.some(Boolean);
    graph.update(network, state.focus, state.item, new Set(route.map(({ edge }) => edge.id)));
    showCurrentSelection();
    showNearbyLinks(network);
    renderDetail();
    renderRegister();
    writeAddress();
  }

  function choose(action, id, jump = false) {
    state.item = action === "entity" ? "" : id;
    if (action === "entity") {
      state.focus = id;
      state.destination = "";
    }
    if (action === "edge") {
      const edge = edgeById.get(id);
      if (edge && !state.destination && edge.from !== state.focus && edge.to !== state.focus) state.focus = edge.from;
    }
    render();
    if (jump) focusDetail();
  }

  for (const panel of root.querySelectorAll("[data-ce-interactive]")) panel.hidden = false;
  graph = mountEvidenceGraph(root.querySelector("[data-ce-svg]"), {
    selectEntity: (id) => choose("entity", id), selectEdge: (id) => choose("edge", id),
  });
  graph.onMotion((isPaused) => {
    paused = isPaused;
    motion.textContent = paused ? "Resume motion" : "Pause motion";
    motion.setAttribute("aria-pressed", String(paused));
  });

  routeForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!routeControls.destination.value) return;
    state.destination = routeControls.destination.value;
    state.directed = routeControls.directed.checked;
    state.item = "path";
    render();
    focusDetail();
  });
  expanded.addEventListener("close", () => {
    mapSlot.append(map);
    graph.resize();
    expand.textContent = "Expand view";
    if (inspectAfterClose) {
      inspectAfterClose = false;
      focusDetail();
    } else {
      expand.focus({ preventScroll: true });
    }
  });
  expand.addEventListener("click", () => {
    if (expanded.open) {
      expanded.close();
      return;
    }
    expanded.append(map);
    expand.textContent = "Close view";
    expanded.showModal();
    graph.resize();
    expand.focus({ preventScroll: true });
  });
  cutoffButton.addEventListener("click", () => {
    controls.through.focus({ preventScroll: true });
    form.closest(".ce-controls").scrollIntoView({ block: "start" });
  });
  const toolSearch = root.querySelector("[data-ce-find-tool]");
  const toolCount = root.querySelector("[data-ce-tool-count]");
  const resetTools = root.querySelector("[data-ce-reset-tools]");
  const directory = toolLinks.map(({ link }) => {
    const row = link.closest("li");
    return { row, text: [formatCase(row.dataset.case), ...Array.from(link.children, (part) => part.textContent)]
      .join(" ").toLowerCase() };
  });
  function filterTools() {
    const words = toolSearch.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const { row, text } of directory) {
      row.hidden = !words.every((word) => text.includes(word));
      if (!row.hidden) count++;
    }
    toolCount.textContent = count ? count + (count === 1 ? " match" : " matches") : "No matching tools";
    resetTools.hidden = !toolSearch.value;
    if (resetTools.hidden) toolCount.textContent = directory.length + " tools";
  }
  filterTools();
  toolSearch.addEventListener("input", filterTools);
  resetTools.addEventListener("click", () => {
    toolSearch.value = "";
    filterTools();
    toolSearch.focus();
  });

  // Keep the active analysis hash and its controls intact during local jumps.
  for (const link of root.querySelectorAll('[data-ce-tools-link], a[href="#ce-explorer"], a[href="#ce-reproduce"]')) {
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      const target = root.querySelector(link.hash);
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    });
  }
  for (const { tab, link } of shortcuts) {
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      // Lenis also handles fragment clicks on window, even after preventDefault.
      event.stopPropagation();
      Object.assign(state, documentStart, { tab, documentId: "", visible: pageSize });
      render();
      controls.q.focus({ preventScroll: true });
      form.closest(".ce-controls").scrollIntoView({ block: "start" });
    });
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (state.tab !== "documents" && state.tab !== "sources") return;
    if (state.documentId && state.matchPage !== "" && list.querySelector(".ce-passage-matches")) {
      const title = list.querySelector(".ce-passage-matches h4");
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "start" });
    } else if (state.documentId && state.passage && list.querySelector(".ce-document-reader")) {
      jumpToPassage = true;
      renderRegister();
    } else {
      focusRegister();
    }
  });
  form.addEventListener("input", () => {
    if (controls.case.value !== state.caseId) {
      startCase(controls.case.value);
      state.focus = "";
      state.item = "";
      state.destination = "";
    }
    state.caseId = controls.case.value;
    state.kind = controls.kind.value;
    if (!coverageLabel.hidden) state.coverage = controls.coverage.value;
    const query = controls.q.value.slice(0, 220);
    if (query !== state.query) {
      state.pdfPage = "";
      state.passage = "";
      state.passageLines = "";
      state.passageCitation = "";
      if (state.matchPage !== "") state.matchPage = "0";
    }
    state.query = query;
    state.through = controls.through.value && controls.through.value <= ledger.as_of
      ? controls.through.value : ledger.as_of;
    state.visible = pageSize;
    render();
  });
  entity.addEventListener("change", () => choose("entity", entity.value));
  window.addEventListener("popstate", () => {
    openingDataLink = Boolean(location.hash);
    readAddress();
    syncForm();
    render();
  });
  root.addEventListener("click", async (event) => {
    const archiveCase = event.target.closest("a[data-ce-archive-case]");
    const archiveLink = archiveCase ?? event.target.closest("a[data-ce-passage-link]");
    if (archiveLink) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (archiveLink.href !== location.href) history.pushState(null, "", archiveLink.href);
      readAddress();
      syncForm();
      render();
      if (archiveCase) focusRegister();
      return;
    }
    const trigger = event.target.closest("button");
    if (!trigger) return;
    if (trigger.dataset.cePreset) {
      startCase(presets[trigger.dataset.cePreset].caseId);
      Object.assign(state, documentStart, presets[trigger.dataset.cePreset],
        { query: "", kind: "all", coverage: "all", documentId: "", visible: pageSize, destination: "", directed: false });
      syncForm();
      render();
    } else if (trigger.dataset.ceAction === "catalog-read") {
      Object.assign(state, documentStart, { tab: "documents", query: "", documentId: trigger.dataset.id,
        item: "", destination: "" });
      syncForm();
      render();
      focusRegister();
    } else if (trigger.dataset.ceAction === "read-document") {
      Object.assign(state, documentStart, { documentId: trigger.dataset.id, passage: trigger.dataset.passage ?? "",
        item: "", destination: "" });
      jumpToPassage = Boolean(state.passage);
      render();
      if (!state.passage) focusRegister();
    } else if (trigger.dataset.ceAction === "passage-page") {
      state.pdfPage = "";
      state.passage = trigger.dataset.id;
      state.passageLines = "";
      state.passageCitation = "";
      jumpToPassage = true;
      renderRegister();
      writeAddress();
    } else if (trigger.dataset.ceAction === "passage-matches") {
      state.matchPage = trigger.dataset.id;
      jumpToPassage = false;
      focusPassageMatches = true;
      renderRegister();
      writeAddress();
    } else if (trigger.dataset.ceAction === "passage-context" || trigger.dataset.ceAction === "available-edition") {
      if (trigger.dataset.ceAction === "available-edition") {
        Object.assign(state, documentStart);
      }
      state.matchPage = "";
      focusPassageMatches = false;
      jumpToPassage = true;
      renderRegister();
      writeAddress();
    } else if (trigger.dataset.ceAction === "back-to-documents") {
      Object.assign(state, documentStart, { documentId: "", visible: pageSize });
      render();
      focusRegister();
    } else if (trigger.dataset.ceAction === "document-evidence") {
      Object.assign(state, documentStart, { query: "",
        documentId: trigger.dataset.id, tab: "records", visible: pageSize });
      syncForm();
      render();
      focusRegister();
    } else if (trigger.dataset.ceAction === "retry-documents") {
      documentsError = false;
      render();
    } else if (trigger.dataset.ceAction === "document") {
      const record = ledger.evidenceById.get(trigger.dataset.id);
      if (!record) return;
      Object.assign(state, documentStart, { caseId: "all", kind: "all", query: "", documentId: record.source,
        item: record.id, tab: "records", visible: pageSize, destination: "" });
      syncForm();
      render();
      focusRegister();
    } else if (trigger.dataset.ceAction === "clear-document") {
      Object.assign(state, documentStart, { documentId: "", visible: pageSize });
      render();
      focusRegister();
    } else if (trigger.dataset.ceAction) {
      if (list.contains(trigger)) returnTo = trigger;
      choose(trigger.dataset.ceAction, trigger.dataset.id, list.contains(trigger));
    } else if (trigger === inspectorLink) {
      returnTo = inspectorLink;
      focusDetail();
    } else if (trigger.matches("[data-ce-clear]")) {
      startCase("cuba");
      Object.assign(state, documentStart, { ...presets.moa, query: "", kind: "all", coverage: "all", documentId: "",
        through: ledger.as_of, tab: "records", visible: pageSize, destination: "", directed: false });
      syncForm();
      render();
    } else if (trigger.dataset.ceTab) {
      state.tab = trigger.dataset.ceTab;
      if (state.tab === "sources") Object.assign(state, documentStart, { documentId: "" });
      state.visible = pageSize;
      render();
    } else if (trigger === more) {
      state.visible += pageSize;
      renderRegister();
    } else if (trigger === motion) {
      graph.setMotion(!paused);
    } else if (trigger.dataset.ceStatus) {
      highlightedStatus = highlightedStatus === trigger.dataset.ceStatus ? "" : trigger.dataset.ceStatus;
      for (const button of statusButtons) {
        button.setAttribute("aria-pressed", String(button.dataset.ceStatus === highlightedStatus));
      }
      graph.highlightStatus(highlightedStatus);
    } else if (trigger.matches("[data-ce-lens]")) {
      const active = trigger.getAttribute("aria-pressed") !== "true";
      trigger.setAttribute("aria-pressed", String(active));
      graph.setSpotlight(active);
    } else if (trigger.matches("[data-ce-fit]")) {
      graph.fit();
    } else if (trigger.matches("[data-ce-overhead]")) {
      graph.overhead();
    } else if (trigger.dataset.ceZoom) {
      graph.zoom(trigger.dataset.ceZoom === "in" ? 1.24 : 0.8);
    } else if (trigger === csv) {
      const url = URL.createObjectURL(new Blob([evidenceCsv(scoped.evidence)], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `cuba-evidence-${state.through}.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (trigger.matches("[data-ce-share]")) {
      try {
        await navigator.clipboard.writeText(location.href);
        feedback.textContent = "Link copied.";
      } catch {
        const link = element("a", "Open this selection in a new tab");
        link.href = location.href;
        link.target = "_blank";
        link.rel = "noopener";
        feedback.replaceChildren(link);
      }
    }
  });

  readAddress();
  syncForm();
  const totals = new Intl.NumberFormat("en-US");
  root.querySelector("[data-ce-scope]").textContent =
    `${totals.format(ledger.evidence.length)} observations from ${totals.format(ledger.sources.length)} public sources`;
  render();
  root.querySelector("[data-ce-loading]").hidden = true;
  map.inert = false;
  mapSlot.removeAttribute("data-ce-map-pending");
  // Fragment navigation may have run before the ledger revealed these controls.
  if (location.hash === "#ce-records") form.closest(".ce-controls").scrollIntoView({ block: "start" });
}

const app = document.querySelector("[data-evidence-app]");
if (app) {
  fetch(app.dataset.ledger).then((response) => {
    if (!response.ok) throw new Error(`Ledger returned ${response.status}`);
    return response.json();
  }).then((ledger) => initialize(app, ledger)).catch((error) => {
    console.error(error);
    for (const panel of app.querySelectorAll("[data-ce-interactive]")) panel.hidden = true;
    const mapSlot = app.querySelector("[data-ce-map-slot]");
    mapSlot.setAttribute("data-ce-map-pending", "");
    mapSlot.querySelector(".ce-map").inert = true;
    const loading = app.querySelector("[data-ce-loading]");
    loading.hidden = false;
    loading.textContent = "The evidence explorer could not load. Use the report or the ledger download.";
  });
}
