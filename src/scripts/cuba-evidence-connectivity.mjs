const fullDate = new Intl.DateTimeFormat("en-US", {
  year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
});
const count = new Intl.NumberFormat("en-US");
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const date = (value) => fullDate.format(new Date(value + "T00:00:00Z"));

const views = [
  ["proposal", "The U.S. offer"],
  ["authority", "Licenses and operating authority"],
  ["business", "Customers, payments and holdings"],
  ["comparison", "Earlier telecom cases"],
];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, href) {
  const node = element("a", text);
  node.href = href;
  return node;
}

function numbers(rows) {
  const list = element("dl", null, "ce-audit-figures ce-connectivity-figures");
  for (const [label, value] of rows) {
    const item = element("div");
    item.append(element("dt", label), element("dd", value));
    list.append(item);
  }
  return list;
}

function calendar(data, cutoff) {
  const days = data.calendar.filter((row) => row.date <= cutoff);
  if (!days.length) return document.createDocumentFragment();

  const region = element("section", null, "ce-connectivity-calendar");
  const heading = element("h4", "Find the relevant Treasury reporting dates");
  const label = element("label", "Hypothetical day an eligible provider began service");
  const input = document.createElement("input");
  input.type = "date";
  input.min = days[0].date;
  input.max = days.at(-1).date;
  input.value = input.min;
  label.append(input);
  const result = element("div");
  result.setAttribute("aria-live", "polite");
  const source = link("Treasury’s reporting rule, § 515.542(g)",
    "https://www.ecfr.gov/current/title-31/subtitle-B/chapter-V/part-515/subpart-E/section-515.542#p-515.542(g)");
  region.append(heading, element("p", "Choose a date to find the notice and semiannual payment report to look for. This example assumes a nonbank provider subject to U.S. jurisdiction relying on § 515.542(b), (c) or (d). The dates do not establish that service began."),
    label, result, source);

  function update() {
    const row = days.find((day) => day.date === input.value);
    result.replaceChildren();
    if (!row) {
      result.append(element("p", "Choose a date within the evidence window."));
      return;
    }
    result.append(numbers([
      ["Start notification due", date(row.notice_by)],
      ["First payment report due", date(row.payments_report_by)],
    ]), element("p", `That report covers related payments to Cuba or a third country from ${date(row.period_start)} through ${date(row.period_end)}. It may help trace outgoing payments by a covered provider.`));
  }

  input.addEventListener("input", update);
  update();
  return region;
}

function procurement(data) {
  const region = element("section", null, "ce-connectivity-calendar");
  region.append(element("h4", "The federal buying records we checked"), numbers([
    ["State Department contracts mentioning Starlink", String(data.state_related_starlink_awards)],
    ["With Cuba coded as the place of performance", String(data.cuba_located_state_related_starlink_awards)],
    ["Direct State Department awards to SpaceX", String(data.state_related_direct_spacex_awards)],
    ["Direct SpaceX awards with Cuba coded as the place of performance", String(data.cuba_located_direct_spacex_awards)],
    ["Cuba-coded prime contracts under network services code DG11", String(data.cuba_coded_dg11_awards)],
  ]), element("p", `USAspending award search from ${date(data.start)} to ${date(data.end)}. The first two searches cover contracts funded or awarded by State. Fourteen contracts met both search criteria, leaving 52 distinct awards across the two lists. None listed Cuba as the primary place of performance. Service may reach other locations. This search covers reported prime contracts and does not reach private subscriber bills or every subcontract.`));
  const example = element("p", `A comparable Starlink purchase for the U.S. embassy in Ashgabat recorded ${usd.format(data.foreign_example_obligation_cents / 100)} in obligations. The public award gives ${data.foreign_example_outlay_cents === null ? "no outlay figure" : usd.format(data.foreign_example_outlay_cents / 100) + " in outlays"}.`);
  region.append(example, link("USAspending award for Ashgabat", data.foreign_example_url));
  return region;
}

