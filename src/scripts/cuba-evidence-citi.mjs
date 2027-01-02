const usd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
});
const displayDate = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
});
const date = (iso) => displayDate.format(new Date(iso + "T00:00:00Z"));
const signedDays = (iso, event) => (Date.parse(iso) - Date.parse(event)) / 86_400_000;
const band = (row) => `${usd.format(row.low)}–${usd.format(row.high)}`;
const publicBy = (row, through) => !through || (row.date <= through && row.known_by <= through);

function node(tag, value, className) {
  const item = document.createElement(tag);
  if (value) item.textContent = value;
  if (className) item.className = className;
  return item;
}

function link(label, url) {
  const item = node("a", label);
  item.href = url;
  return item;
}

function picker(label, options, initial) {
  const wrapper = node("label", label);
  const select = node("select");
  for (const [value, name] of options) {
    const option = node("option", name);
    option.value = value;
    select.append(option);
  }
  select.value = initial;
  wrapper.append(select);
  return [wrapper, select];
}

function positions(section, totals, rows) {
  const summary = node("div", null, "ce-citi-positions");
  const [label, assumptions] = picker("2032 bond entries", [
    ["printed", "Count both printed entries"], ["one", "Count the matching entries once"],
  ], "printed");
  const ranges = node("dl", null, "ce-citi-ranges");
  const heading = node("h4", "Trump’s 2025 annual disclosure");
  summary.append(heading, label, ranges);
  function update() {
    const bonds = assumptions.value === "one" ? totals.bonds_if_one_2032_lot : totals.bonds_as_printed;
    ranges.replaceChildren();
    for (const [name, row] of [["Citigroup stock", totals.stock], ["Citigroup bonds", bonds]]) {
      const entry = node("div");
      entry.append(node("dt", `${name} · ${row.count} entries counted`), node("dd", band(row)));
      ranges.append(entry);
    }
  }
  assumptions.addEventListener("change", update);
  update();
  summary.append(node("p", "Two rows in the same account describe a 2032 variable-rate bond and give identical value and interest bands. The filing leaves open whether the rows represent two lots. These ranges add reported positions for 2025. Current holdings and transaction amounts are separate."));
  const details = node("details", null, "ce-moa-vote-review");
  const list = node("ul", null, "ce-citi-position-lines");
  for (const row of rows) {
    const item = node("li");
    item.append(node("strong", `${row.label} · ${band(row)}`), " ",
      link(`Account ${row.account}, PDF p. ${row.page}, row ${row.row}`, row.url));
    list.append(item);
  }
  details.append(node("summary", "Read the 12 position entries"), list);
  summary.append(details);
  section.append(summary);
}

