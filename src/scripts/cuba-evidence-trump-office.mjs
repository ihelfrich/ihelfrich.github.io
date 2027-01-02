const root = "/data/cuba-evidence/";
const formatNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });
const price = (value) => value === null ? "No trades" : `${formatNumber.format(value / 100)}¢`;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, href) {
  const node = el("a", text);
  node.href = href;
  return node;
}

function picker(text, target) {
  const label = el("label", text);
  const select = el("select");
  select.setAttribute("aria-controls", target);
  label.append(select);
  return { label, select };
}

function options(select, values, preference) {
  select.replaceChildren(...values.map(([value, text]) => new Option(text, value)));
  if (values.some(([value]) => preference === value)) select.value = preference;
}

function renderWindowPrices(parent, before, after, largest) {
  const summary = el("div", null, "ce-news-prices");
  for (const [label, stats] of [["Before", before], ["After", after]]) {
    const row = el("div", null, "ce-office-window-line");
    row.append(el("span", label), el("strong", price(stats.weighted_yes)),
      el("span", `${formatNumber.format(stats.quantity / 1_000_000)} contracts · ${stats.count} ${stats.count === 1 ? "print" : "prints"}`));
    const track = el("span", null, "ce-news-track ce-office-volume");
    const fill = el("span");
    track.setAttribute("aria-hidden", "true");
    fill.style.inlineSize = `${100 * stats.quantity / largest}%`;
    track.append(fill);
    row.append(track);
    summary.append(row);
  }
  parent.append(summary);
}

function dailyRows(market, through) {
  const disclosure = el("details", null, "ce-office-daily");
  disclosure.append(el("summary", "Daily trades and coverage"));
  const wrapper = el("div", null, "ce-office-table-wrap");
  wrapper.setAttribute("role", "region");
  wrapper.setAttribute("aria-label", `${market.venue} daily trades`);
  wrapper.tabIndex = 0;
  const table = el("table");
  table.append(el("caption", "Observed executions by Eastern date"));
  const head = el("tr");
  for (const text of ["Date", "Coverage", "Contracts", "Last Yes price"]) {
    const th = el("th", text);
    th.scope = "col";
    head.append(th);
  }
  const thead = el("thead");
  thead.append(head);
  const tbody = el("tbody");
  for (const day of market.daily.filter(({ label }) => label <= through)) {
    const label = dayFormat.format(new Date(`${day.label}T00:00:00Z`));
    const date = el("th", label);
    date.scope = "row";
    const pastDeadline = market.label === "By December 31, 2026" && day.label >= "2027-01-01";
    const full = day.end - day.start === 86_400;
    const hours = `${timeFormat.format(new Date(day.start * 1000))}–${timeFormat.format(new Date(day.end * 1000))}`;
    const row = el("tr");
    row.append(date, el("td", pastDeadline ? "After deadline" : full ? "Full day" : hours), el("td", formatNumber.format(day.totals.quantity / 1_000_000)),
      el("td", price(day.totals.last_yes)));
    tbody.append(row);
  }
  table.append(thead, tbody);
  wrapper.append(table);
  disclosure.append(wrapper);
  return disclosure;
}

function comparisonCard(market, row, through, largest) {
  const card = el("article", null, "ce-office-comparison");
  card.append(el("h4", market.venue), el("p", market.rule, "ce-office-terms"));
  if (market.key.startsWith("KXTRUMPREMOVE")) {
    card.append(el("p", "Kalshi requires the president to be in office on the day of the Senate vote.", "ce-record-meta"));
  }
  renderWindowPrices(card, row.before, row.after, largest);
  let volume = "One exchange session is available here. No same-clock reference nights.";
  if (row.reference_nights) {
    volume = row.after.count === 0 ? `No trades after the statement. ${row.reference_nights} reference nights.`
      : `${row.reference_volume_at_least_after} of ${row.reference_nights} prior nights matched or exceeded the later volume.`;
  }
  card.append(el("p", volume, "ce-record-meta"));
  if (row.price_pairs > 0 && row.absolute_change !== null && row.before.count > 0 && row.after.count > 0) {
    card.append(el("p", `${row.reference_change_at_least} of ${row.price_pairs} prior nights with prices on both sides had an absolute price move at least as large.`, "ce-record-meta"));
  }
  const sources = el("div", null, "ce-connectivity-actions");
  sources.append(link("Contract rules", market.url), link("Trade source", market.source));
  card.append(dailyRows(market, through), sources);
  return card;
}

