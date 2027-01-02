const quantity = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const pesos = new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const shortDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const periods = new Map([["2023", "Full year 2023"], ["2024", "Full year 2024"], ["2025q1", "First quarter of 2025"]]);
const deadlines = new Map([["feb", "Before Feb 1"], ["apr", "Before Apr 1"], ["jul", "Before Jul 1"]]);
const prefix = "mex-fuel-";
const amount = (thousands) => `MXN ${pesos.format(thousands / 1000)}m`;
const pct = (ppm) => quantity.format(ppm / 10000) + "%";
const dateLabel = (date) => shortDay.format(new Date(date + "T00:00:00Z"));

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(title, url) {
  const anchor = element("a", title);
  anchor.href = url;
  return anchor;
}

function picker(title, options, value, target) {
  const label = element("label", title);
  const select = element("select");
  select.setAttribute("aria-label", title);
  select.setAttribute("aria-controls", target);
  for (const [id, text] of options) select.add(new Option(text, id));
  select.value = value;
  label.append(select);
  return { label, select };
}

function metrics(rows) {
  const list = element("dl", null, "ce-connectivity-figures");
  for (const [term, value] of rows) {
    const group = element("div");
    group.append(element("dt", term), element("dd", value));
    list.append(group);
  }
  return list;
}

function accountSection(accounts, sources, through, params) {
  const section = element("div", null, "ce-fuel-subsection");
  section.append(element("h4", "Sales, liabilities and collections"));
  const report = element("div");
  report.id = "ce-mexico-fuel-account";
  const available = accounts.filter(({ balance }) => sources.get(balance.subsidiary_source)?.published <= through);
  if (!available.length) return section;
  const keys = available.map(({ balance }) => balance.id);
  const preferred = keys.includes(params.get("fuelperiod")) ? params.get("fuelperiod") : keys.at(-1);
  const control = picker("Accounting period", keys.map((id) => [id, periods.get(id)]), preferred, report.id);
  const tools = element("div", null, "ce-auto-controls");
  tools.append(control.label);
  section.append(tools, report);

  function draw() {
    const row = available.find(({ balance }) => balance.id === control.select.value);
    const { balance } = row;
    const m = [["Affiliate sales", amount(balance.sales)], ["Gross margin", pct(row.gross_ppm)],
      ["Liabilities as share of assets", pct(row.liabilities_ppm)], ["Equity", amount(balance.equity)],
      ["Industrial segment sales to affiliate", amount(balance.industrial_sales)],
      ["Industrial segment receivable from affiliate", amount(balance.industrial_receivable)]];
    const related = element("div", null, "ce-connectivity-actions");
    related.append(link("Subsidiary accounts and related parties", sources.get(balance.subsidiary_source).url));
    const exportSource = sources.get(balance.export_source);
    if (exportSource?.published <= through) {
      m.push(["Cuba export value, rounded in filing", `MXN ${quantity.format(balance.cuba_export_value / 1000000)}bn`]);
      related.append(link("PEMEX export disclosure", exportSource.url));
    }
    const notes = [];
    if (balance.id === "2025q1" && exportSource?.published <= through) notes.push(element("p",
      "The first-quarter 6-K gives a rounded export value of MXN 3.1 billion. The subsidiary’s quarterly sales were MXN 2.934 billion. The public files provide no reconciliation of the two figures. The Form 20-F separately gives MXN 9.5 billion for all of 2025."));
    notes.push(element("p", "The receivable belongs to Pemex Industrial Transformation and is due from its affiliate. The condensed accounts give no customer-level reconciliation of Cuban invoices and remittances."));
    const paymentSource = sources.get(prefix + "feb-brief");
    if (paymentSource?.published <= through) {
      notes.push(element("p", "On February 4, 2026, Pemex’s director said customers pay. The briefing gave no remittance record."));
      related.append(link("Pemex director’s answer on payment", paymentSource.url));
    }
    report.replaceChildren(metrics(m), ...notes, related);
  }
  control.select.addEventListener("change", draw);
  draw();
  return section;
}

