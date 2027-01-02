const count = new Intl.NumberFormat("en-US");
const contracts = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const dec = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const eastern = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York" });
const percent = (bps) => (bps > 0 ? "+" : "") + dec.format(bps / 100) + "%";
const day = (value) => value.length === 10 ? when.format(new Date(value + "T00:00:00Z")) : value;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(label, url) {
  const node = el("a", label);
  node.href = url;
  return node;
}

function picker(title, options, wanted) {
  const label = el("label", title);
  const select = document.createElement("select");
  select.setAttribute("aria-label", title);
  for (const [id, name] of options) select.add(new Option(name, id));
  if (options.some(([id]) => id === wanted)) select.value = wanted;
  label.append(select);
  return { label, select };
}

function figures(items) {
  const result = el("dl", null, "ce-audit-figures ce-connectivity-figures");
  for (const [title, value] of items) {
    const item = el("div");
    item.append(el("dt", title), el("dd", value));
    result.append(item);
  }
  return result;
}

function records(rows) {
  const list = el("ol", null, "ce-citation-rows ce-connectivity-records");
  for (const row of rows.toReversed()) {
    const item = el("li");
    const date = row.event === row.known_by ? day(row.event) : `${day(row.event)} · Published ${day(row.known_by)}`;
    item.append(el("h4", row.label), el("p", date, "ce-connectivity-date"), el("p", row.observation),
      el("p", row.qualification), link(row.locator, row.url));
    list.append(item);
  }
  return list;
}

function stock(audit, cutoff, params) {
  const events = audit.market_events.filter((record) => record.known_by <= cutoff);
  if (!events.length) return el("p", "No trading comparisons were available by the selected date.");
  const labels = { notice: "Hanoi notice", approval: "Reported approval", handover: "After handover", statement: "After joint statement" };
  const event = picker("Market date", events.map((record) => [record.id, day(record.day) + " · " + labels[record.id]]), params.get("vnevent"));
  const horizon = picker("Trading sessions", [], params.get("vnsessions"));
  const selection = el("div", null, "ce-vn-controls");
  selection.append(event.label, horizon.label);
  const output = el("div");
  function render(reset) {
    const options = audit.quote_windows.filter((row) => row.event === event.select.value && row.through <= cutoff);
    const current = reset ? horizon.select.value || params.get("vnsessions") : horizon.select.value;
    horizon.select.replaceChildren(...options.map((option) => new Option(String(option.sessions), String(option.sessions))));
    if (options.some((option) => String(option.sessions) === current)) horizon.select.value = current;
    const row = options.find((option) => String(option.sessions) === horizon.select.value);
    const milestone = events.find((item) => item.id === event.select.value);
    output.replaceChildren(el("p", milestone.note));
    if (!row) return;
    output.append(figures([
      ["KBC return", percent(row.stock_permyriad)],
      ["VN-Index return", percent(row.index_permyriad)],
      ["KBC less VN-Index", dec.format(row.excess_permyriad / 100) + " pp"],
      ["KBC close", count.format(row.close_vnd) + " VND"],
    ]), el("p", `Through ${day(row.through)}. KBC traded ${count.format(row.matched)} shares via order matching and ${count.format(row.negotiated)} in negotiated transactions.`),
    el("p", `Among ${row.baseline} same-length windows in the prior 30 sessions, ${row.higher_matched} had higher matched volume and ${row.higher_negotiated} had higher negotiated volume. ${row.tied_matched} matched the order-book volume and ${row.tied_negotiated} matched negotiated volume.`),
    link("CafeF price and trade history", "https://cafef.vn/du-lieu/lich-su-giao-dich-kbc-1.chn"));
  }
  event.select.addEventListener("change", () => {
    params.set("vnevent", event.select.value);
    render(true);
    updateLocation(params);
  });
  horizon.select.addEventListener("change", () => {
    params.set("vnsessions", horizon.select.value);
    render(false);
    updateLocation(params);
  });
  render(true);
  const group = el("section", null, "ce-connectivity-calendar");
  group.append(el("h4", "Kinh Bac City shares on HOSE"), selection, output);
  return group;
}

function updateLocation(params) {
  const url = new URL(location.href);
  for (const key of ["vnsection", "vnevent", "vnsessions", "vnwindow", "vncontract"]) {
    if (params.has(key)) url.searchParams.set(key, params.get(key));
  }
  history.replaceState(history.state, "", url);
}

