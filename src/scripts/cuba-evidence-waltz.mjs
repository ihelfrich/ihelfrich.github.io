const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const whole = new Intl.NumberFormat("en-US");
const decimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = (ppm) => `${ppm > 0 ? "+" : ""}${decimal.format(ppm / 10000)}%`;
const timestamp = (day) => dateFormat.format(new Date(day + "T00:00:00Z"));
const groups = new Map([
  ["disclosures", ["Household and roles", ["nominee", "ethics", "cert", "appointment", "council"]]],
  ["metis", ["Metis sale", ["metis-sale", "metis-pae", "pae-close", "metis-residual"]]],
  ["mexico", ["TC Energy in Mexico", ["esentia", "tce-q3"]]],
]);
const selectedDocuments = new Set(["metis-sale", "metis-residual", "nominee", "ethics", "tce-q3"]);

function el(tag, copy, className) {
  const node = document.createElement(tag);
  if (copy) node.textContent = copy;
  if (className) node.className = className;
  return node;
}

function link(copy, target) {
  const node = el("a", copy);
  node.href = target;
  return node;
}

function picker(title, options, chosen, target) {
  const label = el("label", title);
  const select = el("select");
  select.setAttribute("aria-controls", target);
  for (const [value, name] of options) select.add(new Option(name, value));
  if (options.some(([value]) => value === chosen)) select.value = chosen;
  label.append(select);
  return { label, select };
}

function cashList(data) {
  const list = el("dl", null, "ce-connectivity-figures");
  const values = [["Initial announced price", data.metis.announced], ["Acquisition consideration", data.metis.consideration],
      ["Cash acquired with Metis", data.metis.acquired_cash], ["Net cash outflow", data.metis.reported_net_outflow]];
  for (const [title, value] of values) {
    const entry = el("div");
    entry.append(el("dt", title), el("dd", `US$${(value / 1000).toFixed(3)}m`));
    list.append(entry);
  }
  return list;
}

function sourceSection(data, sources, records, through, params) {
  const shell = el("div", null, "ce-waltz-section");
  const available = [...groups].map(([id, [title, ids]]) => [id, title, ids.filter((key) => records.has(key))]);
  const shown = available.filter(([, , ids]) => ids.length);
  const results = el("div");
  results.id = "ce-waltz-sources";
  const field = picker("Financial records", shown.map(([id, title]) => [id, title]), params.get("waltzrecords"), results.id);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(field.label);
  shell.append(controls, results);
  function draw() {
    const [, , ids] = shown.find(([id]) => id === field.select.value);
    const list = el("ul", null, "ce-citation-rows ce-connectivity-records");
    for (const key of ids) {
      const record = records.get(key);
      const source = sources.get(record.source);
      const row = el("li");
      const actions = el("div", null, "ce-connectivity-actions");
      actions.append(link("Original record", source.url));
      if (selectedDocuments.has(key)) {
        const document = new URLSearchParams({ case:"cuba", view:"documents",document:source.id,through });
        actions.append(link("Search the passage", `?${document}#ce-records`));
      }
      const dates = record.date === source.published ? timestamp(record.date)
        : timestamp(record.date) + " · Public record " + timestamp(source.published);
      row.append(el("span", dates, "ce-connectivity-date"), el("h4", source.title),
        el("p", record.observation), el("p", record.qualification), actions);
      list.append(row);
    }
    const network = new URLSearchParams({ case:"cuba", entity:"michael-waltz", through });
    if (field.select.value === "metis") network.set("to", "metis-solutions");
    if (field.select.value === "mexico") network.set("to", "tc-energy");
    const graph = el("div", null, "ce-connectivity-actions");
    graph.append(link("Trace the selected relationships in 3D", `?${network}#ce-map-title`));
    results.replaceChildren();
    if (field.select.value === "metis" && ids.includes("metis-pae")) results.append(cashList(data));
    results.append(list,graph);
  }
  field.select.addEventListener("change", draw);
  draw();
  return shell;
}

