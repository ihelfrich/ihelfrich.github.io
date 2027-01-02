import { renderDolomiteLiquidity } from "./cuba-evidence-liquidity.mjs";
import { renderDolomiteCollateral } from "./cuba-evidence-dolomite.mjs";
const figuresClass = "ce-audit-figures ce-connectivity-figures";
const number = new Intl.NumberFormat("en-US");
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const quote = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 8 });
const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const eastern = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York", timeZoneName: "short" });
const pct = (basisPoints) => (basisPoints > 0 ? "+" : "") + (basisPoints / 100).toFixed(2) + "%";
const day = (date) => dateLabel.format(new Date(date + "T00:00:00Z"));
const utcDay = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);
const aifcSource = "https://chartexchange.com/symbol/nasdaq-aifc/historical/";
const coinbaseSource = "https://api.exchange.coinbase.com/products/WLFI-USD/candles?granularity=86400&start=2026-11-20T00%3A00%3A00Z&end=2027-01-01T00%3A00%3A00Z";

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(label, href) {
  const node = el("a", label);
  node.href = href;
  return node;
}

function picker(title, choices, wanted) {
  const label = el("label", title);
  const field = document.createElement("select");
  field.setAttribute("aria-label", title);
  for (const [id, name] of choices) field.add(new Option(name, id));
  if (choices.some(([id]) => id === wanted)) field.value = wanted;
  label.append(field);
  return { label, field };
}

function figure(items) {
  const box = el("dl", null, figuresClass);
  for (const [name, value] of items) {
    const item = el("div");
    item.append(el("dt", name), el("dd", value));
    box.append(item);
  }
  return box;
}

function records(items) {
  const list = el("ol", null, "ce-citation-rows ce-connectivity-records");
  for (const row of items.toReversed()) {
    const item = el("li");
    item.append(el("h4", row.label));
    const known = row.date < row.known_by ? " · Source " + day(row.known_by) : "";
    item.append(el("p", day(row.date) + known, "ce-connectivity-date"), el("p", row.observation),
      el("p", row.qualification, "ce-connectivity-date"), link(row.locator, row.url));
    list.append(item);
  }
  return list;
}

function updateParam(key, value) {
  const url = new URL(location.href);
  url.searchParams.set(key, value);
  history.replaceState(null, "", url);
}

function stock(audit, cutoff, params) {
  const block = el("section", null, "ce-connectivity-calendar");
  block.append(el("h4", "AI Financial trading by session"));
  const active = audit.events.filter((event) => event.known_by <= cutoff && event.day <= cutoff);
  if (!active.length) {
    block.append(el("p", "The first equity comparison in this tool begins November 30, 2026."));
    return block;
  }
  const selected = picker("Equity event", active.map((event) => [event.id, event.label]), params.get("wl-event") || "gift");
  const width = picker("Trading sessions", [], null);
  const controls = el("div", null, "ce-hedge-controls");
  controls.append(selected.label, width.label);
  const output = el("div");
  output.setAttribute("aria-live", "polite");
  function draw() {
    const event = active.find((entry) => entry.id === selected.field.value);
    const row = audit.stocks.find((entry) => entry.id === event.id && String(entry.sessions) === width.field.value);
    output.replaceChildren(el("p", `${day(event.day)} to ${day(row.through)}. ${event.note}`),
      figure([["AIFC return", pct(row.stock_bps)], ["Coinbase stock", pct(row.coin_bps)], ["Russell 2000 ETF", pct(row.iwm_bps)],
        ["AIFC closing price", quote.format(row.close / 10000)], ["AIFC shares traded", number.format(row.shares)],
        ["Prior windows with higher volume", `${row.higher} of ${row.references}`]]),
      el("p", `${row.tied} prior windows had equal volume. Comparisons use price returns from the previous close and overlapping windows within 30 preceding sessions. AIFC prices and share volumes use a common post-split unit.`, "ce-connectivity-date"));
  }
  function refresh(wanted) {
    const windows = audit.stocks.filter((row) => row.id === selected.field.value && row.through <= cutoff);
    width.field.replaceChildren(...windows.map((row) =>
      new Option(row.sessions === 1 ? "1 session" : `${row.sessions} sessions`, row.sessions)));
    if (windows.some((row) => String(row.sessions) === wanted)) width.field.value = wanted;
    draw();
  }
  selected.field.addEventListener("change", () => {
    updateParam("wl-event", selected.field.value);
    refresh(width.field.value);
  });
  width.field.addEventListener("change", () => {
    updateParam("wl-sessions", width.field.value);
    draw();
  });
  refresh(params.get("wl-sessions"));
  const sources = el("p", null, "ce-connectivity-actions");
  sources.append(link("AIFC sessions", aifcSource),
    link("COIN sessions", "https://chartexchange.com/symbol/nasdaq-coin/historical/"),
    link("IWM sessions", "https://chartexchange.com/symbol/nyse-iwm/historical/"),
    link("Independent AIFC comparison", "https://www.morningstar.com/stocks/xnas/aifc/historical-data"));
  block.append(controls, output, sources);
  return block;
}

