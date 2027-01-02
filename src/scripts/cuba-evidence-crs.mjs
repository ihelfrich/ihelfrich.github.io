const dayLabel = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const statuses = new Map([
  ["introduced", "Introduced"], ["procedural-vote", "Procedural vote"], ["enrolled", "Enrolled"],
  ["requested", "Request"], ["notification", "Notification"], ["signed", "Signing announced"],
  ["war-authorization", "Authorization"],
]);
const archived = new Set(["cuba-sjres124-pdf", "cuba-hjres153-pdf", "cuba-sjres193-pdf", "cuba-poly-death-bets-enrolled",
  "cuba-coons-rubio-hearing", "cuba-poly-blumenthal-request"]);

function el(tag, text, name) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (name) node.className = name;
  return node;
}

function link(text, href) {
  const node = el("a", text);
  node.href = href;
  return node;
}

function dateNode(day) {
  const node = el("time", dayLabel.format(new Date(day + "T00:00:00Z")), "ce-connectivity-date");
  node.dateTime = day;
  return node;
}

function picker(text, options, value, target) {
  const label = el("label", text);
  const select = el("select");
  select.setAttribute("aria-controls", target);
  for (const [id, name] of options) select.add(new Option(name, id));
  if (options.some(([id]) => id === value)) select.value = value;
  label.append(select);
  return { label, select };
}

function documentLink(text, source, through) {
  const query = new URLSearchParams({ case: "cuba", view: "documents", document: source, through });
  return link(text, `?${query}#ce-records`);
}

function compare(data, editionState, through, params, rememberFilter) {
  const wrapper = el("div", null, "ce-crs-section");
  const target = el("div", null, "ce-crs-editions");
  target.id = "ce-crs-comparison";
  const select = picker("Compare by topic", data.topics.map(({ id, label }) => [id, label]), params.get("crstopic"), target.id);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(select.label);
  wrapper.append(controls, target);
  function draw() {
    const topic = data.topics.find(({ id }) => id === select.select.value);
    const editions = ["before", "after"].filter((side) => editionState.has(`${topic.id}:${side}`));
    const panels = editions.map((side) => {
      const row = topic[side];
      const panel = el("article", null, "ce-crs-edition");
      const actions = el("div", null, "ce-connectivity-actions");
      const pdf = `/data/cuba-evidence/documents/${row.source}.pdf#page=${row.page}`;
      const text = new URLSearchParams({ case: "cuba", view: "documents", document: row.source, through,
        pdfpage: String(row.page), crstopic: topic.id });
      if (params.has("crstrack")) text.set("crstrack", params.get("crstrack"));
      actions.append(link(`PDF page ${row.page}`, pdf), link(`Read indexed page ${row.page}`, `?${text}#ce-records`));
      const heading = el("h4");
      heading.append(dateNode(row.date));
      panel.append(heading, el("p", row.summary), actions);
      return panel;
    });
    target.replaceChildren(...panels);
  }
  select.select.addEventListener("change", () => rememberFilter("crstopic", select.select.value));
  draw();
  return { wrapper, draw };
}

function chronology(records, sources, through, params, rememberFilter) {
  const wrapper = el("div", null, "ce-crs-section");
  const target = el("ul", null, "ce-citation-rows ce-connectivity-records");
  target.id = "ce-crs-chronology";
  const tracks = [["all", "All actions"], ["authority", "Military authority and oversight"]];
  if (records.some((row) => row.track === "markets")) tracks.push(["markets", "Prediction-market oversight"]);
  const select = picker("Congressional record", tracks, params.get("crstrack"), target.id);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(select.label);
  wrapper.append(controls, target);
  function draw() {
    const kind = select.select.value;
    const entries = records.filter((row) => kind === "all" || row.track === kind).map((row) => {
      const item = el("li");
      const meta = el("div", null, "ce-crs-record-meta");
      meta.append(dateNode(row.date), el("span", statuses.get(row.status), "ce-crs-status"));
      const related = el("div", null, "ce-connectivity-actions");
      related.append(archived.has(row.source) ? documentLink("Read the document", row.source, through)
        : link("Open the source", sources.get(row.source).url));
      item.append(meta, el("h4", row.title), el("p", row.detail), related);
      return item;
    });
    target.replaceChildren(...entries);
  }
  select.select.addEventListener("change", () => {
    rememberFilter("crstrack", select.select.value);
    draw();
  });
  draw();
  return wrapper;
}

export function renderCubaCrs(data, ledger, through, target) {
  if (!data) return;
  const day = Number(through.replaceAll("-", ""));
  const window = data.windows.findLast((row) => row.through <= day);
  if (!window) return;
  const params = new URLSearchParams(location.search);
  const section = el("section", null, "ce-market-benchmark ce-connectivity");
  const heading = el("h3", "How did the congressional record change?");
  heading.id = "ce-cuba-crs";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  const sources = new Map(ledger.sources.map((row) => [row.id, row]));
  const records = data.records.filter((row) => window.actions.includes(row.id) && sources.get(row.source)?.published <= through);
  function rememberFilter(key, value) {
    params.set(key, value);
    const url = new URL(location.href);
    url.searchParams.set(key, value);
    history.replaceState(history.state, "", url);
    comparison?.draw();
  }
  const comparison = window.editions.length ? compare(data, new Set(window.editions), through, params, rememberFilter) : null;
  if (comparison) section.append(comparison.wrapper);
  section.append(chronology(records, sources, through, params, rememberFilter));
  if (through >= data.as_of) {
    const related = el("div", null, "ce-connectivity-actions");
    const replay = link("Download the Blood replay", "/data/cuba-evidence/cuba-crs-editions-replay.zip");
    replay.download = "";
    related.append(replay, link("Inspect the April vote in the evidence network", `?case=cuba&item=cuba-april-procedural-vote&through=${through}`));
    section.append(related);
  }
  target.append(section);
}
