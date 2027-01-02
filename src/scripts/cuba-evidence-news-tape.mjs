const integer = new Intl.NumberFormat("en-US");
const quantity = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const cents = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const east = new Intl.DateTimeFormat("en-US", {
  hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York",
});
const eastMinute = new Intl.DateTimeFormat("en-US", {
  hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
});
const reportNames = new Map([["wsj", "Dow Jones · Wall Street Journal"], ["nbc", "NBC · Trump interview"],
  ["ap", "AP · War Powers plans"], ["axios", "Axios · House agenda"]]);
const dollars = (micro) => money.format(micro / 1e6);
const price = (micro) => micro === null ? "No fills" : cents.format(micro / 1e4) + "¢";

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function link(text, url) {
  const el = node("a", text);
  el.href = url;
  return el;
}

function picker(label, choices, selected) {
  const name = node("label", label);
  const select = document.createElement("select");
  select.setAttribute("aria-label", label);
  for (const [value, title] of choices) select.add(new Option(title, value));
  if (choices.some(([value]) => value === selected)) select.value = selected;
  name.append(select);
  return { name, select };
}

function pricePair(row) {
  const block = node("div", null, "ce-news-prices");
  for (const [label, value] of [["Before", row.before], ["After", row.after]]) {
    const line = node("div", null, "ce-news-price");
    line.append(node("span", label), node("strong", price(value.weighted_event_price)));
    if (value.weighted_event_price !== null) {
      const track = node("span", null, "ce-news-track");
      const bar = node("span");
      track.setAttribute("aria-hidden", "true");
      bar.style.inlineSize = (value.weighted_event_price / 10000) + "%";
      track.append(bar);
      line.append(track);
    }
    block.append(line);
  }
  return block;
}

function contractCard(market, row, publicationGap) {
  const record = node("li", null, "ce-news-market");
  const afterShares = quantity.format(row.after.shares / 1e6);
  const count = integer.format(row.after.fills);
  const beforeShares = quantity.format(row.before.shares / 1e6);
  const notional = market.venue === "Kalshi" ? dollars(row.after.event_paid)
    : quantity.format(row.after.event_paid / 1e6) + " pUSD";
  record.append(node("h4", market.label), pricePair(row),
    node("p", `Before: ${beforeShares} contracts in ${integer.format(row.before.fills)} fills`), node("p",
    `${afterShares} contracts in ${count} fills after · ${notional} in taker buys of this outcome`));
  const comparison = row.references
    ? `${row.greater} of ${row.references} earlier windows had higher volume. ${row.equal} had the same volume.`
    : "This tape has no complete reference window.";
  record.append(node("p", comparison));
  if (row.omitted.fills) {
    record.append(node("p", `${integer.format(row.omitted.fills)} ${row.omitted.fills === 1 ? "fill" : "fills"} occurred during the publication ${publicationGap === 60 ? "minute" : "second"} and ${row.omitted.fills === 1 ? "is" : "are"} omitted from both sides (${quantity.format(row.omitted.shares / 1e6)} contracts).`));
  }
  const sources = node("div", null, "ce-connectivity-actions");
  sources.append(link("Contract rules", market.url), link("Public trade endpoint", market.tape));
  record.append(sources);
  return record;
}