function giftTotals(gifts) {
  const block = element("section", null, "ce-connectivity-calendar");
  const total = gifts.reduce((sum, gift) => sum + gift.class_a_shares, 0);
  const rows = gifts.map((gift) => [`Reported gift on ${date(gift.date)}`, count.format(gift.class_a_shares) + " shares"]);
  if (gifts.length > 1) rows.push(["Total shares in these Form 4 gifts", count.format(total)]);
  block.append(element("h4", "SpaceX shares reported as charitable gifts"),
    numbers(rows), element("p", "The Form 4 figures describe gifts from the trust. The filings give no amount received by the president and no Cuba revenue."));
  return block;
}

function recordList(rows) {
  const list = element("ol", null, "ce-citation-rows ce-connectivity-records");
  for (const row of rows) {
    const item = element("li");
    const dates = row.date === row.known_by ? date(row.date) :
      `${date(row.date)} · Published ${date(row.known_by)}`;
    item.append(element("h4", row.label), element("p", dates, "ce-connectivity-date"),
      element("p", row.observation), element("p", row.qualification), link(row.locator, row.url));
    list.append(item);
  }
  return list;
}

export function renderConnectivity(data, through, target) {
  if (!data) return;
  const cutoff = through || data.through;
  const available = data.records.filter((row) => row.date <= cutoff && row.known_by <= cutoff);
  if (!available.length) return;

  const panel = element("section", null, "ce-market-benchmark ce-connectivity");
  panel.setAttribute("aria-labelledby", "ce-starlink-access");
  const heading = element("h3", "Could Starlink sell service in Cuba?");
  heading.id = "ce-starlink-access";
  const label = element("label", "Follow the evidence");
  const selector = document.createElement("select");
  const shown = views.filter(([key]) => available.some((row) => row.lane === key));
  for (const [key, name] of shown) selector.add(new Option(name, key));
  const requested = new URLSearchParams(location.search).get("connectivity");
  if (shown.some(([lane]) => lane === requested)) selector.value = requested;
  label.append(selector);
  const output = element("div");
  output.id = "ce-connectivity-records";
  selector.setAttribute("aria-controls", output.id);
  panel.append(heading, element("p", "Trace the proposal from permission to offer service through the records that could establish a payment."),
    label, output);
  if (cutoff >= data.through) panel.append(link("Download the Blood reproduction", "/data/cuba-evidence/starlink-access-reproduction.zip"));

  function render() {
    const view = selector.value;
    const matching = available.filter((row) => row.lane === view).toReversed();
    output.replaceChildren();
    if (view === "authority") output.append(calendar(data, cutoff));
    if (view === "business") {
      if (data.coverage && data.coverage.known_by <= cutoff) output.append(procurement(data.coverage));
      const gifts = data.gifts.filter((gift) => gift.known_by <= cutoff);
      if (gifts.length) output.append(giftTotals(gifts));
    }

    if (view !== "comparison" && available.some((row) => row.id === "cuba-starlink-state-confirmation")) {
      const graphEntity = view === "business" && available.some((row) => row.id === "cuba-krey-starlink-customer-claim")
        ? "krey-networks" : "starlink";
      const params = new URLSearchParams({ case: "cuba", entity: graphEntity, through: cutoff });
      const graph = element("div", null, "ce-connectivity-actions");
      graph.append(link("Follow these relationships in 3D", `?${params}#ce-map-title`));
      if (view === "business" && available.some((row) => row.id === "cuba-spacex-market-dec28")) {
        const market = new URLSearchParams({ case: "cuba", view: "data", through: cutoff });
        graph.append(link("Open the SpaceX strike market comparison", `?${market}#ce-spacex-strike`));
      }
      output.append(graph);
    }
    output.append(recordList(matching));
  }

  selector.addEventListener("change", () => {
    const url = new URL(location.href);
    url.searchParams.set("connectivity", selector.value);
    history.replaceState(history.state, "", url);
    render();
  });
  render();
  target.append(panel);
}