export function renderTrumpOffice(data, through, target) {
  if (!data) return;
  const section = el("section", null, "ce-market-benchmark ce-connectivity");
  const heading = el("h3", "How did bets on Trump’s tenure move?");
  heading.id = "ce-trump-office-markets";
  section.setAttribute("aria-labelledby", heading.id);
  const results = el("div", null, "ce-office-comparison-grid");
  results.id = "ce-office-contract-results";
  const outcomes = new Map([["house", "House impeachment"], ["removal", "Impeachment and removal"], ["departure", "Early departure"]]);
  const termKey = (label) => ({ "By December 31, 2027":"dec27", "By June 30, 2027":"jun27", "By December 31, 2026":"dec26", "Through his term":"term" })[label];
  const params = new URLSearchParams(location.search);
  const outcome = picker("Political outcome", results.id);
  const deadline = picker("Contract deadline", results.id);
  const interval = picker("Minutes each side", results.id);
  options(outcome.select, [...outcomes], params.get("officeoutcome"));
  options(interval.select, [["15","15 minutes"], ["60","60 minutes"], ["120","120 minutes"]], params.get("officeminutes") ?? "120");
  function setDeadlines(preference) {
    const available = data.markets.filter(({ group }) => group === outcomes.get(outcome.select.value));
    const labels = [...new Set(available.map(({ label }) => label))];
    options(deadline.select, labels.map((label) => [termKey(label), label]), preference ?? "dec27");
  }
  const network = link("Inspect the evidence network", "");
  function draw(remember = false) {
    const graph = new URLSearchParams({ case: "cuba", entity: "donald-trump", through });
    if (outcome.select.value === "house") graph.set("item", "cuba-office-kalshi-impeachment");
    if (outcome.select.value === "removal") graph.set("item", "cuba-office-kalshi-removal");
    network.href = "?" + graph + "#ce-map-title";
    const matching = data.markets.filter(({ group, label }) => group === outcomes.get(outcome.select.value) && termKey(label) === deadline.select.value);
    const rows = matching.map((market) => ({ market, row: market.comparisons.find(({ minutes }) => minutes === Number(interval.select.value)) }));
    const largest = Math.max(1, ...rows.flatMap(({ row }) => [row.before.quantity, row.after.quantity]));
    results.replaceChildren(...rows.map(({ market, row }) => comparisonCard(market, row, through, largest)));
    if (remember) {
      const url = new URL(location.href);
      url.searchParams.set("officeoutcome", outcome.select.value);
      url.searchParams.set("officedeadline", deadline.select.value);
      url.searchParams.set("officeminutes", interval.select.value);
      history.replaceState(history.state, "", url);
    }
  }
  const controls = el("div", null, "ce-auto-controls ce-office-controls");
  controls.append(outcome.label, deadline.label, interval.label);
  outcome.select.addEventListener("change", () => {
    setDeadlines(deadline.select.value);
    draw(true);
  });
  for (const item of [deadline, interval]) item.select.addEventListener("change", () => draw(true));
  setDeadlines(params.get("officedeadline"));
  draw();
  const references = el("div", null, "ce-connectivity-actions");
  const replay = link("Download the Blood replay", root + "trump-office-markets-replay.zip");
  replay.download = "";
  references.append(network, link("Kalshi’s December 28 report", "https://news.kalshi.com/p/trump-impeachment-odds-cuba-strikes"));
  if (through >= data.as_of) {
    references.append(link("Download the audit data", root + "trump-office-markets-audit.json"), replay);
  }
  section.append(heading,
    el("p", "Compare volume-weighted Yes execution prices around the 2:08:03 a.m. Eastern statement on December 28. The comparison omits the statement second and uses the same clock on December 14–27 for the reference nights."),
    controls, el("p", "Volume bars share a scale across the markets shown.", "ce-record-meta"), results,
    el("p", "These contracts settle on political outcomes. Their prints measure trading at the venue and do not identify account holders or establish what caused a price change.", "ce-note"),
    references);
  target.append(section);
}