export function renderCubaNewsTape(audit, cutoff, target) {
  if (!audit || cutoff < audit.as_of) return;
  const panel = node("section", null, "ce-market-benchmark ce-connectivity ce-news-tape");
  const heading = node("h3", "How did Cuba strike bets move on January 1?");
  heading.id = "ce-cuba-jan1-tape";
  panel.setAttribute("aria-labelledby", heading.id);
  const params = new URLSearchParams(location.search);
  const report = picker("Public report", audit.anchors.map(({ id }) => [id, reportNames.get(id)]), params.get("news"));
  const durations = [...new Set(audit.windows.map(({ minutes }) => minutes))].sort((a, b) => a - b);
  const duration = picker("Minutes on each side", durations.map((n) => [String(n), String(n)]), params.get("minutes") || "30");
  const comparison = picker("Contracts", [
    ["strike", "Six strike deadlines"],
    ["other", "Moa and Pemex"],
  ], params.get("contracts"));
  const control = node("div", null, "ce-news-controls");
  const output = node("div");
  output.id = "ce-news-tape-results";
  for (const choice of [report, duration, comparison]) {
    choice.select.setAttribute("aria-controls", output.id);
    control.append(choice.name);
  }
  panel.append(heading, node("p", "Compare traded prices and volume around the public reports. Traded prices are weighted by the number of contracts."),
    control, output);

  const methods = node("details");
  methods.append(node("summary", "How the comparison works"),
    node("p", "For strike deadlines, No in the original ceasefire contract is the outcome that a qualifying new strike occurs. The Moa and Pemex views use Yes. Trading volume counts matched contracts once. Purchase amounts are price times size, before fees."),
    node("p", "Reference windows have the same length and use up to 24 hours before the first news clock. Each contract contributes only fully covered windows. A typical comparison can include hours with few or no fills. The six deadlines overlap and can respond to the same information. Changes in price cannot identify a trader, a tip or the reason for a trade."),
    node("p", `Among ${integer.format(audit.coverage.kalshi_series)} Kalshi series, three matched the Cuba name screen. They asked about a trade deal, Mexican oil or Díaz-Canel leaving office. None of the ${audit.coverage.us_events.length} results from the Polymarket U.S. Cuba search had equivalent rules.`),
    link("Kalshi series catalog", audit.coverage.kalshi_url), node("span", " · "),
    link("Polymarket U.S. Cuba search", audit.coverage.us_url),
    node("p", "January 1 was a U.S. equity and options exchange holiday. The price comparisons here use event contracts."),
    link("U.S. equity and options holiday notice", "https://nasdaqtrader.com/TraderNews.aspx?id=UTP2026-37"));

  const links = node("div", null, "ce-connectivity-actions");
  const graph = new URLSearchParams({case: "cuba", entity: "cuba-followup-strike-contracts", through: cutoff});
  links.append(link("Follow the contracts in 3D", `?${graph}#ce-map-title`),
    link("Download the original two-report replay", "/data/cuba-evidence/cuba-january-1-tape-reproduction.zip"));
  if (audit.anchors.some(({ id }) => id === "axios")) {
    links.append(link("Download the four-report replay", "/data/cuba-evidence/cuba-congress-late-tape-replay.zip"));
  }
  panel.append(methods, links);

  function volumeOverview() {
    const chart = node("figure", null, "ce-news-overview");
    chart.append(node("figcaption", `${duration.select.value} minutes on each side across six strike deadlines`));
    const ids = new Set(audit.markets.filter((market) => market.label.startsWith("New strike")).map(({ id }) => id));
    const rows = audit.anchors.map(({ id }) => {
      const windows = audit.windows.filter((row) => row.anchor === id && ids.has(row.market) && row.minutes === Number(duration.select.value));
      return { id, values: ["before", "after"].map((side) => windows.reduce((total, row) => total + row[side].shares, 0)) };
    });
    const peak = Math.max(1, ...rows.flatMap(({ values }) => values));
    for (const { id, values } of rows) {
      const record = node("div", null, "ce-news-overview-row");
      record.dataset.selected = String(id === report.select.value);
      const button = node("button", reportNames.get(id));
      button.type = "button";
      button.setAttribute("aria-pressed", record.dataset.selected);
      button.addEventListener("click", () => {
        report.select.value = id;
        report.select.dispatchEvent(new Event("change"));
        output.querySelector(`[data-news-report="${id}"]`)?.focus({ preventScroll: true });
      });
      button.dataset.newsReport = id;
      const readout = node("div", null, "ce-news-prices");
      for (const [i, qty] of values.entries()) {
        const row = node("div", null, "ce-news-price");
        const track = node("span", null, "ce-news-track");
        track.setAttribute("aria-hidden", "true");
        const bar = node("span");
        bar.style.inlineSize = `${qty / peak * 100}%`;
        track.append(bar);
        row.append(node("span", i === 0 ? "Before" : "After"), node("strong", quantity.format(qty / 1e6)), track);
        readout.append(row);
      }
      record.append(button, readout);
      chart.append(record);
    }
    return chart;
  }

  function update() {
    const anchor = audit.anchors.find((item) => item.id === report.select.value);
    const formatter = anchor.gap === 60 ? eastMinute : east;
    const when = formatter.format(new Date(anchor.at * 1000));
    const clock = node("p", `January 1, ${when} Eastern. ${anchor.note} `, "ce-connectivity-date");
    clock.append(link("Publication record", anchor.url));
    const list = node("ol", null, "ce-news-markets");
    const rows = [];
    for (const market of audit.markets) {
      const strikeMarket = market.label.startsWith("New strike");
      if (strikeMarket !== (comparison.select.value === "strike")) continue;
      const row = audit.windows.find((window) => window.anchor === anchor.id && window.market === market.id &&
        window.minutes === Number(duration.select.value));
      rows.push(row);
      list.append(contractCard(market, row, anchor.gap));
    }
    output.replaceChildren();
    if (comparison.select.value === "strike") output.append(volumeOverview());
    output.append(clock);
    if (anchor.id === "axios" && Number(duration.select.value) >= 10) {
      const overlap = node("p", "ChartExchange lists an Axios headline about Iran at 10:57 p.m. Eastern, within this window. The feed time may differ from first publication. ");
      overlap.append(link("Headline timestamps", "https://chartexchange.com/symbol/nyse-cia/news/"));
      output.append(overlap);
    }
    if (anchor.id === "wsj" && duration.select.value === "60") {
      const news = node("p", "The Associated Press published its shipyard tour at 3:14:15 p.m. Eastern, inside this before window. ");
      news.append(link("AP report", "https://apnews.com/article/c92542bfcca78420620fc92a6e3bb33a"));
      output.append(news);
    }
    if (comparison.select.value === "strike") {
      const shares = rows.reduce((total, row) => total + row.after.shares, 0);
      const records = rows.filter((row) => row.references && row.greater === 0 && row.equal === 0).length;
      const fills = rows.reduce((total, row) => total + row.after.fills, 0);
      const paid = rows.reduce((total, row) => total + row.after.event_paid, 0);
      const text = `${quantity.format(shares / 1e6)} contracts traded in ${integer.format(fills)} fills after the report. Taker buys of No totaled ${quantity.format(paid / 1e6)} pUSD before fees. ` +
        `${records} of the ${rows.length} deadlines exceeded every reference window.`;
      output.append(node("p", text, "ce-news-totals"));
    }
    output.append(list);
  }

  for (const [key, select] of [["news", report.select], ["minutes", duration.select], ["contracts", comparison.select]]) {
    select.addEventListener("change", () => {
      const url = new URL(location.href);
      url.searchParams.set(key, select.value);
      history.replaceState(history.state, "", url);
      update();
    });
  }
  update();
  target.append(panel);
}