function tradeView(section, audit, through) {
  const events = audit.milestones.filter((row) => publicBy(row, through));
  const trades = audit.trades.filter((row) => publicBy(row, through));
  if (!events.length) {
    const list = node("ol", null, "ce-citi-trades");
    for (const row of trades) {
      const item = node("li");
      item.append(node("strong", `${row.actor} · ${row.action} · ${band(row)}`),
        node("span", `${row.label} · Traded ${date(row.date)}`),
        link(`Public by ${date(row.known_by)} · ${row.locator}`, row.url));
      list.append(item);
    }
    section.append(node("p", "The selected trades precede the first policy date in this comparison."), list);
    return;
  }
  const [eventLabel, event] = picker("Reference date", events.map((row) => [
    row.id, date(row.date),
  ]), events.some((row) => row.id === "citi-sanctions-sept3") ? "citi-sanctions-sept3" : events.at(-1).id);
  const [nameLabel, name] = picker("Disclosed by", [["all", "All selected filers"], ...Array.from(
    new Set(trades.map((row) => row.actor)), (actor) => [actor, actor],
  )], "all");
  const [windowLabel, windowSize] = picker("Trade window", [
    ["14", "Within 14 days"], ["45", "Within 45 days"], ["all", "All reviewed dates"],
  ], "45");
  const controls = node("div", null, "ce-citi-controls");
  controls.append(eventLabel, nameLabel, windowLabel);
  const reference = node("p");
  const results = node("p");
  results.setAttribute("role", "status");
  const list = node("ol", null, "ce-citi-trades");
  function draw() {
    const item = events.find((row) => row.id === event.value);
    const span = windowSize.value === "all" ? Infinity : Number(windowSize.value);
    const selected = trades.filter((row) => (
      (name.value === "all" || row.actor === name.value) &&
      Math.abs(signedDays(row.date, item.date)) <= span
    ));
    reference.replaceChildren(node("strong", item.label), " ", item.detail, " ", link("Read the source", item.url));
    if (item.known_by > item.date) reference.append(` Public on ${date(item.known_by)}.`);
    results.textContent = selected.length
      ? `${selected.length} disclosed ${selected.length === 1 ? "trade" : "trades"} in the selected window.`
      : "No trade from the reviewed filings is visible in this window at the selected cutoff.";
    list.replaceChildren();
    for (const row of selected) {
      const days = signedDays(row.date, item.date);
      const offset = days === 0 ? "Same day" : `${Math.abs(days)} ${Math.abs(days) === 1 ? "day" : "days"} ${days < 0 ? "before" : "after"}`;
      const result = node("li");
      result.dataset.timing = days < 0 ? "before" : days > 0 ? "after" : "same";
      result.append(node("span", offset, "ce-citi-offset"),
        node("strong", `${row.actor} · ${row.action} · ${band(row)}`),
        node("span", `${row.label} · Traded ${date(row.date)}`),
        link(`Public by ${date(row.known_by)} · ${row.locator}`, row.url));
      if (row.id === "sep-14-423") {
        result.append(node("span", "The same page lists 19 other purchases on September 2, including JPMorgan Chase. The report does not say who initiated the trades."));
      }
      list.append(result);
    }
  }
  for (const select of [event, name, windowSize]) select.addEventListener("change", draw);
  draw();
  section.append(node("h4", "Trades around the selected date"), controls, reference, results, list);
}

export function renderCitiDisclosures(audit, through, ledger, container) {
  const section = node("section", null, "ce-market-benchmark ce-citi-disclosures");
  const title = node("h3", "Citigroup positions and trade dates");
  title.id = "ce-citi-disclosures";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);
  if (!audit) {
    section.append(node("p", "The reviewed holdings and trade records were published after the selected date."));
    return;
  }
  section.append(node("p", "Compare the dates and dollar ranges in selected filings. The reports leave trading instructions, execution prices and any policy-related gain unresolved."));
  if (audit.position_totals && (!through || audit.annual_public <= through)) {
    positions(section, audit.position_totals, audit.positions);
  }
  tradeView(section, audit, through);
  const market = new URLSearchParams({ case: "cuba", view: "data", ...(through ? { through } : {}) });
  section.append(link("Compare returns and volume around the same dates", `?${market}#ce-citi-market`));
  const available = (id) => {
    const evidence = ledger.evidenceById.get(id);
    const source = evidence && ledger.sourceById.get(evidence.source);
    return source && publicBy({ date: evidence.date, known_by: source.published }, through) ? source : null;
  };
  const citi = available("citi-subsidiary");
  const moa = available("moa-bay");
  const custody = available("citi-vca-custody");
  if (citi || moa || custody) {
    const roles = node("div", null, "ce-citi-roles");
    roles.append(node("h4", "Which legal entity had each role?"));
    if (citi) {
      const graph = new URLSearchParams({ case: "cuba", entity: "citigroup", ...(through ? { through } : {}) });
      roles.append(link("Open Citigroup in the evidence graph", `?${graph}#ce-map-title`));
    }
    for (const [source, label, note] of [
      [citi, "Citigroup’s SEC filing", "Citigroup Inc. issued the stock and direct debt. Its banking subsidiary is Citibank, N.A."],
      [moa, "Sherritt’s October release", "The consent agreement names Moa Bay Mining Co. as the immediate fee counterparty. Citi’s current share, any payment to Citi and any gain for the reported security holders remain unverified."],
      [custody, "Congressional Research Service", "Citibank holds Venezuela’s Treasury-administered custody account. The deposits are sovereign proceeds. The custody contract and bank compensation remain unverified."],
    ]) {
      if (source) {
        const paragraph = node("p", note);
        paragraph.append(" ", link(label, source.url));
        roles.append(paragraph);
      }
    }
    section.append(roles);
  }
  const download = link("Reproduce the disclosure ranges in Blood", "/data/cuba-evidence/citi-disclosures-reproduction.zip");
  download.download = "";
  if (!through || through >= audit.through) section.append(download);
}