function marketSection(data, through, params) {
  const shell = el("div", null, "ce-waltz-section");
  const windows = data.windows.filter(({ event }) => event.known <= through && event.day <= through);
  if (!windows.length) return shell;
  const result = el("div");
  result.id = "ce-waltz-market-result";
  const select = picker("Trading session", windows.map(({ event }) => [event.id, timestamp(event.day)]), params.get("waltzday"), result.id);
  if (!params.has("waltzday") && windows.some(({ event }) => event.id === "strike")) select.select.value = "strike";
  const bench = picker("U.S. benchmark", [["ENB", "Enbridge"], ["WMB", "Williams"], ["SPY", "S&P 500 ETF"]], params.get("waltzbench"), result.id);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(select.label, bench.label);
  shell.append(el("h4", "TC Energy trading on the two exchanges"), controls, result);
  function draw() {
    const window = windows.find(({ event }) => event.id === select.select.value);
    const order = ["TRP", bench.select.value, "TRP.TO"];
    const table = el("table", null, "ce-waltz-market");
    table.append(el("caption", window.event.label + ". Adjusted close-to-close returns"));
    const header = table.createTHead().insertRow();
    for (const name of ["Listing", "Return", "Shares traded", "Prior days with more volume"]) {
      const cell = el("th", name);
      cell.scope = "col";
      header.append(cell);
    }
    const body = table.createTBody();
    for (const ticker of order) {
      const { quote } = window.series.find((series) => series.ticker === ticker);
      const row = body.insertRow();
      const cell = el("th", ticker);
      cell.scope = "row";
      row.append(cell);
      row.insertCell().textContent = quote ? percent(quote.adjusted_ppm) : "Closed";
      row.insertCell().textContent = quote ? whole.format(quote.volume) : "—";
      row.insertCell().textContent = quote ? `${quote.higher_volume} of ${quote.prior_count}` : "—";
    }
    const target = window.series[0].quote;
    const comparison = window.series.find((row) => row.ticker === bench.select.value).quote;
    const notes = [];
    if (target && comparison) notes.push(el("p", `NYSE TRP minus the benchmark was ${decimal.format((target.adjusted_ppm - comparison.adjusted_ppm) / 10000)} percentage points.`));
    if (window.event.id === "strike" || window.event.id === "council") {
      const detail = el("p", "Toronto closed December 28 for Boxing Day. Its December 29 return starts at the December 24 close. ");
      detail.append(link("Exchange holiday notice", "https://www.tsx.com/en/news/?id=1201&year=2026"));
      notes.push(detail);
    }
    if (window.event.id === "ex-dividend") {
      const synopsis = el("p", `NYSE TRP’s unadjusted close fell ${percent(target.close_ppm).replace("-", "")}. TC Energy listed December 31 as the ex-dividend date. `);
      synopsis.append(link("Issuer dividend dates", "https://www.tcenergy.com/investors/stock-information/"));
      notes.push(synopsis);
    }
    result.replaceChildren(table, ...notes);
  }
  select.select.addEventListener("change", draw);
  bench.select.addEventListener("change", draw);
  draw();
  shell.append(el("p", "Each volume rank uses the preceding 60 sessions on that listing. Benchmark differences are descriptive. Public prices and volumes give no buyer or seller identities."));
  if (through >= data.as_of) {
    const replay = link("Download the Blood replay", "/data/cuba-evidence/waltz-market-replay.zip");
    replay.download = "";
    shell.append(replay);
  }
  return shell;
}

export function renderWaltz(data, ledger, through, target) {
  if (!data) return;
  const sources = new Map(ledger.sources.map((row) => [row.id, row]));
  const records = new Map(ledger.evidence.filter((row) => row.id.startsWith("waltz-") && row.id.endsWith("-record") &&
    row.date <= through && sources.get(row.source)?.published <= through).map((row) => [row.id.slice(6, -7), row]));
  if (!records.size) return;
  const panel = el("section", null, "ce-market-benchmark ce-connectivity");
  const heading = el("h3", "What do Waltz’s financial disclosures show?");
  heading.id = "ce-cuba-waltz";
  panel.setAttribute("aria-labelledby", heading.id);
  const params = new URLSearchParams(location.search);
  panel.append(heading, sourceSection(data, sources, records, through, params), marketSection(data, through, params));
  target.append(panel);
}