function sparkline(marks, selected) {
  const canvas = el("canvas", null, "ce-wl-price-chart");
  canvas.width = 800;
  canvas.height = 180;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "WLFI price history. Change the UTC daily close to inspect the series numerically.");
  const paint = canvas.getContext("2d");
  const highest = Math.max(...marks.map((row) => row.price));
  const y = (m) => 162 - 144 * m.price / highest;
  const x = (i) => 14 + i * 772 / Math.max(1, marks.length - 1);
  requestAnimationFrame(() => {
    if (!canvas.isConnected || !paint) return;
    const style = getComputedStyle(canvas);
    paint.strokeStyle = style.getPropertyValue("--ce-line").trim() || "#64758a";
    paint.lineWidth = 1;
    for (const line of [18, 90, 162]) {
      paint.beginPath();
      paint.moveTo(14, line);
      paint.lineTo(786, line);
      paint.stroke();
    }
    paint.strokeStyle = style.getPropertyValue("--ce-documented").trim() || "#66c5c0";
    paint.lineWidth = 4;
    paint.lineJoin = "round";
    paint.beginPath();
    marks.forEach((row, index) => {
      if (index === 0) paint.moveTo(x(index), y(row));
      else paint.lineTo(x(index), y(row));
    });
    paint.stroke();
    const index = marks.indexOf(selected);
    paint.fillStyle = style.getPropertyValue("--ce-selected").trim() || "#f7d294";
    paint.beginPath();
    paint.arc(x(index), y(selected), 7, 0, 2 * Math.PI);
    paint.fill();
  });
  return canvas;
}

function treasury(audit, cutoff, params) {
  const group = el("section", null, "ce-connectivity-calendar");
  const t = audit.treasury;
  if (cutoff < "2026-11-12") return group;
  group.append(el("h4", "AI Financial’s disclosed treasury"),
    figure([["WLFI tokens at September close", number.format(t.fixed_tokens)], ["Cost implied by exact token count", dollars.format(t.cash_cost_dollars)],
      ["Stated noncash token value", dollars.format(t.placement_value_dollars)], ["September fair value", dollars.format(t.stated_fair_dollars)],
      ["Corporate cash", dollars.format(t.stated_cash_dollars)], ["World Liberty loan draw", dollars.format(t.loan_dollars)],
      ["WLFI pledged under the loan by September 26", number.format(t.loan_pledged)], ["WLFI moved after the Concrete margin call", number.format(t.concrete_transfer)]]),
    el("p", "World Liberty also held 1 million pre-split AIFC shares. The September filing identifies 99 million shares covered by contracted pre-funded warrants still unissued at quarter-end and 20 million shares under a separate lead investor warrant issue."));
  group.append(el("h4", "Where the September treasury was held"),
    figure([["Concrete collateral mark", dollars.format(t.concrete_collateral_dollars)],
      ["Other pledged WLFI", dollars.format(t.other_collateral_dollars)],
      ["Reported unpledged WLFI", dollars.format(t.unpledged_dollars)],
      ["Segregated tranche within unpledged", dollars.format(t.segregated_dollars)],
      ["Total pledged WLFI", dollars.format(t.pledged_dollars)],
      ["Pledged share of reported value", (t.pledged_bps / 100).toFixed(2) + "%"]]),
    el("p", "The pledged share uses the filing’s rounded line items. The segregated tranche had its own release conditions.", "ce-connectivity-date"));
  const marks = audit.marks.filter((row) => row.date <= cutoff);
  if (!marks.length) return group;
  const priceDay = picker("UTC daily close", [...marks].reverse().map((row) => [row.date, day(row.date)]), params.get("wl-date"));
  const output = el("div");
  output.setAttribute("aria-live", "polite");
  function draw() {
    const selected = marks.find((row) => row.date === priceDay.field.value);
    output.replaceChildren(sparkline(marks, selected), figure([
      ["Coinbase WLFI-USD close", quote.format(selected.price / 100000000)],
      ["Value using September token count", dollars.format(selected.fixed_mark_dollars)],
      ["Tokens traded on Coinbase", number.format(selected.volume)],
    ]));
  }
  priceDay.field.addEventListener("change", () => {
    updateParam("wl-date", priceDay.field.value);
    draw();
  });
  draw();
  group.append(el("h4", "What would the same token count be worth later?"), priceDay.label, output,
    el("p", "The model holds September’s reported units fixed and applies a Coinbase closing price. It leaves later balances, collateral releases and executable sale proceeds open.", "ce-connectivity-date"),
    link("Coinbase daily candles", coinbaseSource));
  return group;
}

