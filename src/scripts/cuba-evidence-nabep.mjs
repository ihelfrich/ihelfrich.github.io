const day = new Intl.DateTimeFormat("en-US", {
  year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
});
const usd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", currencyDisplay: "symbol", minimumFractionDigits: 2,
});
const decimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatDate = (iso) => day.format(new Date(iso + "T00:00:00Z"));
const chfMillions = (value) => `CHF ${decimal.format(value / 10)} million`;

const views = [
  ["orders", "NABEP supplier orders", "nabep"],
  ["sulzer", "Sulzer and Petrocedeño", "sulzer-ag"],
  ["dredging", "Lake Maracaibo dredging", "gldd-deme-dredging"],
];

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function link(label, url) {
  const node = element("a", label);
  node.href = url;
  return node;
}

function figures(rows) {
  const list = element("dl", null, "ce-audit-figures ce-nabep-figures");
  for (const [label, text] of rows) {
    const figure = element("div");
    figure.append(element("dt", label), element("dd", text));
    list.append(figure);
  }
  return list;
}

function orderChart(orders) {
  const list = element("ul", null, "ce-nabep-bars");
  const scale = Math.max(...orders.map(({ reference_usd_millions: value }) => value));
  for (const row of orders) {
    const item = element("li");
    const amount = element("strong", `${row.qualifier} US$${row.reference_usd_millions} million`);
    const track = element("span", null, "ce-nabep-track");
    track.setAttribute("aria-hidden", "true");
    const bar = element("span");
    bar.style.inlineSize = `${row.reference_usd_millions / scale * 100}%`;
    track.append(bar);
    item.append(element("span", row.label), amount, track);
    list.append(item);
  }
  return list;
}

function accounting(data, through, route) {
  const section = document.createDocumentFragment();
  if (route === "orders" && through >= "2026-12-08") {
    section.append(element("h4", "NABEP reported more than US$1 billion in U.S. orders"), orderChart(data.orders),
      element("p", "NABEP gave five examples. The amounts describe orders and contracts. The release gives no breakdown of cash paid or profits earned."));
  }
  if (route === "sulzer" && data.annual_dividends && through >= "2026-02-26") {
    const balance = data.annual_dividends;
    section.append(element("h4", "Sulzer’s 2025 dividend balance"), figures([
      ["Opening balance", chfMillions(balance.opening)], ["New unpaid dividends", chfMillions(balance.unpaid)],
      ["Less the Tiwel loan settlement", chfMillions(balance.settlement)], ["Year-end balance", chfMillions(balance.ending)],
    ]));
    if (data.interim_dividends && through >= "2026-07-28") {
      const interim = data.interim_dividends;
      section.append(element("h4", "Sulzer’s June 2026 dividend balance"), figures([
        ["Opening balance", chfMillions(interim.opening)],
        ["New unpaid dividends", chfMillions(interim.unpaid)],
        ["June 30 balance", chfMillions(interim.ending)],
      ]));
    }
  }
  if (route === "dredging" && data.matched_transfer && data.matched_transfer.known_by <= through) {
    const transfer = data.matched_transfer;
    section.append(element("h4", "One transfer matched in two FEC filings"), figures([
      ["Great Lakes PAC to Saltchuk PAC", "US" + usd.format(transfer.amount_cents / 100)],
      ["Great Lakes PAC ending cash", "US" + usd.format(transfer.sender_ending_cents / 100)],
    ]), element("p", `The committees both reported the ${formatDate(transfer.date)} payment. The second filing became public ${formatDate(transfer.known_by)}.`));
  }
  return section;
}