function marketSection(tapes, params) {
  const section = element("div", null, "ce-fuel-subsection");
  const report = element("div");
  report.id = "ce-mexico-fuel-market";
  const initial = deadlines.has(params.get("fuelmarket")) ? params.get("fuelmarket") : "feb";
  const control = picker("Kalshi deadline", deadlines, initial, report.id);
  const tools = element("div", null, "ce-auto-controls");
  tools.append(control.label);
  section.append(element("h4", "Trading in the Pemex cargo contracts"), element("p",
    "December 30 had 258.04 contracts in 17 fills across the three deadlines. December 29 had 7,128.62 in 73 fills. All three size-weighted Yes prices rose as volume fell. Each row covers a full New York calendar day with several possible news events."), tools, report);

  function draw() {
    const selected = tapes.find((tape) => tape.id === control.select.value);
    const table = element("table", null, "ce-fuel-tape");
    table.append(element("caption", `${deadlines.get(selected.id)}, 2027`));
    const header = table.createTHead().insertRow();
    for (const label of ["Date", "Yes price", "Contracts", "Fills"]) {
      const cell = element("th", label);
      cell.scope = "col";
      header.append(cell);
    }
    const body = table.createTBody();
    const largest = Math.max(...selected.days.map((day) => day.contracts_hundredths));
    for (const day of selected.days) {
      const row = body.insertRow();
      const date = element("th", dateLabel(day.date));
      date.scope = "row";
      row.append(date);
      const size = day.contracts_hundredths;
      row.insertCell().textContent = size ? quantity.format(day.weighted_price_numerator / size / 100) + "¢" : "—";
      const volume = row.insertCell();
      volume.append(element("span", quantity.format(size / 100)));
      const track = element("span", null, "ce-news-track");
      track.setAttribute("aria-hidden", "true");
      const bar = element("span");
      bar.style.inlineSize = `${size / largest * 100}%`;
      track.append(bar);
      volume.append(track);
      row.insertCell().textContent = quantity.format(day.fills);
    }
    const related = element("div", null, "ce-connectivity-actions");
    related.append(link("Kalshi cargo contract rules", selected.rules), link("Trade API for this deadline", selected.url));
    report.replaceChildren(table, element("p", "A qualifying Pemex cargo and confirmation by a named source are required for settlement. Public trade records provide price and volume. Trader identities and account profits remain unknown."), related);
  }
  control.select.addEventListener("change", draw);
  draw();
  return section;
}

export function renderMexicoFuel(data, ledger, through, target) {
  if (!data) return;
  const params = new URLSearchParams(location.search);
  const panel = element("section", null, "ce-market-benchmark ce-connectivity ce-mexico-fuel");
  const heading = element("h3", "What did Mexico sell or ship to Cuba?");
  heading.id = "ce-mexico-fuel";
  panel.setAttribute("aria-labelledby", heading.id);
  panel.append(heading);
  const sources = new Map(ledger.sources.map((row) => [row.id, row]));
  panel.append(accountSection(data.accounts, sources, through, params));
  const ids = ["private-proposal", "cuba-permits", "un-fuel-request", "december-question"];
  const events = ids.map((id) => ledger.evidence.find((row) => row.id === prefix + id)).filter((row) =>
    row && row.date <= through && sources.get(row.source)?.published <= through);
  if (events.length) {
    const timeline = element("div", null, "ce-fuel-subsection");
    timeline.append(element("h4", "The proposed restart"));
    const records = element("ul", null, "ce-citation-rows ce-connectivity-records");
    for (const row of events) {
      const record = element("li");
      const when = element("time", dateLabel(row.date) + ", " + row.date.slice(0, 4), "ce-connectivity-date");
      when.dateTime = row.date;
      const source = sources.get(row.source);
      record.append(when, element("p", row.observation), element("p", row.qualification), link(source.title, source.url));
      records.append(record);
    }
    timeline.append(records);
    panel.append(timeline);
  }
  if (through >= data.as_of) panel.append(marketSection(data.tapes, params));
  const related = element("div", null, "ce-connectivity-actions");
  const network = "?" + new URLSearchParams({ case: "cuba", entity: "pemex", to: "servicios-logisticos-y-recursos-estrategicos", through });
  related.append(link("Trace the Pemex affiliate in 3D", network));
  if (through >= data.as_of) related.append(link("Download the Blood replay", "/data/cuba-evidence/mexico-fuel-replay.zip"));
  panel.append(related);
  target.append(panel);
}