function spot(audit, cutoff, params) {
  const rows = audit.spot.filter((row) => utcDay(row.finish - 1) <= cutoff);
  if (!rows.length) return document.createDocumentFragment();
  const group = el("section", null, "ce-connectivity-calendar");
  const width = picker("Spot hours on each side", rows.map((row) => [String(row.hours), row.hours === 1 ? "1 hour" : row.hours + " hours"]), params.get("wl-spot-hours") || "3");
  const output = el("div");
  output.setAttribute("aria-live", "polite");
  const first = audit.clocks.find((clock) => clock.id === "gift");
  function draw() {
    const row = rows.find((entry) => String(entry.hours) === width.field.value);
    output.replaceChildren(figure([["WLFI before", pct(row.wlfi_before_bps)], ["WLFI after", pct(row.wlfi_after_bps)],
      ["Bitcoin before", pct(row.btc_before_bps)], ["Bitcoin after", pct(row.btc_after_bps)],
      ["WLFI volume before", number.format(row.tokens_before)], ["WLFI volume after", number.format(row.tokens_after)]]),
      el("p", `The hour containing the AP posting is excluded from both windows. Coinbase reported ${number.format(row.excluded_hour_tokens)} WLFI traded in that hour.`, "ce-connectivity-date"));
  }
  width.field.addEventListener("change", () => { updateParam("wl-spot-hours", width.field.value); draw(); });
  draw();
  group.append(el("h4", "Coinbase spot around AP’s confirmation"),
    el("p", `AP published at ${eastern.format(first.at * 1000)}. Its report followed the Journal’s earlier account.`),
    width.label, output, link("AP’s report", "https://apnews.com/article/fbdfe5a466c5b2edd042b62290bac7ed"));
  return group;
}

function prediction(audit, cutoff, params) {
  const group = el("section", null, "ce-connectivity-calendar");
  group.append(el("h4", "Polymarket tape around public disclosures"));
  const windows = audit.predictions;
  const clocks = audit.clocks.filter((clock) => utcDay(clock.at + 7200) <= cutoff);
  if (!clocks.length) {
    group.append(el("p", "The first tape window becomes available on December 23."));
    return group;
  }
  const clock = picker("Public disclosure", clocks.map((row) => [row.id, row.label]), params.get("wl-clock"));
  const market = picker("Polymarket contract", audit.markets.filter((row) => utcDay(row.start) <= cutoff).map((row) => [row.id,row.label]),
    params.get("wl-contract") || "coinbase-delists-wlfi-by-march-31-2027");
  const width = picker("Tape hours on each side", [], null);
  const output = el("div");
  output.setAttribute("aria-live", "polite");
  function draw() {
    const event = clocks.find((row) => row.id === clock.field.value);
    const contract = audit.markets.find((row) => row.id === market.field.value);
    const row = windows.find((entry) => entry.clock === event.id && entry.id === contract.id && String(entry.hours) === width.field.value);
    const obs = (side) => !side.fills ? "No fills" : `${number.format(side.fills)} · ${(side.mean_yes / 10000).toFixed(2)}¢`;
    const coverage = (s) => s ? number.format(s / 60) + " minutes" : "Closed";
    const rule = contract.group === "price"
      ? "This contract used Binance WLFI/USDT one-minute price barriers, with a specified CoinGecko fallback."
      : "This contract concerns the named exchange’s WLFI listing.";
    output.replaceChildren(el("p", `${eastern.format(event.at * 1000)}. ${rule}`), figure([
      ["Before · fills and mean Yes price", obs(row.before)], ["After · fills and mean Yes price", obs(row.after)],
      ["Before · trading window", coverage(row.eligible_before_seconds)], ["After · trading window", coverage(row.eligible_after_seconds)],
    ]), el("p", `${row.event_second.fills} fills fell in the publication second. Mean Yes-equivalent prices are weighted by shares.`, "ce-connectivity-date"),
    link("Contract rules and market", contract.url));
    if (contract.outcome && utcDay(contract.close) <= cutoff) output.append(el("p", "Exchange result: " + contract.outcome + "."));
  }
  function refresh(wanted) {
    const event = clocks.find((row) => row.id === clock.field.value);
    const hours = [2,12,24].filter((duration) => utcDay(event.at + duration * 3600) <= cutoff);
    width.field.replaceChildren(...hours.map((duration) => new Option(duration + " hours", duration)));
    if (hours.some((duration) => String(duration) === wanted)) width.field.value = wanted;
    draw();
  }
  clock.field.addEventListener("change", () => { updateParam("wl-clock", clock.field.value); refresh(width.field.value); });
  market.field.addEventListener("change", () => { updateParam("wl-contract", market.field.value); draw(); });
  width.field.addEventListener("change", () => { updateParam("wl-tape-hours", width.field.value); draw(); });
  refresh(params.get("wl-tape-hours") || "24");
  const controls = el("div", null, "ce-hedge-controls");
  controls.append(clock.label, market.label, width.label);
  group.append(controls, output);
  if (cutoff >= audit.as_of) {
    group.append(el("p", "Across 13 international contracts, five fills followed AP’s report within 24 hours and zero preceded it. The five trades concerned Coinbase and OKX listings. The Kalshi WLFI contract found in the series search closed in September 2025. The U.S. Polymarket name searches returned no exact match in the inspected results.", "ce-connectivity-date"));
  }
  return group;
}