function marketPanel(data, route, through) {
  const markets = data.markets.filter((market) => market.route === route &&
    market.windows.some((window) => window.last_session <= through));
  if (!markets.length) return document.createDocumentFragment();

  const panel = element("section", null, "ce-nabep-market");
  const signed = new Intl.NumberFormat("en-US", {
    signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  const integer = new Intl.NumberFormat("en-US");
  const controls = element("div", null, "ce-nabep-market-controls");
  const eventLabel = element("label", "Market event");
  const event = document.createElement("select");
  for (const row of markets) event.add(new Option(formatDate(row.event_date), row.id));
  eventLabel.append(event);
  const horizonLabel = element("label", "Trading window");
  const horizon = document.createElement("select");
  horizonLabel.append(horizon);
  controls.append(eventLabel, horizonLabel);
  const results = element("div");
  results.setAttribute("aria-live", "polite");
  const caption = element("p", "Returns start at the preceding close. The comparison uses 40 earlier windows of the same length. Three-session windows overlap. These historical prices cannot isolate the effect of the announcement.");
  panel.append(element("h4", "What traded around the announcements?"), controls, results, caption);

  function updateResult() {
    const market = markets.find((row) => row.id === event.value);
    const window = market.windows.find((row) => String(row.horizon) === horizon.value);
    if (!window) return;
    const dateLine = element("p", `From the ${formatDate(window.baseline)} close to the ${formatDate(window.last_session)} close`,
      "ce-nabep-date");
    const reported = figures([
      [market.symbol + " close-to-close", signed.format(window.result.stock_pct) + "%"],
      [market.benchmark + " close-to-close", signed.format(window.result.benchmark_pct) + "%"],
      ["Difference", signed.format(window.result.gap_pp) + " pp"],
      ["Shares traded", integer.format(window.result.volume)],
      ["Earlier windows with as much volume", `${window.volume_at_least} of ${window.references}`],
      ["Earlier windows with as large an absolute gap", `${window.gap_at_least} of ${window.references}`],
    ]);
    const links = element("p", null, "ce-nabep-market-sources");
    links.append(link("Share prices and volume", market.price_url), link(market.benchmark + " levels", market.index_url));
    results.replaceChildren(element("strong", market.label), dateLine, reported, links);
  }

  function updateHorizons() {
    const market = markets.find((row) => row.id === event.value);
    const prior = horizon.value;
    horizon.replaceChildren();
    for (const window of market.windows.filter((row) => row.last_session <= through)) {
      horizon.add(new Option(window.horizon === 1 ? "1 session" : `${window.horizon} sessions`, window.horizon));
    }
    if (Array.from(horizon.options, (option) => option.value).includes(prior)) horizon.value = prior;
    updateResult();
  }

  event.addEventListener("change", updateHorizons);
  horizon.addEventListener("change", updateResult);
  updateHorizons();
  return panel;
}

function records(entries) {
  const list = element("ol", null, "ce-citation-rows ce-nabep-records");
  for (const row of entries) {
    const record = element("li");
    const observed = ["nabep-pdvsa-offtake-denominator", "gldd-nasdaq-trading-dates"].includes(row.id);
    const dates = row.date === row.known_by ? formatDate(row.date) :
      `${formatDate(row.date)} · ${observed ? "Observed" : "Public"} ${formatDate(row.known_by)}`;
    record.append(element("h4", row.label), element("p", dates, "ce-nabep-date"),
      element("p", row.detail), link(row.locator, row.url));
    list.append(record);
  }
  return list;
}

export function renderNabepSuppliers(data, through, container) {
  if (!data) return;
  const cutoff = through || data.through;
  const available = data.entries.filter(({ date, known_by }) => date <= cutoff && known_by <= cutoff);
  const options = views.filter(([route]) => available.some((row) => row.route === route));
  if (!options.length) return;

  const section = element("section", null, "ce-market-benchmark ce-nabep");
  section.setAttribute("aria-labelledby", "ce-nabep-suppliers");
  const heading = element("h3", "Who could receive money from NABEP?");
  heading.id = "ce-nabep-suppliers";
  const label = element("label", "Follow a record");
  const select = document.createElement("select");
  for (const [key, title] of options) {
    const name = key === "dredging" && cutoff < "2026-11-23" ? "Great Lakes and Saltchuk"
      : key === "sulzer" && cutoff < "2026-11-16" ? "Ownership and dividend records" : title;
    const option = element("option", name);
    option.value = key;
    select.append(option);
  }
  const requested = new URLSearchParams(location.search).get("supplier");
  if (options.some(([route]) => route === requested)) select.value = requested;
  label.append(select);
  const output = element("div");
  output.id = "ce-nabep-figures";
  select.setAttribute("aria-controls", output.id);
  const snapshot = link("Download the Blood reproduction", "/data/cuba-evidence/nabep-supplier-reproduction.zip");
  section.append(heading, element("p", "Follow the public orders, ownership filings and named agreements by the date each became known."),
    label, output);
  if (cutoff >= data.through) section.append(snapshot);

  function update() {
    const [route, , entity] = options.find(([key]) => key === select.value);
    const entries = available.filter((row) => row.route === route).toReversed();
    output.replaceChildren(accounting(data, cutoff, route), marketPanel(data, route, cutoff));
    const graphEntry = entries.find((row) => ({
      orders: row.id === "nabep-december-orders-record" || row.id === "nabep-october-operating-handoff",
      sulzer: row.id === "sulzer-tiwel-vekselberg-ownership",
      dredging: row.id === "incanal-lake-maracaibo-agreement",
    })[route]);
    if (graphEntry) {
      const search = new URLSearchParams({ case: "venezuela", entity, through: cutoff });
      const graph = element("p", null, "ce-nabep-graph");
      graph.append(link(`Explore ${select.selectedOptions[0].textContent} in 3D`, `?${search}#ce-map-title`));
      output.append(graph);
    }
    output.append(records(entries));
  }

  select.addEventListener("change", () => {
    const url = new URL(location.href);
    url.searchParams.set("supplier", select.value);
    history.replaceState(history.state, "", url);
    update();
  });
  update();
  container.append(section);
}
