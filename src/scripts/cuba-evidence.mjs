import { mountEvidenceGraph } from "./cuba-evidence-graph.mjs";
import { renderQuantitative } from "./cuba-evidence-data.mjs";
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

function recordDetails(record, container) {
  container.append(element("p", record.observation));
  if (record.qualification) container.append(element("p", record.qualification, "ce-note"));
  const cite = element("p", null, "ce-source");
  cite.append(sourceLink(record.citation),
    document.createTextNode(` (${record.citation.publisher}, ${dateLabel(record.citation.published)})`));
  if (record.locator) cite.append(document.createElement("br"), document.createTextNode(record.locator));
  container.append(cite, button("Browse this document", "document", record.id));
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
  const graphCaption = root.querySelector("[data-ce-map-caption]");
  const mapSlot = root.querySelector("[data-ce-map-slot]");
  const map = mapSlot.querySelector(".ce-map");
  const expanded = root.querySelector("[data-ce-expanded]");
  const expand = map.querySelector("[data-ce-expand]");
  const currentFocus = root.querySelector("[data-ce-focus]");
  const currentContext = root.querySelector("[data-ce-focus-context]");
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
  const allCases = new Set(ledger.evidence.map(({ case_id }) => case_id));
  const caseOptions = [["all", "All cases"], ...[...allCases].sort((a, b) =>
    a === "cuba" ? -1 : (b === "cuba" ? 1 : formatCase(a).localeCompare(formatCase(b))))
    .map((id) => [id, formatCase(id)])];
  const state = { ...presets.moa, kind: "all", through: ledger.as_of, query: "", tab: "records", visible: pageSize };
  let scoped;
  let paused;
  let graph;
  let route = [];
  let inspectAfterClose = false;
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
    state.tab = ["data", "questions"].includes(params.get("view")) ? params.get("view") : "records";
    state.destination = params.get("to") ?? "";
    state.directed = params.get("direction") === "forward";
    if (state.destination) routeDetails.open = true;
    state.visible = pageSize;
  }

  function writeAddress() {
    const url = new URL(location.href);
    const params = url.searchParams;
    for (const [key, value] of [
      ["case", state.caseId], ["entity", state.focus], ["item", state.item],
      ["kind", state.kind === "all" ? "" : state.kind], ["q", state.query], ["document", state.documentId],
      ["through", state.through === ledger.as_of ? "" : state.through],
      ["view", state.tab === "records" ? "" : state.tab],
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

  function focusDetail() {
    if (expanded.open) {
      inspectAfterClose = true;
      expanded.close();
      return;
    }
    detailTitle.tabIndex = -1;
    detailTitle.focus({ preventScroll: true });
    root.querySelector(".ce-inspector").scrollIntoView({ block: "nearest" });
  }

  function focusRegister() {
    registerTitle.tabIndex = -1;
    registerTitle.focus({ preventScroll: true });
    registerTitle.scrollIntoView({ block: "nearest" });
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
      context = `${edge.relation} · ${stateNames[edge.state]}`;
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
    currentContext.dataset.status = status;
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

  function renderRegister() {
    const showingClaims = state.tab === "questions";
    const total = showingClaims ? scoped.claims.length : scoped.evidence.length;
    result.textContent = `${total} ${showingClaims ? (total === 1 ? "question" : "questions") :
      (total === 1 ? "record" : "records")} · through ${dateLabel(state.through)}`;
    const source = ledger.sourceById.get(state.documentId);
    documentFilter.hidden = !source;
    if (source) {
      const label = source.published <= state.through
        ? source.title : "This document was unavailable on the selected date.";
      documentFilter.replaceChildren(element("p", label), button("Clear document", "clear-document", ""));
    }
    for (const tab of root.querySelectorAll("[data-ce-tab]")) {
      tab.setAttribute("aria-pressed", String(tab.dataset.ceTab === state.tab));
    }
    csv.disabled = scoped.evidence.length === 0;
    csv.hidden = state.tab === "data";
    if (state.tab === "data") {
      result.textContent = `Figures through ${dateLabel(state.through)}`;
      more.hidden = true;
      const chart = element("div", "Loading figures…", "ce-quantitative");
      list.replaceChildren(chart);
      renderQuantitative(state.caseId, state.through, ledger, chart).catch(() => {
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
    scoped = filteredLedger(ledger, state);
    const limit = root.querySelector("[data-ce-svg]").clientWidth < 520 ? 18 : 25;
    const initial = relationshipGraph(scoped.relationships, state.focus, limit);
    state.focus = initial.focusId;
    route = shortestEvidencePath(scoped.relationships, state.focus, state.destination, state.directed);
    const network = route.length ? relationshipGraph(scoped.relationships, state.focus, limit, route) : initial;
    dataTab.hidden = Boolean(state.documentId) || !["cuba", "south-korea"].includes(state.caseId);
    if (dataTab.hidden && state.tab === "data") state.tab = "records";
    state.focus = network.focusId;
    graphEmpty.hidden = network.nodes.length > 0;
    graphCaption.textContent = network.nodes.length
      ? `${network.nodes.length} of ${network.entities.length} entities shown · ${network.edges.length} relationships`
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
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", () => {
    if (controls.case.value !== state.caseId) {
      state.focus = "";
      state.item = "";
      state.destination = "";
    }
    state.caseId = controls.case.value;
    state.kind = controls.kind.value;
    state.query = controls.q.value.slice(0, 220);
    state.through = controls.through.value && controls.through.value <= ledger.as_of
      ? controls.through.value : ledger.as_of;
    state.visible = pageSize;
    render();
  });
  entity.addEventListener("change", () => choose("entity", entity.value));
  window.addEventListener("popstate", () => {
    readAddress();
    syncForm();
    render();
  });
  root.addEventListener("click", async (event) => {
    const trigger = event.target.closest("button");
    if (!trigger) return;
    if (trigger.dataset.cePreset) {
      Object.assign(state, presets[trigger.dataset.cePreset], { query: "", kind: "all", documentId: "", through: ledger.as_of, visible: pageSize, destination: "", directed: false });
      syncForm();
      render();
    } else if (trigger.dataset.ceAction === "document") {
      const record = ledger.evidenceById.get(trigger.dataset.id);
      if (!record) return;
      Object.assign(state, { caseId: "all", kind: "all", query: "", documentId: record.source,
        item: record.id, tab: "records", visible: pageSize, destination: "" });
      syncForm();
      render();
      focusRegister();
    } else if (trigger.dataset.ceAction === "clear-document") {
      state.documentId = "";
      state.visible = pageSize;
      render();
      focusRegister();
    } else if (trigger.dataset.ceAction) {
      choose(trigger.dataset.ceAction, trigger.dataset.id, list.contains(trigger));
    } else if (trigger === inspectorLink) {
      focusDetail();
    } else if (trigger.matches("[data-ce-clear]")) {
      Object.assign(state, { ...presets.moa, query: "", kind: "all", documentId: "", through: ledger.as_of, tab: "records", visible: pageSize, destination: "", directed: false });
      syncForm();
      render();
    } else if (trigger.dataset.ceTab) {
      state.tab = trigger.dataset.ceTab;
      state.visible = pageSize;
      renderRegister();
      writeAddress();
    } else if (trigger === more) {
      state.visible += pageSize;
      renderRegister();
    } else if (trigger === motion) {
      graph.setMotion(!paused);
    } else if (trigger.matches("[data-ce-fit]")) {
      graph.fit();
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
  root.querySelector("[data-ce-loading]").hidden = true;
  render();
}

const app = document.querySelector("[data-evidence-app]");
if (app) {
  fetch(app.dataset.ledger).then((response) => {
    if (!response.ok) throw new Error(`Ledger returned ${response.status}`);
    return response.json();
  }).then((ledger) => initialize(app, ledger)).catch((error) => {
    console.error(error);
    for (const panel of app.querySelectorAll("[data-ce-interactive]")) panel.hidden = true;
    const loading = app.querySelector("[data-ce-loading]");
    loading.hidden = false;
    loading.textContent = "The evidence explorer could not load. Use the report or ledger download above.";
  });
}