function predictions(audit, cutoff, params) {
  if (cutoff < "2026-12-14") return document.createDocumentFragment();
  const choices = audit.predictions.filter((row) => row.window_minutes === 30);
  const market = picker("Event contract", choices.map((row) => [row.id, row.venue === "Kalshi" ? "Kalshi · " + row.label : "Polymarket · Dec 31, 2026"]), params.get("vncontract") || choices[2].id);
  const window = picker("Minutes on each side", [["30", "30"], ["120", "120"]], params.get("vnwindow"));
  const group = el("section", null, "ce-connectivity-calendar");
  const selection = el("div", null, "ce-vn-controls");
  selection.append(market.label, window.label);
  const output = el("div");
  function render() {
    const row = audit.predictions.find((item) => item.id === market.select.value && item.window_minutes === Number(window.select.value));
    const yes = (p) => p === null ? "No fills" : dec.format(p / 10000) + "¢";
    const fmt = (size) => contracts.format(size / 1000000);
    const cut = new Date(row.result_at).toISOString().slice(0, 10);
    const terms = row.venue === "Kalshi"
      ? "Kalshi allowed a qualifying U.S. announcement of a concluded deal. Tariff schedules and entry into force could follow."
      : "Polymarket International required the agreement to become U.S. law by year-end.";
    output.replaceChildren(el("p", terms), figures([
      ["Before · Yes price", yes(row.before.weighted_yes)],
      ["After · Yes price", yes(row.after.weighted_yes)],
      ["Before · fills", count.format(row.before.fills)],
      ["After · fills", count.format(row.after.fills)],
    ]), el("p", `${fmt(row.before.shares)} contracts traded in the before window and ${fmt(row.after.shares)} in the after window. ` +
      (row.after_ms ? `The after window includes ${(row.after_ms / 60000).toFixed(1)} minutes of the listed market.`
        : "The contract had closed by the time of the White House posting.")));
    if (cut <= cutoff) output.append(el("p", "Exchange result: " + (row.result === "yes" ? "Yes" : "No") + "."));
    if (row.ambiguous.fills) output.append(el("p", `${row.ambiguous.fills} fills in the publication second are outside both windows.`));
    const sources = el("div", null, "ce-connectivity-actions");
    sources.append(link("Exchange terms and result", row.url), link("Public trade tape", row.tape));
    output.append(sources);
  }
  for (const [key, input] of [["vncontract", market.select], ["vnwindow", window.select]]) {
    input.addEventListener("change", () => {
      params.set(key, input.value);
      updateLocation(params);
      render();
    });
  }
  group.append(el("h4", "Prediction markets around the White House statement"),
    el("p", `The White House posted on December 14 at ${eastern.format(audit.release_ms)} Eastern. The prices are weighted by contracts traded. Published indications of a deal preceded the statement.`),
    selection, output);
  render();
  return group;
}

export function renderVietnam(audit, cutoff, target) {
  if (!audit) return;
  const panel = el("section", null, "ce-market-benchmark ce-connectivity");
  const heading = el("h3", "What rights and fees did the Vietnam filings disclose?");
  heading.id = "ce-vietnam-trade";
  panel.setAttribute("aria-labelledby", heading.id);
  const available = audit.records.filter((row) => row.known_by <= cutoff);
  const params = new URLSearchParams(location.search);
  const choice = picker("Evidence to inspect", [
    ["rights", "Approvals and ownership"],
    ["fees", "Licensing income"],
    ["policy", "Trade policy"],
    ["trading", "KBC and event contracts"],
  ], params.get("vnsection"));
  const output = el("div");
  output.id = "ce-vietnam-evidence";
  choice.select.setAttribute("aria-controls", output.id);

  function update() {
    const lane = choice.select.value;
    output.replaceChildren();
    if (lane === "trading") output.append(stock(audit, cutoff, params), predictions(audit, cutoff, params));
    if (lane === "rights" && available.some((record) => record.id === "vn-kbc-q3-ownership-links")) {
      output.append(figures([
        ["KBC economic interest · Hanoi developer", dec.format(audit.developer_effective_ownership_bps / 100) + "%"],
        ["KBC economic interest · Hưng Yên licensee", dec.format(audit.licensee_effective_ownership_bps / 100) + "%"],
      ]));
    }
    if (lane === "fees" && available.some(row => row.id === "vn-oge-2026-fee")) {
      output.append(el("p", "Both disclosure covers give 2025 as the annual report year. Both list US$5 million for the same Hưng Yên licensee. The records do not establish two distinct fees, a cash distribution or a Hanoi fee."));
    }
    const matching = available.filter((row) => row.lane === lane);
    if (matching.length) output.append(records(matching));
    else if (lane !== "trading") output.append(el("p", "No published records in this category by the selected date."));
  }

  panel.append(heading, el("p", "Follow the Hanoi tower, the Hưng Yên golf project and the U.S. trade talks through the entities and records that connect them."), choice.label, output);
  const actions = el("div", null, "ce-connectivity-actions");
  if (available.some((record) => record.id === "vn-kbc-2025-tower-owner")) {
    const graph = new URLSearchParams({ case: "vietnam", entity: "trump-international-vietnam", through: cutoff });
    actions.append(link("Trace the Hanoi developer in 3D", `?${graph}#ce-map-title`));
  }
  if (cutoff >= audit.as_of) actions.append(link("Download the Blood reproduction", "/data/cuba-evidence/vietnam-project-trade-reproduction.zip"));
  if (actions.childElementCount) panel.append(actions);
  choice.select.addEventListener("change", () => {
    params.set("vnsection", choice.select.value);
    updateLocation(params);
    update();
  });
  update();
  target.append(panel);
}