export function renderWorldLiberty(audit, cutoff, target, collateral, liquidity) {
  const group = el("section", null, "ce-connectivity");
  group.id = "ce-world-liberty";
  const heading = el("h3", "What do records show about the World Liberty exits?");
  heading.id = "ce-world-liberty-title";
  group.setAttribute("aria-labelledby", heading.id);
  group.append(heading,
    el("p", "Follow the two reported stake changes, then inspect AI Financial’s SEC filings and the equity, token and prediction-market tapes."));
  const initial = new URLSearchParams(location.search);
  const view = picker("World Liberty analysis", [["ownership","Ownership and the bank charter"],["treasury","Token treasury and collateral"],
    ["equity","AIFC and WLFI trading"],["prediction","Prediction-market tape"],["collateral","Dolomite balances and receipts"],["liquidity","USD1 funding and pool withdrawals"]],
    initial.get("wl") ?? (location.hash === "#ce-dolomite-liquidity" ? "liquidity" : null));
  const panel = el("div");
  function draw() {
    const lane = view.field.value;
    const params = new URLSearchParams(location.search);
    panel.replaceChildren();
    if (lane === "treasury") panel.append(treasury(audit, cutoff, params));
    if (lane === "equity") panel.append(stock(audit, cutoff, params), spot(audit, cutoff, params));
    if (lane === "prediction") panel.append(prediction(audit, cutoff, params));
    if (lane === "collateral") panel.append(renderDolomiteCollateral(collateral, cutoff, params));
    if (lane === "liquidity") panel.append(renderDolomiteLiquidity(liquidity, cutoff, params));
    const dated = audit.records.filter((row) => row.lane === lane && row.date <= cutoff && row.known_by <= cutoff);
    if (dated.length) panel.append(records(dated));
    if (!dated.length && (lane === "ownership" || lane === "treasury")) panel.append(el("p", "No records in this view were available by the selected date."));
    const actions = el("div", null, "ce-connectivity-actions");
    if (cutoff >= "2026-11-12") {
      const graph = new URLSearchParams({ case:"uae", entity:"ai-financial", through:cutoff });
      actions.append(link("Explore AI Financial in the 3D network", "?" + graph + "#ce-explorer"));
    }
    if (cutoff >= audit.as_of) {
      actions.append(link("Download the Blood reproduction", "/data/cuba-evidence/world-liberty-reproduction.zip"));
    }
    panel.append(actions);
  }
  view.field.addEventListener("change", () => {
    updateParam("wl", view.field.value);
    const url = new URL(location.href);
    if (view.field.value === "liquidity") url.hash = "ce-dolomite-liquidity";
    else if (url.hash === "#ce-dolomite-liquidity") url.hash = "ce-world-liberty";
    history.replaceState(null, "", url);
    draw();
  });
  draw();
  group.append(view.label, panel);
  target.replaceChildren(group);
}
