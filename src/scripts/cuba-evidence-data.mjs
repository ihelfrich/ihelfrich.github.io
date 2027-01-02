import { renderTrumpOffice } from "./cuba-evidence-trump-office.mjs";
import { renderWaltz } from "./cuba-evidence-waltz.mjs";
import { renderCubaCrs } from "./cuba-evidence-crs.mjs";
import { renderMexicoFuel } from "./cuba-evidence-mexico-fuel.mjs";
import { renderWorldLiberty } from "./cuba-evidence-world-liberty.mjs";
import { renderFreshSettlement } from "./cuba-evidence-fresh-settlement.mjs";
import { renderCubaNewsTape } from "./cuba-evidence-news-tape.mjs";
import { renderVietnam } from "./cuba-evidence-vietnam.mjs";
import { renderNabepSuppliers } from "./cuba-evidence-nabep.mjs";
import { renderResort } from "./cuba-evidence-resort.mjs";
import { renderConnectivity } from "./cuba-evidence-connectivity.mjs";
import { renderCitiDisclosures } from "./cuba-evidence-citi.mjs";
import { renderCitiMarket } from "./cuba-evidence-citi-market.mjs";
import { renderMoaOfftake, renderMoaSwap } from "./cuba-evidence-moa.mjs";

const svgNamespace = "http://www.w3.org/2000/svg";
const number = new Intl.NumberFormat("en-US");
const moneyGBP = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const moneyEUR = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const labels = { preliminary: "Preliminary", final: "Final", amended_final: "Amended final" };
const formatDay = (value) => day.format(new Date(value + "T00:00:00Z"));
const resource = "/data/cuba-evidence/";
const cache = new Map();

async function fetchData(name) {
  const url = resource + name;
  let response = await fetch(url);
  if (response.status === 429 || response.status === 503) {
    const retryAfter = response.headers.get("Retry-After");
    const delay = retryAfter === null || /^\d+$/.test(retryAfter)
      ? Number(retryAfter) * 1_000
      : Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(delay) && delay <= 5_000) {
      await new Promise((resolve) => setTimeout(resolve, Math.max(750, delay)));
      response = await fetch(url, { cache: "reload" });
    }
  }
  if (!response.ok) throw new Error(`Data returned ${response.status}`);
  return response.json();
}

async function load(name) {
  if (!cache.has(name)) {
    cache.set(name, fetchData(name).catch((error) => {
      cache.delete(name);
      throw error;
    }));
  }
  return cache.get(name);
}

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function showStatus(target, message) {
  const note = el("p", message);
  note.setAttribute("role", "status");
  target.replaceChildren(note);
}

function svg(tag, attrs, text) {
  const element = document.createElementNS(svgNamespace, tag);
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  if (text) element.textContent = text;
  return element;
}

function appendLink(parent, text, href) {
  const link = el("a", text);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener";
  parent.append(link);
}

function sourceLinks(parent, sources) {
  const links = el("div", null, "ce-audit-sources");
  for (const [label, url] of sources) appendLink(links, label, url);
  parent.append(links);
}

function gridChart(rows, width, detail) {
  const height = 238;
  const left = 46;
  const right = width - 19;
  const top = 15;
  const bottom = height - 30;
  const max = 2250;
  const x = (index) => left + (right - left) * index / Math.max(1, rows.length - 1);
  const y = (mw) => bottom - (bottom - top) * mw / max;
  const graphic = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "group",
    "aria-label": "Reported and forecast peak electricity shortfall in Cuba. Select a date for the figures and source." });
  for (const level of [0, 500, 1000, 1500, 2000]) {
    graphic.append(svg("line", { x1: left, y1: y(level), x2: right, y2: y(level), class: "ce-axis-rule" }),
      svg("text", { x: left - 7, y: y(level) + 4, "text-anchor": "end" }, number.format(level)));
  }
  const dateTicks = new Set([0, Math.round((rows.length - 1) / 2), rows.length - 1]);
  for (const index of dateTicks) {
    graphic.append(svg("text", { x: x(index), y: height - 7, "text-anchor": index === 0 ? "start" :
      (index === rows.length - 1 ? "end" : "middle") }, formatDay(rows[index].date)));
  }
  const strike = rows.findIndex((row) => row.date === "2026-12-28");
  if (strike >= 0) graphic.append(svg("line", {
    x1: x(strike), x2: x(strike), y1: top, y2: bottom, class: "ce-strike-rule",
  }));

  function series(field, measurement) {
    let path = "";
    let before = false;
    for (const [index, row] of rows.entries()) {
      const value = row[field]?.[measurement];
      if (value == null) { before = false; continue; }
      path += `${before ? "L" : "M"}${x(index)},${y(value)} `;
      before = true;
    }
    graphic.append(svg("path", { d: path, class: `ce-chart-${field}` }));
  }
  series("forecast", "unserved_mw");
  series("observed", "unserved_mw");
  const positions = [];
  function describe(index) {
    for (const [i, marker] of positions.entries()) marker.setAttribute("aria-pressed", String(i === index));
    const row = rows[index];
    const obs = row.observed;
    const fc = row.forecast;
    detail.replaceChildren(el("strong", formatDay(row.date)));
    const values = [];
    if (obs) values.push(`${number.format(obs.unserved_mw)} MW reported${obs.local_time ? " at " + obs.local_time + " local time" : ""}`);
    if (fc) values.push(`${number.format(fc.unserved_mw)} MW forecast`);
    detail.append(document.createTextNode(values.length ? " · " + values.join(" · ") + " " : " · No public figure in this extract."));
    if (obs) appendLink(detail, "Observed notice", obs.source);
    if (obs && fc) detail.append(document.createTextNode(" · "));
    if (fc) appendLink(detail, "Forecast notice", fc.source);
  }
  for (const [index, row] of rows.entries()) {
    const value = row.observed?.unserved_mw ?? row.forecast?.unserved_mw;
    if (value == null) { positions.push(svg("g", {})); continue; }
    const marker = svg("g", { role: "button", tabindex: "0", "aria-label": formatDay(row.date), class: "ce-chart-hit" });
    marker.append(svg("circle", { cx: x(index), cy: y(value), r: 9, class: "ce-chart-halo" }),
      svg("circle", { cx: x(index), cy: y(value), r: 3.1, class: row.observed ? "ce-point-observed" : "ce-point-forecast" }));
    marker.addEventListener("click", () => describe(index));
    marker.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); describe(index); }
    });
    marker.addEventListener("focus", () => describe(index));
    positions.push(marker);
    graphic.append(marker);
  }
  describe(strike >= 0 ? strike : rows.length - 1);
  return graphic;
}

function renderGrid(result, through, container) {
  // Blood resolves the previous day's outcome against the following notice.
  const rows = result.daily.filter((row) => row.date <= through).map((row) => ({
    ...row, observed: row.observed_notice_date && row.observed_notice_date <= through ? row.observed : null,
  }));
  const heading = el("h3", "Cuba’s evening electricity shortfall");
  heading.id = "ce-electricity-grid";
  container.append(heading);
  container.append(el("p", "Observed and forecast loss of service in megawatts. The dashed vertical line marks December 28. The series is descriptive and includes the weeks before the strike."));
  if (!rows.length) {
    container.append(el("p", "No grid notices were available by this date."));
    return;
  }
  const legend = el("p", null, "ce-chart-legend");
  legend.append(el("span", "Reported", "ce-legend-observed"), el("span", "Forecast", "ce-legend-forecast"));
  const detail = el("p", null, "ce-chart-detail");
  detail.setAttribute("aria-live", "polite");
  container.append(legend, gridChart(rows, Math.max(315, Math.round(container.clientWidth)), detail), detail);
  const table = el("details", null, "ce-chart-table");
  table.append(el("summary", "View the daily figures"));
  const data = el("table");
  const header = el("thead");
  const head = el("tr");
  for (const column of ["Operating day", "Observed MW", "Forecast MW", "Source"]) {
    const th = el("th", column);
    th.scope = "col";
    head.append(th);
  }
  header.append(head);
  const body = el("tbody");
  for (const row of rows) {
    const item = el("tr");
    item.append(el("td", formatDay(row.date)), el("td", row.observed ? number.format(row.observed.unserved_mw) : "—"),
      el("td", row.forecast ? number.format(row.forecast.unserved_mw) : "—"));
    const sourceCell = el("td");
    if (row.observed) appendLink(sourceCell, "Observed", row.observed.source);
    if (row.observed && row.forecast) sourceCell.append(document.createTextNode(" · "));
    if (row.forecast) appendLink(sourceCell, "Forecast", row.forecast.source);
    item.append(sourceCell);
    body.append(item);
  }
  data.append(header, body);
  table.append(data);
  container.append(table);
}

function renderTariffs(result, through, ledger, container) {
  container.append(el("h3", "Korea Aluminium’s published antidumping rates"));
  container.append(el("p", "Commerce reviewed two different groups of entries. The later China-wide classification is preliminary. These figures are rates in the notices and do not measure an importer’s payment."));
  const grid = el("div", null, "ce-tariff-notices");
  for (const period of result.periods) {
    const region = el("section");
    region.append(el("h4", `${formatDay(period.start)}, ${period.start.slice(0, 4)} to ${formatDay(period.end)}, ${period.end.slice(0, 4)}`));
    for (const notice of period.notices.filter(({ publication }) => publication <= through)) {
      const item = el("div", null, "ce-rate");
      const label = el("p");
      label.append(el("strong", (notice.rate_bps / 100).toFixed(2) + "%"), document.createTextNode(` ${labels[notice.stage]}`));
      const meter = el("meter");
      meter.min = 0;
      meter.max = 120;
      meter.value = notice.rate_bps / 100;
      meter.setAttribute("aria-label", labels[notice.stage] + " rate in percent");
      const receipt = el("p", `${formatDay(notice.publication)}, ${notice.publication.slice(0, 4)} · ${notice.designation} · `, "ce-note");
      appendLink(receipt, "Commerce notice", ledger.sourceById.get(notice.source).url);
      item.append(label, meter, receipt);
      region.append(item);
    }
    if (region.children.length === 1) region.append(el("p", "No notice had been published."));
    grid.append(region);
  }
  container.append(grid);
}

const signedReturn = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: "exceptZero",
});
const marketLabels = {
  S: "Sherritt", XBM: "Base metals", XIC: "Canada stocks", FM: "First Quantum", LUN: "Lundin Mining",
};

function rollingGap(comparison, eventLabel = "strike-window") {
  const panel = el("div", null, "ce-rolling-gap");
  const { event, earlier, earlier_abs_at_least: count, horizon_sessions: horizon } = comparison;
  const unit = horizon === 1 ? "one-session" : `${horizon}-session`;
  panel.append(el("p", `${count} of ${earlier.length} earlier ${unit} windows had a forecast gap at least this large in absolute terms.`));

  const extent = Math.ceil(Math.max(Math.abs(event.gap_pp), ...earlier.map(row => Math.abs(row.gap_pp))) / 5) * 5 || 5;
  const bins = Array(20).fill(0);
  const scale = (gap) => (gap + extent) / (2 * extent);
  for (const row of earlier) {
    const bin = Math.min(bins.length - 1, Math.floor(scale(row.gap_pp) * bins.length));
    bins[bin] += 1;
  }
  const plot = el("div", null, "ce-rolling-plot");
  plot.setAttribute("aria-hidden", "true");
  plot.style.setProperty("--ce-event-position", `${scale(event.gap_pp) * 100}%`);
  const largest = Math.max(...bins, 1);
  for (const count of bins) {
    const bar = el("span");
    bar.style.setProperty("--ce-frequency", `${count / largest * 100}%`);
    plot.append(bar);
  }
  const axis = el("div", null, "ce-rolling-axis");
  axis.setAttribute("aria-hidden", "true");
  axis.append(el("span", `−${extent} pp`), el("span", "0"), el("span", `+${extent} pp`));
  panel.append(plot, axis, el("p", `The bars show earlier windows. Gold marks the ${eventLabel} gap of ${signedReturn.format(event.gap_pp)} percentage points.`, "ce-rolling-note"));

  const details = el("details", null, "ce-chart-table");
  details.append(el("summary", "Check an earlier window"));
  const label = el("label", "Earlier trading window");
  const control = el("select");
  const readout = el("p");
  readout.setAttribute("aria-live", "polite");
  label.append(control);
  details.append(label, readout);
  const ordered = [...earlier].reverse();
  for (const [index, row] of ordered.entries()) {
    const start = formatDay(row.start_session);
    const title = row.end_session === row.start_session ? start : `${start}–${formatDay(row.end_session)}`;
    control.append(new Option(title, index));
  }
  function show() {
    const row = ordered[Number(control.value)];
    readout.textContent = `Close ${signedReturn.format(row.actual_pct)}%, forecast ${signedReturn.format(row.expected_pct)}%, gap ${signedReturn.format(row.gap_pp)} percentage points.`;
  }
  control.addEventListener("change", show);
  show();
  panel.append(details);
  return panel;
}

function renderMoaCapital(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-moa-capital");
  const heading = el("h3", "Sherritt ownership under a control investment");
  heading.id = "ce-moa-capital-title";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.known_by) {
    section.append(el("p", "The closing terms and ownership figures had yet to be published by this date."));
    return;
  }
  const { disclosed, model } = audit;
  const whole = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat("en-CA", { maximumFractionDigits: 2 });
  const shares = (value) => whole.format(value);
  const cap = disclosed.backstop_cap_shares;
  const threshold = model.cap_threshold_sensitivity;
  const buyerPct = disclosed.new_investor_target_basis_points / 100;
  const protectedPct = disclosed.protected_backstop_basis_points / 100;
  const actual = el("details", null, "ce-chart-table");
  actual.append(el("summary", "Shares and warrants disclosed at closing"));
  actual.append(
    el("p", `Sherritt reported ${shares(disclosed.outstanding)} common shares, options for ${shares(disclosed.options)} shares, and initial creditor warrants for ${shares(disclosed.backstop_warrants)} shares. Creditor warrants carry a C$${(disclosed.backstop_exercise_cents / 100).toFixed(2)} exercise price per share.`),
    el("p", `Kyma’s fund reported ${shares(disclosed.holder_outstanding)} shares and warrants for ${shares(disclosed.holder_backstop_warrants)} shares. Kyma separately disclosed that advised accounts controlled ${shares(disclosed.advised_outstanding)} shares and warrants for ${shares(disclosed.advised_backstop_warrants)} shares.`),
  );
  section.append(el("p",
    `Sherritt closed the interim creditor financing on December 18. Gillon’s separate proposal contemplated a control warrant. This scenario gives the buyer ${buyerPct}% after all assumed exercises and adjusts the creditor warrants toward ${protectedPct}% up to the ${shares(cap)}-share cap.`), actual);
  const scenarios = [
    model.concurrent_target_sensitivity,
    ...(threshold && threshold.other_new_shares > 0 ? [threshold] : []),
    ...model.qualifying_issuance_scenarios,
  ].sort((a, b) => a.other_new_shares - b.other_new_shares);
  const label = el("label", "Other new shares that qualify for a warrant top-up");
  const choice = el("select");
  for (const [index, scenario] of scenarios.entries()) {
    const name = !scenario.other_new_shares ? "No other issuance" :
      scenario === threshold ? `${shares(scenario.other_new_shares)} shares (cap first binds)` :
      `${shares(scenario.other_new_shares)} shares`;
    choice.append(new Option(name, index));
  }
  label.append(choice);
  const readout = el("div");
  readout.setAttribute("aria-live", "polite");
  section.append(label, readout);
  function render() {
    const scenario = scenarios[Number(choice.value)];
    const segments = [
      ["Existing common shares and options", disclosed.outstanding + disclosed.options, "existing"],
      ["Other new shares", scenario.other_new_shares, "other"],
      ["Creditor warrant shares", scenario.adjusted_backstop_warrant_shares_total, "creditor"],
      ["Hypothetical control buyer", scenario.new_investor_shares, "buyer"],
    ].filter(([, value]) => value > 0);
    const bar = el("div", null, "ce-moa-slices");
    bar.setAttribute("aria-hidden", "true");
    const rows = el("dl", null, "ce-moa-allocation");
    for (const [name, value, key] of segments) {
      const amount = value / scenario.fully_diluted_shares * 100;
      const block = el("span");
      block.dataset.slice = key;
      block.style.setProperty("--ce-share", `${amount}%`);
      bar.append(block);
      const row = el("div");
      row.dataset.slice = key;
      const label = el("dt", name);
      const values = el("dd", `${shares(value)} shares · ${percent.format(amount)}%`);
      row.append(label, values);
      rows.append(row);
    }
    const capText = !scenario.cap_reached ? "The modeled creditor warrants are below the cap." :
      `The cap binds. Creditor warrants cover ${percent.format(scenario.backstop_pct)}% of fully diluted shares.`;
    readout.replaceChildren(bar, rows, el("p", capText));
  }
  choice.addEventListener("change", render);
  render();
  section.append(el("p", "Figures assume exercise of the options and warrants in the scenario and round share counts for display. The buyer’s actual stake, price and terms remain subject to agreement."));
  const sources = el("p");
  for (const [index, source] of audit.sources.entries()) {
    if (index) sources.append(" · ");
    appendLink(sources, source.label, source.url);
  }
  section.append(sources);
}

function renderMarketBenchmark(result, through, container) {
  const region = el("section", null, "ce-market-benchmark");
  region.id = "ce-toronto-benchmark";
  const heading = el("h3", "Sherritt and the Toronto benchmarks");
  heading.id = "tsx-benchmark-title";
  region.setAttribute("aria-labelledby", heading.id);
  region.append(heading);
  container.append(region);
  if (through < result.capture_date) {
    region.append(el("p", "The audited price panel had yet to be captured by this date."));
    return;
  }

  region.append(el("p", "Matched closing returns from December 24. Toronto was closed on December 28. The chart uses completed sessions in the audit."));
  const dates = result.cumulative.filter((row) => row.date <= through);
  const controls = el("div", null, "ce-market-controls");
  const rows = el("ul", null, "ce-market-bars");
  const readout = el("p", null, "ce-market-readout");
  readout.setAttribute("aria-live", "polite");
  const details = el("details", null, "ce-chart-table");
  const fits = el("ul", null, "ce-market-fits");
  details.append(el("summary", "Market model and sources"), fits);
  const historical = el("div", null, "ce-market-history");
  region.append(controls, rows, readout, historical, details);

  function update({ date, returns_pct: data }) {
    const maximum = Math.max(...data, 1);
    const minimum = Math.min(...data, -1);
    const span = maximum - minimum;
    const zero = -minimum / span * 100;
    rows.setAttribute("aria-label", `Cumulative returns through ${formatDay(date)}`);
    rows.replaceChildren();
    for (const [index, { symbol }] of result.sources.entries()) {
      const row = el("li", null, index === 0 ? "ce-market-subject" : undefined);
      const value = data[index];
      const track = el("span", null, "ce-market-track");
      track.setAttribute("aria-hidden", "true");
      track.style.setProperty("--ce-zero", `${zero}%`);
      const bar = el("span", null, value < 0 ? "ce-market-negative" : "");
      bar.style.setProperty("--ce-start", `${(Math.min(0, value) - minimum) / span * 100}%`);
      bar.style.setProperty("--ce-span", `${Math.abs(value) / span * 100}%`);
      track.append(bar);
      row.append(el("span", marketLabels[symbol] ?? symbol), track,
        el("strong", `${signedReturn.format(value)}%`));
      rows.append(row);
    }
    const primary = result.fits[0];
    const window = primary.windows.find((forecast) => forecast.date === date);
    const difference = window.difference_pp;
    readout.textContent = `Through ${formatDay(date)}, Sherritt was ${number.format(Math.abs(Math.round(difference * 100) / 100))} percentage points ${difference >= 0 ? "above" : "below"} the 60-session benchmark forecast.`;
    const comparison = result.rolling.find(({ event }) => event.end_session === date);
    historical.replaceChildren(...(comparison ? [rollingGap(comparison)] : []));
    for (const control of controls.querySelectorAll("button")) {
      control.setAttribute("aria-pressed", String(control.dataset.session === date));
    }
    fits.replaceChildren();
    for (const fit of result.fits) {
      const { expected_pct: expected, difference_pp: gap } = fit.windows.find((window) => window.date === date);
      fits.append(el("li", `${fit.training_returns} sessions · ${fit.factors === 1 ? "XBM" : "XBM and XIC"} · forecast ${signedReturn.format(expected)}% · gap ${signedReturn.format(gap)} pp`));
    }
    const closingSources = result.last_event_session === "2026-12-31"
      ? " The December 31 XBM and Lundin closes come from TMX."
      : "";
    const note = el("li", `Fits end ${formatDay(primary.last_training_session)}, before the financing updates in the last week before the strike. Historical closes come from S&P Global Market Intelligence.${closingSources}`);
    if (comparison) fits.append(el("li", "Each forecast uses a 60-session fit ending six trading sessions before the window and the fund returns observed during it. The window includes the strike, licensing news and Sherritt’s shareholder meeting."));
    if (date !== result.first_event_session) {
      fits.append(el("li", `The ${formatDay(date)} session alone was ${signedReturn.format(window.daily_difference_pp)} pp from its ${signedReturn.format(window.daily_expected_pct)}% forecast.`));
    }
    const citations = el("p");
    for (const [index, source] of result.sources.entries()) {
      if (index) citations.append(document.createTextNode(" · "));
      appendLink(citations, source.symbol, source.url);
    }
    if (closingSources) {
      citations.append(document.createTextNode(" · "));
      appendLink(citations, "Year-end capture and exchange receipts", resource + "tsx-yearend-receipts.json");
    }
    note.append(citations);
    fits.append(note);
  }

  if (dates.length > 1) {
    for (const row of dates) {
      const label = row.date === result.first_event_session ? formatDay(row.date) : `Through ${formatDay(row.date)}`;
      const button = el("button", label);
      button.type = "button";
      button.dataset.session = row.date;
      button.addEventListener("click", () => update(row));
      controls.append(button);
    }
  }
  if (dates.length) update(dates[0]);
}

function mountWalletComparison() {
  const details = el("details", null, "ce-wallet-comparison");
  const summary = el("summary", "Compare wallet concentration");
  const label = el("label", "Compare with");
  const coverage = el("select");
  coverage.append(new Option("Nights with as many buyers", "same-breadth"),
    new Option("All nights with Yes buying", "active"));
  label.append(coverage);
  const readout = el("p");
  readout.setAttribute("aria-live", "polite");
  const rows = el("ul", null, "ce-wallet-rows");
  const note = el("p", null, "ce-note");
  details.append(summary, label, readout, rows, note);
  const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
  let market;

  function redraw() {
    const event = market?.windows.at(-3);
    if (event?.wallets?.top_five_share == null) {
      details.hidden = true;
      return;
    }
    details.hidden = false;
    const { yes_buying_proxies: buyers, top_five_share: share } = event.wallets;
    const matched = market.windows.slice(0, -3).filter((window) => window.wallets?.top_five_share != null &&
      (coverage.value === "active" || window.wallets.yes_buying_proxies >= buyers));
    matched.sort((left, right) => right.wallets.top_five_share - left.wallets.top_five_share);
    const atLeast = matched.filter((window) => window.wallets.top_five_share >= share).length;
    readout.textContent = `${atLeast} of ${matched.length} prior nights in this comparison reached the pre-impact top-five share of ${percent.format(share)}.`;
    rows.replaceChildren();
    for (const [index, window] of [event, ...matched.slice(0, 3)].entries()) {
      const row = el("li");
      row.dataset.event = String(index === 0);
      const title = index === 0 ? "Dec 28, before impact" : formatDay(window.label);
      const band = el("span", null, "ce-wallet-band");
      band.setAttribute("aria-hidden", "true");
      const topFive = el("span");
      topFive.style.inlineSize = `${window.wallets.top_five_share * 100}%`;
      band.append(topFive);
      row.append(el("strong", title), el("span", `${percent.format(window.wallets.top_five_share)} · ${number.format(window.wallets.yes_buying_proxies)} buyers`), band);
      rows.append(row);
    }
    const recent = market.windows.slice(0, -3).slice(-90)
      .filter((window) => window.wallets?.first_seen_share != null);
    const novelty = recent.filter((window) => window.wallets.first_seen_share >= event.wallets.first_seen_share).length;
    note.textContent = `Before impact, ${event.wallets.first_seen_proxies} of the buyers first appeared in this feed during that window and supplied ${percent.format(event.wallets.first_seen_share)} of its Yes purchases. In the preceding 90 nights, ${novelty} of ${recent.length} windows with Yes buying reached that share. The one-contract tape starts ${day.format(new Date(market.wallet_observed_from * 1000))}.`;
  }

  coverage.addEventListener("change", redraw);
  return { details, update(next) { market = next; redraw(); } };
}

function renderVenueActivity(result, through, container, history) {
  const region = el("section", null, "ce-venue-activity");
  const heading = el("h3", "Trading around the Cuba strike");
  heading.id = "ce-venue-activity-title";
  region.setAttribute("aria-labelledby", heading.id);
  region.append(heading);
  container.append(region);
  if (through < result.as_of) {
    region.append(el("p", "The trading audit had yet to be captured by this date."));
    return;
  }
  const field = el("label", "Contract");
  const contract = el("select");
  for (const venue of ["Polymarket", "Kalshi"]) {
    const group = el("optgroup");
    group.label = venue;
    for (const market of result.markets.filter((entry) => entry.venue === venue)) {
      group.append(new Option(market.title, market.id));
    }
    contract.append(group);
  }
  field.append(contract);
  const readout = el("p", null, "ce-venue-readout");
  readout.setAttribute("aria-live", "polite");
  const baselineSelection = el("div", null, "ce-auto-controls");
  const [baselineField, sample] = autoSelect("Polymarket history", [
    ["extended", "January–December · full public feed"],
    ["original", "May–December · original capture"],
  ]);
  baselineSelection.append(baselineField);
  const coverageNote = el("p", null, "ce-note");
  const coverageSources = el("div");
  const rows = el("ul", null, "ce-venue-windows");
  const details = el("details", null, "ce-chart-table");
  const walletComparison = mountWalletComparison();
  const detailsTitle = el("summary");
  const comparisons = el("ul", null, "ce-venue-comparisons");
  const dateControl = el("div", null, "ce-auto-controls");
  const dateLabel = el("label", "Inspect a prior night");
  const priorDate = el("input");
  priorDate.type = "date";
  dateLabel.append(priorDate);
  dateControl.append(dateLabel);
  const nightReadout = el("p");
  nightReadout.setAttribute("aria-live", "polite");
  const citation = el("p");
  details.append(detailsTitle, comparisons, dateControl, nightReadout, citation);
  region.append(field, baselineSelection, rows, readout, walletComparison.details, details, coverageNote, coverageSources);
  const localTime = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
  });
  const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const price = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 });
  let visibleNights = [];

  function readNight() {
    const day = visibleNights.find(({ label }) => label === priorDate.value);
    nightReadout.textContent = day
      ? `${formatDay(day.label)} · ${decimal.format(day.yes_buy_notional)} USDC in direct Yes buys · ${number.format(day.fills)} total fills`
      : "Choose a date in the selected history.";
  }

  function update() {
    const original = result.markets.find(({ id }) => id === contract.value);
    if (!original) return;
    const hasExtension = history && history.as_of <= through && original.id === history.market.id;
    const extended = hasExtension && sample.value === "extended";
    const market = extended ? history.market : original;
    baselineSelection.hidden = !hasExtension;
    coverageNote.hidden = !hasExtension;
    coverageSources.hidden = !hasExtension;
    dateControl.hidden = !hasExtension;
    nightReadout.hidden = !hasExtension;
    const windows = market.windows.slice(-3);
    const max = Math.max(1, ...windows.map(({ yes_buy_notional }) => yes_buy_notional));
    rows.replaceChildren();
    for (const [index, window] of windows.entries()) {
      const row = el("li");
      row.dataset.stage = String(index);
      const bar = el("span", null, "ce-venue-track");
      bar.setAttribute("aria-hidden", "true");
      const mark = el("span");
      mark.style.inlineSize = `${100 * window.yes_buy_notional / max}%`;
      bar.append(mark);
      const amount = decimal.format(window.yes_buy_notional);
      const time = `${localTime.format(new Date(window.start * 1000))} to ${localTime.format(new Date(window.end * 1000))} Eastern`;
      const closing = window.last_yes_price == null ? "" : ` · last Yes price ${price.format(window.last_yes_price)}`;
      const wallets = window.wallets ? ` · ${number.format(window.wallets.yes_buying_proxies)} Yes-buying wallets` : "";
      const firstSeen = hasExtension && window.wallets
        ? ` · ${number.format(window.wallets.first_seen_proxies)} first seen in this sample` : "";
      row.append(el("strong", window.label), el("span", `${amount} ${market.currency} in Yes buys`), bar,
        el("small", `${time} · ${number.format(window.fills)} fills${wallets}${firstSeen}${closing}`));
      rows.append(row);
    }
    const baseline = market.windows.slice(0, -3);
    readout.textContent = market.baseline_days
      ? `${market.baseline_days_at_least_as_high} of ${market.baseline_days} prior nights reached this pre-impact Yes buying total in the same midnight-to-1:57 a.m. window.`
      : "This contract opened too late for a full overnight comparison before the event.";
    if (hasExtension) {
      visibleNights = baseline;
      priorDate.min = baseline[0].label;
      priorDate.max = baseline.at(-1).label;
      if (!baseline.some(({ label }) => label === priorDate.value)) priorDate.value = baseline[0].label;
      readNight();
      const active = baseline.filter(({ yes_buy_fills }) => yes_buy_fills > 0);
      coverageNote.textContent = `${market.baseline_days_at_least_as_high} of ${active.length} prior nights with direct Yes buying reached the strike-night total. The ${extended ? "January 1 replay reached the final page of Polymarket’s public taker feed. It uses" : "original capture stopped after 40 pages. Both samples use"} the venue’s 0.01-share minimum.`;
      coverageSources.replaceChildren();
      sourceLinks(coverageSources, [["Download the history and nightly figures", resource + "cuba-strike-history.json"],
        ["Reproduce the Blood comparison", resource + "cuba-strike-history-reproduction.zip"]]);
    }
    walletComparison.update(market);
    detailsTitle.textContent = baseline.length ? "Prior nights and source" : "Source";
    comparisons.replaceChildren();
    for (const window of [...baseline].sort((a, b) => b.yes_buy_notional - a.yes_buy_notional).slice(0, 5)) {
      comparisons.append(el("li", `${formatDay(window.label)} · ${decimal.format(window.yes_buy_notional)} ${market.currency} in Yes buys`));
    }
    citation.replaceChildren();
    appendLink(citation, "Contract", market.url);
    citation.append(document.createTextNode(" · "));
    appendLink(citation, "Trading feed", market.source);
  }
  contract.addEventListener("change", update);
  sample.addEventListener("change", update);
  priorDate.addEventListener("change", readNight);
  update();
}

function renderMatchedContractPanels(audit, activity, through, container) {
  if (through < audit.as_of) return;
  const section = el("section", null, "ce-venue-activity ce-matched-markets");
  const heading = el("h3", "How unusual was the strike night?");
  heading.id = "ce-matched-contract-panels";
  section.setAttribute("aria-labelledby", heading.id);
  const sampleField = el("label", "Minimum prior nights per contract");
  const sample = el("select");
  sample.setAttribute("aria-label", sampleField.textContent);
  const panels = [...audit.panels].sort((a, b) => b.minimum_baselines - a.minimum_baselines);
  for (const panel of panels) {
    sample.append(new Option(`${panel.minimum_baselines} nights · ${panel.contracts.length} contracts`, panel.minimum_baselines));
  }
  sampleField.append(sample);
  const summary = el("p", null, "ce-venue-readout");
  summary.setAttribute("aria-live", "polite");
  const chart = el("div", null, "ce-matched-night-chart");
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", "Overnight comparison. Select a night for its contract ranks.");
  const detail = el("p");
  detail.setAttribute("aria-live", "polite");
  const ranks = el("ol", null, "ce-venue-comparisons");
  const details = el("details", null, "ce-chart-table");
  details.append(el("summary", "See each contract’s rank for the selected night"), ranks);
  const titles = new Map(activity.markets.map(({ id, title }) => [id, title]));
  const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
  const night = (window) => date.format(new Date(window.start * 1000));
  function draw() {
    const panel = panels.find(({ minimum_baselines }) => minimum_baselines === Number(sample.value));
    const windows = [...panel.earlier, panel.event];
    const maximum = Math.max(1, ...windows.map(({ strict_maxima }) => strict_maxima));
    const buttons = windows.map((window) => {
      const event = window === panel.event;
      const button = el("button");
      button.type = "button";
      button.dataset.event = String(event);
      button.setAttribute("aria-label", `${night(window)}${event ? ", strike night" : ""}, ${window.strict_maxima} strict highs`);
      const mark = el("span", null, "ce-matched-night-mark");
      mark.style.blockSize = `${window.strict_maxima ? window.strict_maxima / maximum * 100 : 4}%`;
      mark.setAttribute("aria-hidden", "true");
      const track = el("span", null, "ce-matched-night-track");
      track.append(mark);
      button.append(track, el("strong", String(window.strict_maxima)), el("small", night(window).split(" ")[1]));
      button.addEventListener("click", () => select(window));
      return button;
    });
    function select(window) {
      buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(windows[index] === window)));
      detail.textContent = `${night(window)}${window === panel.event ? " · strike night" : ""} · ${window.strict_maxima} strict highs across ${panel.contracts.length} contracts`;
      ranks.replaceChildren(...Object.entries(window.ranks).sort((a, b) => a[1] - b[1]).map(([id, rank]) =>
        el("li", `${titles.get(id) || id} · rank ${rank} of ${windows.length}`)));
    }
    summary.textContent = `${panel.event.strict_maxima} of ${panel.contracts.length} contracts hit a strict high on strike night. ${panel.earlier_windows_with_at_least_as_many_maxima} of ${panel.matched_earlier_windows} matched earlier nights had at least that many.`;
    chart.replaceChildren(...buttons);
    select(panel.event);
  }
  section.append(heading,
    el("p", "Each night covers midnight to 1:57 a.m. Eastern. A strict high means a contract had more direct Yes buying than on every other night in the panel."),
    sampleField, summary, chart, detail, details,
    el("p", `Across all ${audit.market_count} contracts, zero earlier nights had complete coverage. The smaller panels compare the same set of contracts each night. These counts are descriptive.`, "ce-note"));
  sourceLinks(section, [["Panel data and ranking method", resource + "matched-contract-panels.json"]]);
  sample.addEventListener("change", draw);
  draw();
  container.append(section);
}

function openInterestChart(sessions, selectedDate) {
  const unit = 10_000;
  const max = Math.ceil(Math.max(...sessions.map(({ open_interest }) => open_interest / unit)) / 50_000) * 50_000;
  const y = (value) => 124 - value / Math.max(max, 1) * 98;
  const pitch = 296 / sessions.length;
  const selected = sessions.find(({ date }) => date === selectedDate);
  const chart = svg("svg", { viewBox: "0 0 352 152", role: "img",
    "aria-label": "U.S. Díaz-Canel contract open interest by session" });
  if (selected) chart.append(svg("desc", {}, `${formatDay(selected.date)} closed with ${number.format(selected.open_interest / unit)} contracts outstanding.`));
  for (const level of [0, max / 2, max]) {
    chart.append(svg("line", { class: "ce-axis-rule", x1: 43, x2: 339, y1: y(level), y2: y(level) }),
      svg("text", { x: 37, y: y(level) + 3, "text-anchor": "end" }, level ? `${level / 1_000}k` : "0"));
  }
  sessions.forEach((row, index) => {
    const top = y(row.open_interest / unit);
    const bar = svg("rect", { x: 43 + index * pitch + 2, y: top, width: pitch - 4, height: 124 - top,
      "data-selected": String(row.date === selectedDate) });
    chart.append(bar);
  });
  const first = sessions[0].date;
  const last = sessions.at(-1).date;
  chart.append(svg("text", { x: 43, y: 144 }, formatDay(first)),
    svg("text", { x: 339, y: 144, "text-anchor": "end" }, formatDay(last)));
  return chart;
}

function renderPredictionYearend([audit, interest, late], through, container) {
  if (through < audit.as_of) return;
  const section = el("section", null, "ce-venue-activity ce-yearend-trades");
  const heading = el("h3", "Year-end prediction-market trades");
  heading.id = "ce-yearend-trades";
  section.setAttribute("aria-labelledby", heading.id);
  const venues = el("div", null, "ce-register-actions");
  venues.setAttribute("role", "group");
  venues.setAttribute("aria-label", "Prediction market venue");
  const panel = el("div");
  const shownTime = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
  });
  const quantity = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const time = (value) => shownTime.format(new Date(value.replace(/(\.\d{3})\d+/, "$1")));
  function drawUS() {
    const us = audit.us;
    const official = us.daily_reconciliation;
    const finalAvailable = official && through >= official.verified_on;
    const sessions = finalAvailable ? interest.sessions : interest.sessions.filter((day) => day.date < us.date);
    const rates = new Intl.NumberFormat("en-US", { style: "percent", signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const field = el("label", "U.S. exchange trading session");
    const session = el("select");
    session.setAttribute("aria-label", field.textContent);
    for (const row of [...us.history, us].reverse()) session.append(new Option(formatDay(row.date), row.date));
    field.append(session);
    const status = el("p", null, "ce-venue-readout");
    status.setAttribute("aria-live", "polite");
    const figure = el("figure", null, "ce-chart ce-interest-chart");
    const view = el("div");
    const readout = el("div");
    readout.setAttribute("aria-live", "polite");
    figure.append(el("figcaption", "Open contracts at each session close"), view);
    function showSession() {
      const row = session.value === us.date ? us : us.history.find(({ date }) => date === session.value);
      status.textContent = row === us
        ? `${quantity.format(us.contracts)} contracts in ${number.format(us.fills)} fills. The final fill priced Yes at ${Math.round(us.last_price * 100)}¢ on ${time(us.last)} Eastern.`
        : `${quantity.format(row.contracts)} contracts. The execution tape and daily market report agree.`;
      const daily = sessions.find(({ date }) => date === row.date);
      view.replaceChildren(openInterestChart(sessions, row.date));
      readout.replaceChildren();
      if (!daily) {
        readout.append(el("p", "The final open-interest report falls outside the selected date cutoff.", "ce-note"));
        return;
      }
      const change = interest.interest_changes.find(({ date }) => date === row.date);
      const metrics = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(metrics, "Open interest", `${quantity.format(daily.open_interest / 10_000)} contracts`);
      if (change) autoMeasure(metrics, "Change from previous session",
        `${signedReturn.format(change.change_1e4 / 10_000)} contracts · ${rates.format(change.rate)}`);
      readout.append(metrics);
      if (change?.prior_changes) readout.append(el("p",
        `${change.prior_at_least_as_large} of ${change.prior_changes} earlier changes were at least as large in contracts. ${change.prior_rates_at_least_as_large} were at least as large in percentage terms.`, "ce-note"));
      if (row === us) readout.append(el("p", `The daily report and all ${number.format(us.fills)} execution rows agree on December 31 volume.`, "ce-note"));
      sourceLinks(readout, [["Daily report for this session", daily.daily_url], ["Time-and-sales file", daily.tape_url]]);
    }
    session.addEventListener("change", showSession);
    panel.append(el("p", "Díaz-Canel’s departure as First Secretary by December 31"), field, status,
      figure, readout,
      el("p", "The exchange reports open interest for the market as a whole. Which traders opened or closed positions remains unknown.", "ce-note"));
    const graph = el("a", "See this contract in the evidence network");
    graph.href = "?case=cuba&entity=polymarket-us&item=" +
      (finalAvailable ? "polymarket-us-diaz-canel-yearend-interest" : "polymarket-us-diaz-canel-office");
    panel.append(graph);
    sourceLinks(panel, [
      ["Díaz-Canel execution rows", resource + "pmus-diaz-canel-yearend-executions.csv"],
      ...(finalAvailable ? [["Download the Blood session analysis", resource + "cuba-pmus-open-interest.json"]] : []),
    ]);
    showSession();
  }
  function drawMarket(tape, international, target, selected) {
    const [start, end] = tape.interval;
    const field = el("label", "Contract");
    const contract = el("select");
    contract.setAttribute("aria-label", field.textContent);
    for (const market of tape.markets) contract.append(new Option(market.title, market.id));
    if (tape.markets.some(({ id }) => id === selected)) contract.value = selected;
    field.append(contract);
    const status = el("div", null, "ce-venue-readout");
    status.setAttribute("aria-live", "polite");
    function showContract() {
      const market = tape.markets.find(({ id }) => id === contract.value);
      status.replaceChildren(el("p", market.fills
        ? `${number.format(market.fills)} fills · ${quantity.format(market.contracts)} contracts`
        : "Zero fills in this window."));
      if (market.fills) {
        const unit = international ? " USDC" : "";
        const yesValue = international ? quantity.format(market.direct_yes_dollars) : amount.format(market.direct_yes_dollars);
        status.append(el("p", `${yesValue}${unit} in direct Yes purchases across ${market.direct_yes_fills} fills.`));
      }
      if (market.windows) {
        const periods = el("ol", null, "ce-venue-windows");
        const max = Math.max(1, ...market.windows.map((row) => row.contracts));
        for (const row of market.windows) {
          const item = el("li");
          const track = el("span", null, "ce-venue-track");
          track.setAttribute("aria-hidden", "true");
          const bar = el("span");
          bar.style.width = `${row.contracts / max * 100}%`;
          track.append(bar);
          item.append(el("strong", row.label), el("span", `${number.format(row.fills)} fills · ${quantity.format(row.contracts)} contracts`), track);
          periods.append(item);
        }
        status.append(periods);
      }
      sourceLinks(status, [["Trade feed for this contract", market.source]]);
    }
    contract.addEventListener("change", showContract);
    target.replaceChildren(el("p", `${time(start)} to ${time(end)} Eastern · ${tape.markets.length} reviewed contracts`), field, status);
    showContract();
  }
  function drawKalshi() {
    if (through < late.as_of) {
      drawMarket(audit.kalshi, false, panel);
      return;
    }
    const [field, windowSize] = autoSelect("Kalshi observation window", [
      ["earlier", "Through 6:30 p.m. on December 31"],
      ["late", "6:30 p.m. to midnight on December 31"],
    ]);
    const result = el("div");
    const windows = late.markets[0].windows;
    const evening = {
      interval: [new Date(windows[0].start * 1000).toISOString(), new Date(windows.at(-1).end * 1000).toISOString()],
      markets: late.markets.map((market) => ({
        ...market,
        fills: market.windows.reduce((sum, row) => sum + row.fills, 0),
        contracts: market.windows.reduce((sum, row) => sum + row.contracts, 0),
        direct_yes_fills: market.windows.reduce((sum, row) => sum + row.yes_buy_fills, 0),
        direct_yes_dollars: market.windows.reduce((sum, row) => sum + row.yes_buy_notional, 0),
      })),
    };
    const drawWindow = () => {
      const selected = result.querySelector("select")?.value;
      drawMarket(windowSize.value === "late" ? evening : audit.kalshi, false, result, selected);
      if (windowSize.value === "late") sourceLinks(result, [
        ["Download the evening windows", resource + "cuba-kalshi-yearend-late.json"],
      ]);
    };
    windowSize.addEventListener("change", drawWindow);
    panel.append(field, result);
    drawWindow();
  }
  function drawInternational() {
    drawMarket(audit.international, true, panel);
    if (through >= late.as_of) panel.append(el("p",
      "This verified international tape ends at 6:30 p.m. Eastern. The subsequent capture for the midnight window received HTTP 403, so execution coverage after 6:30 p.m. remains unverified.", "ce-note"));
  }
  const views = [["Polymarket US", drawUS], ["Kalshi", drawKalshi], ["International Polymarket", drawInternational]];
  const tabs = views.map(([label]) => el("button", label));
  function select(index) {
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
    panel.replaceChildren();
    views[index][1]();
  }
  tabs.forEach((tab, index) => {
    tab.type = "button";
    tab.addEventListener("click", () => select(index));
  });
  venues.append(...tabs);
  section.append(heading, venues, panel);
  sourceLinks(section, [["Download the year-end audit", resource + "prediction-yearend-audit.json"]]);
  select(0);
  container.append(section);
}

function renderSecuritiesScreen(result, through, ledger, container) {
  const section = el("section", null, "ce-venue-activity");
  const heading = el("h3", "U.S. shares around the strike");
  heading.id = "ce-us-equities-title";
  section.append(heading);
  section.setAttribute("aria-labelledby", heading.id);
  container.append(section);
  if (through < result.as_of) {
    section.append(el("p", "The U.S. share comparison had yet to be captured by this date."));
    return;
  }
  const symbols = { DOMH: "Dominari", DJT: "Trump Media", ABTC: "American Bitcoin" };
  const filings = {
    DOMH: ["cuba-domh-devall-tax-withholding"],
    DJT: ["cuba-djt-schwab-tae-exchange", "cuba-djt-binderbauer-tae-withholding"],
    ABTC: ["cuba-abtc-hut8-public-deal"],
  };
  section.append(el("p", "Closing moves from December 24. The benchmark uses Nasdaq-100 and Russell 2000 funds. The model fits on 60 earlier sessions and uses fund returns observed during each window."));
  const rows = el("ul", null, "ce-securities-list");
  for (const stock of result.stocks) {
    const row = el("li");
    const first = stock.first_cumulative_pct[0];
    const last = stock.last_cumulative_pct[0];
    const latest = formatDay(stock.last_event_session);
    const details = el("details");
    details.append(el("summary", `${symbols[stock.symbol] ?? stock.symbol} · ${signedReturn.format(last)}% through ${latest}`));
    const volume = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
    const second = stock.volumes[2];
    details.append(el("p", `Dec 28 close ${signedReturn.format(first)}%. Dec 29 volume was ${volume.format(second.relative_to_median)} times its median over the 20 sessions before Dec 24.`));
    const gap = stock.fits[0].through_last_difference_pp;
    details.append(el("p", `Through ${latest} the close was ${volume.format(Math.abs(gap))} percentage points ${gap < 0 ? "below" : "above"} the 60-session benchmark. The fit ends Dec 15.`));
    if (stock.rolling?.length) details.append(rollingGap(stock.rolling.at(-1)));
    if (stock.bitcoin_comparison) {
      const comparison = stock.bitcoin_comparison.rolling.at(-1);
      const alt = el("p", `Replacing the Russell 2000 fund with the iShares Bitcoin Trust changes the ${comparison.horizon_sessions}-session gap to ${signedReturn.format(comparison.event.gap_pp)} points. ${comparison.earlier_abs_at_least} of ${comparison.earlier.length} earlier windows were at least as far from their forecasts.`);
      alt.append(" ");
      appendLink(alt, "Bitcoin fund closing prices", result.sources.IBIT.url);
      details.append(alt);
    }
    const citation = el("p");
    appendLink(citation, "Historical closing prices", result.sources[stock.symbol].url);
    details.append(citation);
    for (const id of filings[stock.symbol] ?? []) {
      const record = ledger.evidenceById.get(id);
      if (!record || record.citation.published > through) continue;
      const disclosure = el("p", record.observation + " ");
      appendLink(disclosure, record.citation.title, record.citation.url);
      details.append(disclosure);
    }
    row.append(details);
    rows.append(row);
  }
  section.append(rows);
}

function renderEarlyBuyerCash(audit, through, container) {
  const section = el("section", null, "ce-venue-activity ce-cohort");
  const heading = el("h3", "Cash flows for the 32 early buyers");
  heading.id = "ce-early-buyer-cash";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.observed_on) {
    section.append(el("p", "The account histories had yet to be collected by this date."));
    return;
  }
  const computeCash = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const usdc = (micros) => `${computeCash.format(micros / 1_000_000)} USDC`;
  const { totals } = audit;
  section.append(
    el("p", `The account feed matches all ${totals.taker_buys} early Yes taker buys. It also shows ${totals.extra_early_buys} early Yes buys in transactions with a compatible trade from a different taker. Those additional fills accounted for ${usdc(totals.extra_early_cash_microusdc)}.`),
    el("p", `Across their activity on this contract through December 30 UTC, the 32 wallets recorded a net inflow of ${usdc(totals.net_cash_microusdc)}. ${audit.positive_cash_wallets} had net inflows and ${audit.negative_cash_wallets} had net outflows. Some winning shares were still unredeemed.`),
  );
  if (audit.prior_trades) {
    const prior = audit.prior_trades;
    section.append(el("p", `Of the ${prior.checked} buyers who appeared for the first time in the captured contract tape that night, ${prior.with_earlier_trade} already had a recorded trade elsewhere or earlier on Polymarket.`));
  }
  const details = el("details", null, "ce-chart-table");
  details.append(el("summary", "Compare cash by early buying rank"));
  const label = el("label", "Rank by pre-impact taker buying");
  const selector = el("select");
  const reading = el("div");
  reading.setAttribute("aria-live", "polite");
  for (const row of audit.wallets) {
    selector.append(new Option(`Rank ${row.rank} · ${usdc(row.flow.taker_notional_microusdc)} before impact`, row.rank));
  }
  label.append(selector);
  details.append(label, reading);
  function update() {
    const { flow } = audit.wallets.find((row) => String(row.rank) === selector.value);
    const values = [
      ["Purchases across this contract", usdc(flow.trade_debits_microusdc)],
      ["Sales", usdc(flow.trade_credits_microusdc)],
      ["Redemptions", usdc(flow.redemption_microusdc)],
      ["Collateral released by merging paired shares", usdc(flow.merge_microusdc)],
      ["Collateral posted to split into paired shares", usdc(flow.split_microusdc)],
      ["Net observed cash", usdc(flow.net_cash_microusdc)],
      ["Yes shares remaining in the records", computeCash.format(flow.remaining_yes_microshares / 1_000_000)],
    ];
    const list = el("dl", null, "ce-cohort-flow");
    for (const [name, value] of values) {
      const row = el("div");
      row.append(el("dt", name), el("dd", value));
      list.append(row);
    }
    reading.replaceChildren(list);
  }
  selector.addEventListener("change", update);
  update();
  section.append(details);
  const source = el("p", "Beneficial owners and the return on the early fills alone remain unverified. ");
  appendLink(source, "Polymarket activity documentation", "https://data-api.polymarket.com/v2/docs");
  section.append(source);
}

function renderAsxReopening(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Australian shares after the Cuba strike");
  heading.id = "ce-asx-reopening";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.capture_date) {
    section.append(el("p", "The Australian historical comparison had yet to be compiled by this date."));
    return;
  }
  section.append(el("p", "The ASX reopened on December 29. Both shares had last closed on December 24. The S&P/ASX 200 rose 0.57% on reopening."));
  const controls = el("div", null, "ce-form4-controls");
  const listingLabel = el("label", "Listing");
  const listingControl = el("select");
  listingControl.append(...audit.listings.map(({ symbol, company }) => new Option(`${company} (${symbol})`, symbol)));
  listingLabel.append(listingControl);
  const comparisonLabel = el("label", "Earlier trading windows");
  const comparison = el("select");
  comparisonLabel.append(comparison);
  controls.append(listingLabel, comparisonLabel);
  const body = el("div");
  section.append(controls, body);

  const subsets = [
    ["all", "All adjacent quoted sessions", () => true],
    ["same", "Same starting price", (row) => row.same_start_price],
    ["gap", "At least three calendar days apart", (row) => row.calendar_days >= 3],
    ["range", "Both closes within reported ranges", (row) => row.both_closes_inside_range],
    ["recent", "After the Antilles offer result", (row) => row.inside_recent_period],
  ];
  const selected = () => audit.listings.find(({ symbol }) => symbol === listingControl.value);
  function draw() {
    const listing = selected();
    const subset = subsets.find(([id]) => id === comparison.value);
    const earlier = listing.earlier_windows.filter(subset[2]);
    const atLeast = earlier.filter((row) => row.at_least_reopening).length;
    const summary = el("p", `${atLeast} of ${earlier.length} earlier windows gained at least as much as the ${signedReturn.format(listing.close_change_pct)}% reopening move.`);
    summary.setAttribute("role", "status");
    body.replaceChildren(
      el("p", `${listing.company} returned ${signedReturn.format(listing.close_change_pct)}% on reopening and ${signedReturn.format(listing.next_change_pct)}% through ${formatDay(listing.following.date)}, both measured from the December 24 close.`),
      el("p", `Reopening volume was ${number.format(listing.reopening.volume_shares)} shares, ${Math.round(listing.reopening.volume_shares / listing.prior_20_volume_median)} times its median over 20 quoted sessions before December 24. ${listing.prior_volume_at_least} of ${listing.prior_quoted_sessions} earlier observed sessions matched or exceeded that volume.`),
      summary,
    );
    const followup = el("ul", null, "ce-market-fits");
    followup.setAttribute("aria-label", "Closing returns since December 24");
    for (const { session, cumulative_pct } of listing.followup ?? []) {
      followup.append(el("li", `${formatDay(session.date)} · ${signedReturn.format(cumulative_pct)}% · ${number.format(session.volume_shares)} shares`));
    }
    body.append(followup);
    const range = [listing.close_change_pct, ...earlier.map((row) => row.close_change_pct)];
    const minimum = Math.min(0, ...range);
    const maximum = Math.max(1, ...range);
    const scale = (value) => (value - minimum) / (maximum - minimum);
    const bins = Array(20).fill(0);
    for (const row of earlier) bins[Math.min(19, Math.floor(scale(row.close_change_pct) * 20))] += 1;
    const plot = el("div", null, "ce-rolling-plot");
    plot.setAttribute("aria-hidden", "true");
    plot.style.setProperty("--ce-event-position", `${Math.min(99.5, scale(listing.close_change_pct) * 100)}%`);
    const largest = Math.max(1, ...bins);
    for (const count of bins) {
      const bar = el("span");
      bar.style.setProperty("--ce-frequency", `${count / largest * 100}%`);
      plot.append(bar);
    }
    const axis = el("div", null, "ce-rolling-axis");
    axis.setAttribute("aria-hidden", "true");
    axis.append(el("span", `${signedReturn.format(minimum)}%`), el("span", `${signedReturn.format(maximum)}%`));
    const details = el("details", null, "ce-chart-table");
    details.append(el("summary", "Inspect the comparison dates"));
    const optionLabel = el("label", "Earlier window");
    const chooser = el("select");
    chooser.append(...earlier.map((row, index) => new Option(
      `${formatDay(row.start)} to ${formatDay(row.end)} · ${signedReturn.format(row.close_change_pct)}%`, index)));
    optionLabel.append(chooser);
    if (earlier.length) {
      const windowReadout = el("p");
      windowReadout.setAttribute("aria-live", "polite");
      function readWindow() {
        const row = earlier[Number(chooser.value)];
        windowReadout.textContent = `Closing return ${signedReturn.format(row.close_change_pct)}% over ${row.calendar_days} ${row.calendar_days === 1 ? "calendar day" : "calendar days"}.`;
      }
      chooser.addEventListener("change", readWindow);
      readWindow();
      details.append(optionLabel, windowReadout);
    }
    const note = el("p", `The audit found ${listing.missing_quotes.length} earlier dates without a usable quote and ${listing.closes_outside_range.length} closes outside the provider’s reported day range. The longest earlier window spanned ${Math.max(...listing.earlier_windows.map((row) => row.calendar_days))} calendar days. The reopening window spanned ${listing.reopening_calendar_days}.`);
    const sources = el("p");
    appendLink(sources, listing.company + " price history", listing.source);
    sources.append(document.createTextNode(" · "));
    appendLink(sources, "ASX calendar", audit.calendar_source);
    sources.append(document.createTextNode(" · "));
    appendLink(sources, "ASX 200 close reported by AAP", "https://www.riverineherald.com.au/aap-finance/aussie-shares-extend-gains-to-seventh-session/");
    details.append(note, sources);
    body.append(plot, axis, el("p", "Gold marks the reopening move. Bars count earlier closing moves in the selected sample.", "ce-rolling-note"), details);
  }

  function listingChanged() {
    comparison.replaceChildren(...subsets.filter(([id]) => id !== "recent" || selected().comparison_since)
      .map(([id, label]) => new Option(label, id)));
    draw();
  }
  listingControl.addEventListener("change", listingChanged);
  comparison.addEventListener("change", draw);
  listingChanged();
}

function renderLicensingClock(audit, through, container, oversightCase = "") {
  const transition = oversightCase === "gillon-transition";
  const trails = oversightCase === "cuba" ? ["Congressional oversight", "United Nations record"]
    : oversightCase === "venezuela" ? ["NABEP agreement", "Custody account"] : null;
  const section = el("section", null, "ce-market-benchmark ce-licensing-clock");
  const title = el("h3", transition ? "Doffermyre’s move from Interior to Gillon’s lobbying team"
    : trails ? "Oversight requests and responses" : "What did U.S. agencies authorize?");
  title.id = transition ? "ce-gillon-transition" : trails ? "ce-oversight-production" : "ce-licensing-clock";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);

  const records = audit.records.filter(({ disclosure, trail }) => disclosure.date <= through && (!trails || trails.includes(trail)))
    .sort((left, right) => left.disclosure.date.localeCompare(right.disclosure.date));
  if (!records.length) {
    section.append(el("p", transition || trails ? "No records in this comparison had been published by the selected date."
      : "The earliest regulatory text in this comparison is the July 2025 edition of the contingent-contract rule."));
    return;
  }
  const hasRegistration = transition && records.some(({ id }) => id === "registrant");
  section.append(el("p", transition
    ? (hasRegistration ? "The original lobbying registration listed July 1. The amendment moved the date back to June 1. Both were filed October 20. The records leave the first consulting contact and the roles of officials in the May negotiations open."
      : "Compare the dated records of Interior service and the Sherritt proposal. Each entry indicates when its source became public.")
    : trails
    ? "Follow the requests, votes, and reports of document production. Elapsed days compare public record dates. Each entry gives the source and the records still needed to establish what was delivered."
    : "The records distinguish talks from permission to buy fuel, pay under the consent agreement, restart a mine or complete a transaction. The elapsed days come from dated records. Agency receipt and decision dates are needed to compare review times."));
  const field = el("div", null, "ce-form4-controls");
  const label = el("label", transition ? "Records to show" : trails ? "Oversight trail" : "Licensing trail");
  const select = el("select");
  select.append(new Option("All trails", ""), ...Array.from(new Set(records.map(({ trail }) => trail)), (trail) => new Option(trail)));
  label.append(select);
  field.append(label);
  const order = transition ? el("select") : null;
  if (order) {
    const orderField = el("label", "Order by");
    order.append(new Option("Event or effective date", "event"), new Option("Public record date", "publication"));
    orderField.append(order);
    field.append(orderField);
  }
  const result = el("p", null, "ce-note");
  result.setAttribute("role", "status");
  const elapsed = el("dl", null, "ce-audit-figures ce-licensing-intervals");
  const list = el("ol", null, "ce-licensing-records");
  function showTrail() {
    const selected = records.filter(({ trail }) => !select.value || trail === select.value);
    const byEvent = order?.value === "event";
    if (byEvent) selected.sort((left, right) =>
      (left.event_date ?? left.disclosure.date).localeCompare(right.event_date ?? right.disclosure.date));
    result.textContent = `${selected.length} ${selected.length === 1 ? "record" : "records"} available by ${through}.`;
    elapsed.replaceChildren();
    for (const { interval, days, known_by: knownBy } of audit.elapsed) {
      if (knownBy > through || !selected.some(({ id }) => id === interval.from || id === interval.to)) continue;
      const value = el("div");
      value.append(el("dt", interval.label), el("dd", `${number.format(days)} ${days === 1 ? "day" : "days"}`));
      elapsed.append(value);
    }
    list.replaceChildren(...selected.map(({ id, title: name, stage, trail, event_date: eventDate, disclosure, finding, missing }) => {
      const item = el("li");
      const opened = el("details");
      const summary = el("summary");
      const date = byEvent && eventDate ? eventDate : disclosure.date;
      const stamp = el("time", `${byEvent && eventDate ? "" : "Published "}${filingDate(date)}`);
      stamp.dateTime = date;
      summary.append(stamp, el("strong", name), el("small", `${trail} · ${stage}`));
      opened.append(summary, el("p", finding));
      if (eventDate && eventDate !== disclosure.date) {
        opened.append(el("p", transition ? `Event or effective date ${filingDate(eventDate)}. Public record dated or available by ${filingDate(disclosure.date)}.`
          : `The source puts the event on ${eventDate}.`, "ce-note"));
      }
      opened.append(el("p", missing, "ce-licensing-needed"));
      const links = [[`Read the source (${disclosure.locator})`, disclosure.source]];
      if (id === "nabep-subpoena-motion") links.push(["Archived motion (PDF)", resource + "house-nabep-subpoena-motion.pdf"]);
      if (id === "nabep-subpoena-vote") links.push(["Archived roll call (PDF)", resource + "house-nabep-subpoena-roll-call.pdf"]);
      sourceLinks(opened, links);
      if (id === "nabep-subpoena-vote") {
        const graph = el("a", "See Salazar’s vote in the evidence graph");
        graph.href = `?case=venezuela&entity=maria-elvira-salazar&item=salazar-nabep-subpoena-vote&through=${through}`;
        opened.append(graph);
      }
      const indexed = {
        "doffermyre-ethics-energy-transfer": "doffermyre-oge-ethics-2025",
        "doffermyre-certified-recusals": "doffermyre-oge-compliance-2025",
        "gillon-ld1-original-effective-date": "gillon-original-registration",
        registrant: "registration",
      }[id];
      if (indexed) {
        const document = el("a", "Search the document text");
        document.href = `?case=cuba&view=documents&document=${indexed}&through=${through}`;
        opened.append(document);
      }
      if (id === "doffermyre-signed-interior-may22" || id === "registrant") {
        const graph = el("a", id === "registrant" ? "Trace the lobbying registration in 3D" : "Trace the Interior role in 3D");
        const edge = id === "registrant" ? "representation" : "doffermyre-interior-solicitor-role";
        graph.href = `?case=cuba&entity=william-doffermyre&item=${edge}&through=${through}`;
        opened.append(graph);
      }
      item.append(opened);
      return item;
    }));
  }
  select.addEventListener("change", showTrail);
  order?.addEventListener("change", showTrail);
  section.append(field, result, elapsed, list);
  showTrail();

  if (records.some(({ id }) => id === "gillon-talks")) {
    const request = el("details", null, "ce-method");
    const lastDate = through < audit.as_of ? through : audit.as_of;
    request.append(el("summary", "Draft requests for State and Treasury records"),
      el("p", `For State, request the non-objection letters or emails, their attachments and Treasury referrals concerning Sherritt, Gillon Capital and any rival consortium from April 1 through ${lastDate}. Include any record showing when each request was received, reviewed and answered.`),
      el("p", `For Treasury, request the corresponding case index and releasable decision records from April 1 through ${lastDate}. Seek case identifiers, submission and completeness dates, referrals, disposition dates and notices. Identify Moa fuel, Moa Bay consent, operating restart and transaction authority as separate requests or topics. Ask for releasable portions where any document is withheld in part.`));
    sourceLinks(request, [["State’s public records portal", "https://pal.foia.state.gov/app/home.aspx"],
      ["Treasury’s public records portal", "https://home.treasury.gov/footer/freedom-of-information-act/submit-a-request"]]);
    section.append(request);
  }
  sourceLinks(section, [transition ? ["Download the lobbying chronology", resource + "doffermyre-transition.json"]
    : trails ? ["Download the oversight chronology", resource + "oversight-production.json"]
    : ["Download the licensing chronology", resource + "licensing-clock.json"]]);
}

function renderRivalCapital(audit, through, container) {
  const { input } = audit;
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Who backed the rival Sherritt bid?");
  heading.id = "ce-rival-capital";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const stages = [input.agreement, input.credit, input.offer, input.closing, input.proposal_public, input.identified]
    .filter(({ event_date: date, disclosure }) => date <= through && disclosure.date <= through);
  if (!stages.length) {
    section.append(el("p", "The first dated record in this comparison is Mitsubishi’s January 16, 2026 acquisition announcement."));
    return;
  }
  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", currencyDisplay: "code", maximumFractionDigits: 0 });
  const yenBillions = (millions) => `¥${number.format(millions / 1000)} billion`;
  const money = dollars.format;
  section.append(el("p", "The Aethon sale had several sellers. The chronology lets you see when their transaction closed and when the proposed investment in Sherritt became public."));
  if (through >= input.offer.disclosure.date && through >= input.closing.disclosure.date) {
    section.append(el("p", `Mitsubishi closed the Aethon acquisition ${audit.days_offer_to_close} days after the June 26 submission of the rival Sherritt proposal. The consortium confirmed its terms publicly ${audit.days_close_to_rival_announcement} days after the Aethon closing. The equity commitment letters and any transfers to the consortium remain unverified.`));
  }
  const field = el("div", null, "ce-form4-controls");
  const label = el("label", "Funding record");
  const select = el("select");
  select.append(...stages.map(({ label: name, event_date: date }, index) => new Option(`${formatDay(date)} · ${name}`, String(index))));
  select.value = String(Math.max(0, stages.findIndex(({ label: name }) => name === input.closing.label)));
  label.append(select);
  field.append(label);
  const detail = el("div");
  detail.setAttribute("aria-live", "polite");
  function showStage() {
    const stage = stages[Number(select.value)];
    detail.replaceChildren(el("p", `Event dated ${formatDay(stage.event_date)}. Cited record dated ${formatDay(stage.disclosure.date)}.`, "ce-note"));
    sourceLinks(detail, [[stage.disclosure.locator, stage.disclosure.source]]);
  }
  select.addEventListener("change", showStage);
  section.append(field, detail);
  showStage();

  const accounting = el("details", null, "ce-method");
  accounting.append(el("summary", "Mitsubishi’s purchase price and acquisition financing"),
    el("p", `Mitsubishi’s January estimate was ${money(input.estimated_equity_usd)} for the equity, plus ${money(input.estimated_net_debt_usd)} of target net debt. The sellers it named included Ontario Teachers’ Pension Plan, RedBird and Aethon Energy Management.`));
  if (through >= input.credit.disclosure.date) {
    accounting.append(el("p", `JBIC’s portions of the loans signed with the two Mitsubishi borrowers add up to approximately ${money(audit.aggregate_jbic_commitments_usd)}. The bank described the loans as acquisition financing for Mitsubishi.`));
  }
  if (through >= input.accounts.date) {
    accounting.append(el("p", `Mitsubishi’s November filing reports ${yenBillions(audit.identifiable_assets_jpy_millions)} in identifiable assets and ${yenBillions(audit.liabilities_jpy_millions)} in liabilities. The resulting net assets, less ${yenBillions(input.noncontrolling_jpy_millions)} of noncontrolling interest, reconcile to ${yenBillions(input.reported_consideration_jpy_millions)} in aggregate purchase consideration. The buyer’s filing does not allocate proceeds by seller.`));
    sourceLinks(accounting, [["Purchase accounting filed in Japan", input.accounts.source]]);
  }
  section.append(accounting);
  if (through >= input.identified.disclosure.date) {
    section.append(el("p", "Bloomberg reported Albert Huddleston as the U.S. anchor behind the rival offer. Its syndicated story names Chota Capital. The consortium’s own release left the anchor unnamed."));
    sourceLinks(section, [["Bloomberg’s original report", input.identified.disclosure.source]]);
  }
  if (through >= input.texas.date) {
    section.append(el("p", "Texas lists A. D. Huddleston as Chota Capital’s manager. A separate SEC filing for Aethon Energy Management lists Gordon Huddleston as a control person in the 75% or more direct ownership band. The filings cover different legal entities."));
    sourceLinks(section, [["Chota’s Texas filing", input.texas.source], ["Aethon’s SEC ownership schedule", input.adviser.source]]);
  }

  if (through >= input.as_of) {
    const finance = el("details", null, "ce-method");
    finance.append(el("summary", "Federal campaign receipt comparison"),
      el("p", `For the 2020 Trump campaign, the selected FEC receipts contain ${money(audit.trump_positive_cents / 100)} in positive entries and ${money(Math.abs(audit.trump_negative_cents) / 100)} in negative entries, leaving a signed subtotal of ${money(audit.trump_signed_cents / 100)}. ${audit.matched_winred_rows} WinRed records match the positive candidate entries by date and amount. Counting the conduit rows again would duplicate those reported amounts.`),
      el("p", `Two separate 2016 Hillary Victory Fund reports list ${money(audit.hillary_victory_receipts_cents / 100)} in receipts. The records share a normalized address key with the 2020 disclosures. The candidate subtotal describes the selected Schedule A entries. The negative amounts alone do not identify refunds or establish total lifetime giving.`));
    sourceLinks(finance, [["Trump committee receipts", "https://www.fec.gov/data/receipts/individual-contributions/?committee_id=C00580100&contributor_name=Huddleston%2C%20Albert&two_year_transaction_period=2020"],
      ["Hillary Victory Fund receipts", "https://www.fec.gov/data/receipts/individual-contributions/?committee_id=C00586537&contributor_name=Huddleston%2C%20Albert&two_year_transaction_period=2016"]]);
    section.append(finance);
  }
  sourceLinks(section, [["Download the funding and receipt audit", resource + "rival-capital-audit.json"]]);
}

function renderSherrittBridge(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-sherritt-bridge");
  const heading = el("h3", "Who financed Sherritt’s bridge?");
  heading.id = "ce-sherritt-bridge";
  section.setAttribute("aria-labelledby", heading.id);
  if (!audit || through < "2026-12-28") {
    section.append(heading, el("p", "The closing and distribution filings are available together from December 28."));
    container.append(section);
    return;
  }
  const { input, allocations, redemptions } = audit;
  const cad = (dollars) => `C$${number.format(Math.round(dollars))}`;
  const millions = (dollars) => `C$${(dollars / 1e6).toFixed(2)} million`;
  const opening = el("dl", null, "ce-auto-trade-windows");
  autoMeasure(opening, "Gross cash at closing", millions(allocations[0].gross_issue_cash));
  autoMeasure(opening, "New notes issued for cash", millions(input.initial_face));
  autoMeasure(opening, "Existing face slated for priority exchange", millions(input.old_rollup_approx));
  section.append(heading, el("p", "The December 18 closing gave Sherritt new cash and moved participating creditors into a higher-ranking series. The contracts show how those two amounts differ."), opening);

  const tabs = el("div", null, "ce-glencore-views");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Bridge financing analysis");
  const body = el("div");
  const views = [["cash", "Cash and fees"], ["warrants", "Warrants"], ["filings", "Filings"]];
  for (const [id, label] of views) {
    const button = el("button", label);
    button.type = "button";
    button.value = id;
    if (id === "filings") button.setAttribute("aria-label", "Filings and conditions");
    button.addEventListener("click", () => draw(id));
    tabs.append(button);
  }
  const [subscriptionField, subscription] = autoSelect("New note principal subscribed by other holders", allocations.map((row, index) =>
    [String(index), row.other_face === input.initial_face ? "Full issue · outer bound" : cad(row.other_face)]));
  const [financingField, financing] = autoSelect("Qualifying early redemption funds", redemptions.map((row, index) => [String(index), cad(row.funding)]));
  financing.value = "2";
  const choiceFields = el("div", null, "ce-auto-controls");
  choiceFields.append(subscriptionField);
  const flow = el("div", null, "ce-sherritt-bridge-flow");
  flow.setAttribute("role", "img");
  const base = el("span", null, "ce-sherritt-bridge-base");
  const reserve = el("span", null, "ce-sherritt-bridge-reserve");
  flow.append(base, reserve);
  const key = el("div", null, "ce-sherritt-bridge-key");
  for (const [label, role] of [["Base note principal", "base"], ["Interest funding", "reserve"]]) {
    const item = el("span", label);
    const swatch = el("i", null, `ce-sherritt-bridge-${role}`);
    swatch.setAttribute("aria-hidden", "true");
    item.prepend(swatch);
    key.append(item);
  }
  const allocationResults = el("dl", null, "ce-auto-trade-windows");
  allocationResults.setAttribute("aria-live", "polite");
  const amountResults = el("dl", null, "ce-auto-trade-windows");
  amountResults.setAttribute("aria-live", "polite");
  const cashPanel = el("div");
  const redemption = el("details", null, "ce-chart-table");
  redemption.append(el("summary", "Model early redemption using qualifying funds"),
    el("p", "The issuer’s terms describe a 105% redemption price during the initial six months for qualifying proceeds, which can include eligible government financing. Choose an amount to see how much note principal it would retire."), financingField, amountResults);
  cashPanel.append(el("p", `Sherritt says holders of about ${millions(input.pro_rata_participant_old_face_approx)} of old notes took part in its offer. It did not disclose how much new principal they subscribed. Change the subscription below to test the signed formula.`),
    choiceFields, flow, key, allocationResults,
    el("p", "The interest funding notes replace liquidity used for the October interest payment. Backstop arrangement and commitment fees apply to base cash and are paid in new notes. The gross cash from the new issue stays fixed across the modeled subscriptions."),
    redemption);

  const warrantsPanel = el("div");
  const warrantRows = el("dl", null, "ce-auto-trade-windows");
  autoMeasure(warrantRows, "Warrant instruments in the Canadian filing", number.format(input.canada_warrants));
  autoMeasure(warrantRows, "Warrant instruments in the outside-Canada filing", number.format(input.foreign_warrants));
  autoMeasure(warrantRows, "Kyma fund and separately advised accounts", number.format(input.kyma_group_warrants));
  autoMeasure(warrantRows, "All other backstoppers combined", number.format(audit.non_kyma_warrants));
  const provinces = el("ol", null, "ce-venue-windows");
  for (const row of input.jurisdictions) {
    const li = el("li");
    li.append(el("strong", row.name), el("span", `${row.purchasers} · ${cad(row.amount_cents / 100)}`));
    provinces.append(li);
  }
  const geography = el("details", null, "ce-chart-table");
  geography.append(el("summary", "Read the jurisdiction totals in the Canadian filing"),
    el("p", `The Canadian form lists ${input.canada_purchasers} purchasers and ${cad(input.canada_total_cents / 100)} in the amount column. The province rows give counts and reported amounts. Purchaser identities are absent from the public copy.`),
    provinces, el("p", "Amounts in the forms describe the securities distributions. Use the closing announcement for gross new cash."));
  warrantsPanel.append(el("p", "The two distribution reports account for 100,000 warrant instruments. Those instruments initially cover about 78.93 million underlying shares. Kyma’s fund and its advised accounts report distinct positions."), warrantRows,
    el("p", `Sherritt names ${input.backstops.slice(0, -1).join(", ")} and ${input.backstops.at(-1)} as backstoppers. The public reports leave the individual allocations of the other backstoppers open.`), geography);
  auditLink(warrantsPanel, "Trace Kyma’s sales and reported holdings", "cuba", "ce-kyma-exposure", through);

  const filingsPanel = el("div");
  filingsPanel.append(el("p", "The signed purchase agreement lets qualifying U.S. backstoppers elect to fund a segregated account while retaining financing rights. The account restricts permitted uses. The controlling term sheet was redacted, so the filings leave the detailed Cuba funding conditions and actual transfers open."));
  const documents = el("ol", null, "ce-bridge-filings");
  for (const source of input.sources.filter((row) => row.date <= through).toSorted((a, b) => b.date.localeCompare(a.date))) {
    const item = el("li");
    item.append(el("strong", source.title), el("small", `${filingDate(source.date)} · ${source.locator}`), el("p", source.finding));
    sourceLinks(item, [["Read the original filing", source.url]]);
    documents.append(item);
  }
  filingsPanel.append(documents);

  function updateAllocation() {
    const selected = allocations[Number(subscription.value)];
    const share = 100 * selected.interest_funding_face / input.initial_face;
    base.style.inlineSize = `${100 - share}%`;
    reserve.style.inlineSize = `${share}%`;
    flow.setAttribute("aria-label", `${cad(selected.base_face)} in base note principal and ${cad(selected.interest_funding_face)} in interest funding note principal`);
    allocationResults.replaceChildren();
    autoMeasure(allocationResults, "Base note principal", cad(selected.base_face));
    autoMeasure(allocationResults, "Interest funding note principal", cad(selected.interest_funding_face));
    autoMeasure(allocationResults, "Estimated arrangement and commitment fee notes", cad(selected.total_fee_notes));
  }
  function updateRedemption() {
    const row = redemptions[Number(financing.value)];
    amountResults.replaceChildren();
    autoMeasure(amountResults, "Principal retired", cad(row.redeemed_face));
    autoMeasure(amountResults, "Premium paid to noteholders", cad(row.premium));
    autoMeasure(amountResults, "Annualized cash coupon on the retired principal", cad(row.annualized_cash_coupon_on_redeemed_face));
  }
  const panels = { cash: cashPanel, warrants: warrantsPanel, filings: filingsPanel };
  function draw(id) {
    for (const button of tabs.querySelectorAll("button")) button.setAttribute("aria-pressed", String(button.value === id));
    body.replaceChildren(panels[id]);
  }
  subscription.addEventListener("change", updateAllocation);
  financing.addEventListener("change", updateRedemption);
  updateAllocation();
  updateRedemption();
  draw("cash");
  section.append(tabs, body);
  sourceLinks(section, [["Download the Blood analysis and dated filing references", resource + "sherritt-bridge.json"]]);
  auditLink(section, "Examine the board settlement and license triggers", "cuba", "ce-sherritt-governance", through);
  container.append(section);
}

function renderSherrittGovernance(audit, through, container) {
  const { input, put_scenarios: scenarios } = audit;
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "How Sherritt’s board contest ended");
  heading.id = "ce-sherritt-governance";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const known = input.events.filter(({ event_date: eventDate, record }) => eventDate <= through && record.date <= through);
  if (!known.length) {
    section.append(el("p", "The first record in this timeline is Sherritt’s May 14 account of the interim Ontario court order."));
    return;
  }
  section.append(el("p", "The meeting dispute, Sherritt’s settlement with Kyma and the noteholder financing each changed a different part of the deal. The issuer and the investor supplied separate accounts of the court proceedings."));
  const controls = el("div", null, "ce-form4-controls");
  const label = el("label", "Governance event");
  const picker = el("select");
  picker.append(...known.map((event) => new Option(`${formatDay(event.event_date)} · ${event.title}`, event.id)));
  picker.value = (known.find(({ id }) => id === "settlement") ?? known.at(-1)).id;
  label.append(picker);
  controls.append(label);
  const detail = el("div");
  detail.setAttribute("aria-live", "polite");
  function showEvent() {
    const event = known.find(({ id }) => id === picker.value);
    detail.replaceChildren(el("h4", event.title), el("p", event.text),
      el("p", `${event.account}. Record dated ${formatDay(event.record.date)}.`, "ce-note"));
    sourceLinks(detail, [["Read the dated record", event.record.source]]);
  }
  picker.addEventListener("change", showEvent);
  section.append(controls, detail);
  showEvent();

  if (through >= input.put.amendment_record.date) {
    const cash = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", currencyDisplay: "code" });
    const amount = (cents) => cash.format(cents / 100);
    section.append(el("h4", "Kyma and Pala’s amended note puts"),
      el("p", "Before the amendment, the December 15 tranche covered C$12.5 million of old principal in aggregate. The prior cash terms were 105% plus accrued and unpaid interest. The amended terms moved the exercise deadline to March 31, 2027 and use higher-priority 1.5-lien notes."));
    if (through >= input.put.closing_record.date) {
      section.append(el("p", "The interim financing closed on December 18. The announced rules prohibit setting aside notes from the roll-up for this put. The balance eligible for exercise and each holder’s allocation remain unknown."));
    }
    const scenarioControl = el("div", null, "ce-form4-controls");
    const scenarioLabel = el("label", "Assumed share of the original principal delivered");
    const scenario = el("select");
    scenario.append(...scenarios.map(({ use_bps: fraction }) => new Option(`${fraction / 100}%`, String(fraction))));
    scenario.value = String(scenarios.at(-1).use_bps);
    scenarioLabel.append(scenario);
    scenarioControl.append(scenarioLabel);
    const readout = el("dl", null, "ce-audit-figures");
    readout.setAttribute("aria-live", "polite");
    function showScenario() {
      const result = scenarios.find(({ use_bps: fraction }) => fraction === Number(scenario.value));
      readout.replaceChildren(...[
        ["Old principal delivered", amount(result.old_face_dollars * 100)],
        ["Old cash terms before interest", amount(result.prior_cash_before_interest_cents)],
        ["New secured note principal", amount(result.replacement_face_cents)],
        ["New annualized cash coupon at 12%", amount(result.annualized_cash_coupon_cents)],
      ].map(([name, value]) => {
        const entry = el("div");
        entry.append(el("dt", name), el("dd", value));
        return entry;
      }));
    }
    scenario.addEventListener("change", showScenario);
    section.append(scenarioControl, readout,
      el("p", "The new notes in this scenario are debt principal. Annualized interest assumes the cash coupon and a full year on that principal. The figures give no evidence of exercise or payment, and the replacement notes generate no additional backstop fees or warrants."));
    sourceLinks(section, [["Original put terms", input.put.original_record.source],
      ["September financial statements", input.put.scheduled_record.source + "#page=70"],
      ["Amended terms", input.put.amendment_record.source + "#page=3"]]);
    showScenario();
  }
  if (through >= input.seat.disposition_audit.date) {
    const seat = input.seat;
    section.append(el("h4", "Kyma’s existing right to nominate a director"),
      el("p", `The circular puts the threshold at 10%. After the reported sales the fund held ${number.format(seat.after_sale_shares)} shares, or ${(audit.kyma_post_disposition_bps / 100).toFixed(2)}% on the disclosed denominator. That left ${number.format(audit.kyma_headroom_after)} shares above the minimum on that denominator.`),
      el("p", `If the fund’s holdings stay fixed, more than ${number.format(audit.kyma_max_new_shares_at_post_disposition_holdings)} newly issued shares would take it below 10%. That calculation assumes no warrant exercise, purchases or change to the nomination terms. The noteholders’ nominee and Gillon’s conditional nominee have separate terms.`));
    sourceLinks(section, [["Nomination terms", seat.nomination_record.source], ["Fund disposition audit", seat.disposition_audit.source]]);
  }
  sourceLinks(section, [["Download the governance and note-put audit", resource + "sherritt-governance-audit.json"]]);
}

function renderSherrittOwners(audit, through, container) {
  const { input, balances, sessions, volume_comparison: volumes } = audit;
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Who held Sherritt shares when the price rebounded?");
  heading.id = "ce-sherritt-owners";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const available = input.vehicles.map((vehicle, index) => ({ vehicle, index }))
    .filter(({ vehicle }) => vehicle.disclosure.date <= through);
  if (!available.length) {
    section.append(el("p", "The first ownership and cost disclosures in this comparison became public on December 2."));
    return;
  }

  const dollars = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", currencyDisplay: "code" });
  const cash = (microunits) => dollars.format(microunits / 1_000_000);
  const price = (microunits) => `CAD ${(microunits / 1_000_000).toFixed(3)}`;
  const byDate = sessions.filter(({ quote }) => quote.record.date <= through);
  const controls = el("div", null, "ce-form4-controls");
  const holderLabel = el("label", "Shareholder account");
  const holder = el("select");
  holder.append(...available.map(({ vehicle, index }) => new Option(vehicle.name, String(index))));
  if (available.some(({ index }) => index === 1)) holder.value = "1";
  holderLabel.append(holder);
  controls.append(holderLabel);
  const close = el("select");
  if (byDate.length) {
    const closeLabel = el("label", "Toronto closing date");
    close.append(...byDate.map(({ quote }) => new Option(formatDay(quote.record.date), quote.record.date)));
    close.value = byDate[Math.min(1, byDate.length - 1)].quote.record.date;
    closeLabel.append(close);
    controls.append(closeLabel);
  }

  section.append(el("p", "The December disclosures trace Nevada Capital and the retirement fund to Seymour Schulich. The Schulich Foundation disclosed its shares separately. A price rebound can raise the quoted value of a position even when it remains below the holder’s purchase cost."), controls);
  const output = el("div");
  output.setAttribute("aria-live", "polite");
  const terms = el("details", null, "ce-method");
  const trades = el("ul");
  terms.append(el("summary", "Reported transactions for this account"), trades);
  function draw() {
    const index = Number(holder.value);
    const position = balances[index];
    const vehicle = input.vehicles[index];
    const mark = byDate.find(({ quote }) => quote.record.date === close.value);
    const figures = el("dl", null, "ce-audit-figures");
    const items = [
      ["Shares disclosed", number.format(position.current_shares)],
      ["Disclosed purchase cost", cash(position.priced_cost_cents * 10_000)],
    ];
    if (mark) {
      const value = mark.marks[index];
      items.push(["Change from December 24", cash(value.move_microunits)],
        ["Priced shares above or below cost", cash(value.priced_lots_mark_less_cost_microunits)]);
    }
    for (const [label, value] of items) {
      const entry = el("div");
      entry.append(el("dt", label), el("dd", value));
      figures.append(entry);
    }
    const coverage = el("p", `The disclosed purchase costs cover ${number.format(position.priced_shares)} shares. `);
    if (position.other_shares) coverage.append(`The cost of the other ${number.format(position.other_shares)} shares is unverified. `);
    if (mark) coverage.append(`At ${price(mark.quote.close_microunits)} per share, the position would be worth ${cash(mark.marks[index].position_microunits)} if held unchanged. These quoted values exclude commissions and taxes. `);
    if (position.reported_sale_cents) coverage.append(`The account’s separate April sale brought in ${cash(position.reported_sale_cents * 10_000)} in reported gross proceeds.`);
    output.replaceChildren(figures, coverage);
    sourceLinks(output, [["Ownership and cost disclosure", vehicle.disclosure.source], ...(mark ? [["Toronto price history", mark.quote.record.source]] : [])]);
    trades.replaceChildren(...vehicle.trades.map((trade) => el("li",
      `${formatDay(trade.date)}. ${number.format(Math.abs(trade.shares))} shares ${trade.shares > 0 ? "bought" : "sold"}. ${trade.consideration_cents === null ? "Consideration undisclosed." : cash(trade.consideration_cents * 10_000)}`)));
  }
  holder.addEventListener("change", draw);
  close.addEventListener("change", draw);
  section.append(output, terms);
  draw();

  if (through >= input.schulich_undertaking.date) {
    section.append(el("h4", "Who could vote at the December meeting?"),
      el("p", "Schulich and Nevada Capital disclosed that they would abstain at the December 29 meeting under an undertaking to Ontario Securities Commission staff. Their standstills provided for management’s director nominees if the holders elected to vote. The undertaking also restricted trading and transfers through the meeting, with at least 10 days’ written notice thereafter."));
    sourceLinks(section, [["Schulich’s undertaking", input.schulich_undertaking.source], ["Issuer’s settlement announcement", input.settlement.source]]);
  }
  if (through >= input.foundation_undertaking.date) {
    section.append(el("p", "The Foundation disclosed a separate undertaking covering acquisitions, disposals, transfers and voting through December 29, also with at least 10 days’ written notice thereafter."));
    sourceLinks(section, [["Foundation’s undertaking", input.foundation_undertaking.source]]);
  }
  if (through >= input.meeting.disclosure.date) {
    const { record_date: date, shares_represented: represented, directors } = input.meeting;
    const morris = directors.find(({ name }) => name === "Robert Morris");
    section.append(el("p", `The voting record date was ${formatDay(date)}. Sherritt reported ${number.format(represented)} shares represented at the meeting, or ${(audit.represented_bps / 100).toFixed(2)}% of outstanding shares. Robert Morris received ${number.format(morris.votes_for)} votes for and ${number.format(morris.votes_against)} against. All four nominees were elected and the results give no holder-by-holder votes.`));
    sourceLinks(section, [["Issuer’s voting results", input.meeting.disclosure.source]]);
  }
  if (through >= input.as_of) {
    const volume = el("details", null, "ce-method");
    volume.append(el("summary", "August purchases versus published daily volume"),
      el("p", "Each of the seven August purchases exceeded the daily volume displayed by both listing vendors. These comparisons use vendor listing series. CIRO’s broader half-month coverage can accommodate the purchases, but its aggregate rows cannot identify the trading venues or explain the date-level differences."));
    const rows = el("ul");
    for (const { vehicle, listing, reported_purchase: shares } of volumes) {
      rows.append(el("li", `${formatDay(listing.date)}. ${vehicle} reported ${number.format(shares)} shares bought. Vendor volumes were ${number.format(listing.shares)} and ${number.format(listing.second_vendor_shares)}.`));
    }
    volume.append(rows);
    for (const { period, estimated_covered_shares: covered, reported_purchases: purchases } of audit.covered_comparison) {
      volume.append(el("p", `${formatDay(period.start)} to ${formatDay(period.end)}. CIRO’s short-marked share count and rounded percentage imply about ${number.format(covered)} shares within its scope, against ${number.format(purchases)} disclosed purchases on the dates shown above.`));
    }
    sourceLinks(volume, [["S&P Global data via Stock Analysis", input.volume_source.source], ["Yahoo Finance’s Toronto series", input.second_volume_source.source],
      ...audit.covered_comparison.map(({ period }) => [`CIRO, ${formatDay(period.end)}`, period.disclosure.source])]);
    section.append(volume);
  }
  sourceLinks(section, [["Download the holder and vote audit", resource + "sherritt-owner-audit.json"]]);
}

function renderKymaExposure(audit, through, container, update = null) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Kyma’s Sherritt sales before the strike");
  heading.id = "ce-kyma-exposure";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const { input } = audit;
  if (through < input.captured) {
    section.append(el("p", `The two share entries were filed December 24. The cited reconciliation was compiled ${formatDay(input.captured)}.`));
    return;
  }

  const currency = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const cash = (microunits) => `C$${currency.format(microunits / 1_000_000)}`;
  const price = (microunits) => `C$${microunits / 1_000_000}`;
  section.append(el("p", "The filings name Kyma Capital Opportunities Master Fund as the registered holder. Its manager reported a private disposition on December 22 and a public-market disposition on December 23, both at C$0.215. The entries were filed December 24."));

  const figures = el("dl", null, "ce-audit-figures");
  for (const [label, amount] of [
    ["Starting shares", number.format(input.opening_shares)],
    ["Shares sold", number.format(audit.sold_shares)],
    ["Shares remaining", number.format(audit.ending_shares)],
    ["Implied gross proceeds", cash(audit.gross_sale_microunits)],
  ]) {
    const entry = el("div");
    entry.append(el("dt", label), el("dd", amount));
    figures.append(entry);
  }
  const filings = el("p");
  appendLink(filings, "Insider filing mirror", input.filing_mirror);
  filings.append(" · ");
  appendLink(filings, "Kyma’s December 21 ownership release", input.issuer_release);
  const transactions = el("ul", null, "ce-securities-list");
  for (const sale of input.sales) {
    const row = el("li");
    const detail = el("details");
    const kind = sale.channel === "private" ? "Private disposition" : "Public-market disposition";
    detail.append(el("summary", `${formatDay(sale.date)} · ${kind} · ${number.format(sale.shares)} shares`),
      el("p", `Filed ${formatDay(sale.filed)}. At ${price(sale.price_microunits)} per share, the reported quantity implies ${cash(sale.shares * sale.price_microunits)} gross. The remaining reported balance was ${number.format(sale.balance)} shares.`));
    row.append(detail);
    transactions.append(row);
  }
  const mismatch = el("p", `The December 23 sale was about ${audit.public_sale_volume_ratio.toFixed(0)} times the ${number.format(input.public_sale_vendor_quote.volume)} shares shown in the vendor’s volume field for the Toronto listing that day. The insider entry gives no specific venue. Reconciling the two records requires the consolidated tape and the original filing. `);
  appendLink(mismatch, "Displayed Toronto volume", input.market_source);
  section.append(figures, transactions, filings, mismatch);

  section.append(el("h4", "The value of the remaining shares"));
  const controls = el("div", null, "ce-form4-controls");
  const label = el("label", "Toronto closing date");
  const select = el("select");
  const visibleUpdate = update && update.input.new_filed <= through ? update : null;
  const marks = (visibleUpdate?.marks || audit.marks).filter(({ quote }) => quote.date <= through);
  select.append(...marks.map(({ quote }) => new Option(formatDay(quote.date), quote.date)));
  label.append(select);
  controls.append(label);
  const output = el("p");
  output.setAttribute("aria-live", "polite");
  function mark() {
    const row = marks.find(({ quote }) => quote.date === select.value);
    if (visibleUpdate) {
      output.textContent = `At the ${price(row.quote.close_microunits)} close, the ${number.format(row.shares)} shares in the reported balance were worth ${cash(row.position_microunits)} at the quoted price. That is ${cash(Math.abs(row.same_shares_change_microunits))} ${row.same_shares_change_microunits >= 0 ? "above" : "below"} the December 24 mark for the same number of shares.`;
    } else {
      output.textContent = `If the ${number.format(audit.ending_shares)} shares remained in the fund, the ${price(row.quote.close_microunits)} close implies a position value of ${cash(row.position_microunits)}, up ${cash(row.change_from_baseline_microunits)} from December 24. This is a change in quoted value conditional on the share count.`;
    }
  }
  select.addEventListener("change", mark);
  mark();
  section.append(controls, output,
    el("p", `The estimate covers the fund’s common shares. Its warrants initially covered about ${number.format(input.fund_warrant_underlying)} additional shares. Separately advised accounts held their own shares and warrants.`));
  const debt = el("details", null, "ce-method");
  debt.append(el("summary", "Separate note transactions"),
    el("p", `The reported private disposition of C$${number.format(input.notes.new_disposed_dollars)} in new 1.5-lien principal left C$${number.format(input.notes.new_closing_dollars)} of those notes. A separate public-market entry shows C$${number.format(input.notes.old_reacquired_dollars)} of old second-lien principal acquired. These are changes in face amount. The cash settlements remain unverified.`));
  const boundary = el("p", "The public excerpts give transaction dates and balances. Later sales could appear with a filing lag, and access to the original SEDI report was blocked during this review. ");
  appendLink(boundary, "Canadian insider reporting requirements",
    "https://www.bcsc.bc.ca/industry/issuer-regulation/requirements-for-reporting-insiders");
  section.append(debt, boundary);
  if (!visibleUpdate) return;

  const { equity, debt: sale, fund_filter, bridge_source, quotes_crosscheck, secondary_estimate_source,
    family_disclosure } = visibleUpdate.input;
  section.append(el("h4", "What Kyma disclosed after the strike"),
    el("p", `Both new entries were filed ${formatDay(equity.filed)}. The fund sold ${number.format(equity.shares)} shares on ${formatDay(equity.date)} at ${price(equity.price_microunits)} per share. The trade implies ${cash(visibleUpdate.equity_gross_microunits)} in gross proceeds and left ${number.format(equity.balance)} shares in the reported balance.`),
    el("p", `The share quantity is equivalent to ${(visibleUpdate.equity_sale_volume_ratio * 100).toFixed(2)}% of the Toronto listing’s reported volume that day. The filing names no venue.`, "ce-note"),
    el("p", `On ${formatDay(sale.date)}, the fund privately disposed of C$${number.format(sale.principal)} in 1.5-lien note principal, leaving C$${number.format(sale.closing_principal)} of that series. That reduced the prior reported principal by ${(visibleUpdate.debt_disposed_share * 100).toFixed(2)}%. The filing mirror displays ${price(sale.quote_observed_microunits)} for the note price.`));
  const quote = el("details", null, "ce-method");
  quote.append(el("summary", "How the note price affects the cash estimate"),
    el("p", `The same series was issued for C$95 per C$100 face. If the private sale used that quote basis, ${price(sale.quote_observed_microunits)} per C$100 would imply ${cash(visibleUpdate.debt_quote_per_hundred_illustration_microunits)} before interest and costs. The mirror leaves the private settlement amount unverified.`));
  const links = [["Fund-filtered filing mirror", fund_filter], ["Issuer’s note issue price", bridge_source],
    ["Toronto price cross-check", quotes_crosscheck]];
  if (through >= visibleUpdate.input.captured) {
    quote.append(el("p", `Insider Express displays approximately C$185.5 million for the disposition. Applying the displayed price to every dollar of principal gives ${cash(visibleUpdate.debt_unscaled_product_microunits)}, on the scale of that estimate.`));
    links.push(["Third-party value calculation", secondary_estimate_source],
      ["Download the updated Blood audit", resource + "kyma-poststrike-reproduction.zip"]);
  }
  section.append(quote);
  sourceLinks(section, links);
  const family = el("p", "Saskatchewan Environment Minister Darlene Rowden’s 2024 and 2025 disclosures list Sherritt under her spouse’s investments. The forms give no share count or December 2026 transaction. ");
  appendLink(family, "2024 disclosure", "https://docs.legassembly.sk.ca/legdocs/DisclosureStatements/2024DisclosureStatements/Rowden.pdf#page=6");
  family.append(" · ");
  appendLink(family, "2025 disclosure", family_disclosure);
  section.append(family);
}

function renderDonorReceipts(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Ray Washburne’s campaign-finance receipts");
  heading.id = "ce-washburne-fec";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const rows = audit.input.rows.filter(({ filed }) => filed <= through);
  if (!rows.length) {
    section.append(el("p", "The cited FEC filings fall after this date."));
    return;
  }

  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD",
    minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const money = (cents) => usd.format(cents / 100);
  const sum = (kinds) => rows.filter(({ kind }) => kinds.includes(kind))
    .reduce((total, { cents }) => total + cents, 0);
  const jointKinds = ["joint_cash", "joint_in_kind"];
  const partyKinds = ["party_general", "party_legal"];
  const totals = rows.length === audit.input.rows.length
    ? [audit.joint_gross_cents, audit.joint_monetary_cents, audit.joint_in_kind_cents,
      audit.party_general_cents + audit.party_legal_cents]
    : [sum(jointKinds), sum(["joint_cash"]), sum(["joint_in_kind"]), sum(partyKinds)];
  section.append(el("p", "Trump Victory and Trump 47 pooled individual donations for several committees. The figures use the original receipts and show the separate Republican National Committee accounts alongside them."));

  const figures = el("dl", null, "ce-audit-figures");
  ["Gross joint receipts", "Monetary", "In kind", "Separate RNC receipts"].forEach((label, i) => {
    const entry = el("div");
    entry.append(el("dt", label), el("dd", money(totals[i])));
    figures.append(entry);
  });
  section.append(figures);
  const groups = [
    { id: "joint", label: "Joint fundraising receipts", kinds: jointKinds },
    { id: "traces", label: "Conduit, offsets and allocations", kinds: ["conduit", "expense_offset", "allocation"] },
    { id: "party", label: "Separate RNC accounts", kinds: partyKinds },
  ];
  const classifications = {
    joint_cash: "Monetary receipt",
    joint_in_kind: "In-kind event services",
    conduit: "Earmarked through WinRed",
    expense_offset: "Schedule B offset for the in-kind services",
    allocation: "Attribution from the joint fundraising transfer",
    party_general: "Regular party account",
    party_legal: "Legal proceedings account",
  };
  const controls = el("div", null, "ce-form4-controls");
  const selectorLabel = el("label", "Filing entries");
  const selector = el("select");
  selector.append(...groups.filter(({ kinds }) => rows.some(({ kind }) => kinds.includes(kind)))
    .map(({ id, label }) => new Option(label, id)));
  selectorLabel.append(selector);
  controls.append(selectorLabel);
  const list = el("ul", null, "ce-securities-list");
  list.setAttribute("aria-live", "polite");
  section.append(controls, list);
  function draw() {
    const { kinds } = groups.find(({ id }) => id === selector.value);
    list.replaceChildren(...rows.filter(({ kind }) => kinds.includes(kind)).map((row) => {
      const entry = el("li");
      const details = el("details");
      const matched = audit.input.rows.find(({ id }) => id === row.related);
      const note = el("p", classifications[row.kind] + ".");
      if (matched) note.append(` Matched to the ${money(matched.cents)} receipt at ${matched.committee} on ${formatDay(matched.date)}.`);
      const receipt = el("p", `Transaction ${row.transaction}. Cited filing dated ${row.filed}. `);
      appendLink(receipt, `FEC filing ${row.filing} CSV`, row.source);
      details.append(el("summary", `${row.date} · ${row.committee} · ${money(row.cents)}`), note, receipt);
      entry.append(details);
      return entry;
    }));
  }
  selector.addEventListener("change", draw);
  draw();
  const boundary = el("p", "The records identify political contributions and the receiving committees. They leave the final use of the money and any relationship to the Cuba decision open. ");
  appendLink(boundary, "FEC joint fundraising reporting guide",
    "https://www.fec.gov/help-candidates-and-committees/candidate-taking-receipts/joint-fundraising-representative/");
  section.append(boundary);
}

function renderCarrierPolitical(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Crowley and Seaboard political filings");
  heading.id = "ce-carrier-political";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD",
    maximumFractionDigits: 2, minimumFractionDigits: 0 });
  const usd = (cents) => money.format(cents / 100);
  const opened = (value) => `${formatDay(value)}, ${value.slice(0, 4)}`;
  const controls = el("div", null, "ce-form4-controls");
  const companyLabel = el("label", "Carrier");
  const company = el("select");
  company.append(...audit.lobbying.map(({ subject }, i) => new Option(subject, i)));
  companyLabel.append(company);
  const filingLabel = el("label", "Filing type");
  const filing = el("select");
  filing.append(new Option("PAC contributions", "pac"), new Option("Federal lobbying", "lobbying"));
  filingLabel.append(filing);
  controls.append(companyLabel, filingLabel);
  const panel = el("div");
  section.append(controls, panel);

  function figures(entries) {
    const list = el("dl", null, "ce-audit-figures");
    for (const [label, amount] of entries) {
      const figure = el("div");
      figure.append(el("dt", label), el("dd", usd(amount)));
      list.append(figure);
    }
    panel.append(list);
  }

  function showContributions(pac) {
    const rows = pac.rows.filter(({ filed }) => filed <= through);
    if (!rows.length) {
      panel.append(el("p", "The cited PAC filings fall after this date."));
      return;
    }
    const groups = new Map();
    let gross = 0;
    let adjustments = 0;
    for (const row of rows) {
      if (row.cents > 0) gross += row.cents;
      else adjustments += row.cents;
      if (!groups.has(row.recipient_id)) groups.set(row.recipient_id, []);
      groups.get(row.recipient_id).push(row);
    }
    const net = gross + adjustments;
    panel.append(el("p", pac.name + " reported these contributions to other committees on Schedule B, line 23. Negative entries are retained at the dates and amounts filed."));
    figures([["Positive entries", gross], ["Negative adjustments", adjustments], ["Net itemized", net]]);
    if (through >= audit.as_of && pac.summary) {
      const { reported_cents: reported, source, through: coverage } = pac.summary;
      const note = el("p", `The FEC summary gives ${usd(reported)} through ${opened(coverage)}. `
        + (reported === net ? "The itemized net reconciles to that total. " : `The unreconciled amount is ${usd(reported - net)}. `));
      appendLink(note, "FEC committee summary", source);
      panel.append(note);
    }
    const list = el("ul", null, "ce-securities-list");
    const recipients = [...groups.values()].map((entries) => ({
      name: entries[0].recipient, entries, total: entries.reduce((sum, row) => sum + row.cents, 0),
    })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    for (const { name, entries, total } of recipients) {
      const item = el("li");
      const details = el("details");
      details.append(el("summary", `${name} · ${usd(total)} net`));
      for (const row of entries) {
        const text = el("p", `${opened(row.date)} · ${usd(row.cents)}. ${row.description ? row.description + ". " : ""}`);
        appendLink(text, `FEC filing ${row.report}`, row.source);
        details.append(text);
      }
      item.append(details);
      list.append(item);
    }
    const records = el("details", null, "ce-method");
    records.append(el("summary", `Browse ${groups.size} recipient committees`), list);
    panel.append(records);
  }

  function showLobbying(lobby) {
    const filings = lobby.selected.filter(({ posted }) => posted.slice(0, 10) <= through);
    if (!filings.length) {
      panel.append(el("p", "The cited quarterly lobbying reports fall after this date."));
      return;
    }
    const income = filings.reduce((sum, row) => sum + (row.income_cents ?? 0), 0);
    const expenses = filings.reduce((sum, row) => sum + (row.expenses_cents ?? 0), 0);
    const figuresToShow = [["Outside firms’ reported income", income]];
    if (filings.some(({ expenses_cents }) => expenses_cents != null)) {
      figuresToShow.push(["In-house reported expenses", expenses]);
    }
    figures(figuresToShow);
    panel.append(el("p", "The amounts cover the work on each filing and can overlap across reporters. A filing with no stated dollar amount is shown as filed."));
    const list = el("ul", null, "ce-securities-list");
    for (const row of [...filings].reverse()) {
      const item = el("li");
      const details = el("details");
      const amount = row.income_cents ?? row.expenses_cents;
      const bill = row.kind === "no_activity" ? "No activity reported" : amount == null ? "No dollar amount stated" : usd(amount);
      details.append(el("summary", `${row.year} Q${row.quarter} · ${row.firm} · ${bill}`));
      for (const issue of row.issues) {
        details.append(el("p", issue.description));
        if (issue.agencies.length) details.append(el("p", issue.agencies.join(", ")));
      }
      const source = el("p");
      appendLink(source, "Read the LD-2 filing", row.source);
      details.append(source);
      item.append(details);
      list.append(item);
    }
    panel.append(list);
  }

  function draw() {
    panel.replaceChildren();
    const index = Number(company.value);
    if (filing.value === "pac") showContributions(audit.pacs[index]);
    else showLobbying(audit.lobbying[index]);
    const graph = el("a", "Follow the political filings in 3D");
    graph.href = "?" + new URLSearchParams({
      case: "cuba", through, entity: ["crowley-federal-pac", "seaboard-corporation-pac"][index],
    });
    const link = el("p");
    link.append(graph);
    panel.append(link);
  }
  company.addEventListener("change", draw);
  filing.addEventListener("change", draw);
  draw();
}

function renderMarielFreight(audit, through, container) {
  const { input, market } = audit;
  const { sources, seaboard } = input;
  const section = el("section", null, "ce-market-benchmark ce-mariel-freight");
  const heading = el("h3", "Mariel freight, terminal ownership and Seaboard shares");
  heading.id = "ce-mariel-freight";
  section.setAttribute("aria-labelledby", heading.id);
  const controls = el("div", null, "ce-audit-tabs");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Mariel audit views");
  const panel = el("div", null, "ce-audit-panel");
  panel.id = "ce-mariel-selected";
  const known = (source) => source.date <= through;
  const date = (value) => `${formatDay(value)}, ${value.slice(0, 4)}`;
  const decimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const price = (cents) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
  const percent = (value) => `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
  const links = (entries) => {
    const line = el("div", null, "ce-audit-sources");
    for (const [name, source] of entries) appendLink(line, name, source.source);
    return line;
  };
  const views = [
    ["Carrier volumes", showCargo],
    ["Terminal transfer", showTransfer],
    ["Seaboard shares", showMarket],
  ];
  const switches = views.map(([name, draw]) => {
    const button = el("button", name);
    button.type = "button";
    button.setAttribute("aria-controls", panel.id);
    button.addEventListener("click", () => select(button, draw));
    controls.append(button);
    return button;
  });
  section.append(heading, controls, panel);
  container.append(section);
  const first = known(sources.workbooks) ? 0 : 1;
  select(switches[first], views[first][1]);

  function select(button, draw) {
    switches.forEach((entry) => entry.setAttribute("aria-pressed", String(entry === button)));
    panel.replaceChildren();
    draw();
  }

  function showCargo() {
    if (!known(sources.workbooks)) {
      panel.append(el("p", "The monthly carrier workbooks were reconciled on December 31. The terminal chronology is available for earlier dates."));
      return;
    }
    const windows = [
      ["May–August 2025 and 2026", [audit.may_aug_2025, audit.may_aug_2026]],
      ["January–August 2025 and 2026", [audit.jan_aug_2025, audit.jan_aug_2026]],
      ["September 2026", [audit.september_2026]],
    ];
    const options = el("div", null, "ce-form4-controls");
    const periodLabel = el("label", "Reporting months");
    const period = el("select");
    period.append(...windows.map(([name], index) => new Option(name, String(index))));
    periodLabel.append(period);
    const unitLabel = el("label", "Cargo measure");
    const unit = el("select");
    unit.append(new Option("Metric tons", "metric_ton_ten_thousandths"), new Option("Container equivalents (TEU)", "teu_ten_thousandths"));
    unitLabel.append(unit);
    options.append(periodLabel, unitLabel);
    const results = el("div", null, "ce-mariel-results");
    results.setAttribute("aria-live", "polite");
    panel.append(options, results);
    period.addEventListener("change", draw);
    unit.addEventListener("change", draw);
    draw();
    function draw() {
      const rows = windows[Number(period.value)][1];
      const key = unit.value;
      const scale = Math.max(...rows.flatMap((entry) => entry.lines.map((line) => line[key])));
      const names = [...new Set(rows.flatMap((entry) => entry.lines.map(({ line }) => line)))];
      const value = (row, name) => row.lines.find(({ line }) => line === name)?.[key] ?? 0;
      names.sort((left, right) => value(rows.at(-1), right) - value(rows.at(-1), left) || left.localeCompare(right));
      const chart = el("ul", null, "ce-mariel-bars");
      const labels = { "CROWLEY LINER SERVICES": "Crowley Liner Services", "SEABOARD MARINE LTD": "Seaboard Marine", "CMA-CGM": "CMA CGM",
        "HAPAG LLOYD": "Hapag-Lloyd", "BULK CARGOES": "Bulk cargoes" };
      for (const name of names) {
        const line = el("li");
        const nameLabel = el("strong", labels[name] ?? name);
        line.append(nameLabel);
        for (const row of rows) {
          const amount = value(row, name);
          const entry = el("div", null, "ce-mariel-measure");
          const year = row.start.slice(0, 4);
          entry.append(el("span", year));
          const track = el("span", null, "ce-mariel-track");
          track.setAttribute("aria-hidden", "true");
          const bar = el("span");
          bar.style.setProperty("--ce-bar-size", scale ? `${amount / scale * 100}%` : "0%");
          bar.dataset.period = year;
          track.append(bar);
          entry.append(track, el("span", decimals.format(amount / 10000)));
          line.append(entry);
        }
        chart.append(line);
      }
      const counts = rows.map((row) => `${row.start.slice(0, 4)}: ${number.format(row.foreign_port_mariel_rows)} of ${number.format(row.export_rows)}`);
      const descriptor = unit.selectedOptions[0].textContent;
      results.replaceChildren(
        el("h4", rows.map((row) => `${decimals.format(row[key] / 10000)} in ${row.start.slice(0, 4)}`).join(" and ")),
        el("p", `${descriptor} recorded in the selected export workbooks.`),
        chart,
        el("p", `Rows whose foreign-port field says Mariel (${counts.join(", ")}). The carrier totals cover Cuba-destination export rows. Port labels changed sharply across editions, so these figures cannot establish terminal throughput. A zero bar means no amount listed for that label in the selection.`),
        links([["Monthly workbook archive", sources.workbooks]]),
      );
    }
    if (known(sources.census)) {
      const millions = (tenths) => "$" + decimals.format(tenths / 10) + " million";
      panel.append(el("h4", "All U.S. merchandise exports to Cuba"));
      panel.append(el("p", `The Census monthly rows sum to ${millions(audit.census_jan_oct_2025_tenths_millions_usd)} from January through October 2025 and ${millions(audit.census_jan_oct_2026_month_sum_tenths_millions_usd)} in the same months of 2026. The country totals cover all transport modes and give no carrier receipts.`));
      panel.append(links([["Census bilateral trade table", sources.census]]));
    }
  }

  function showTransfer() {
    const rows = input.events.filter(({ date: eventDate, source_key: id }) => eventDate <= through && known(sources[id]));
    const chronology = el("ol", null, "ce-venue-clock");
    if (known(sources.crowley_history)) {
      panel.append(el("p", "Crowley advertised its Mariel service in 2015 and dated its regularly scheduled Cuba service to December 2001."));
      panel.append(links([["Crowley’s historic schedule", sources.crowley_history]]));
    }
    for (const event of rows) {
      const item = el("li");
      const time = el("time", date(event.date));
      time.dateTime = event.date;
      const text = el("div");
      appendLink(text, event.title, sources[event.source_key].source);
      item.append(time, text, el("small", event.detail));
      chronology.append(item);
    }
    if (rows.length) panel.append(chronology);
    if (known(sources.seller_notice)) {
      const graph = el("a", "Follow the terminal transfer in 3D");
      graph.href = "?" + new URLSearchParams({case:"cuba",entity:"mariel-container-terminal",item:"mariel-coral-asset-transfer",through});
      const graphRow = el("p");
      graphRow.append(graph);
      panel.append(graphRow);
    }
    if (known(sources.state)) {
      panel.append(el("p", "State attributed the transaction to sanctions evasion. A signed closing, the consideration and the successor’s ownership records would help establish what changed hands and who received payment."));
      panel.append(links([["State’s designation account", sources.state]]));
    }
    if (!panel.childElementCount) panel.append(el("p", "No terminal or service record in this audit was public by the selected date."));
  }

  function showMarket() {
    if (known(sources.seaboard_corporate) && known(sources.seaboard_owners)) {
      panel.append(el("p", "Seaboard Marine is wholly owned by Seaboard Corporation. The parent’s Form 10-K says two Bresky family entities together held about 74% of its shares."));
      panel.append(links([["Carrier ownership", sources.seaboard_corporate], ["Parent’s 10-K", sources.seaboard_owners]]));
    }
    if (known(sources.price) && known(sources.alternate)) {
      panel.append(el("h4", "Seaboard’s strike-window closes"));
      const prices = el("ol", null, "ce-venue-clock");
      for (const observation of market.observed) {
        const { row, second_close_cents: second, verified_close_change_since_baseline_pct: change } = observation;
        const line = el("li");
        const time = el("time", date(row.date));
        time.dateTime = row.date;
        const close = change === null ? `Disputed close: ${price(row.close_cents)} and ${price(second)}`
          : `${price(row.close_cents)} (${percent(change)} from Dec 24)`;
        line.append(time, el("strong", close));
        const count = `${number.format(row.volume_shares)} shares in ChartExchange.`;
        line.append(el("small", change === null ? `${count} The providers disagree on the close.`
          : `${count} ${observation.prior_volume_at_least} of ${market.reference_sessions} prior full sessions met or exceeded that volume.`));
        prices.append(line);
      }
      panel.append(prices, el("p", `December 24 provides the prior close but was a shortened session. The volume reference uses ${market.reference_sessions} earlier full sessions. The rank describes reported trading activity, with no participant identified.`));
      panel.append(links([["ChartExchange history", sources.price], ["Yahoo Finance cross-check", sources.alternate], ["NYSE calendar", sources.calendar]]));
    }
    if (known(sources.seaboard_results)) {
      panel.append(el("h4", "What the Marine segment reported"));
      panel.append(el("p", `The third quarter produced $${seaboard.q3_marine_sales_current_million} million in Marine sales and $${seaboard.q3_marine_income_current_million} million in operating income, up from $${seaboard.q3_marine_sales_prior_million} million and $${seaboard.q3_marine_income_prior_million} million. Nine-month operating income fell from $${seaboard.nine_month_marine_income_prior_million} million to $${seaboard.nine_month_marine_income_current_million} million. The filing gives no standalone Cuba margin.`));
      panel.append(links([["Seaboard 10-Q and Marine segment", sources.seaboard_results]]));
    }
    if (known(sources.seaboard_buyback)) {
      panel.append(el("h4", "The buyback disclosure preceded the strike"));
      panel.append(el("p", `The board raised the program limit to $${seaboard.repurchase_program_million} million on December 15. Seaboard said about $${audit.repurchase_remaining_approx_million} million remained under the expanded program. Any later execution would require a purchase record.`));
      panel.append(links([["December 17 Form 8-K", sources.seaboard_buyback]]));
    }
    if (!panel.childElementCount) panel.append(el("p", "No issuer or market record in this audit was public by the selected date."));
  }
}

function renderCeibaCapital(audit, through, container) {
  const { input, stake_bps: stake } = audit;
  const { equity, property, debt } = input;
  const section = el("section", null, "ce-market-benchmark ce-ceiba-capital");
  const heading = el("h3", "CEIBA shares, property and bond payments");
  heading.id = "ce-ceiba-capital";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const known = (record) => record.date <= through;
  const percent = (bps) => (bps / 100).toFixed(2).replace(/\.00$/, "") + "%";
  const pounds = (pence) => moneyGBP.format(pence / 100);
  const euros = (value) => moneyEUR.format(value);
  const dollars = (value) => "US$" + number.format(value);
  const date = (value) => `${formatDay(value)}, ${value.slice(0, 4)}`;
  const controls = el("div", null, "ce-audit-tabs");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "CEIBA audit views");
  const panel = el("div", null, "ce-audit-panel");
  panel.id = "ce-ceiba-selected";
  const routes = [
    ["Shares and property", showShares], ["Bond payments", showDebt], ["Trading and control", showControl],
  ];
  if (through >= "2027-01-01") routes.push(["Hotel operators and financing", showHotels]);
  const switches = routes.map(([label, draw]) => {
    const button = el("button", label);
    button.type = "button";
    button.setAttribute("aria-controls", panel.id);
    button.addEventListener("click", () => select(button, draw));
    controls.append(button);
    return button;
  });
  section.append(controls, panel);
  select(switches[0], showShares);

  function select(button, draw) {
    switches.forEach((entry) => entry.setAttribute("aria-pressed", String(entry === button)));
    panel.replaceChildren();
    draw();
  }

  function note(parent, text, sources) {
    const links = el("div", null, "ce-audit-sources");
    for (const [label, source] of sources) appendLink(links, label, source.source);
    parent.append(el("p", text), links);
  }

  function figures(parent, rows) {
    const group = el("dl", null, "ce-audit-figures");
    for (const [label, value] of rows) {
      const term = el("div");
      term.append(el("dt", label), el("dd", value));
      group.append(term);
    }
    parent.append(group);
  }

  async function showHotels() {
    const view = el("div");
    showStatus(view, "Loading the hotel records…");
    panel.replaceChildren(view);
    let report;
    try {
      report = await load("ceiba-hotel-audit.json");
    } catch {
      if (!view.isConnected) return;
      showStatus(view, "The hotel records could not load.");
      const retry = el("button", "Retry");
      retry.type = "button";
      retry.addEventListener("click", showHotels);
      view.append(retry);
      return;
    }
    if (!view.isConnected) return;

    const { assets, finance, sources } = report.records;
    const find = (id) => sources.find((entry) => entry.id === id);
    const cited = (id) => { const source = find(id); return [source.label, source.url]; };
    const field = el("label", "Hotel");
    const picker = el("select");
    picker.setAttribute("aria-label", field.textContent);
    for (const asset of assets) picker.add(new Option(asset.current_name, asset.id));
    picker.value = "trinidad";
    field.append(picker);
    const inputs = el("div", null, "ce-form4-controls");
    inputs.append(field);
    const property = el("div");
    property.setAttribute("aria-live", "polite");
    const credit = el("div");
    credit.append(el("h4", "Trinidad’s construction loan and reported receipts"),
      el("p", "CEIBA says the lenders held an assignment of Trinidad Península’s future hotel income. Cubanacán also guaranteed Tranche B and pledged its Miramar dividend rights. Those claims predate Meliá’s July 2026 exit."));
    figures(credit, [
      ["Original loan facility", dollars(report.original_construction_facility_usd)],
      ["Debt-conversion grants reported received by 2021", dollars(report.grants_dollars.reported)],
      ["Total loan principal at December 2025", dollars(report.year_end_principal_dollars.reported)],
      ["Principal and interest CEIBA received in 2025", dollars(finance.direct_cash_received_2025_usd)],
      ["Fair value of CEIBA's direct loan at December 2025", dollars(report.direct_fair_value_dollars.reported)],
      ["Fair value of CEIBA's indirect equity in TosCuba", dollars(finance.group_trinidad_equity_fair_usd)],
    ]);
    credit.append(el("p", `CEIBA’s management review puts the group’s share of outstanding principal at about ${dollars(report.group_face_cents.reported / 100)}. Applying the participation rates in Note 5 to the two tranche balances gives ${dollars(report.group_face_cents.derived / 100)}. The difference of about ${dollars(Math.round(report.group_face_cents.reported_less_derived / 100))} concerns how the lenders divide the principal. Neither figure measures cash received.`),
      el("p", "The amended contract scheduled payments to resume in July 2026. The records reviewed leave payments after Meliá’s exit and the recipient of later room charges unverified.", "ce-note"));
    const annual = find("annual-2025").url;
    sourceLinks(credit, [
      ["CEIBA management review", annual + "#page=29"],
      ["Note 5 loan terms and payments", annual + "#page=72"],
      ["CEIBA cash flow statement", annual + "#page=61"],
      cited("grant-2021"), cited("debt-conversion"), cited("ceiba-winddown"),
    ]);
    const guides = el("div");
    sourceLinks(guides, [["Download the Blood results", resource + "ceiba-hotel-audit.json"],
      ["Download the code and input", resource + "ceiba-hotel-reproduction.zip"]]);
    const exit = el("p", "On July 21, 2026, ");
    appendLink(exit, "Meliá announced", find("exit").url);
    exit.append(" that its subsidiary would stop managing and marketing Cuban hotels on July 24. A booking index lists the five properties under new names. CEIBA’s ownership records trace them to two Cuban joint ventures.");
    view.replaceChildren(el("h4", "The five hotels after Meliá’s exit"), exit, inputs, property, credit, guides);

    function update() {
      const hotel = assets.find((asset) => asset.id === picker.value);
      property.replaceChildren(el("p", `Formerly ${hotel.former_name}, in ${hotel.city}. ${hotel.operating_evidence}`));
      figures(property, [
        ["Property company", hotel.venture],
        ["CEIBA indirect equity at year end 2025", percent(report.ceiba_venture_bp)],
        ["Meliá indirect equity at year end 2025", percent(report.melia_venture_bp)],
        ["Rooms in the 2025 annual report", number.format(hotel.rooms_2025)],
        ["Rooms on CEIBA's portfolio page", number.format(hotel.rooms_current_listing)],
      ]);
      const graph = el("a", "Show the property company in 3D");
      const entity = hotel.id === "trinidad" ? "toscuba-sa" : "miramar-sa";
      graph.href = "?" + new URLSearchParams({ case: "cuba", entity, item: "ceiba-hotel-owning-jvs", through });
      const navigation = el("p");
      navigation.append(graph);
      property.append(navigation);
      sourceLinks(property, [cited("portfolio"), cited("ceiba-exit"), cited("booking-index"),
        ...(hotel.id === "trinidad" ? [cited("local-roles"), cited("local-october")] : [])]);
    }
    picker.addEventListener("change", update);
    update();
  }

  function showShares() {
    const issued = known(equity.issue);
    const holderKnown = known(equity.ownership);
    const assetsKnown = known(property.structure);
    const transferKnown = known(property.commercial_transfer);
    if (issued) {
      panel.append(el("h4", `${pounds(audit.subscription_pence)} before expenses`));
      figures(panel, [
        ["New shares", number.format(equity.issued_new)],
        ["Issue price", `${equity.price_pence}p`],
        ["Shares after admission", number.format(equity.outstanding_after)],
        ["Premium to May 8 close", percent(audit.premium_to_may_close_bps)],
        ["Discount to December 2025 net asset value", percent(audit.discount_to_year_end_nav_bps)],
      ]);
      if (holderKnown) {
        note(panel, `${input.investor} disclosed ${percent(stake)} of the voting rights. The subscription set a ${percent(equity.nomination_threshold_bps)} floor for the nomination right, or ${number.format(audit.minimum_votes_to_nominate)} votes on the enlarged share count.`,
          [["Issue terms", equity.issue], ["GRUMASA voting-rights filing", equity.ownership]]);
        const view = el("a", "Follow the stake in 3D");
        view.href = "?" + new URLSearchParams({ case: "cuba", entity: "ceiba-investments", item: "grumasa-ceiba-votes", through });
        const navigation = el("p");
        navigation.append(view);
        panel.append(navigation);
      } else {
        note(panel, "CEIBA’s issue release described a new strategic investor and a director nomination right at 15% of voting rights.",
          [["Issue terms", equity.issue]]);
      }
    }
    if (known(equity.authorized)) {
      note(panel, `Shareholders approved the issue authority on ${date(equity.authorized.date)}. The March circular proposed up to ${number.format(equity.authorized_share_cap)} shares to fund operations and pay down the bonds.`,
        [["March circular", equity.circular], ["Vote result", equity.authorized]]);
    } else if (known(equity.circular)) {
      note(panel, `CEIBA proposed issuing up to ${number.format(equity.authorized_share_cap)} shares to fund operations and pay down the bonds.`,
        [["March circular", equity.circular]]);
    }
    if (!assetsKnown) {
      if (!panel.childElementCount) panel.append(el("p", "No share or property disclosure in this audit was public by the selected date."));
      return;
    }
    panel.append(el("h4", "Equity by property"));
    const field = el("label", "Property");
    const selector = el("select");
    selector.append(new Option("Miramar S.A. hotels", "miramar"), new Option("TosCuba S.A. hotel", "toscuba"),
      new Option("Miramar Trade Center", "trade"));
    field.append(selector);
    const controls = el("div", null, "ce-form4-controls");
    controls.append(field);
    const detail = el("div");
    detail.setAttribute("aria-live", "polite");
    panel.append(controls, detail);
    function update() {
      const trade = selector.value === "trade";
      detail.replaceChildren();
      const ceiba = trade ? (transferKnown ? property.ceiba_monte_after_bps : property.ceiba_monte_before_bps)
        : audit.ceiba_each_hotel_jv_bps;
      const investor = trade ? (transferKnown ? audit.grumasa_monte_after_bps : audit.grumasa_monte_before_bps)
        : audit.grumasa_each_hotel_jv_bps;
      const rows = [["CEIBA stake", percent(ceiba)]];
      if (holderKnown) rows.push(["GRUMASA indirect exposure", percent(investor)]);
      if (!trade) rows.push(["Meliá indirect stake at year end 2025", percent(audit.melia_each_hotel_jv_bps)]);
      figures(detail, rows);
      if (trade && transferKnown) {
        note(detail, `CEIBA said it went from ${percent(property.ceiba_monte_before_bps)} to ${percent(property.ceiba_monte_after_bps)} of Inmobiliaria Monte Barreto on June 4. It said the company paid with funds already in Cuba.`,
          [["Completion notice", property.commercial_transfer]]);
      } else if (trade) {
        note(detail, "The annual report identifies Inmobiliaria Monte Barreto as the company that holds the trade center.",
          [["Annual report", property.structure]]);
      } else {
        const hotels = selector.value === "miramar" ? "Four hotels in Havana and Varadero" : "One hotel near Trinidad";
        const end = selector.value === "miramar" ? property.hotel_surface_rights_end_miramar : property.hotel_surface_rights_end_toscuba;
        note(detail, `${hotels}. CEIBA held ${percent(property.ceiba_homasi_bps)} of HOMASI, which held ${percent(property.homasi_each_hotel_jv_bps)} of this venture. The annual report gives ${end} as the end of the surface rights.`,
          [["Annual report", property.structure]]);
      }
      if (holderKnown) detail.append(el("p", "The calculation carries the disclosed stakes forward and multiplies them through the ownership chain."));
    }
    selector.addEventListener("change", update);
    update();
  }

  function showDebt() {
    if (known(debt.prior_payment)) {
      panel.append(el("h4", "Cash CEIBA reported paying"));
      note(panel, `On ${date(debt.paid_2025_on)}, CEIBA reported paying ${euros(debt.prior_reported_cash_euros)} of bond principal and interest, including ${euros(debt.paid_principal_euros)} of principal. It separately reported paying Aberdeen Asset Management Limited ${dollars(debt.paid_aberdeen_usd)}.`,
        [["June payment announcement", debt.prior_payment]]);
    }
    if (known(debt.terms)) {
      note(panel, `The revised instrument left Segment B due on ${date(debt.segment_b_due)} and waived default and acceleration for nonpayment of that principal through ${date(debt.segment_b_no_default_through)}. The last installment was scheduled for ${date(debt.ordinary_final_maturity)}.`,
        [["Bond instrument", debt.terms], ["Bondholder vote", debt.vote]]);
    }
    if (known(debt.march_coupon_disclosure)) {
      note(panel, `CEIBA reported that it paid all interest due through ${date(debt.segment_b_due)} and still owed ${euros(audit.after_reported_2025_principal_euros)} in principal. The base coupon rose to ${percent(debt.later_coupon_bps)}. Segment B could incur an additional ${percent(debt.segment_b_penalty_bps)} annual penalty after the ${debt.segment_b_grace_business_days}-business-day window, equivalent to ${euros(audit.annualized_extra_segment_b_penalty_euros)} a year on the full segment before compounding.`,
        [["April interest update", debt.march_coupon_disclosure]]);
    }
    if (known(equity.issue)) {
      panel.append(el("h4", "Payments planned from the May issue"));
      figures(panel, [
        ["Segment B principal", euros(debt.planned_second_principal_euros)],
        ["Deferred Aberdeen Group fee", dollars(debt.planned_aberdeen_usd)],
        ["Principal if Segment B was paid", euros(audit.if_segment_b_paid_euros)],
      ]);
      note(panel, "The issuer planned to pay accrued interest on both amounts and put the remaining proceeds toward operations.",
        [["May issue and use of cash", equity.issue]]);
      if (known(debt.later_exchange_class)) {
        note(panel, `The exchange record displays a ${euros(debt.displayed_exchange_class_euros)} bond class. It gives no payment date, and the reviewed records leave the second principal and fee settlements unverified.`,
          [["Exchange bond record", debt.later_exchange_class]]);
      }
    }
    if (!panel.childElementCount) panel.append(el("p", "No bond payment disclosure in this audit was public by the selected date."));
  }

  function showControl() {
    const rows = input.events.filter((row) => row.date <= through && known(row.disclosure));
    const timeline = el("ol", null, "ce-venue-clock");
    for (const row of rows) {
      const item = el("li");
      const time = el("time", date(row.date));
      time.dateTime = row.date;
      const entry = el("div");
      appendLink(entry, row.title, row.disclosure.source);
      if (row.date < row.disclosure.date) entry.append(el("span", ` · Published ${date(row.disclosure.date)}`));
      item.append(time, entry, el("small", row.detail));
      timeline.append(item);
    }
    if (rows.length) panel.append(timeline);
    else panel.append(el("p", "No event in this chronology was public by the selected date."));
    if (known(input.gaesa_guidance)) {
      note(panel, `Treasury described a policy through ${date(input.gaesa_winddown_through)} for qualifying foreign wind-down transactions with GAESA. The FAQ gives the policy’s terms, and the reviewed records contain no individual decision on Monte Barreto.`,
        [["OFAC guidance on GAESA", input.gaesa_guidance]]);
    }
    if (known(input.state_basis)) {
      note(panel, "State cited the acquisition of full ownership in a former GAESA joint venture after designation.",
        [["State account", input.state_basis]]);
      const licenses = el("p");
      input.licensing.filter(known).forEach((license, index) => {
        if (index) licenses.append(" · ");
        appendLink(licenses, `General License ${index + 2}`, license.source);
      });
      panel.append(licenses);
    }
    if (known(input.company_response)) {
      note(panel, `CEIBA identified ${property.trade_center_seller} as the seller of the remaining 51%. CEIBA dated the agreement to ${formatDay(property.mc_agreement_on)} and the closing to June 4. It said it notified OFAC at closing and disputed the suggestion of evasion.`,
        [["CEIBA response", input.company_response]]);
    }
    if (known(equity.last_published_close)) {
      panel.append(el("h4", "The exchange’s carried price"));
      figures(panel, [
        [`${equity.last_published_close_pence}p applied to the new shares`, pounds(audit.last_displayed_mark_pence)],
        ["Difference from subscription", pounds(audit.mark_less_subscription_pence)],
      ]);
      note(panel, `MarketScreener still carried London’s ${formatDay(equity.last_published_close_on)} price at collection. The calculation values the original quantity at that price. It gives no December return, sale proceeds or realized loss.`,
        [["Suspension notice", input.suspension_notice], ["London price on MarketScreener", equity.last_published_close]]);
    }
  }
}

function renderDominariCapital(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-domh-capital");
  const heading = el("h3", "Dominari shares, warrants and cash");
  heading.id = "ce-dominari-capital";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.input.as_of) {
    section.append(el("p", "The matched filing review was compiled Dec 31, 2026."));
    return;
  }

  const { input, quote_marks: marks } = audit;
  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const money = (value) => dollars.format(value / 1_000_000);
  const percent = (basisPoints) => (basisPoints / 100).toFixed(2) + "%";
  const date = (value) => `${formatDay(value)}, ${value.slice(0, 4)}`;
  const series = [input.series_b, input.series_a];
  const shares = (value) => number.format(value);
  const controls = el("div", null, "ce-audit-tabs");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Dominari audit views");
  const panel = el("div", null, "ce-audit-panel");
  panel.id = "ce-domh-selected";
  const routes = [
    ["Shares and quotes", showShares],
    ["Dividends", showDividends],
    ["Buybacks", showBuybacks],
  ];
  const switches = routes.map(([label, draw]) => {
    const button = el("button", label);
    button.type = "button";
    button.setAttribute("aria-controls", panel.id);
    button.addEventListener("click", () => select(button, draw));
    controls.append(button);
    return button;
  });
  function select(button, draw) {
    switches.forEach((entry) => entry.setAttribute("aria-pressed", String(entry === button)));
    panel.replaceChildren();
    draw();
  }

  function showShares() {
    const options = el("div", null, "ce-form4-controls");
    const ownerLabel = el("label", "Reported holder");
    const owner = el("select");
    owner.append(...input.holders.map((holder, index) => new Option(holder.name, String(index))));
    ownerLabel.append(owner);
    const markLabel = el("label", "Nasdaq close");
    const close = el("select");
    close.append(...marks.marks.map(({ quote }, index) => new Option(date(quote.record.date), String(index))));
    close.value = String(marks.marks.length - 1);
    markLabel.append(close);
    options.append(ownerLabel, markLabel);
    const detail = el("div");
    panel.append(options, detail);
    function update() {
      const holder = input.holders[Number(owner.value)];
      const mark = marks.marks[Number(close.value)];
      const steps = el("ol", null, "ce-securities-list ce-claim-results ce-domh-steps");
      for (const [label, quantity, url, note] of [
        ["Subscription shares", holder.subscribed_common, input.allocation.source,
          `${dollars.format(holder.subscription_dollars)} bought the bundle of common shares and warrants.`],
        ["Advisory shares", holder.advisory_initial + holder.advisory_milestone, input.advisory.source,
          `${shares(holder.advisory_initial)} initial shares and ${shares(holder.advisory_milestone)} from milestones.`],
        ["Series B exercise", holder.may_shares_added, holder.may_filing.source,
          `${date(series[0].exercise_date)}. The one-for-one exercise implies ${money(holder.may_shares_added * series[0].cash_microunits)} paid under the issuer’s cash offer.`],
        ["Series A exercise", holder.august_shares_added, holder.september_filing.source,
          `${date(series[1].exercise_date)}. The one-for-one exercise implies ${money(holder.august_shares_added * series[1].cash_microunits)} paid under the issuer’s cash offer.`],
      ]) {
        const item = el("li");
        const title = el("h4", `${shares(quantity)} ${label.toLowerCase()}`);
        const filing = el("p");
        appendLink(filing, label + " filing", url);
        item.append(title, el("p", note), filing);
        steps.append(item);
      }
      const quote = el("p", `At the ${date(mark.quote.record.date)} Nasdaq close of ${(mark.quote.close_microunits / 1_000_000).toFixed(4)} USD, the two September share counts would be worth ${money(mark.aggregate_mark_microunits)} together. The change from Dec 24 is ${money(mark.change_from_first_mark_microunits)}. `);
      appendLink(quote, "Closing prices", mark.quote.record.source);
      const terms = el("p", null, "ce-document-actions");
      appendLink(terms, "Series B offer", series[0].terms.source);
      appendLink(terms, "Series A offer", series[1].terms.source);
      detail.replaceChildren(el("h4", `${shares(holder.september_common)} common shares reported in September`), steps,
        el("p", `Across both holders, the disclosed subscriptions and implied exercises total ${money(audit.combined_cash_outlay_implied_microunits)} of outlays. At the old exercise prices the same exercises would have cost ${money(audit.old_exercise_price_difference_microunits)} more.`),
        quote, terms, el("p", "The filings identify the warrant exercises. The quotes carry the reported positions forward and leave December trading and sale proceeds unverified."));
    }
    owner.addEventListener("change", update);
    close.addEventListener("change", update);
    update();
  }

  function showDividends() {
    const form = el("div", null, "ce-form4-controls");
    const label = el("label", "Dividend scenario for both holders");
    const choice = el("select");
    choice.append(new Option("Common shares only", "shares"),
      new Option("Common and all underlying warrant shares", "warrants"));
    label.append(choice);
    form.append(label);
    const detail = el("div");
    panel.append(el("p", `Dominari reported ${dollars.format(input.issuer_dividends_paid_2026_dollars)} of company-wide cash dividends paid through ${date(input.issuer_dividends_through)} for the nine-month period. The four dates below span 2025 and 2026.`), form, detail);
    function update() {
      const addWarrants = choice.value === "warrants";
      const amount = audit.common_only_microunits + (addWarrants ? audit.unblocked_warrants_microunits : 0);
      const schedules = el("ul", null, "ce-securities-list ce-claim-results");
      for (const { schedule, common_only_microunits, unblocked_warrants_microunits } of audit.distributions) {
        const item = el("li");
        const cash = common_only_microunits + (addWarrants ? unblocked_warrants_microunits : 0);
        item.append(el("h4", `${date(schedule.payment_date)} · ${money(cash)}`),
          el("p", `${schedule.per_share_microunits / 1_000_000} USD per share. Record date ${date(schedule.record_date)}.`));
        schedules.append(item);
      }
      const sources = el("p", null, "ce-document-actions");
      appendLink(sources, "Quarterly cash flows and dividend schedule", input.cap_table_filing.source);
      input.distribution_forms.forEach((form, index) => appendLink(sources, `Series ${index ? "B" : "A"} distribution terms`, form.source));
      detail.replaceChildren(el("h4", `${money(amount)} across four distributions under this assumption`), schedules,
        el("p", "The scenario carries the February common-share counts through each record date. Adding warrants assumes full participation on the underlying shares. The forms permit amounts above ownership limits to be held back. Holder-level eligibility and payments remain unverified."), sources);
    }
    choice.addEventListener("change", update);
    update();
  }

  function showBuybacks() {
    const list = el("ul", null, "ce-securities-list ce-claim-results");
    for (const { row, combined_bps_at_fixed_holdings } of audit.capital_ratios) {
      const item = el("li");
      const filing = el("p");
      appendLink(filing, "Share-count filing", row.filing.source);
      item.append(el("h4", date(row.date)),
        el("p", `${shares(row.shares_outstanding)} common shares outstanding. The two September positions account for ${percent(combined_bps_at_fixed_holdings)} at this denominator.`), filing);
      list.append(item);
    }
    const buybacks = el("p", `Dominari reported repurchasing ${shares(input.buybacks.program_total)} shares through ${date(input.buybacks.through)} for about ${dollars.format(input.buybacks.program_paid_rounded_dollars)}. It reported retiring ${shares(input.buybacks.retired)} of them. The ${shares(audit.buyback_remainder)} remaining shares match the gap between the November cover count and a calculation that subtracts all post-September program purchases.`);
    const sale = el("p", `Dominari separately reported receiving about ${dollars.format(input.abtc_sale.gross_rounded_dollars)} for a block of ${shares(input.abtc_sale.shares)} American Bitcoin shares on ${date(input.abtc_sale.closed)}. `);
    appendLink(sale, "Company’s sale disclosure", input.abtc_sale.filing.source);
    panel.append(buybacks, list, sale,
      el("p", "These are issuer transactions. The filings give the buyback totals and share counts. They leave the identity of the buyback sellers and individual distributions open."));
  }

  section.append(el("p", "The filings trace both Trump brothers’ reported positions to a bundle purchase, advisory compensation and two warrant exercises."), controls, panel);
  select(switches[0], showShares);
}

function renderPolymarketWave(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Polymarket buying in the days before impact");
  heading.id = "ce-polymarket-wave";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.balances.observed_on) {
    section.append(el("p", "The six-window account review was compiled Dec 31, 2026."));
    return;
  }

  const decimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const clock = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit",
    timeZone: "America/New_York" });
  const amount = (micros) => decimal.format(micros / 1_000_000);
  const max = Math.max(...audit.days.map(({ day }) => day.yes_buy_microusdc));
  const profiles = new Map(audit.profiles.map((wallet) => [wallet.wallet, wallet]));
  const byRank = new Map(audit.balances.wallets.map(({ rank, flow }) => [rank, flow]));
  const chart = el("div", null, "ce-wave-chart");
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", "Days and Yes taker buying in USDC");
  const figures = el("div", null, "ce-wave-details");
  const source = el("p", null, "ce-document-actions");
  appendLink(source, "Associated Press account review",
    "https://montreal.citynews.ca/2026/12/30/suspicious-polymarket-bets-hit-big-just-before-the-us-strike-on-cuba/");
  appendLink(source, "Polymarket contract rules", audit.balances.market);
  const priorReporting = el("p", "Public reports on possible U.S. military action came before both named trades. ");
  appendLink(priorReporting, "The Atlantic, Dec 11",
    "https://web.archive.org/web/20261222234610/https://www.theatlantic.com/national-security/2026/12/cuba-regime-venezuela-trump/689758/");
  priorReporting.append(" · ");
  appendLink(priorReporting, "CNN, Dec 17",
    "https://kvia.com/politics/cnn-us-politics/2026/12/17/high-level-military-planning-is-underway-for-a-potential-us-operation-in-cuba-sources-say/");


  const buttons = audit.days.map(({ day, earlier_full_day_rank }, index) => {
    const name = formatDay(day.date) + (earlier_full_day_rank === null ? " before impact" : "");
    const button = el("button");
    button.type = "button";
    button.setAttribute("aria-controls", "ce-wave-selected-day");
    const label = el("span", name);
    const value = el("span", amount(day.yes_buy_microusdc) + " USDC");
    const track = el("span", null, "ce-wave-track");
    const bar = el("span");
    track.setAttribute("aria-hidden", "true");
    bar.style.inlineSize = `${day.yes_buy_microusdc / max * 100}%`;
    track.append(bar);
    button.append(label, value, track);
    button.addEventListener("click", () => select(index));
    chart.append(button);
    return button;
  });

  function select(index) {
    const { day, earlier_full_day_rank, top_three_microusdc } = audit.days[index];
    buttons.forEach((button, ordinal) => button.setAttribute("aria-pressed", String(ordinal === index)));
    const summary = el("p", `${day.taker_buys} Yes buys by ${day.buying_proxies} proxies. The top three accounted for ${number.format(Math.round(top_three_microusdc / day.yes_buy_microusdc * 100))}% of the Yes taker buying.`);
    const comparison = earlier_full_day_rank === null
      ? "This window ends at the reported 1:57 a.m. Eastern impact minute."
      : `${number.format(earlier_full_day_rank - 1)} of ${number.format(audit.earlier_full_days)} prior complete days had at least this much Yes buying.`;
    const list = el("ol", null, "ce-securities-list ce-claim-results");
    for (const buyer of day.ranked_proxies) {
      const profile = profiles.get(buyer.wallet);
      const flow = byRank.get(profile.rank);
      const alias = profile.name.startsWith("0x") ? profile.wallet.slice(0, 10) + "…" : profile.name;
      const entry = el("li");
      entry.append(el("h4", alias),
        el("p", `${amount(buyer.yes_buy_microusdc)} USDC of Yes taker buying in this window`),
        el("p", `${amount(flow.net_cash_microusdc)} USDC net cash across this contract through Dec 30 UTC`));
      if (profile.other_contract_seen) {
        entry.append(el("p", "The public platform sample shows trades on other contracts.", "ce-note"));
      } else if (profile.platform_terminal) {
        entry.append(el("p", `The complete returned trade history shows ${profile.platform_trade_rows} trades, all on this contract.`, "ce-note"));
        entry.append(el("p", `First screened Yes buy ${clock.format(profile.first_window_yes * 1_000)} Eastern.`, "ce-note"));
      }
      const links = el("p", null, "ce-document-actions");
      appendLink(links, "Contract account activity", profile.source);
      appendLink(links, "Platform trade sample", profile.platform_source);
      entry.append(links);
      list.append(entry);
    }
    figures.replaceChildren(el("h4", `${formatDay(day.date)} buying`), summary,
      el("p", comparison), el("h4", "Largest Yes taker buyers"), list);
  }

  figures.id = "ce-wave-selected-day";
  const context = el("p", `Taking the three largest Yes buyers per window gives ${audit.balances.wallet_count} distinct proxies. The public records show that ${audit.with_other_contract} traded another contract and ${audit.balances.negative_cash_wallets} had net cash outflows on the strike contract.`);
  const timing = el("p", "AP identified nuttyosprey0105 and wobblypuma6966. The second bought about 59 minutes before the reported impact and 70 minutes before the public announcement.");
  const note = el("p", "The tape counts purchases by takers at printed trade prices. Each account balance includes both outcomes and trading outside the selected day. Wallet control and advance knowledge remain open.");
  section.append(context, timing, priorReporting, chart, figures, note, source);
  select(0);
}

function renderMoaFinancing(audit, through, ledger, container) {
  const { input, projected_allocations: allocations } = audit;
  const section = el("section", null, "ce-market-benchmark ce-moa-financing");
  const heading = el("h3", "Who could buy Moa’s nickel?");
  heading.id = "ce-moa-financing";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const available = (id) => {
    const record = ledger.evidenceById.get(id);
    return record && (!through ||
      (record.date <= through && ledger.sourceById.get(record.source)?.published <= through));
  };
  const internalLink = (text, query) => {
    const link = el("a", text);
    link.href = `?${new URLSearchParams({ case: "cuba", ...(through ? { through } : {}), ...query })}`;
    return link;
  };
  if (!available("moa-historical-nickel-call")) {
    section.append(el("p", "The House published Freeport’s letter on January 3, 1959."));
    return;
  }

  const pounds = (value) => `${number.format(value)} lb`;
  const usd = (value) => `US$${number.format(value)}`;
  section.append(el("p", `Freeport’s 1958 letter describes how the U.S. government and lenders could divide a projected ${pounds(input.annual_nickel_lbs)} of nickel a year. Each pound the government bought at market price reduced the lenders’ additional option by one pound.`));

  const slider = el("input");
  slider.type = "range";
  slider.id = "ce-moa-federal-call";
  slider.min = "0";
  slider.max = String(input.maximum_federal_call_pct);
  slider.step = "1";
  slider.value = slider.max;
  const label = el("label", "Federal call as a share of projected nickel output");
  label.htmlFor = slider.id;
  const percent = el("span", null, "ce-moa-call-value");
  percent.setAttribute("aria-hidden", "true");
  const controls = el("div", null, "ce-moa-call-controls");
  controls.append(label, percent, slider);

  const bar = el("div", null, "ce-moa-nickel-bar");
  bar.setAttribute("aria-hidden", "true");
  const amounts = el("dl", null, "ce-nickel-allocation");
  const fields = [
    ["federal_call_lbs", "Federal call"],
    ["conditional_lender_purchase_lbs", "Lender commitment"],
    ["additional_lender_option_lbs", "Additional lender option"],
    ["issuer_reserved_lbs", "Reserved by Cuban American Nickel"],
  ].map(([field, name]) => {
    const segment = el("span");
    const item = el("div");
    const value = el("dd");
    bar.append(segment);
    item.append(el("dt", name), value);
    amounts.append(item);
    return { field, segment, value };
  });
  const block = el("output", null, "ce-moa-note-block");
  block.htmlFor = slider.id;
  function showAllocation() {
    const allocation = allocations[Number(slider.value)];
    percent.textContent = `${allocation.call_pct}%`;
    slider.setAttribute("aria-valuetext", `${allocation.call_pct} percent, ${pounds(allocation.federal_call_lbs)}`);
    for (const { field, segment, value } of fields) {
      segment.style.flexGrow = String(allocation[field]);
      value.textContent = pounds(allocation[field]);
    }
    block.textContent = `A buyer of Freeport’s entire ${usd(input.freeport_note_block_usd)} note block would have rights to ${pounds(allocation.potential_freeport_note_purchaser_lbs)} a year, within the lenders’ allocation.`;
  }
  slider.addEventListener("input", showAllocation);
  showAllocation();
  section.append(controls, bar, amounts, block,
    el("p", "The letter sets out possible allocations and the terms of a possible resale. Whether the notes changed hands on those terms remains open.", "ce-note"));

  const links = el("p", null, "ce-document-actions");
  links.append(internalLink("Search Freeport’s letter", { view: "documents", document: "moa-dmp-134-letter" }),
    internalLink("Follow the federal call in 3D", { entity: "cuban-american-nickel", item: "moa-dmp-134-public-call" }));
  section.append(links);

  if (available("moa-historical-nickel-put")) {
    section.append(el("h4", "The government’s purchase obligation"),
      el("p", `The House committee put the government’s maximum obligation to buy unsold nickel and cobalt at ${usd(audit.combined_put_ceiling_usd)}, with payment contingent on delivery.`));
    if (available("moa-historical-termination")) {
      section.append(el("h4", "What the U.S. received"),
        el("p", `In fiscal 1964 GSA reported that ending the contracts by mutual agreement avoided a possible ${usd(input.expenditure_avoided_usd)} in expenditure. It recorded about ${pounds(input.delivered_cobalt_lbs)} of cobalt worth ${usd(input.reported_deliveries_usd)}, with zero nickel deliveries.`));
    }
    const records = [["House procurement review", input.committee_assessment]];
    if (available("moa-historical-termination")) records.push(["GSA termination report", input.termination_report]);
    sourceLinks(section, records);
  }

  if (available("moa-fcsc-proposed-certificate")) {
    const claim = available("moa-fcsc-denied-parent")
      ? `In 1971 the Foreign Claims Settlement Commission certified ${usd(input.moa_claim_principal_usd)} in principal plus interest to Moa Bay Mining Co. for the Cuban property it lost. Its parent, Cuban American Nickel, filed a separate claim that the Commission denied.`
      : `On February 3, 1971, the Foreign Claims Settlement Commission proposed certifying ${usd(input.moa_claim_principal_usd)} in principal plus interest to Moa Bay Mining Co. for the Cuban property it lost.`;
    section.append(el("h4", "The expropriation claim"), el("p", claim));
    section.append(internalLink("Read the signed proposed decision", { view: "documents", document: "moa-fcsc-proposed-cu6049" }));
  }
  if (available("moa-bay")) {
    section.append(el("h4", "What the 2026 agreement discloses"),
      el("p", "Sherritt named Moa Bay Mining Co. as the payee under the interim fuel-shipment agreement. The published terms leave the fee schedule, payments and ultimate recipients open. The consent agreement is separate from the federal procurement contracts and the expropriation claim."),
      internalLink("Inspect the evidence on who receives the consent fees", { entity: "moa-bay-mining", item: "moa-consent" }));
    sourceLinks(section, [["Sherritt’s disclosure", input.consent_disclosure]]);
  }

  if (!through || through >= input.observed) {
    const details = el("details", null, "ce-method");
    const banks = el("ul");
    for (const bank of input.bank_records) {
      const entry = el("li");
      entry.append(el("strong", bank.bank), el("p", bank.record));
      appendLink(entry, "Bank record", bank.source);
      banks.append(entry);
    }
    details.append(el("summary", "Follow the five banks named in the historical claim"),
      el("p", "The Commission separately reported an expropriation claim for Moa Bay Mining and a 1963 shareholding group at its parent. Bank name changes help trace the institutions. Exhibits G and H and any later ownership and payment records are needed to establish present rights."),
      banks);
    section.append(details);
  }
}

function renderClaimRegister(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-claim-register");
  const heading = el("h3", "Cuba claims and final decisions");
  heading.id = "ce-fcsc-register";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.input.reviewed) {
    section.append(el("p", "The workbook comparison was compiled Dec 31, 2026."));
    return;
  }

  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const money = (cents) => usd.format(cents / 100);
  const { input } = audit;
  const figures = el("dl", null, "ce-audit-figures");
  for (const [label, value] of [
    ["Workbook rows", number.format(input.workbook_row_count)],
    ["Workbook amount total", money(input.workbook_cents)],
    ["Commission program total", money(input.official_program_cents)],
  ]) {
    const entry = el("div");
    entry.append(el("dt", label), el("dd", value));
    figures.append(entry);
  }
  const context = el("p", "The Foreign Claims Settlement Commission workbook includes multiple rows for some cases. Its amounts add up to " +
    `${money(audit.workbook_program_gap_cents)} more than the Commission’s two-program total. Two signed decisions account for specific differences.`);
  const summaries = el("dl", null, "ce-claim-comparisons");
  for (const [decision, explanation] of [
    [input.bank_branches, `The Commission reduced the bank’s award by ${money(audit.bank_workbook_excess_cents)} after an additional recovery.`],
    [input.starwood, `The final award includes a ${money(audit.starwood_workbook_shortfall_cents)} land component absent from the workbook.`],
  ]) {
    const row = el("div");
    const title = el("dt");
    appendLink(title, decision.claim, decision.source);
    title.append(` · ${decision.name}`);
    row.append(title, el("dd", explanation));
    summaries.append(row);
  }
  const moa = el("p", `Moa Bay Mining’s ${money(input.moa.cents)} certified principal is a separate claim. The 2026 consent fee amounts and any cash received under that arrangement remain unverified. `);
  appendLink(moa, "Moa Bay certification", input.moa.source);
  const sources = el("p", null, "ce-document-actions");
  appendLink(sources, "Original Commission workbook", "https://www.justice.gov/fcsc/page/file/1015696/dl?inline");
  appendLink(sources, "Commission program totals", "https://www.justice.gov/fcsc/claims-against-cuba");
  section.append(figures, context, summaries, moa, sources);

  const form = el("form", null, "ce-form4-controls ce-claim-form");
  const queryLabel = el("label", "Search the claims workbook");
  const query = el("input");
  query.type = "search";
  query.placeholder = "Claimant, claim ID, or type of loss";
  queryLabel.append(query);
  const filterLabel = el("label", "Workbook row type");
  const filter = el("select");
  filter.append(
    new Option("All rows", "all"), new Option("Dollar amount listed", "amount"),
    new Option("Denial note", "denial"), new Option("Amount unlisted", "unlisted"),
  );
  filterLabel.append(filter);
  const submit = el("button", "Find claims");
  submit.type = "submit";
  form.append(queryLabel, filterLabel, submit);
  const status = el("p");
  status.setAttribute("role", "status");
  const results = el("ul", null, "ce-securities-list ce-claim-results");
  const more = el("button", "Show more rows");
  more.type = "button";
  more.hidden = true;
  section.append(form, status, results, more);

  const normalize = (value) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const decisions = new Map([input.bank_debt, input.bank_branches, input.moa, input.starwood].map((item) => [item.claim, item]));
  const pageSize = 12;
  let matches = [];
  let shown = 0;
  let searchableRows;
  function showRows() {
    for (const { row } of matches.slice(shown, shown + pageSize)) {
      const entry = el("li");
      const title = el("h4", row.claimant ? `${row.claimant} · ${row.claim}` : row.claim);
      const amount = el("p", row.amount_cents === null ? "Amount unlisted in workbook" : `Workbook amount ${money(row.amount_cents)}`);
      const final = decisions.get(row.claim);
      if (final) {
        const comparison = el("span", `Final decision amount ${money(final.cents)}`, "ce-claim-final");
        amount.append(comparison);
      }
      const explanation = [row.loss, row.detail, row.denial, row.location].filter(Boolean).join(" · ");
      const citation = el("p", `Workbook row ${number.format(row.row)}. `, "ce-note");
      if (final) appendLink(citation, "Signed final decision", final.source);
      else if (row.decision_url) appendLink(citation, "Workbook decision link", row.decision_url);
      if (row.claim_as_listed !== row.claim) citation.append(` Claim listed as ${row.claim_as_listed}.`);
      entry.append(title, amount);
      if (explanation) entry.append(el("p", explanation));
      entry.append(citation);
      results.append(entry);
    }
    shown = Math.min(shown + pageSize, matches.length);
    status.textContent = matches.length
      ? `Showing ${number.format(shown)} of ${number.format(matches.length)} matching workbook rows.`
      : "No workbook rows match this search.";
    more.hidden = shown === matches.length;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const search = normalize(query.value);
    const claimId = /^cu ?(?:[0-9]{4,5}[a-z]?|2 [0-9]{3})$/.test(search) ? search.replace(/^cu ?/, "cu ") : null;
    const terms = search.split(" ").filter(Boolean);
    const type = filter.value;
    submit.disabled = true;
    more.hidden = true;
    results.replaceChildren();
    status.textContent = "Searching the claims workbook…";
    try {
      if (!searchableRows) {
        const register = await load("cuba-claims-register.json");
        searchableRows = register.rows.map((row) => ({
          row,
          claim: normalize(row.claim),
          text: normalize([row.claim, row.claim_as_listed, row.claim.replaceAll("-", ""), row.claimant,
            row.loss, row.detail, row.denial, row.location, row.decision].join(" ")),
        }));
      }
      matches = searchableRows.filter(({ row, claim, text }) =>
        (claimId ? claim === claimId : terms.every((term) => text.includes(term))) &&
        (type === "all" || (type === "amount" && row.amount_cents !== null) ||
          (type === "denial" && row.denial) || (type === "unlisted" && row.amount_cents === null)));
      shown = 0;
      showRows();
    } catch {
      status.textContent = "The workbook search could not load. Try again or open the Commission workbook above.";
    } finally {
      submit.disabled = false;
    }
  });
  more.addEventListener("click", showRows);
}

function renderSherrittGerman(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-german-market");
  const heading = el("h3", "Sherritt’s German trading around the strike");
  heading.id = "ce-sherritt-german";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.as_of) {
    section.append(el("p", "This comparison of the German market records was compiled on December 31.", "ce-note"));
    return;
  }

  const { aggregate, second_display: display } = audit;
  const currency = new Intl.NumberFormat("en-GB", {
    style: "currency", currency: "EUR", minimumFractionDigits: 3, maximumFractionDigits: 4,
  });
  const exact = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
  const berlin = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const berlinSeconds = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  const quote = (value) => currency.format(value / 10000);
  const clock = (stamp) => berlin.format(new Date(stamp * 1000));
  const signed = (value) => `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
  const executions = audit.reported_venues.find(({ venue }) => venue === "Tradegate").executions;
  section.append(el("p", `Tradegate recorded ${number.format(executions)} executions and ${number.format(aggregate.event.shares)} shares on December 28. The December 23 row had ${number.format(aggregate.prior.shares)} shares. The median among ${audit.positive_volume_prior_days} earlier sessions with reported volume was ${number.format(audit.prior_median_shares)} shares.`));

  const comparisons = el("dl", null, "ce-german-closes");
  for (const [label, basis] of [["Marktumsätze.de", aggregate], ["MarketScreener", display]]) {
    const group = el("div");
    const title = el("dt");
    appendLink(title, label, basis.source);
    const late = basis.matching_late_row;
    const word = late.size === 0 ? "zero-share row" : `${number.format(late.size)}-share execution`;
    group.append(title, el("dd", `${quote(basis.prior.last_eur_10000)} → ${quote(basis.event.last_eur_10000)}`),
      el("dd", signed(basis.change_pct), "ce-german-return"),
      el("dd", `The December 28 value matches the ${word} at ${berlinSeconds.format(new Date(late.timestamp * 1000))} Berlin time.`));
    comparisons.append(group);
  }
  section.append(comparisons,
    el("p", "Both displays give the same December 28 volume. The late records leave the first Tradegate execution that morning unresolved.", "ce-note"));
  sourceLinks(section, [["onvista late-session preview", audit.sources.preview], ["Tradegate public execution page", audit.sources.exchange_latest]]);

  const timelineTitle = el("h4", "Morning prices at other German listings");
  const controls = el("div", null, "ce-form4-controls");
  const label = el("label", "German listing");
  const picker = el("select");
  for (const series of audit.charts) picker.append(new Option(`${series.venue} (${series.symbol})`, series.symbol));
  label.append(picker);
  controls.append(label);
  const chart = el("figure", null, "ce-german-chart");
  const start = audit.clock[0].timestamp;
  const end = start + 3 * 3600;
  const morning = (bar) => bar.timestamp >= start && bar.timestamp <= end;
  const prices = audit.charts.flatMap(({ observations }) => observations.filter(morning).map((bar) => bar.close_eur_10000));
  const step = 500;
  const low = step * Math.floor(Math.min(...prices) / step);
  const high = Math.max(low + step, step * Math.ceil(Math.max(...prices) / step));
  const readout = el("p", null, "ce-note");
  readout.setAttribute("aria-live", "polite");
  const source = el("div");
  section.append(timelineTitle, controls, chart, readout, source);

  function draw() {
    const series = audit.charts.find(({ symbol }) => symbol === picker.value);
    const plot = svg("svg", { viewBox: "0 0 400 180", role: "img", "aria-labelledby": "ce-german-chart-name" });
    plot.append(svg("title", { id: "ce-german-chart-name" },
      `${series.venue} minute-chart prices on December 28 from 07:30 to 10:30 Berlin time`));
    const left = 40;
    const right = 379;
    const top = 12;
    const bottom = 146;
    const x = (stamp) => left + (right - left) * (stamp - start) / (end - start);
    const level = (price) => bottom - (bottom - top) * (price - low) / (high - low);
    for (let value = low; value <= high; value += step) {
      plot.append(svg("line", { x1: left, y1: level(value), x2: right, y2: level(value), class: "ce-office-grid" }),
        svg("text", { x: left - 5, y: level(value) + 4, "text-anchor": "end" }, `€${(value / 10000).toFixed(2)}`));
    }
    const firstPost = audit.clock[1].timestamp;
    const written = audit.clock.at(-1).timestamp;
    plot.append(svg("rect", { x: x(firstPost), y: top, width: x(written) - x(firstPost), height: bottom - top, class: "ce-office-quiet" }));
    for (const mark of [firstPost, written]) {
      plot.append(svg("line", { x1: x(mark), x2: x(mark), y1: top, y2: bottom, class: "ce-announcement-marker" }));
    }
    for (const bar of series.observations.filter(morning)) {
      plot.append(svg("circle", {
        cx: x(bar.timestamp), cy: level(bar.close_eur_10000), r: 3.1,
        class: (bar.reported_volume ?? 0) > 0 ? "ce-office-print" : "ce-german-zero",
      }));
    }
    for (const hour of [0, 1, 2, 3]) {
      const when = start + hour * 3600;
      plot.append(svg("text", { x: x(when), y: bottom + 18, "text-anchor": "middle" }, clock(when)));
    }
    chart.replaceChildren(plot, el("figcaption", "Filled dots mark bars with positive reported volume. Hollow dots have zero or unreported volume. The shaded interval spans the first archived image at 08:05:10 and the written statement at 08:08:03, Berlin time."));

    const first = series.first_displayed;
    const positive = series.first_positive_volume;
    readout.textContent = `The first displayed price was ${quote(first.close_eur_10000)} at ${clock(first.timestamp)}. ` +
      (positive ? `The first bar with positive reported volume was ${clock(positive.timestamp)}, with ${exact.format(positive.reported_volume)} shares reported.`
        : "The recovered chart has no positive-volume bar for December 28.");
    source.replaceChildren();
    sourceLinks(source, [["Minute chart data", series.source]]);
  }
  picker.addEventListener("change", draw);
  draw();
  const link = el("a", "See Tradegate and Sherritt in the 3D graph");
  link.href = "?case=cuba&entity=tradegate&item=tradegate-sherritt-listed-executions";
  section.append(el("p", "A populated chart bar can display a price without recording an execution. These charts cover separate listings from Tradegate.", "ce-note"), link);
  sourceLinks(section, [["Download the audit", resource + "sherritt-german-audit.json"]]);
}

function renderVenueTiming(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Trading before the home exchanges reopened");
  heading.id = "ce-venue-timing";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.known_by) {
    section.append(el("p", `The venue comparison was compiled ${formatDay(audit.known_by)}.`));
    return;
  }

  const cashHours = "https://www.asx.com.au/markets/market-resources/trading-hours-calendar/cash-market-trading-hours";
  const finraMethod = "https://www.finra.org/finra-data/browse-catalog/short-sale-volume-data/daily-short-sale-volume-files";
  const finraDay = audit.orf.find(({ date }) => date === audit.event_date);
  const earlierFiles = audit.orf.filter(({ date }) => date < audit.event_date).length;
  const { times } = audit;
  const price = (microunits, currency) => `${currency}$${microunits / 1_000_000}`;
  const percent = (value) => `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
  section.append(el("p", "Sherritt and Melbana rose in U.S. over-the-counter trading after the public announcement, while Toronto and Sydney were closed. Antilles fell from a previous close based on 100 shares."));

  const controls = el("div", null, "ce-form4-controls");
  const zoneLabel = el("label", "Show times in");
  const zone = el("select");
  zone.append(new Option("UTC", "UTC"), new Option("New York", "America/New_York"), new Option("Sydney", "Australia/Sydney"));
  zoneLabel.append(zone);
  controls.append(zoneLabel);
  const chronology = el("ol", null, "ce-venue-clock");
  section.append(controls, chronology);

  const milestones = [
    ["Tradegate scheduled open", Date.parse("2026-12-28T06:30:00Z") / 1000, null, "Tradegate calendar",
      "https://www.tradegatebsx.com/handelskalender.php?lang=en"],
    ["Public strike announcement", times.announcement, null, "Reuters on the public announcement",
      "https://d2233.cms.socastsrm.com/2026/12/28/trump-says-us-struck-military-targets-in-cuba-destroyed-weapons/"],
    ["U.S. regular-hours reporting session", times.orf_open, times.orf_close, "FINRA session hours",
      "https://www.finra.org/sites/default/files/2024-04/TRAQS_ORF_User_Guide.pdf#page=9"],
    ["ASX opening auction window begins", times.asx_auction_start, null, "ASX cash-market hours", cashHours],
    ["ASX continuous trading scheduled to start", times.asx_continuous_earliest, times.asx_continuous_latest,
      "ASX phase schedule", cashHours, true],
    ["Melbana A$0.013 high alert", times.melbana_high_alert, null, "Financial Times market feed",
      "https://markets.ft.com/data/equities/tearsheet/summary?s=MAY:ASX"],
    ["Melbana’s price-query response goes public", times.melbana_reply, null, "ASX announcement mirror",
      "https://boldinvestors.com.au/asx/may/announcements/3709889/response-to-asx-price-query?date=2026-12-29"],
  ];

  function drawClock() {
    const timeZone = zone.value;
    const date = new Intl.DateTimeFormat("en-GB", { timeZone, month: "short", day: "numeric" });
    chronology.replaceChildren(...milestones.map(([label, start, end, citation, url, seconds]) => {
      const part = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit",
        ...(seconds ? { second: "2-digit" } : {}), hourCycle: "h23" });
      const source = el("small");
      if (citation) appendLink(source, citation, url);
      const when = el("span");
      const first = new Date(start * 1000);
      const time = el("time", `${date.format(first)} · ${part.format(first)}`);
      time.dateTime = first.toISOString();
      when.append(time);
      if (end) {
        const last = new Date(end * 1000);
        const endTime = el("time", `${date.format(last) === date.format(first) ? "" : date.format(last) + " · "}${part.format(last)}`);
        endTime.dateTime = last.toISOString();
        when.append("–", endTime);
      }
      const item = el("li");
      item.append(when, el("strong", label));
      if (citation) item.append(source);
      return item;
    }));
  }
  zone.addEventListener("change", drawClock);
  drawClock();
  if (through >= "2026-12-31") {
    const coverage = el("p", "The public Tradegate preview shows ten late-session rows. December 28’s earliest execution remains unverified. ", "ce-note");
    appendLink(coverage, "onvista Times & Sales", "https://www.onvista.de/aktien/handelsplaetze/SHERRITT-INTERNATIONAL-CORP-Aktie-CA8239011031");
    section.append(coverage);
  }


  const quoteControls = el("div", null, "ce-form4-controls");
  const quoteLabel = el("label", "U.S. OTC listing");
  const quoteControl = el("select");
  quoteControl.append(...audit.otc.map(({ opening }) => new Option(`${opening.issuer} (${opening.ticker})`, opening.ticker)));
  quoteLabel.append(quoteControl);
  quoteControls.append(quoteLabel);
  const quoteReadout = el("div", null, "ce-venue-detail");
  quoteReadout.setAttribute("aria-live", "polite");
  section.append(el("h4", "Prices and reported volume"), quoteControls, quoteReadout);

  function drawQuote() {
    const result = audit.otc.find(({ opening }) => opening.ticker === quoteControl.value);
    const quote = result.opening;
    const base = quote.baseline;
    const earlier = quote.earlier_baseline;
    const finraRow = finraDay.symbols.find(({ ticker }) => ticker === quote.ticker);
    const marks = [
      base && [formatDay(base.date) + " close", price(base.close_microunits, "US")],
      ["Dec 28 open", price(quote.open_microunits, "US")],
      ["Dec 28 close", price(quote.close_microunits, "US")],
    ].filter(Boolean);
    const figures = el("dl", null, "ce-audit-figures");
    for (const [label, value] of marks) {
      const mark = el("div");
      mark.append(el("dt", label), el("dd", value));
      figures.append(mark);
    }
    const change = el("p", base
      ? `${percent(result.close_to_close_pct)} from the ${formatDay(base.date)} close.`
      : `${percent(result.open_to_close_pct)} from open to close on December 28. A comparable prior traded close remains unverified.`);
    const quoteSource = el("p", `The price feed shows ${number.format(quote.quote_vendor_shares)} shares on December 28. `);
    appendLink(quoteSource, `${quote.ticker} historical prices`, quote.source);
    quoteReadout.replaceChildren(figures, change);
    if (earlier) {
      const check = el("p", `Only ${number.format(base.volume)} shares traded on ${formatDay(base.date)}. Using the ${formatDay(earlier.date)} close of ${price(earlier.close_microunits, "US")} on ${number.format(earlier.volume)} shares gives ${percent(result.earlier_close_to_close_pct)} instead. `);
      appendLink(check, "Earlier Antilles trades", earlier.volume_source);
      quoteReadout.append(check);
    }
    quoteReadout.append(quoteSource);
    const reported = el("p", finraRow
      ? `FINRA lists ${number.format(finraRow.total_shares)} regular-hours shares, including ${number.format(finraRow.short_shares)} marked short. `
      : `The December 28 FINRA file contains no row for ${quote.ticker}. Vendor history can contain trades beyond the file’s coverage. `);
    appendLink(reported, "December 28 FINRA file", finraDay.source);
    quoteReadout.append(reported);
    if (finraRow && result.pre_event_orf_rows) {
      quoteReadout.append(el("p", `Of ${earlierFiles} earlier December files, ${result.pre_event_orf_rows} included ${quote.ticker}. ${result.pre_event_at_or_above_event} of those rows reached the December 28 volume.`));
    } else if (finraRow) {
      quoteReadout.append(el("p", `None of the ${earlierFiles} earlier December files included ${quote.ticker}.`));
    }
  }
  quoteControl.addEventListener("change", drawQuote);
  drawQuote();
  const scope = el("p", "FINRA reports how trades were marked. A short mark can reflect broker facilitation. The file gives neither customer positions nor beneficial owners. ");
  appendLink(scope, "FINRA file coverage", finraMethod);
  section.append(scope);

  section.append(el("h4", "Listed options on the ASX"), el("p", "Both series traded at A$0.001 on December 29. A displayed price on a zero-volume date can be a carried quote."));
  const options = el("ul", null, "ce-securities-list");
  for (const option of audit.asx_options) {
    const entry = el("li");
    const details = el("details");
    const count = number.format(option.reopening_approx_volume);
    const source = el("p");
    appendLink(source, `${option.symbol} option history`, option.source);
    details.append(el("summary", `${option.symbol} · about ${count} on December 29`),
      el("p", `Gross turnover was about A$${number.format(option.reopening_approx_turnover_aud)} at the reported price of ${price(option.reopening_trade_price_microunits, "A")}. The ${price(option.strike_microunits, "A")} strike exceeded the ${price(option.underlying_high_microunits, "A")} share high, leaving zero intrinsic value.`),
      el("p", `Trading volume reached the December 29 level on ${option.earlier_at_or_above_reopen_volume} of ${option.earlier_sessions_shown} earlier displayed sessions. EODData reported ${number.format(option.next_approx_volume)} options traded on December 30.`),
      source);
    entry.append(details);
    options.append(entry);
  }
  const old = el("p", `The older Antilles series AAUO ceased quotation ${formatDay(audit.old_antilles_quotation_end)}. `);
  appendLink(old, "AAUO quotation-end notice", audit.old_antilles_notice);
  section.append(options, old);
}

function renderMelbanaAudit(audit, through, container) {
  const { annual, quarter, register, rights, options, prices } = audit.input;
  const aud = (value) => `A$${number.format(Math.round(value))}`;
  const price = (microunits) => `A$${microunits / 1_000_000}`;
  const section = el("section", null, "ce-market-benchmark");
  const title = el("h3", "Melbana’s Block 9 rights and cash");
  title.id = "ce-melbana-block9";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);
  if (through < annual.published) {
    section.append(el("p", "The annual accounts used in this comparison were published September 29, 2026."));
    return;
  }

  if (through >= rights.published) {
    const bar = el("div", null, "ce-moa-slices ce-block9-rights");
    bar.setAttribute("aria-hidden", "true");
    for (const [status, share] of [["reported", rights.reported_pct], ["pending", rights.pending_pct]]) {
      const segment = el("span");
      segment.dataset.shareStatus = status;
      segment.style.setProperty("--ce-share", `${share}%`);
      bar.append(segment);
    }
    const meeting = el("p");
    appendLink(meeting, "November 19 annual meeting, Block 9 update", rights.source);
    section.append(el("h4", "Cuban approval for the transfer remains open"),
      el("p", `Melbana reported a ${rights.reported_pct}% interest. It invoked a default remedy for Sonangol’s remaining ${rights.pending_pct}%, with the transfer subject to Cuban approval.`),
      bar, meeting);
  }

  const accounts = el("p");
  appendLink(accounts, "Melbana annual report, Notes 16, 27 and 28", annual.source + "#page=67");
  section.append(el("h4", "Payments from Sonangol"),
    el("p", `At June 30 Melbana reported ${aud(annual.gross_cash_calls)} due gross, a loss allowance of ${aud(annual.loss_allowance)} and ${aud(annual.net_cash_calls)} net. It reported a later cash receipt of ${aud(annual.later_partner_receipts)} toward the joint-operation balance.`),
    accounts);
  if (through >= quarter.published) {
    const filing = el("p");
    appendLink(filing, "October 26 activities and cash-flow report", quarter.source);
    section.append(el("p", `The September cash statement splits that receipt into ${aud(quarter.interest_aud_thousands * 1000)} of interest and ${aud(quarter.contributions_aud_thousands * 1000)} toward cash calls, with both figures rounded to the nearest thousand. It reports ${aud(quarter.net_cash_calls_aud_thousands * 1000)} in net cash calls still outstanding.`), filing);
  }

  const holderControl = el("div", null, "ce-form4-controls");
  const label = el("label", "September share register");
  const select = el("select");
  select.append(...audit.positions.map(({ position }) => new Option(position.name, position.name)));
  label.append(select);
  holderControl.append(label);
  const selection = el("div");
  selection.setAttribute("aria-live", "polite");
  function showPosition() {
    const { position, marked_close_change_microunits } = audit.positions.find(({ position }) => position.name === select.value);
    const filing = el("p");
    appendLink(filing, "September share register and substantial-holder table", register.source);
    selection.replaceChildren(el("p", `The register listed ${number.format(position.shares)} ordinary shares on ${formatDay(register.date)}, or ${(position.pct_bps / 100).toFixed(2)}% of shares on issue.`), filing);
    if (through >= prices.known_by) {
      selection.append(el("p", `At an unchanged share count, the move from ${price(prices.baseline_microunits)} to ${price(prices.close_microunits)} would add about ${aud(marked_close_change_microunits / 1_000_000)} in quoted value. The register gives no December holdings or sale record.`));
    }
  }
  select.addEventListener("change", showPosition);
  showPosition();
  section.append(el("h4", "Substantial holdings and reopening marks"), holderControl, selection);
  if (through >= options.balance_date) {
    const terms = el("p");
    appendLink(terms, "MAYOA option terms", options.terms_source);
    terms.append(document.createTextNode(" · "));
    appendLink(terms, "November securities balances", options.balance_source);
    section.append(el("p", `The November filing lists ${number.format(options.outstanding)} MAYOA options. The strike is ${price(options.strike_microunits)} and the expiry date is January 12, 2027.`), terms);
    if (through >= prices.known_by) {
      section.append(el("p", `The ${price(prices.high_microunits)} reopening high stayed below the MAYOA strike. The options had zero intrinsic value at that ordinary-share price.`));
    }
  }
}

function renderCubanElectricAssets(audit, through, container) {
  const { input } = audit;
  const section = el("section", null, "ce-market-benchmark");
  const title = el("h3", "Cuban Electric’s claim, cash and shares");
  title.id = "ce-cuban-electric-assets";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title, el("p", "A certification values confiscated property. A bank balance records a different asset, and a share position records an interest in the company. Each has its own record of any transfer or payment."));
  container.append(section);

  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const fields = el("div", null, "ce-form4-controls");
  const label = el("label", "Cuban Electric records");
  const select = el("select");
  select.append(new Option("Claims and reported cash", "assets"), new Option("Court and licensing records", "chronology"), new Option("Holdings and market coverage", "market"));
  label.append(select);
  fields.append(label);
  const readout = el("div", null, "ce-cec-readout");
  readout.setAttribute("aria-live", "polite");
  section.append(fields, readout);

  function show() {
    readout.replaceChildren();
    if (select.value === "assets") {
      const assets = input.assets.filter(({ disclosure }) => disclosure.date <= through);
      if (!assets.length) {
        readout.append(el("p", "The reviewed records supply no amount by this date."));
        return;
      }
      const ledger = el("dl", null, "ce-cec-amounts");
      for (const { label: name, amount_cents: cents, qualification, disclosure } of assets) {
        const row = el("div");
        const detail = el("dd");
        detail.append(el("strong", cents == null ? "Amount undisclosed" : usd.format(cents / 100)), el("p", qualification));
        sourceLinks(detail, [[disclosure.locator, disclosure.source]]);
        row.append(el("dt", name), detail);
        ledger.append(row);
      }
      readout.append(ledger);
    } else if (select.value === "chronology") {
      const list = el("ol", null, "ce-licensing-records");
      for (const { date, title: caption, scope, disclosure } of input.chronology) {
        if (disclosure.date > through) continue;
        const item = el("li");
        const detail = el("details");
        const summary = el("summary");
        const event = el("time", date);
        event.dateTime = date;
        summary.append(event, el("strong", caption));
        detail.append(summary, el("p", scope));
        if (date !== disclosure.date) detail.append(el("p", `Source dated ${disclosure.date}.`, "ce-note"));
        sourceLinks(detail, [[disclosure.locator, disclosure.source]]);
        item.append(detail);
        list.append(item);
      }
      if (through >= input.complaint_date) readout.append(el("p", `ODP’s pleading dates the reconsideration request ${number.format(audit.days_application_to_complaint)} days before it filed this complaint. The reviewed record leaves the timing and result of a final agency decision open.`));
      readout.append(list.childElementCount ? list : el("p", "No chronology records were public in the reviewed sources by this date."));
    } else {
      const positions = input.positions.filter(({ disclosure }) => disclosure.date <= through);
      const tape = input.tape.filter(({ known_by: knownBy }) => knownBy <= through);
      if (positions.length) {
        readout.append(el("h4", "Herzfeld’s quarter-end holding"));
        const list = el("ul", null, "ce-cec-positions");
        for (const { date, shares, fair_value_cents: value, disclosure } of positions) {
          const row = el("li", `${date} · ${number.format(shares)} shares at ${usd.format(value / 100)} reported fair value `);
          appendLink(row, `Filing dated ${disclosure.date}`, disclosure.source);
          list.append(row);
        }
        readout.append(list, el("p", `CUSIP ${input.cusip} · ISIN ${input.isin}. Each filing is a position on the reporting date.`));
      }
      if (tape.length) {
        const before = tape.filter(({ date }) => date < input.event_date).length;
        const event = tape.filter(({ date }) => date === input.event_date).length;
        const after = tape.length - before - event;
        const matches = tape.filter(({ volume }) => volume !== null).length;
        const rows = tape.reduce((sum, file) => sum + file.rows, 0);
        readout.append(el("h4", `FINRA files for the historical symbol ${input.historical_symbol}`),
          el("p", `${matches} exact-symbol matches in ${tape.length} files with ${number.format(rows)} rows across all symbols. The files cover ${before} sessions before the strike, ${event} on December 28 and ${after} afterward. The search uses the historical symbol. It leaves trading under any later code and transfers outside the public reporting channel unresolved.`));
        const details = el("details", null, "ce-method");
        details.append(el("summary", "Open the daily FINRA files"));
        sourceLinks(details, tape.map(({ date, source }) => [date, source]));
        readout.append(details);
      }
      const directory = input.directory;
      if (directory.date <= through) {
        const directoryReadout = el("p", `The ${directory.date} FINRA symbol directory returned ${number.format(directory.total)} distinct symbol and description rows. ${directory.matches.length} matched CGAR or the Cuban Electric names searched. The same search included Sherritt’s SHERF as a positive control. `);
        appendLink(directoryReadout, "FINRA Symbol Directory", directory.source);
        readout.append(directoryReadout);
      }
      if (!positions.length && !tape.length && directory.date > through) readout.append(el("p", "No holdings or trade-file results were available in the reviewed sources by this date."));
    }
  }
  select.addEventListener("change", show);
  show();
  sourceLinks(section, [["Download the Cuban Electric audit", resource + "cuban-electric-assets.json"]]);
}

function renderAtlasExposure(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark");
  const title = el("h3", "Atlas funds and Cuban Electric");
  title.id = "ce-atlas-exposure";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);
  const commitments = audit.commitments.filter(({ known_by }) => known_by <= through);
  const balances = audit.fund_balances.filter(({ known_by }) => known_by <= through);
  if (!commitments.length && !balances.length) {
    section.append(el("p", "The reviewed fund disclosures were first available on May 14, 2025."));
    return;
  }

  const usd = (value) => `US$${number.format(Math.abs(value))}`;
  if (through >= "2025-12-10") {
    section.append(el("p", "ACR Ocean Resources bought ODP, the parent of Cuban Electric. Four Atlas vehicles signed the merger equity commitment and limited guarantee."));
    const path = el("p");
    const link = el("a", "Trace the acquisition and fund links in 3D");
    link.href = "?case=cuba&entity=acr-ocean-resources&item=acr-ocean-closed-odp";
    path.append(link);
    section.append(path);
  }
  if (commitments.length) {
    const list = el("ul", null, "ce-securities-list");
    for (const row of commitments) {
      const line = el("li");
      const filing = el("p");
      appendLink(filing, row.investor, row.source);
      line.append(filing, el("p", `${usd(row.dollars)} committed to Atlas Capital Resources V.`));
      list.append(line);
    }
    const total = commitments.reduce((sum, row) => sum + row.dollars, 0);
    section.append(el("h4", "Disclosed Atlas V commitments"),
      el("p", `The records available by this date identify ${usd(total)} in commitments to the pooled fund.`), list);
  }
  if (balances.length) {
    const details = el("details");
    details.append(el("summary", "Florida pension fund balances and flows"));
    const list = el("ul", null, "ce-securities-list");
    for (const row of balances) {
      const line = el("li");
      const flow = row.net_contributions_and_transfers_dollars;
      const gain = row.investment_gain_loss_dollars;
      line.append(el("h4", row.fund),
        el("p", `The reported June 30, 2026 market value was ${usd(row.ending_dollars)}. Opening value was ${usd(row.opening_dollars)}, net contributions and transfers were ${flow < 0 ? "−" : "+"}${usd(flow)}, and investment gain or loss was ${gain < 0 ? "−" : "+"}${usd(gain)}.`));
      list.append(line);
    }
    const filing = el("p");
    appendLink(filing, "Florida’s 2025–26 pension report, p. 135", balances[0].source);
    details.append(list, filing);
    section.append(details);
  }
  section.append(el("p", "These amounts describe investors’ positions in pooled funds. Any payment tied to Cuban Electric would require an award, settlement or release and a record tracing the money to its recipients."));
}

function renderAntillesHoldings(audit, through, container) {
  const { directors, holder, old_options: options, attaching_option_strike, prices_known_by, baseline_price,
    reopening_close, reopening_high } = audit.inputs;
  const available = directors.filter(({ filed }) => filed <= through);
  const showPrices = prices_known_by <= through;
  const amount = (dollars, digits = 2) => `A$${dollars.toLocaleString("en-US", {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  })}`;
  const price = (microunits) => `A$${microunits / 1_000_000}`;
  const section = el("section", null, "ce-market-benchmark");
  const title = el("h3", "Antilles Gold ownership filings");
  title.id = "ce-antilles-ownership";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);
  if (through >= "2026-08-27") {
    const proposal = el("details");
    proposal.append(el("summary", "Who would buy the stake in Antilles Gold Inc.?"));
    const terms = el("p", "GEM Global Yield LLC SCS proposed investing US$18 million through a new U.S. subsidiary for 25% of Antilles Gold Inc. The parties signed on August 25. Antilles announced the proposal on August 27 and described its Luxembourg partner as wholly owned by U.S. citizens, without giving their individual stakes. ");
    appendLink(terms, "August 27 announcement", "https://newswire.iguana2.com/2fee0049d633f441/643928cb7ba2934fc26aed1be3cfc56a/aau.asx/2A1692556/document.pdf");
    const filings = el("p");
    appendLink(filings, "A 2024 SEC filing", "https://www.sec.gov/Archives/edgar/data/1936224/000114036124040856/ef20035755_sc13g.htm");
    filings.append(" identifies Christopher F. Brown as the sole beneficial owner of the Delaware general partner. ");
    appendLink(filings, "A 2025 Form C", "https://www.sec.gov/Archives/edgar/data/2059502/000205950225000001/catholicherald.pdf#page=34");
    filings.append(" names him as owner of the Luxembourg partnership. He signed as its manager in ");
    appendLink(filings, "an August 2026 agreement", "https://www.sec.gov/Archives/edgar/data/1936224/000119312526342741/srfm-ex10_13.htm");
    filings.append(". The filings leave the proposed subsidiary’s capitalization and the closing unverified.");
    const graph = el("a", "Trace the proposed U.S. subscriber in 3D");
    graph.href = "?" + new URLSearchParams({ case: "cuba", through, entity: "gem-proposed-antilles-us-subscriber", item: "gem-new-us-subscriber-agi-proposed" });
    proposal.append(terms, filings, graph);
    if (through >= "2026-12-30") {
      const prices = el("p", "The listed parent, AAU, closed 12.5% higher on August 27. Volume reached 25,602,927 shares, higher than on any of the 42 earlier quoted days since June 30. Ten of 41 earlier returns matched or exceeded the rise. The July 10 close exceeded the reported high. Excluding both returns that use that close leaves 10 of 39. Daily quotes do not identify the traders. ");
      appendLink(prices, "AAU price history", "https://stockanalysis.com/quote/asx/AAU/history/");
      proposal.append(prices);
      if (through >= "2026-12-31") {
        const replay = el("a", "Download the August AAU comparison and Blood code");
        replay.href = "/data/cuba-evidence/antilles-august-reproduction.zip";
        replay.download = "";
        proposal.append(replay);
      }
    }
    section.append(proposal);
  }
  if (!available.length && holder.filed > through && options.letter > through) {
    section.append(el("p", "The first ownership filing in this comparison was published October 9."));
    return;
  }

  section.append(el("p", "These filings concern the ASX-listed parent. GEM’s proposed US$18 million subscription would buy shares in the subsidiary, Antilles Gold Inc."));
  if (available.length) {
    const shares = available.reduce((total, row) => total + row.allotted_shares, 0);
    const paid = available.reduce((total, row) => total + row.paid_cents, 0);
    const controls = el("div", null, "ce-form4-controls");
    const label = el("label", "Director notice");
    const select = el("select");
    select.append(...available.map(({ name }) => new Option(name, name)));
    if (available.some(({ name }) => name === "Zhongyi Zhang")) select.value = "Zhongyi Zhang";
    label.append(select);
    controls.append(label);
    const selection = el("div");
    selection.setAttribute("aria-live", "polite");
    function showDirector() {
      const { filing, close_mark_change_microunits } = audit.director_marks.find(({ filing }) => filing.name === select.value);
      const filingLink = el("p");
      appendLink(filingLink, `${formatDay(filing.filed)} Appendix 3Y for ${filing.name}`, filing.source);
      selection.replaceChildren(
        el("p", `${filing.name} reported ${number.format(filing.reported_shares)} ordinary shares after receiving ${number.format(filing.allotted_shares)} shares and ${number.format(filing.attaching_options)} attaching options. The notice lists ${amount(filing.paid_cents / 100)} in consideration.`),
        filingLink,
      );
      if (showPrices) {
        selection.append(el("p", `If that share count held through December 29, the rise from ${price(baseline_price)} to ${price(reopening_close)} would have added about ${amount(close_mark_change_microunits / 1_000_000, 0)} to the position’s quoted value. The notice provides no sale or December holding record.`));
      }
    }
    select.addEventListener("change", showDirector);
    showDirector();
    section.append(el("h4", "October rights allotments"),
      el("p", `The ${available.length} director notices report ${number.format(shares)} ordinary shares and the same number of attaching options for ${amount(paid / 100)} in consideration.`),
      controls, selection);
  }

  if (holder.filed <= through) {
    const details = el("details");
    const changes = el("ul", null, "ce-securities-list");
    const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
    for (const row of holder.changes) {
      changes.append(el("li", `${formatDay(row.date)}, ${row.holder}, ${signed.format(row.votes)} votes`));
    }
    details.append(el("summary", "All 11 changes reported in Form 604"), changes);
    const filingLink = el("p");
    appendLink(filingLink, "October 27 Form 604, sections 2 and 3", holder.source + "#page=1");
    section.append(el("h4", "Substantial-holder notice"),
      el("p", `${holder.name} reported ${number.format(holder.present_votes)} votes. That was up ${number.format(audit.group_net_votes)} from ${number.format(holder.previous_votes)}, while voting power fell from ${(holder.previous_power_bps / 100).toFixed(2)}% to ${(holder.present_power_bps / 100).toFixed(2)}% as Antilles issued equity.`),
      filingLink, details);
    if (showPrices) {
      section.append(el("p", `At an unchanged October position, the two December closes imply about ${amount(audit.group_close_mark_change_microunits / 1_000_000, 0)} in additional quoted value. The notice concerns voting interests and supplies no December sale record.`));
    }
  }

  if (options.letter <= through) {
    const exercises = options.conversions.filter(({ filed }) => filed <= through);
    const letter = el("p");
    appendLink(letter, "December 1 AAUO expiry notice", options.source);
    section.append(el("h4", "December AAUO exercises"),
      el("p", `Antilles reported ${number.format(options.options_on_notice)} quoted AAUO options at an exercise price of ${price(options.strike_microunits)} and a December 31 expiry.`),
      letter);
    if (exercises.length) {
      const converted = exercises.reduce((total, row) => total + row.exercised, 0);
      const last = exercises.at(-1);
      const filings = el("ul", null, "ce-securities-list");
      for (const row of exercises) {
        const item = el("li");
        appendLink(item, `${formatDay(row.filed)} Appendix 2A`, row.source);
        item.append(el("p", `${number.format(row.exercised)} ordinary shares issued on ${formatDay(row.date)}.`));
        filings.append(item);
      }
      section.append(el("p", `The filings available by this date account for ${number.format(converted)} exercises and ${amount(converted * options.strike_microunits / 1_000_000)} in consideration to Antilles. The ${formatDay(last.filed)} filing reports ${number.format(last.options_after)} options outstanding. The notices leave the exercising holders unnamed.`), filings);
    }
    if (showPrices) {
      section.append(el("p", `The ${price(reopening_high)} reopening high was below both AAUO’s ${price(options.strike_microunits)} strike and the October options’ ${price(attaching_option_strike)} strike. Both classes had zero intrinsic value at that price. The comparison does not measure trading prices of the options or the final expiry balance.`));
    }
  }
}

function renderSecTransactions(audit, through, container) {
  const section = el("section", null, "ce-venue-activity ce-form4");
  const heading = el("h3", "Search December ownership filings");
  heading.id = "ce-sec-filings";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const maxDate = through < audit.through ? through : audit.through;
  const filings = audit.filings.filter((filing) => filing.filed <= maxDate);
  if (!filings.length) {
    section.append(el("p", "The first Form 4 in this review had yet to be filed by the selected date."));
    return;
  }
  section.append(el("p", `Forms 4 located for American Bitcoin, Trump Media and Dominari from ${formatDay(audit.start)} through ${formatDay(maxDate)}. These filings cover reportable insider transactions. The strike was on ${formatDay(audit.event_date)}.`));

  const treatments = {
    purchase: "Purchase",
    sale: "Sale",
    exchange: "Merger exchange",
    withholding: "Tax withholding",
    vesting: "Award vesting",
  };
  const instruments = { common: "common shares", rsu: "restricted stock units", option: "option shares" };
  const phases = { before: "Before strike", "event-day": "Strike day", after: "After strike" };
  const controls = el("div", null, "ce-form4-controls");
  const searchLabel = el("label", "Search filings");
  const search = el("input");
  search.type = "search";
  search.placeholder = "Person, ticker, or accession";
  searchLabel.append(search);
  const kindLabel = el("label", "Transaction type");
  const kind = el("select");
  kind.append(new Option("All transactions", ""));
  for (const [value, label] of Object.entries(treatments)) {
    if (filings.some((filing) => filing.rows.some(({ entry }) => entry.treatment === value))) {
      kind.append(new Option(label, value));
    }
  }
  kindLabel.append(kind);
  controls.append(searchLabel, kindLabel);
  const feedback = el("p", null, "ce-record-meta");
  feedback.setAttribute("role", "status");
  const list = el("div", null, "ce-form4-list");
  section.append(controls, feedback, list);
  const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

  function update() {
    const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches = [];
    for (const filing of filings) {
      const metadata = `${filing.person} ${filing.issuer} ${filing.symbol} ${filing.accession}`;
      const rows = filing.rows.filter(({ entry, phase }) => {
        const text = `${metadata} ${entry.account} ${treatments[entry.treatment]} ${instruments[entry.instrument]} ${phases[phase]}`.toLowerCase();
        return (!kind.value || entry.treatment === kind.value) && terms.every((term) => text.includes(term));
      });
      if (rows.length) matches.push({ filing, rows });
    }
    const count = matches.reduce((sum, { rows }) => sum + rows.length, 0);
    feedback.textContent = `${number.format(count)} ${count === 1 ? "transaction" : "transactions"} in ${matches.length} ${matches.length === 1 ? "filing" : "filings"}`;
    list.replaceChildren();
    if (!matches.length) {
      list.append(el("p", "No reviewed transactions match these filters."));
      return;
    }
    for (const { filing, rows } of matches) {
      const detail = el("details");
      const summary = el("summary", `${filing.person} · ${filing.symbol} · filed ${formatDay(filing.filed)}`);
      detail.open = matches.length === 1;
      detail.append(summary, el("p", filing.note));
      const transactions = el("ul");
      for (const { entry, phase, cash_ten_thousandths: cash } of rows) {
        const line = el("li");
        line.append(el("strong", `${treatments[entry.treatment]} · ${number.format(entry.quantity)} ${instruments[entry.instrument]}`),
          el("span", `${formatDay(entry.date)} · ${phases[phase]} · code ${entry.code} · ${entry.account}`));
        if (cash != null) {
          line.append(el("span", `${price.format(entry.price_ten_thousandths / 10_000)} per share · about ${amount.format(cash / 10_000)} at the reported price`));
        } else if (entry.strike_ten_thousandths != null) {
          line.append(el("span", `${price.format(entry.strike_ten_thousandths / 10_000)} exercise price`));
        } else if (entry.treatment === "withholding" && entry.price_ten_thousandths != null) {
          line.append(el("span", `${price.format(entry.price_ten_thousandths / 10_000)} per share as reported for withholding`));
        }
        line.append(el("span", `Table ${entry.table_number === 1 ? "I" : "II"}, row ${entry.row}`));
        transactions.append(line);
      }
      detail.append(transactions);
      const source = el("p");
      appendLink(source, `Open SEC filing ${filing.accession}`, filing.source);
      detail.append(source);
      list.append(detail);
    }
  }
  search.addEventListener("input", update);
  kind.addEventListener("change", update);
  update();
  const method = el("p", "Code P covers purchases on an exchange or privately. Cash estimates use the reported price. For options, the exercise price is the amount payable on exercise. ");
  appendLink(method, "SEC transaction codes", "https://www.sec.gov/edgar/searchedgar/ownershipformcodes.html");
  section.append(method);
}

function renderOwnershipReconciliation(audit, through, container) {
  const section = el("section", null, "ce-venue-activity");
  const heading = el("h3", "American Bitcoin ownership filings");
  heading.id = "ce-abtc-filings";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const rows = audit.rows.filter(({ purchase }) => purchase.filed <= through);
  if (!rows.length) {
    section.append(el("p", "The first purchase in this comparison had yet to be filed by the selected date."));
    return;
  }

  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const shares = rows.reduce((total, row) => total + row.normalized_shares, 0);
  const cost = rows.reduce((total, row) => total + row.reported_value_ten_thousandths, 0) / 10_000;
  section.append(el("p", `Justin Mateen’s Forms 4 show ${number.format(shares)} split-adjusted shares purchased for about ${dollars.format(cost)} at reported prices.`));
  if (audit.statement && audit.statement.filed <= through) {
    const statement = audit.statement;
    const comparison = el("p");
    appendLink(comparison, "His Schedule 13D", statement.source);
    comparison.append(document.createTextNode(
      ` reports ${number.format(statement.purchases)} shares purchased through ${formatDay(audit.end)}. Its count matches the Forms 4 through ${formatDay(audit.statement_share_count_matches_through)}. The next two purchases add ${number.format(audit.purchase_share_difference)} shares.`
    ));
    section.append(comparison, el("p", `The ending count of ${number.format(audit.computed_beneficial_shares)} beneficial shares reconciles after including those purchases, the merger shares and the compensation awards.`));
  }
  const details = el("details");
  details.append(el("summary", "Trade dates, reporting dates, and source filings"));
  const list = el("ul", null, "ce-securities-list");
  for (const row of rows) {
    const { purchase } = row;
    const line = el("li");
    appendLink(line, formatDay(purchase.date) + " Form 4 transaction", purchase.source);
    line.append(el("p", `${number.format(row.normalized_shares)} split-adjusted shares for about ${dollars.format(row.reported_value_ten_thousandths / 10_000)}. Filed ${formatDay(purchase.filed)}.`));
    list.append(line);
  }
  details.append(list);
  section.append(details);
}

const filingDate = (value) => `${formatDay(value)}, ${value.slice(0, 4)}`;
const disclosureMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const signedChange = (value) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(2)}%`;

function auditLink(parent, text, caseId, anchor, through) {
  const link = el("a", text);
  link.href = "?" + new URLSearchParams({ case: caseId, view: "data", through }) + "#" + anchor;
  parent.append(link);
}

function renderSenateTrades(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-senate-disclosures");
  const heading = el("h3", "Senate trade disclosures around the Cuba strike");
  heading.id = "ce-senate-trades";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const reports = audit.reports.filter(({ received }) => received <= through);
  const byId = new Map(reports.map((report) => [report.id, report]));
  const trades = audit.trades.filter(({ report }) => byId.has(report));
  const available = reports.filter(({ status }) => status === "electronic");
  const paper = reports.reduce((sum, { paper_pages }) => sum + paper_pages, 0);
  const latest = available.reduce((value, { last_traded }) =>
    last_traded && last_traded > value ? last_traded : value, "");
  section.append(el("p", `The Senate index lists ${number.format(reports.length)} reports from ${number.format(new Set(reports.map(({ name }) => name)).size)} filers with a received date through ${filingDate(through)}. The audit checked ${number.format(available.reduce((sum, { rows_reviewed }) => sum + rows_reviewed, 0))} electronic transaction rows and screened ${number.format(paper)} paper pages for the tracked issuer names.`));
  if (latest) {
    section.append(el("p", `The electronic filings in this view contain transaction dates through ${filingDate(latest)}. Transactions around the strike can appear in later filings. The received date is the date shown in the index. This archive was first captured ${filingDate(audit.captured)}.`));
  }

  const periods = [
    ["Dec 21–27", audit.lead_start, (date) => date >= audit.lead_start && date < audit.event],
    ["Dec 28", audit.event, (date) => date === audit.event],
    ["Dec 29–31", "2026-12-29", (date) => date > audit.event],
  ];
  const summary = el("div", null, "ce-senate-windows");
  for (const [label, start, inWindow] of periods) {
    const card = el("div");
    card.append(el("h4", label));
    if (through < start) {
      card.append(el("p", "After the selected cutoff", "ce-note"));
    } else {
      const count = el("dl");
      count.append(el("dt", "Filings received"), el("dd", String(reports.filter(({ received }) => inWindow(received)).length)),
        el("dt", "Matching trade rows"), el("dd", String(trades.filter(({ traded }) => inWindow(traded)).length)));
      card.append(count);
    }
    summary.append(card);
  }
  section.append(summary);
  const timing = el("p", "Reportable transactions generally have a 45-day outside filing deadline. Paper searches can miss text. The displayed rows include separate amendments when the index lists them. ");
  appendLink(timing, "Senate filing rules", "https://www.ethics.senate.gov/ethicsrules/financialdisclosure/");
  appendLink(timing, "Public eFD search", audit.index);
  timing.className = "ce-document-actions";
  section.append(timing);

  const controls = el("div", null, "ce-form4-controls");
  const issuer = el("select");
  issuer.setAttribute("aria-label", "Issuer");
  issuer.append(new Option("All screened issuers", ""), ...audit.assets.map(({ id, name }) => new Option(name, id)));
  const issuerLabel = el("label", "Issuer");
  issuerLabel.append(issuer);
  const filer = el("input");
  filer.type = "search";
  filer.setAttribute("aria-label", "Filer");
  const filerLabel = el("label", "Filer");
  filerLabel.append(filer);
  controls.append(issuerLabel, filerLabel);
  const result = el("div");
  section.append(controls, result);

  function draw() {
    const name = filer.value.trim().toLowerCase();
    const matching = trades.filter(({ asset, report }) =>
      (!issuer.value || asset === issuer.value) && byId.get(report).name.toLowerCase().includes(name))
      .sort((left, right) => right.traded.localeCompare(left.traded));
    const status = el("p", `${matching.length} matching ${matching.length === 1 ? "filed row" : "filed rows"}`, "ce-note");
    status.setAttribute("role", "status");
    result.replaceChildren(status);
    if (!matching.length) return;
    const list = el("ul", null, "ce-venue-clock");
    for (const trade of matching) {
      const report = byId.get(trade.report);
      const item = el("li");
      const date = el("time", filingDate(trade.traded));
      date.dateTime = trade.traded;
      const terms = el("div");
      appendLink(terms, report.name, report.url);
      terms.append(el("p", trade.description));
      item.append(date, terms, el("small", `${trade.action}. ${trade.owner}. ${trade.amount}. Received ${filingDate(report.received)}. Row ${trade.row}.${report.amendment ? ` Amendment ${report.amendment}.` : ""}`));
      list.append(item);
    }
    result.append(list);
  }
  issuer.addEventListener("change", draw);
  filer.addEventListener("input", draw);
  draw();
}

function renderHouseTrades(audit, through, container, initialAsset) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "House trade disclosures");
  heading.id = "ce-house-trades";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const reports = audit.reports.filter(({ filed }) => filed <= through);
  const reportById = new Map(reports.map((report) => [report.id, report]));
  const incomplete = reports.filter(({ available, failed_pages }) => !available || failed_pages.length).length;
  const scope = el("p", `${number.format(reports.length)} indexed 2025–26 House reports through ${filingDate(through)}. `);
  if (incomplete) scope.append(`${number.format(incomplete)} had at least one unavailable or low-text page. `);
  appendLink(scope, "House Clerk index", audit.index);
  section.append(scope, el("p", "A page match identifies a reference to an issuer. The reviewed rows give the filing’s transaction date and dollar band."));
  const lag = el("p", "Certain transactions can appear up to 45 days after execution. ");
  appendLink(lag, "House Ethics filing rules", "https://ethics.house.gov/financial-disclosure/");
  section.append(lag);

  const controls = el("div", null, "ce-form4-controls");
  const assetLabel = el("label", "Issuer");
  const issuer = el("select");
  issuer.append(...audit.assets.map(({ id, name }) => new Option(name, id)));
  issuer.value = initialAsset;
  assetLabel.append(issuer);
  const filerLabel = el("label", "Filer or district");
  const search = el("input");
  search.type = "search";
  filerLabel.append(search);
  controls.append(assetLabel, filerLabel);

  const details = el("div");
  section.append(controls, details);
  const owner = { SP: "Spouse", DC: "Dependent child", JT: "Joint holding", "": "Owner code omitted" };
  const action = { P: "Purchase", S: "Sale", "S (partial)": "Partial sale", E: "Exchange" };
  function draw() {
    const query = search.value.trim().toLowerCase();
    const matching = reports.filter(({ filer, district, hits }) =>
      hits.some(({ asset }) => asset === issuer.value) && `${filer} ${district}`.toLowerCase().includes(query));
    const ids = new Set(matching.map(({ id }) => id));
    const rows = audit.transactions.filter(({ asset, report }) => asset === issuer.value && ids.has(report));
    const stats = el("p", `${matching.length} matching ${matching.length === 1 ? "report" : "reports"}`, "ce-note");
    stats.setAttribute("role", "status");
    details.replaceChildren(stats);
    if (rows.length) {
      const transactions = el("ul", null, "ce-venue-clock");
      for (const row of rows) {
        const report = reportById.get(row.report);
        const item = el("li");
        const date = el("time", filingDate(row.traded));
        date.dateTime = row.traded;
        const text = el("div");
        appendLink(text, `${report.filer} · ${action[row.action]}`, row.source);
        const band = `${disclosureMoney.format(row.minimum)}–${disclosureMoney.format(row.maximum)}`;
        item.append(date, text, el("small", `${band} · ${owner[row.owner]}${row.private_stock ? " · Private stock" : ""}. Filed ${filingDate(report.filed)}.`));
        transactions.append(item);
      }
      details.append(transactions);
    }
    if (matching.length) {
      const pages = el("details", null, "ce-method");
      pages.append(el("summary", "Open matching filing pages"));
      const list = el("ul", null, "ce-securities-list");
      for (const report of matching) {
        const item = el("li", `${report.filer} · ${report.district} · ${filingDate(report.filed)}. `);
        for (const page of report.hits.find(({ asset }) => asset === issuer.value).pages) {
          appendLink(item, `PDF page ${page}`, `${report.source}#page=${page}`);
          item.append(" ");
        }
        const repeat = audit.repeated_rows.find(({ report: id, kept_report }) => id === report.id && reportById.has(kept_report));
        if (repeat) item.append("Reviewed as a repeat of the same transaction.");
        list.append(item);
      }
      pages.append(list);
      details.append(pages);
    }
  }
  issuer.addEventListener("change", draw);
  search.addEventListener("input", draw);
  draw();
}

function renderChevronTiming(result, through, container) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Chevron’s Venezuela agreement and the disclosed purchase");
  heading.id = "ce-chevron-timing";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const published = result.timeline.filter(({ published }) => published <= through);
  if (!published.length) {
    section.append(el("p", "The cited records fall after this date."));
    return;
  }
  const timeline = el("ol", null, "ce-venue-clock");
  for (const event of [...published].sort((a, b) => a.date.localeCompare(b.date))) {
    const item = el("li");
    const date = el("time", filingDate(event.date));
    date.dateTime = event.date;
    const text = el("div");
    appendLink(text, event.title, event.source);
    item.append(date, text, el("small", event.detail));
    timeline.append(item);
  }
  section.append(timeline);
  const windows = result.market.filter(({ date }) => date <= through);
  if (!windows.length) return;

  const controls = el("div", null, "ce-form4-controls");
  const label = el("label", "Price and volume window");
  const select = el("select");
  select.append(...windows.map(({ id, label }) => new Option(label, id)));
  select.value = windows.at(-1).id;
  label.append(select);
  controls.append(label);
  const data = el("div");
  section.append(controls, data);
  function draw() {
    const chosen = windows.find(({ id }) => id === select.value);
    const changes = el("dl", null, "ce-audit-figures");
    for (const listing of chosen.listings) {
      const item = el("div");
      item.append(el("dt", `${listing.symbol} at the close`), el("dd", signedChange(listing.change_pct)));
      changes.append(item);
    }
    const cvx = chosen.listings[0];
    const rank = el("p", `For Chevron, ${cvx.earlier_abs_move_at_least} of ${cvx.earlier_price_change_count} earlier absolute price moves and ${cvx.earlier_volume_at_least} of ${cvx.earlier_quoted_sessions} earlier volumes equaled or exceeded the selected session. `);
    appendLink(rank, "Chevron price history", cvx.source);
    data.replaceChildren(changes, rank);
    if (through >= result.bridge.through && chosen.id === "transaction") {
      data.append(el("p", `From ${formatDay(result.bridge.baseline)} through ${formatDay(result.bridge.through)}, close-to-close changes were ${result.bridge.rows.map(({ symbol, change_pct }) => `${symbol} ${signedChange(change_pct)}`).join(", ")}.`));
    }
  }
  select.addEventListener("change", draw);
  draw();
  const related = el("p");
  auditLink(related, "Search the House reports", "venezuela", "ce-house-trades", through);
  section.append(related);
}

function renderSpacexMarket(result, through, container) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "SpaceX shares around the Cuba strike");
  heading.id = "ce-spacex-strike";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const spcx = result.listings[0];
  const settled = spcx.sessions.filter(({ date }) => date <= through);
  if (!settled.length) {
    section.append(el("p", "The first post-strike close falls after this date."));
    return;
  }
  const stats = el("p", `SpaceX closed at $${(settled[0].close_microunits / 1e6).toFixed(2)} on December 28, ${signedChange(spcx.first_close_change_pct)} from the shortened December 24 session. Earlier moves met or exceeded that magnitude in ${spcx.prior_abs_change_at_least} of ${spcx.prior_price_changes} comparisons. December 28 volume was at or below ${spcx.prior_volume_at_least} of ${spcx.prior_volume_sessions} earlier full sessions.`);
  section.append(stats);
  const timeline = el("ol", null, "ce-venue-clock");
  for (const { date } of settled) {
    const item = el("li");
    item.append(el("time", filingDate(date)), el("span", result.listings.map((listing) => {
      const quote = listing.sessions.find((row) => row.date === date);
      return `${listing.symbol} $${(quote.close_microunits / 1e6).toFixed(2)}`;
    }).join(" · ")));
    timeline.append(item);
  }
  section.append(timeline);
  const quotes = el("p");
  appendLink(quotes, "SpaceX price history", spcx.source);
  quotes.append(" · ");
  appendLink(quotes, "Nasdaq trading calendar", result.calendar);
  if (settled.at(-1).date === "2026-12-30") {
    quotes.append(" · ");
    appendLink(quotes, "Yahoo Finance reports a $151.00 December 30 close", result.alternate);
  }
  section.append(quotes);
  const followup = result.followup_closes;
  if (followup && followup.observed <= through) {
    const vendorRows = el("ul", null, "ce-market-fits");
    vendorRows.setAttribute("aria-label", "Later SpaceX closing-price captures");
    const usd = (price) => `$${(price / 1e6).toFixed(2)}`;
    for (const row of followup.records) {
      vendorRows.append(el("li", `${formatDay(row.date)} · ChartExchange ${usd(row.chart_exchange_microunits)} · Stock Analysis ${usd(row.stock_analysis_microunits)}`));
    }
    section.append(vendorRows);
    sourceLinks(section, [
      ["ChartExchange history", followup.captures.chart_exchange.url],
      ["Stock Analysis history", followup.captures.stock_analysis.url],
    ]);
  }
}

function renderIceDisclosureContext(details, filer, through, ledger) {
  const trump = [
    ["2025 annual disclosure", "oge-trump-ice-annual-exposure"],
    ["Trump’s reported September purchase", "oge-trump-ice-september-purchase", "trump-ice-september-reported-purchase", "donald-trump"],
  ];
  const mullin = [
    ["Mullin’s Senate purchase report", "mullin-senate-ice-chevron"],
    ["Divestiture agreement", "mullin-ethics-ice-chevron"],
    ["Ethics compliance certification", "mullin-certified-ethics-compliance"],
    ["Mullin’s reported June sale", "mullin-oge-ice-sale", "mullin-ice-historical-sale", "markwayne-mullin"],
  ];
  const candidates = filer === "trump" ? trump : filer === "mullin" ? mullin : !filer ? [...trump, ...mullin] : [];
  const sources = candidates.flatMap(([title, id, edge, entity]) => {
    const record = ledger.evidenceById.get(id);
    const source = record?.citation;
    return source && source.published <= through && record.date <= through ? [{ title, edge, entity, record, source }] : [];
  }).sort((a, b) => a.source.published.localeCompare(b.source.published));
  if (!sources.length) return;
  const supplement = el("details", null, "ce-method");
  supplement.append(el("summary", "Follow the ownership and divestiture records"));
  const timeline = el("ol", null, "ce-venue-clock");
  for (const { title, edge, entity, record, source } of sources) {
    const item = el("li");
    const date = el("time", filingDate(source.published));
    date.dateTime = source.published;
    const heading = el("div");
    appendLink(heading, title, source.url);
    if (edge) {
      const map = el("a", "View in 3D");
      map.href = "?" + new URLSearchParams({ case: record.case_id, entity, item: edge, through });
      heading.append(" · ", map);
    }
    item.append(date, heading, el("small", record.observation));
    timeline.append(item);
  }
  supplement.append(el("p", "The dates show when each source was public. ICE’s own Polymarket investment and the reported purchases of ICE stock are separate transactions."), timeline);
  details.append(supplement);
}

function renderExecutiveTrades(audit, market, through, caseId, ledger, container, openingIce = false) {
  const section = el("section", null, "ce-market-benchmark");
  const heading = el("h3", "Executive trade disclosures");
  heading.id = openingIce ? "ce-ice-disclosures" : "ce-executive-trades";
  section.setAttribute("aria-labelledby", heading.id);
  const reports = audit.reports.filter(({ published }) => published <= through);
  const byId = new Map(reports.map((report) => [report.id, report]));
  const scope = el("p", `${reports.length} public OGE transaction reports from searches for ${audit.filers.length} officials through ${filingDate(through)}. `);
  appendLink(scope, "Office of Government Ethics collection", audit.index);
  section.append(heading, scope);

  const controls = el("div", null, "ce-form4-controls");
  const issuerLabel = el("label", "Issuer");
  const issuer = el("select");
  issuer.append(...audit.assets.map(({ id, name }) => new Option(name, id)));
  issuer.value = openingIce ? "ice" : caseId === "cuba" ? "spacex" : "cvx";
  issuerLabel.append(issuer);
  const filerLabel = el("label", "Filer");
  const filer = el("select");
  const names = new Map(reports.map((report) => [report.filer, report.name]));
  filer.append(new Option("All filers", ""), ...[...names].sort((a, b) => a[1].localeCompare(b[1]))
    .map(([id, name]) => new Option(name, id)));
  filerLabel.append(filer);
  controls.append(issuerLabel, filerLabel);

  const details = el("div");
  section.append(controls, details);
  container.append(section);
  const instrument = { equity: "Shares", bond: "Bond", unspecified: "Security" };
  const assetNames = new Map(audit.assets.map(({ id, name }) => [id, name]));
  function draw() {
    const matching = reports.filter((report) => (!filer.value || filer.value === report.filer)
      && report.hits.some(({ asset }) => asset === issuer.value));
    const matches = new Set(matching.map(({ id }) => id));
    const trades = audit.trades.filter((trade) => matches.has(trade.report) && trade.asset === issuer.value);
    const events = audit.events.filter((event) => event.case_id === caseId && event.published <= through);
    const status = el("p", `${matching.length} matching ${matching.length === 1 ? "report" : "reports"}. ${trades.length} reviewed transaction ${trades.length === 1 ? "row" : "rows"}.`, "ce-note");
    status.setAttribute("role", "status");
    details.replaceChildren(status);
    if (trades.length) {
      const note = el("p", "The filing reports a transaction band. Order time, current position and gain are separate questions.");
      details.append(note);
    }
    if (issuer.value === "ice") renderIceDisclosureContext(details, filer.value, through, ledger);
    const rows = trades.map((trade) => {
      const report = byId.get(trade.report);
      return { date: trade.traded, title: `${report.name} · ${instrument[trade.security]} ${trade.action}`,
        source: `${report.source}#page=${trade.page}`,
        detail: `${disclosureMoney.format(trade.minimum)}–${disclosureMoney.format(trade.maximum)}. OGE posted ${filingDate(report.published)}. Row ${trade.row}.` };
    });
    const relevant = caseId === "cuba" ? issuer.value === "spacex" : issuer.value === "cvx";
    if (relevant) rows.push(...events);
    rows.sort((a, b) => a.date.localeCompare(b.date));
    if (rows.length) {
      const timeline = el("ol", null, "ce-venue-clock");
      for (const row of rows) {
        const item = el("li");
        const date = el("time", filingDate(row.date));
        date.dateTime = row.date;
        const linked = el("div");
        appendLink(linked, row.title, row.source);
        item.append(date, linked);
        if (row.detail) item.append(el("small", row.detail));
        timeline.append(item);
      }
      details.append(timeline);
    }
    if (matching.length) {
      const pages = el("details", null, "ce-method");
      pages.append(el("summary", `Open matching pages for ${assetNames.get(issuer.value)}`));
      const list = el("ul", null, "ce-securities-list");
      for (const report of matching) {
        const entry = el("li", `${report.name} · ${filingDate(report.published)}. `);
        for (const page of report.hits.find(({ asset }) => asset === issuer.value).pages) {
          appendLink(entry, `PDF page ${page}`, `${report.source}#page=${page}`);
          entry.append(" ");
        }
        list.append(entry);
      }
      pages.append(list);
      details.append(pages);
    }
    if (relevant && trades.length) {
      const graph = el("p");
      const link = el("a", "Open Donald Trump’s connections in 3D");
      const query = new URLSearchParams({ case: caseId, entity: "donald-trump", through });
      if (caseId === "cuba" && through >= "2026-10-08") query.set("item", "oge-trump-spacex-note");
      if (caseId === "venezuela" && through >= "2026-11-19") query.set("item", "oge-trump-chevron-stock");
      link.href = "?" + query;
      graph.append(link);
      details.append(graph);
    }
    if (caseId === "cuba" && relevant && market && through >= market.listings[0].reopening.date) {
      const [spacex, qqq] = market.listings;
      const comparison = el("p", `SpaceX closed ${signedChange(spacex.close_change_pct)} on the NASA award date while QQQ moved ${signedChange(qqq.close_change_pct)}. Volume reached ${number.format(spacex.reopening.volume_shares)} shares. None of the preceding ${spacex.prior_quoted_sessions} sessions in this comparison reached that volume.`);
      const sources = el("p");
      appendLink(sources, "SpaceX price history", spacex.source);
      sources.append(" · ");
      appendLink(sources, "Nasdaq-100 rebalance schedule", "https://indexes.nasdaqomx.com/docs/methodology_NDX.pdf");
      details.append(el("h4", "SpaceX volume on the NASA award date"), comparison,
        el("p", "Options expired on September 18. The Nasdaq-100 rebalance took effect on the next trading day."), sources);
      if (through >= market.through) {
        details.append(el("p", `On the next session, SpaceX closed at $${(spacex.following.close_microunits / 1e6).toFixed(2)}, ${signedChange(spacex.next_change_pct)} from the September 17 close.`));
      }
    }
  }
  issuer.addEventListener("change", draw);
  filer.addEventListener("change", draw);
  draw();
}

function renderPacificCoast(result, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit");
  const heading = el("h3", "Pacific Coast Energy’s Delta and Cabimas contracts");
  heading.id = "ce-pacific-coast";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const events = result.events.filter((event) => event.published <= through && event.date <= through);
  if (!events.length) {
    section.append(el("p", "The cited records fall after this date."));
    return;
  }
  const known = new Set(events.map(({ id }) => id));
  const sequence = result.sequence;
  if (sequence && ["pcec-delta-signature", "pcec-delta-revocation", "pcec-delta-notice"].every((id) => known.has(id))) {
    section.append(el("p", `El País’s timeline puts the Delta signature ${sequence.days_to_revocation} days before the reported revocation of Petrodelta’s rights. PDVSA’s notice came ${sequence.days_to_notice} days after signing and gave July 1 as the effective date.`));
  }
  if (result.ownership_bps != null && known.has("pcec-delta-2016-sale")) {
    section.append(el("p", `In the 2016 sale, Delta Petroleum bought 51% of a holding company with an indirect 40% stake in Petrodelta. That conveyed a ${result.ownership_bps / 100}% look-through interest in that transaction.`));
  }

  const chooser = el("label", "Read a part of the record");
  const select = el("select");
  const categories = [
    ["transfer", "Transfer and dispute", /(?:delta-signature|delta-revocation|delta-notice|operating-disclosure|prior-operators-dispute|nabep-disclosure|caracas-flight)$/],
    ["earlier", "Original grants and ownership", /(?:petrodelta-|petrocabimas-|delta-2016-sale)/],
    ["authority", "Venezuelan law and U.S. licenses", /(?:law-article|framework)/],
    ["capital", "Finance and operations", /(?:finance-disclosure|operating-disclosure|invested-floor)/],
  ].map(([id, label, pattern]) => ({ id, label, rows: events.filter((row) => pattern.test(row.id)) }))
    .filter(({ rows }) => rows.length);
  select.append(...categories.map(({ id, label }) => new Option(label, id)));
  chooser.append(select);
  const timeline = el("ol", null, "ce-venue-clock");
  const band = el("div", null, "ce-form4-controls");
  band.append(chooser);
  section.append(band, timeline);
  function drawTimeline() {
    const chosen = categories.find(({ id }) => id === select.value);
    timeline.replaceChildren();
    for (const event of chosen?.rows ?? []) {
      const item = el("li");
      const date = el("time", filingDate(event.date));
      date.dateTime = event.date;
      const body = el("div");
      body.append(el("strong", event.title), el("p", event.detail), el("p", event.qualification, "ce-note"));
      const source = el("p", null, "ce-note");
      appendLink(source, event.source_title, event.source);
      if (event.published !== event.date) source.append(` · published ${filingDate(event.published)}`);
      body.append(source);
      item.append(date, body);
      timeline.append(item);
    }
  }
  select.addEventListener("change", drawTimeline);
  drawTimeline();
  const amounts = result.amounts.filter(({ published }) => published <= through);
  if (amounts.length) {
    const finance = el("dl", null, "ce-audit-figures");
    for (const row of amounts) {
      const item = el("div");
      const source = el("small");
      appendLink(source, filingDate(row.published), row.source);
      const amount = row.dollars >= 1e9 ? `$${row.dollars / 1e9} billion` : `$${row.dollars / 1e6} million`;
      const value = row.role === "reported_floor" ? `More than ${amount}` : amount;
      item.append(el("dt", row.label), el("dd", value), source);
      finance.append(item);
    }
    section.append(el("h4", "Financing, commitments and spending"), finance,
      el("p", "The amounts describe different stages and can overlap. The sources do not identify the ultimate recipients."));
    if (result.output && result.output.published <= through) {
      section.append(el("p", `Pacific Coast reported a baseline of ${result.output.baseline_bpd.toLocaleString("en-US")} barrels per day and targeted ${result.output.goal_bpd.toLocaleString("en-US")} within six months, an increase of ${(result.goal_growth_bps / 100).toFixed(2)}%. The company supplied the baseline and the target.`));
    }
  }

  const recent = result.quotes.filter(({ date }) => date <= through && (date !== "2026-03-10" || through >= "2026-12-29"));
  if (known.has("pcec-roytl-scope") && recent.length) {
    const heading = el("h4", "Trades in the California royalty trust");
    section.append(heading, el("p", "ROYTL units represent interests in a royalty trust for specified California properties. The trust filing does not give unit holders a stake in the Venezuelan contracts."));
    const label = el("label", "ROYTL trading window");
    const window = el("select");
    const windows = [
      ["march", "March 10 flight, disclosed December 29", "2026-03-10", "2026-03-10", "2026-12-29"],
      ["september", "September report", "2026-09-08", "2026-09-09", "2026-09-08"],
      ["october", "October contract announcement", "2026-10-06", "2026-10-08", "2026-10-06"],
      ["december", "December investigation", "2026-12-24", "2026-12-30", "2026-12-24"],
    ].filter(([, , , , available]) => available <= through);
    window.append(...windows.map(([id, label]) => new Option(label, id)));
    window.value = windows.at(-1)[0];
    label.append(window);
    const market = el("div");
    const controls = el("div", null, "ce-form4-controls");
    controls.append(label);
    section.append(controls, market);
    function drawMarket() {
      const [, , from, to] = windows.find(([id]) => id === window.value);
      const list = el("ol", null, "ce-venue-clock");
      for (const row of recent.filter(({ date }) => date >= from && date <= to)) {
        const item = el("li");
        const date = el("time", filingDate(row.date));
        date.dateTime = row.date;
        const move = row.close_change_bps == null ? "" : ` (${signedChange(row.close_change_bps / 100)} from the previous quoted close)`;
        const detail = row.quote
          ? `$${(row.quote.close_units / 10000).toFixed(4)} at the close${move}, ${row.quote.volume.toLocaleString("en-US")} units. ${row.prior_volume_higher} of ${row.prior_sessions} prior quoted sessions had higher volume${row.prior_volume_equal ? ` and ${row.prior_volume_equal} matched it` : ""}.`
          : "ChartExchange has no row for this date.";
        item.append(date, el("div", detail));
        list.append(item);
      }
      market.replaceChildren(list);
      const alternate = result.alternate_quote;
      if (window.value === "october" && alternate?.through <= through) {
        const row = el("p", `On October 7, the other vendor shows ${alternate.volume} unit and an adjusted close displayed as $${alternate.displayed_close}. `);
        appendLink(row, "FinanceCharts", alternate.source);
        market.append(row);
      }
      if (window.value === "march") {
        market.append(el("p", "The charter became public in December. The March quote is shown as a historical observation."));
      }
      const source = el("p", "The close and volume comparison uses one vendor. FINRA’s corresponding files could not be retrieved. ");
      appendLink(source, "ChartExchange history", result.quote_source);
      market.append(source);
    }
    window.addEventListener("change", drawMarket);
    drawMarket();
  }

  const map = el("p");
  const query = new URLSearchParams({case: "venezuela", entity: "pacific-coast-energy", item: "pcec-operates-delta"});
  if (through !== result.as_of) query.set("through", through);
  if (known.has("pcec-operating-disclosure")) {
    const link = el("a", "Follow Pacific Coast’s Delta connection in 3D");
    link.href = `?${query}`;
    map.append(link);
    section.append(map);
  }
}

function renderBareBlock(result, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit");
  const heading = el("h3", "GeoPark’s Bare Block deal and the Gilinski stake");
  heading.id = "ce-bare-block";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const marketEvents = result.markets.filter(({ event }) => event.date <= through);
  const integer = new Intl.NumberFormat("en-US");
  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const cashRows = result.cash.rows.filter(({ published }) => published <= through);
  if (cashRows.length) {
    const purchases = el("details");
    const total = cashRows.reduce((out, row) => ({
      shares: out.shares + row.shares, cents: out.cents + row.cost_cents,
    }), { shares: 0, cents: 0 });
    const rows = el("ol", null, "ce-venue-clock");
    for (const item of cashRows) {
      const row = el("li");
      const time = el("time", filingDate(item.date));
      time.dateTime = item.date;
      const information = el("div");
      const volume = item.quoted_daily_volume
        ? ` This was equivalent to ${(100 * item.shares / item.quoted_daily_volume).toFixed(2)}% of the vendor’s daily volume.`
        : "";
      information.append(el("p", `${item.entity} paid ${dollars.format(item.cost_cents / 100)} for ${integer.format(item.shares)} shares in a ${item.kind}.${volume}`));
      appendLink(information, `Filed ${filingDate(item.published)}`, item.source);
      row.append(time, information);
      rows.append(row);
    }
    purchases.append(el("summary", "Cash purchases before the Bare deal"),
      el("p", `The filings record ${dollars.format(total.cents / 100)} in cash for ${integer.format(total.shares)} shares through the selected date. The November issuance was separate.`),
      rows);
    section.append(purchases);
  }
  if (!marketEvents.length) return;
  if (result.after_filed <= through && result.cap_table) {
    const cap = result.cap_table;
    section.append(el("p", `The November filing records ${integer.format(cap.issued_to_peh)} new shares for Panamerican Energy Holdings. The reported stake held by Jaime Gilinski through three companies rose from ${cap.pre_pct.toFixed(2)}% to ${cap.post_pct.toFixed(2)}%.`));
    const values = el("dl", null, "ce-audit-figures");
    for (const [label, value] of [
      ["Noncash consideration at the deal reference price", dollars.format(cap.noncash_reference_cents / 100)],
      ["Proposed tender limit", `${integer.format(cap.tender_share_cap)} shares at $12.22`],
    ]) {
      const row = el("div");
      row.append(el("dt", label), el("dd", value));
      values.append(row);
    }
    section.append(values, el("p", "The tender is a separate proposed purchase from other shareholders. The closing release said it had yet to commence."));
    const source = el("p");
    appendLink(source, "Read the closing ownership filing", "https://www.sec.gov/Archives/edgar/data/1464591/000119312526445549/xslSCHEDULE_13D_X02/primary_doc.xml");
    section.append(source);

    const scenarios = el("section", null, "ce-bare-scenario");
    scenarios.append(el("h4", "How a lower tax rate would change the share payment"));
    const label = el("label", "Applicable corporate income tax rate");
    const rate = el("select");
    for (const row of result.tax_scenarios) {
      rate.append(new Option(`${row.rate_bps / 100}%`, String(row.rate_bps)));
    }
    label.append(rate);
    const form = el("div", null, "ce-form4-controls");
    form.append(label);
    const output = el("output");
    output.setAttribute("aria-live", "polite");
    const note = el("p", "The amendment tested the tax rate at closing and again on December 1. The November filing reported zero additional shares at closing. The December rate and any later issuance remain unverified. ");
    appendLink(note, "Share purchase agreement, amendment §1.3", "https://www.sec.gov/Archives/edgar/data/1464591/000095010326016577/dp255970_6k.htm");
    function drawTax() {
      const row = result.tax_scenarios.find(({ rate_bps }) => String(rate_bps) === rate.value);
      output.textContent = `${integer.format(row.shares)} additional shares, worth ${dollars.format(row.value_cents_at_reference / 100)} at the deal’s $12.22 reference price. Gilinski’s modeled ownership is ${row.hypothetical_group_pct.toFixed(2)}%.`;
    }
    rate.addEventListener("change", drawTax);
    drawTax();
    scenarios.append(form, output, note);
    section.append(scenarios);
  }

  section.append(el("h4", "Trading around the public disclosures"));
  const labels = { press: "August public reporting", announcement: "September announcement", amendment: "October amendment", closing: "November closing disclosure", operations: "December operational handover" };
  const label = el("label", "GeoPark trading window");
  const select = el("select");
  select.append(...marketEvents.map(({ event }) => new Option(labels[event.id], event.id)));
  if (marketEvents.some(({ event }) => event.id === "announcement")) select.value = "announcement";
  label.append(select);
  const controls = el("div", null, "ce-form4-controls");
  controls.append(label);
  const trade = el("div");
  section.append(controls, trade);
  function drawMarket() {
    const chosen = marketEvents.find(({ event }) => event.id === select.value);
    const publication = el("p", `Public disclosure ${chosen.event.time}. `);
    appendLink(publication, "Source", chosen.event.source);
    const sequence = el("ol", null, "ce-venue-clock");
    for (const row of [chosen.before, chosen.first, chosen.following]) {
      if (!row || row.date > through) continue;
      const day = el("time", filingDate(row.date));
      day.dateTime = row.date;
      const item = el("li");
      const detail = el("div");
      detail.append(el("strong", `GeoPark ${signedChange(row.issuer_pct)} · XOP ${signedChange(row.benchmark_pct)}`),
        el("p", `Opened ${signedChange(row.opening_gap_pct)} from the previous close. Volume ${integer.format(row.shares)}. In ${row.prior_matched} earlier matched sessions, ${row.prior_volume_at_least} had at least that volume and ${row.prior_absolute_spread_at_least} had an absolute return spread at least as large.`));
      item.append(day, detail);
      sequence.append(item);
    }
    const note = el("p", chosen.event.context + " Returns include vendor-recorded cash distributions. ");
    appendLink(note, "GeoPark prices", result.issuer_quotes);
    note.append(" · ");
    appendLink(note, "XOP prices", result.benchmark_quotes);
    trade.replaceChildren(publication, sequence, note);
  }
  select.addEventListener("change", drawMarket);
  drawMarket();
  const link = el("a", "Follow the GeoPark share issuance in 3D");
  link.href = `?case=venezuela&entity=geopark&item=bare-peh-equity&through=${through}`;
  if (result.after_filed <= through) section.append(link);

  if (result.inventory && result.inventory.published <= through) {
    const inventory = result.inventory;
    const audit = el("details");
    const projects = el("ul", null, "ce-venue-clock");
    for (const entry of inventory.projects) {
      const row = el("li");
      const asset = el("strong", entry.field);
      const claim = el("div");
      claim.append(el("p", `${entry.prior} → ${entry.operator}`), el("p", `Workbook date ${filingDate(entry.date)}. The license entry reads ${entry.license}.`, "ce-note"));
      row.append(asset, claim);
      projects.append(row);
    }
    const originals = el("p", `The December inventory contains ${inventory.count} rows, ${inventory.undated} with an empty agreement date. A row may cover several fields and an operator may appear more than once. The Pacific Coast rows show August 17 and name GL 52C, which took effect ${result.inventory_earlier_than_license} days later. The workbook may be recording later coverage.`);
    const reference = el("p");
    appendLink(reference, "Transparencia Venezuela’s published inventory", inventory.source);
    audit.append(el("summary", "Compare Bare and Pacific Coast in the oil-field inventory"), originals, projects, reference);
    section.append(audit);
  }
}

function renderHerzHoldings(audit, through, ledger, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit");
  const heading = el("h3", "Herzfeld’s Cuba holdings and advisory trades");
  heading.id = "ce-herz-holdings";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const fraction = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
  const price = (microunits) => "$" + (microunits / 1_000_000).toFixed(2);
  const changes = (value) => (value > 0 ? "+" : "") + value.toFixed(2) + "%";
  const known = (id) => ledger.evidenceById.get(id)?.citation?.published <= through;
  const accounts = audit.accounts?.positions[0]?.published <= through ? audit.accounts : null;
  const holdings = audit.holdings?.june_published <= through ? audit.holdings : null;
  const portfolio = audit.september?.published <= through ? audit.september : null;
  const sessions = audit.days.filter(({ session }) => session.date <= through);

  const controls = el("div", null, "ce-audit-tabs");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Herzfeld audit views");
  const panel = el("div", null, "ce-audit-panel");
  panel.id = "ce-herz-panel";

  const views = [["Trading", showTrading], ["Advisory filings", showAccounts], ["Cuba holdings", showHoldings]];
  const buttons = views.map(([label, draw]) => {
    const button = el("button", label);
    button.type = "button";
    button.setAttribute("aria-controls", panel.id);
    button.addEventListener("click", () => select(button, draw));
    controls.append(button);
    return button;
  });
  section.append(controls, panel);
  const first = !sessions.length && holdings ? 2 : 0;
  select(buttons[first], views[first][1]);

  function select(button, draw) {
    for (const control of buttons) control.setAttribute("aria-pressed", String(control === button));
    panel.replaceChildren();
    draw();
  }

  function facts(parent, rows) {
    const list = el("dl", null, "ce-audit-figures");
    for (const [term, value] of rows) {
      const group = el("div");
      group.append(el("dt", term), el("dd", value));
      list.append(group);
    }
    parent.append(list);
  }

  function mapLink(label, criteria) {
    const link = el("a", label);
    const query = new URLSearchParams({ case: "cuba", ...criteria });
    if (through !== audit.as_of) query.set("through", through);
    link.href = "?" + query.toString();
    const location = el("p");
    location.append(link);
    panel.append(location);
  }

  function showTrading() {
    if (!sessions.length) {
      panel.append(el("p", "The selected date precedes the December trading window."));
      return;
    }
    const eventNames = new Map([
      ["2026-12-21", "Reported purchase"],
      ["2026-12-22", "Filings after the close"],
      ["2026-12-23", "After filings"],
      ["2026-12-24", "Holiday half-day"],
      ["2026-12-28", "Strike session"],
    ]);
    const controls = el("label", "Market session ", "ce-herz-select");
    const days = el("select");
    for (const { session } of sessions) {
      const event = eventNames.get(session.date);
      const name = session.date === "2026-12-21" && !accounts ? null : event;
      const option = el("option", [filingDate(session.date), name].filter(Boolean).join(" · "));
      option.value = session.date;
      days.append(option);
    }
    days.value = sessions.some(({ session }) => session.date === "2026-12-28")
      ? "2026-12-28" : sessions.at(-1).session.date;
    controls.append(days);
    const detail = el("div", null, "ce-herz-market");
    detail.setAttribute("aria-live", "polite");
    days.addEventListener("change", renderSession);
    panel.append(controls, detail);

    function renderSession() {
      detail.replaceChildren();
      const row = sessions.find(({ session }) => session.date === days.value);
      const { session } = row;
      facts(detail, [
        ["HERZ close", price(session.close_microunits) + " (" + changes(row.return_pct) + ")"],
        ["Eagle Point Credit", changes(row.peer_return_pct)],
        ["HERZ volume", number.format(session.volume) + " shares"],
      ]);
      if (session.shortened) {
        detail.append(el("p", "Nasdaq ended its regular session early."));
      } else {
        const rank = el("label", row.prior_volume_at_least + " of " + row.prior_full_sessions + " earlier full sessions had at least this volume.", "ce-herz-volume");
        const meter = el("meter");
        meter.max = row.prior_full_sessions;
        meter.value = row.prior_volume_at_least;
        rank.append(meter);
        detail.append(rank);
      }
      if (accounts && row.filed_buy_shares !== null) {
        detail.append(el("p", "Accounts reported buying " + number.format(row.filed_buy_shares)
          + " shares on this day, equivalent to " + row.filed_buy_volume_pct.toFixed(1)
          + "% of reported daily volume. The filing gives no execution timestamps."));
      }
    }

    renderSession();
    panel.append(el("p", "The comparison uses daily price changes and up to 40 earlier full sessions. Eagle Point is a closed-end CLO peer. The spread leaves other news and portfolio differences unresolved.", "ce-note"));
    sourceLinks(panel, [["HERZ quotes", audit.herz_quotes], ["ECC quotes", audit.peer_quotes], ["Nasdaq holiday hours", audit.calendar]]);
    if (known("herz-dec30-yahoo") && known("herz-dec30-marketbeat") && known("herz-dec30-chart")) {
      panel.append(el("p", "The matched series ends December 29. Vendor displays for December 30 disagree on the HERZ close."));
      sourceLinks(panel, [
        ["Yahoo Finance at $13.72", ledger.sourceById.get("herz-dec30-yahoo").url],
        ["MarketBeat at $13.55", ledger.sourceById.get("herz-dec30-marketbeat").url],
        ["ChartExchange at $13.58", ledger.sourceById.get("herz-dec30-chart").url],
      ]);
    }
    if (accounts) mapLink("Follow the advisory account purchase in 3D", {
      entity: "herzfeld-advisory-accounts", item: "herz-account-buy",
    });
  }

  function showAccounts() {
    if (!accounts) {
      panel.append(el("p", "Both Schedule 13D amendments became public after the December 22 close. Their transactions are outside this date filter."));
      return;
    }
    facts(panel, [
      ["Shares bought", number.format(accounts.buy_shares)],
      ["Shares sold", number.format(accounts.sale_shares)],
      ["Shared account shares", number.format(accounts.positions[0].shared_shares)],
    ]);
    panel.append(el("p", "Both filings report the same 28 open-market entries for November 13 through December 21. Account owners retain rights to dividends and sale proceeds. The records leave individual trading instructions and any later disposition of the December 21 shares open."));
    panel.append(el("p", "The December 21 buy followed public reporting on possible U.S. military action in Cuba."));
    sourceLinks(panel, [
      ["December 11 reporting", ledger.sourceById.get("cuba-dec11-atlantic-planning").url],
      ["December 17 reporting", ledger.sourceById.get("cuba-dec17-cnn-planning").url],
    ]);
    const positions = el("ol", null, "ce-venue-clock");
    for (const position of accounts.positions) {
      const row = el("li");
      const read = el("div");
      read.append(el("p", number.format(position.sole_shares) + " shares with sole voting and dispositive power."));
      sourceLinks(read, [["Read Item 5", position.filing], ["SEC acceptance at 4:30:01 p.m. Eastern", position.receipt]]);
      row.append(el("strong", position.person), read);
      positions.append(row);
    }
    panel.append(positions);
    const details = el("details");
    details.append(el("summary", "See all 28 purchases and sales"),
      el("p", "Purchases totaled about " + dollars.format(accounts.buy_microunits / 1_000_000)
        + " and sales totaled about " + dollars.format(accounts.sale_microunits / 1_000_000)
        + " before fees. Dividend reinvestment added " + fraction.format(accounts.reinvested_client_1e4 / 10_000)
        + " client shares. Thomas J. Herzfeld separately reported " + fraction.format(accounts.reinvested_thomas_1e4 / 10_000)
        + " reinvested shares."));
    const transactions = el("ol", null, "ce-venue-clock");
    for (const trade of accounts.trades.toReversed()) {
      const row = el("li");
      const time = el("time", filingDate(trade.date));
      time.dateTime = trade.date;
      const text = (trade.side === "buy" ? "Bought " : "Sold ") + number.format(trade.shares)
        + " at $" + (trade.price_microunits / 1_000_000).toFixed(4);
      row.append(time, el("span", text));
      transactions.append(row);
    }
    details.append(transactions);
    panel.append(details);
    mapLink("Trace the shared account relationship in 3D", {
      entity: "thomas-j-herzfeld", item: "herz-thomas-shared",
    });
  }

  function showHoldings() {
    if (!holdings) {
      panel.append(el("p", "The June annual report falls outside this date filter."));
      return;
    }
    facts(panel, [
      ["Defaulted Cuba bond principal", dollars.format(holdings.bond_principal_dollars)],
      ["Restricted Cuban Electric shares", number.format(holdings.electric_shares)],
      ["Recorded June fair value", dollars.format(holdings.bond_fair_value_dollars + holdings.electric_fair_value_dollars)],
    ]);
    const june = el("p", "Historic purchase cost totaled "
      + dollars.format(holdings.bond_historical_cost_dollars + holdings.electric_historical_cost_dollars)
      + ". The Cuban Electric shares and the certified claim have distinct payment questions.");
    panel.append(june);
    sourceLinks(panel, [["June annual report, Note 3", holdings.june_filing]]);
    if (portfolio) {
      panel.append(el("p", "Both positions still carried zero fair value in the September schedule, which reported net assets of "
        + dollars.format(portfolio.net_assets_dollars) + "."));
      sourceLinks(panel, [["September investment schedule", portfolio.filing]]);
    }
    if (portfolio && accounts && audit.recovery.length) {
      const label = el("label", "Hypothetical share of bond principal recovered ", "ce-herz-select");
      const share = el("select");
      for (const scenario of audit.recovery) {
        const option = el("option", scenario.percent_of_face + "%");
        option.value = String(scenario.percent_of_face);
        share.append(option);
      }
      share.value = "100";
      label.append(share);
      const outcome = el("div");
      outcome.setAttribute("aria-live", "polite");
      function calcRecovery() {
        const scenario = audit.recovery.find((row) => String(row.percent_of_face) === share.value);
        outcome.replaceChildren();
        facts(outcome, [
          ["Bond principal recovered", dollars.format(scenario.bond_dollars)],
          ["Share of September net assets", scenario.percent_of_september_net_assets.toFixed(2) + "%"],
          ["Per December 22 fund share", scenario.cents_per_december_share.toFixed(2) + "¢"],
        ]);
      }
      share.addEventListener("change", calcRecovery);
      panel.append(label, outcome, el("p", "This face-value scenario excludes interest, fees, taxes and any proceeds from the Cuban Electric shares.", "ce-note"));
      calcRecovery();
    }
    if (known("herz-nav-estimate")) sourceLinks(panel, [["Issuer’s November NAV estimate", ledger.sourceById.get("herz-nav").url]]);
    mapLink("Follow the fund’s links to Cuban Electric in 3D", {
      entity: "herzfeld-credit-income-fund", item: "herz-holds-electric",
    });
  }
}

function renderWashburneEnergy([et, sun, comparison, screen], through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit");
  const heading = el("h3", "Washburne’s disclosed energy holdings");
  heading.id = "ce-washburne-energy";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < "2026-02-19") {
    section.append(el("p", "Sunoco published this holdings disclosure on February 19, 2026."));
    return;
  }
  section.append(el("p", "Sunoco’s annual filing lists the common units attributed to Washburne as of February 13. The marks hold those counts fixed. December positions, actual cash proceeds and financing for the Gillon bid require separate records."));
  const controls = el("div", null, "ce-form4-controls");
  const issuerField = el("label", "Issuer");
  const issuer = el("select");
  issuer.append(new Option("Energy Transfer LP", "ET"), new Option("Sunoco LP", "SUN"));
  issuerField.append(issuer);
  controls.append(issuerField);
  const output = el("div");
  const contents = { ET: et, SUN: sun };
  const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  function drawIssuer() {
    const mark = contents[issuer.value];
    const rank = comparison.listings.find(({ symbol }) => symbol === issuer.value);
    const holdings = el("dl", null, "ce-audit-figures");
    for (const { position } of mark.positions) {
      const item = el("div");
      item.append(el("dt", position.holder), el("dd", `${number.format(position.shares)} common units`));
      holdings.append(item);
    }
    output.replaceChildren(holdings);
    const visible = mark.marks.filter(({ quote }) => quote.record.date <= through);
    if (visible.length) {
      const dateField = el("label", "Trading close");
      const date = el("select");
      for (const { quote } of visible) date.append(new Option(filingDate(quote.record.date), quote.record.date));
      date.value = visible.at(-1).quote.record.date;
      dateField.append(date);
      const marketControls = el("div", null, "ce-form4-controls");
      marketControls.append(dateField);
      const chart = el("div", null, "ce-matched-night-chart ce-washburne-chart");
      chart.setAttribute("role", "group");
      chart.setAttribute("aria-label", "Price moves from the December 24 close");
      const figures = el("dl", null, "ce-audit-figures");
      figures.setAttribute("aria-live", "polite");
      const baseline = visible[0].quote.close_microunits;
      const maximum = Math.max(1, ...visible.map(({ quote }) => Math.abs(quote.close_microunits - baseline)));
      const dayButtons = visible.map(({ quote }) => {
        const button = el("button");
        button.type = "button";
        button.value = quote.record.date;
        const close = price.format(quote.close_microunits / 1_000_000);
        button.setAttribute("aria-label", `${filingDate(button.value)} · ${close} close`);
        const change = quote.close_microunits - baseline;
        const track = el("span", null, "ce-washburne-track");
        track.setAttribute("aria-hidden", "true");
        track.dataset.lower = String(change < 0);
        const bar = el("span", null, "ce-matched-night-mark");
        bar.style.blockSize = `${Math.abs(change) / maximum * 50}%`;
        track.append(bar);
        button.append(track, el("strong", close), el("small", formatDay(button.value)));
        button.addEventListener("click", () => {
          date.value = button.value;
          drawMark();
        });
        return button;
      });
      chart.append(...dayButtons);
      function drawMark() {
        const current = visible.find(({ quote }) => quote.record.date === date.value);
        for (const button of dayButtons) button.setAttribute("aria-pressed", String(button.value === date.value));
        const delta = current.change_from_first_mark_microunits / 1_000_000;
        const rows = [
          ["Close per unit", price.format(current.quote.close_microunits / 1_000_000)],
          ["Value of the disclosed units at this close", price.format(current.aggregate_mark_microunits / 1_000_000)],
          ["Change from December 24", (delta > 0 ? "+" : "") + price.format(delta)],
        ];
        figures.replaceChildren(...rows.map(([label, value]) => {
          const item = el("div");
          item.append(el("dt", label), el("dd", value));
          return item;
        }));
      }
      date.addEventListener("change", drawMark);
      drawMark();
      output.append(marketControls, chart, figures);
    }
    if (through >= rank.reopening.date) {
      const earlier = rank.earlier_windows.filter(({ close_change_pct: change }) => Math.abs(change) >= Math.abs(rank.close_change_pct));
      output.append(el("p", `${earlier.length} of ${rank.earlier_windows.length} earlier close-to-close moves were at least as large in absolute terms as December 28. ${rank.prior_volume_at_least} of ${rank.prior_quoted_sessions} earlier sessions matched or exceeded its trading volume.`));
      output.append(el("p", "The sample starts with the October 5 primary-listing move to TXSE. It includes two shortened sessions, November 27 and December 24.", "ce-note"));
      sourceLinks(output, [["Market history", rank.source], ["TXSE listing announcement", "https://www.txse.com/press/texas-stock-exchange-celebrates-move-of-energy-transfer-partnership-s-primary-listings"]]);
    }
    const source = mark.input.snapshot.denominator_record;
    sourceLinks(output, [[source.locator, source.source],
      ["Issuer’s annual-report PDF", "https://www.sunocolp.com/content/userfiles/files/6743e495-7ddb-4275-a16b-6c72136c965b.pdf"]]);
  }
  issuer.addEventListener("change", drawIssuer);
  drawIssuer();
  section.append(controls, output);
  if (through >= screen.as_of) {
    const details = el("details", null, "ce-chart-table");
    details.append(el("summary", "Sunoco’s December insider filings"));
    const month = screen.filings.filter(({ filed }) => filed >= screen.period[0] && filed <= screen.period[1]);
    details.append(el("p", `The issuer’s index listed ${month.length} December forms through December 11. The reviewed filings name other officers or directors. Later filings and other issuer archives can change coverage.`));
    const filings = el("ul", null, "ce-venue-comparisons");
    for (const record of month) {
      const row = el("li");
      appendLink(row, `${filingDate(record.filed)} · ${record.owner} · ${record.accession}`, record.url);
      filings.append(row);
    }
    details.append(filings);
    sourceLinks(details, [["Issuer filing archive", screen.issuer_index], ["Download the reviewed filing list", resource + "washburne-sunoco-filing-screen.json"]]);
    section.append(details);
  }
  const graph = el("a", "Trace the disclosed Energy Transfer holdings in 3D");
  graph.href = `?case=cuba&entity=ray-washburne&item=washburne-et-attributed-units&through=${through}`;
  section.append(graph);
  if (through >= "2026-12-31") {
    const priorRoles = el("details", null, "ce-chart-table");
    priorRoles.append(el("summary", "Washburne and Doffermyre’s earlier roles"));
    priorRoles.append(el("p", "Doffermyre was OPIC’s general counsel during Washburne’s tenure as CEO. At Energy Transfer, Doffermyre was on staff while Washburne sat on the general partner’s board. The records identify their roles. Gillon’s funding remains undisclosed."));
    const links = el("div", null, "ce-audit-sources");
    const employment = el("a", "Follow Doffermyre’s Energy Transfer role in 3D");
    employment.href = `?case=cuba&entity=energy-transfer&item=doffermyre-energy-transfer-employment&through=${through}`;
    const agreement = el("a", "Read the ethics agreement");
    agreement.href = `?case=cuba&view=documents&document=doffermyre-oge-ethics-2025&through=${through}`;
    const chronology = el("a", "Follow the move from Interior to lobbying");
    chronology.href = `?case=cuba&view=data&through=${through}#ce-gillon-transition`;
    links.append(employment, agreement, chronology);
    priorRoles.append(links);
    section.append(priorRoles);
  }
}

function renderCobaltAccountBridge(audit, through, parent) {
  const section = el("section", null, "ce-auto-section");
  const title = el("h4", "What did Glencore’s cobalt orders obligate?");
  title.id = "ce-cobalt-account-bridge";
  section.setAttribute("aria-labelledby", title.id);
  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const money = (cents) => cents === null ? "Unreported" : dollars.format(cents / 100);
  const percent = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const plans = [["all", "Both delivery orders"], ...audit.orders.map((order) => [order.piid, order.piid])];
  const [label, selected] = autoSelect("Federal award", plans);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(label);
  const measures = el("dl", null, "ce-auto-trade-windows");
  measures.setAttribute("aria-live", "polite");
  const timeline = el("ol", null, "ce-contact-timeline");
  timeline.setAttribute("aria-label", "Federal contract actions");
  const account = el("p", null, "ce-note");
  function draw() {
    const order = audit.orders.find((item) => item.piid === selected.value);
    measures.replaceChildren();
    autoMeasure(measures, "Contract obligations", money(order?.action_obligations_cents ?? audit.child_award_cents));
    autoMeasure(measures, "Obligations in federal account rows", money(order?.account_obligations_cents ?? audit.child_account_cents));
    autoMeasure(measures, "Difference", money(order?.difference_cents ?? audit.difference_cents));
    autoMeasure(measures, "Supplies and materials", money(order?.supplies_cents ?? audit.supplies_cents));
    autoMeasure(measures, "Facility operations and maintenance", money(order?.facilities_cents ?? audit.facilities_cents));
    autoMeasure(measures, "Outlays in individual funding rows", order?.is_vehicle ? "No funding rows" : "Unreported");
    const selectedOrders = order ? [order] : audit.orders.filter((item) => !item.is_vehicle);
    const actions = selectedOrders.flatMap((item) => item.actions.map((row) => ({ ...row, order: item })))
      .sort((a, b) => a.date.localeCompare(b.date) || a.modification.localeCompare(b.modification));
    timeline.replaceChildren();
    for (const action of actions) {
      const row = el("li");
      const kind = action.modification === "0" ? "Base award" : action.modification;
      row.append(el("strong", `${filingDate(action.date)} · ${kind}`),
        el("p", `${action.order.piid} · ${money(action.cents)} · ${action.type.toLowerCase()}`));
      sourceLinks(row, [["Open the federal award", `https://www.usaspending.gov/award/${action.order.award_id}`]]);
      timeline.append(row);
    }
    if (order?.is_vehicle) {
      account.textContent = `The parent sets a ${money(audit.ceiling_cents)} ceiling. Its two recorded actions carry zero obligations, and its account funding table has no rows.`;
    } else if (order?.piid === "SP800026F0036") {
      account.textContent = "The two rows for Treasury account 097-4555 reconcile to this order’s contract total. Both rows report fiscal month 9, June 2026, and leave the outlay amount blank.";
    } else {
      account.textContent = "The gap equals the August 11 addition to the first order. The associated Treasury-account rows cover June 2026. Their outlays are blank. The aggregate outlay field is zero in the source snapshot.";
    }
  }
  selected.addEventListener("change", draw);
  section.append(title, controls, measures, account, timeline);
  draw();

  const news = el("details", null, "ce-method");
  news.append(el("summary", "Check trading around the November coverage"));
  const [venueLabel, venue] = autoSelect("Glencore listing",
    [["GLEN.L", "London · GLEN"], ["GLNCY", "U.S. ADR · GLNCY"]]);
  const market = el("div");
  market.setAttribute("aria-live", "polite");
  function drawMarket() {
    const data = audit.markets.find(({ symbol }) => symbol === venue.value);
    const list = el("ol", null, "ce-contact-timeline");
    for (const day of data.dates) {
      const row = el("li");
      const close = day.close_micro / 1e6;
      const price = data.symbol === "GLEN.L" ? `${close.toFixed(2)}p` : dollars.format(close);
      row.append(el("strong", filingDate(day.date)),
        el("p", `${price} · ${percent.format(day.return_pct)}% · ${number.format(day.shares)} shares`),
        el("p", `${day.median_multiple.toFixed(2)} times the reference median. ${day.above_reference} of ${data.reference_count} reference sessions had more volume.`, "ce-note"));
      if (day.benchmark_pct !== null) row.append(el("p", `FTSE 100 ${percent.format(day.benchmark_pct)}%`, "ce-note"));
      list.append(row);
    }
    market.replaceChildren(el("p", `The ${data.reference_count} reference sessions run from ${filingDate(data.reference_first)} through ${filingDate(data.reference_last)}. Their median volume is ${number.format(data.median)} shares.`, "ce-note"), list);
  }
  venue.addEventListener("change", drawMarket);
  news.append(el("p", "The November 11 reprint is stamped 8:39 p.m. London time and 3:39 p.m. Eastern. London had closed. The U.S. depositary receipt’s daily total covers the full session and gives no separate count after the reprint. The original Argus release time is unverified."),
    venueLabel, market);
  sourceLinks(news, [["Read the November 11 reporting", "https://www.worldports.org/us-aims-to-grow-mineral-stockpile/"]]);
  drawMarket();
  section.append(news,
    el("p", "The award identifies Glencore Ltd. and describes a single-source procurement. The records reviewed leave the mine of origin, payment to the company, and any connection to the Sherritt bid unresolved.", "ce-note"));
  sourceLinks(section, [["Download the Blood audit", resource + "glencore-cobalt-account-audit.json"],
    ["Download the reproduction", resource + "glencore-cobalt-account-replay.zip"]]);
  const graph = el("div", null, "ce-audit-sources");
  const trace = el("a", "Trace the funds and contract action in 3D");
  trace.href = "?" + new URLSearchParams({ case: "cuba", entity: "glencore-ltd", item: "glencore-cobalt-august-adjustment", through });
  graph.append(trace);
  section.append(graph);
  parent.append(section);
}

function renderGillonRecords([entities, audit, bridge], through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-gillon-records");
  const heading = el("h3", "Gillon entities and the rival bidder’s cobalt orders");
  heading.id = "ce-gillon-ownership";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (audit.retrieved_on > through) {
    section.append(el("p", `The reviewed Texas and federal snapshots were captured on ${audit.retrieved_on}.`, "ce-note"));
    return;
  }

  const caption = el("label", "Texas entity");
  const picker = el("select");
  for (const entity of entities) picker.add(new Option(entity.legal_name, entity.id));
  caption.append(picker);
  const registration = el("div");
  registration.setAttribute("aria-live", "polite");
  function showEntity() {
    const entity = entities.find(({ id }) => id === picker.value);
    const roles = entity.roles.map(({ title, name }) => `${title} ${name}`).join(", ");
    registration.replaceChildren(
      el("p", `SOS file ${entity.sos_file_number} · Effective ${entity.effective_sos_registration} · ${entity.state_status}`),
      el("p", `Registered agent ${entity.registered_agent}`),
      el("p", roles ? `Public Information Report for ${entity.public_information_report}. ${roles}.` : entity.public_information_report),
    );
    if (entity.id !== "gillon-capital") {
      registration.append(el("p", entity.same_mailing_office_as_gillon_capital
        ? "The Texas record shows the same mailing office as the bidder."
        : "The Texas record shows a different mailing office from the bidder.", "ce-note"));
    }
    sourceLinks(registration, [["Texas account status", entity.source_url]]);
  }
  picker.addEventListener("change", showEntity);
  showEntity();
  section.append(caption, registration);
  section.append(el("p", "The register identifies business entities and their reported roles. The acquisition fund, its investors and their rights to proceeds remain unresolved.", "ce-note"));
  const ownershipPath = el("a", "Follow the mailing-office link in 3D");
  ownershipPath.href = "?case=cuba&entity=gillon-capital&item=texas-gillon-holdings";
  section.append(ownershipPath);

  const { vehicle, summed_child_obligations_cents } = audit.vehicles[0];
  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const usd = (cents) => "US" + dollars.format(cents / 100);
  section.append(el("h4", "Defense Logistics Agency cobalt procurement"),
    el("p", `The parent vehicle has a ${usd(vehicle.ceiling_cents)} ceiling. The two orders carried ${usd(summed_child_obligations_cents)} in cumulative obligations as of December 31.`));
  const orders = el("div", null, "ce-rate");
  for (const order of vehicle.orders) {
    const orderLabel = el("p");
    appendLink(orderLabel, order.piid, `https://www.usaspending.gov/award/${order.award_id}`);
    orderLabel.append(document.createTextNode(` · ${usd(order.obligation_cents)}`));
    const share = el("meter");
    share.max = summed_child_obligations_cents;
    share.value = order.obligation_cents;
    share.setAttribute("aria-label", `Share of total obligations for ${order.piid}`);
    orders.append(orderLabel, share);
  }
  section.append(orders, el("p", "USAspending reported zero in the direct-order outlay field for this snapshot. The orders leave the cobalt’s origin and any connection to financing the Sherritt bid open.", "ce-note"));
  sourceLinks(section, [["Parent award", `https://www.usaspending.gov/award/${vehicle.id}`], ["Direct-order aggregate", vehicle.child_amounts_source]]);
  const path = el("a", "Trace the cobalt orders and consortium in 3D");
  path.href = "?case=cuba&entity=defense-logistics-agency&item=path&to=kyma-glencore-consortium&direction=forward";
  section.append(path);
  if (bridge) renderCobaltAccountBridge(bridge, through, section);
}

function renderMoaMarketMilestones(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-moa-markets");
  const heading = el("h3", "Moa and Sherritt prediction markets");
  heading.id = "ce-moa-market-milestones";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const windows = audit.snapshots.filter(({ day }) => day <= through);
  if (!windows.length) {
    section.append(el("p", "The markets opened on December 28 after the public strike announcement.", "ce-note"));
    return;
  }

  const controls = el("div", null, "ce-form4-controls");
  const label = el("label", "Trading cutoff");
  const select = el("select");
  select.setAttribute("aria-label", "Trading cutoff");
  for (const window of windows) {
    select.add(new Option(formatDay(window.day) + (window.complete_day ? "" : " · partial day"), window.day));
  }
  select.value = windows.findLast(({ complete_day }) => complete_day)?.day ?? windows.at(-1).day;
  label.append(select);
  controls.append(label);

  const definitions = [
    { key: "license", short: "License", name: "License by March 31", condition: "Treasury authorizes mining and processing at Moa. The fuel license alone falls outside the rule." },
    { key: "production", short: "Production", name: "Production by June 30", condition: "Moa produces mixed sulphides. Stockpiled ore qualifies. Refining existing concentrate in Canada falls outside the rule." },
  ];
  if (audit.acquisition) definitions.push({ key: "acquisition", short: "Acquisition", name: "Control agreement by June 30",
    condition: "A party officially announces a signed agreement for control. A definitive majority warrant can qualify before exercise. Any qualifying buyer can trigger settlement." });
  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  });
  const displayTime = (timestamp) => clock.format(new Date(timestamp * 1000));
  const centNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const cents = (price) => `${centNumber.format(price * 100)}¢`;
  const summary = el("p", null, "ce-note");
  summary.setAttribute("aria-live", "polite");
  const chart = el("div", null, "ce-chart ce-moa-market-chart");
  const seriesKey = el("ul", null, "ce-moa-market-key");
  for (const definition of definitions) {
    const item = el("li", definition.short);
    item.dataset.moaGate = definition.key;
    seriesKey.append(item);
  }
  const cards = el("div", null, "ce-moa-market-readouts");
  section.append(
    el("p", "Trading began after the strike announcement. The contracts price separate outcomes on their own deadlines."),
    controls, seriesKey, chart, cards, summary,
  );

  function draw() {
    const window = windows.find(({ day }) => day === select.value);
    const graph = svg("svg", { viewBox: "0 0 365 174", role: "img",
      "aria-label": "Observed prediction market prices in cents at the time of execution. Squares represent the license, circles represent production, and diamonds represent the acquisition agreement." });
    const x = (value) => 34 + 313 * (value - audit.common_start) / (window.end - audit.common_start);
    const y = (price) => 142 - 124 * price;
    for (const level of [0, 0.25, 0.5, 0.75, 1]) {
      graph.append(svg("line", { x1: 34, x2: 347, y1: y(level), y2: y(level), class: "ce-axis-rule" }));
      graph.append(svg("text", { x: 28, y: y(level) + 4, "text-anchor": "end" }, cents(level)));
    }
    for (const [time, position, anchor] of [[audit.common_start, 34, "start"], [window.end - 1, 347, "end"]]) {
      graph.append(svg("text", { x: position, y: 164, "text-anchor": anchor }, displayTime(time)));
    }
    cards.replaceChildren(...definitions.map((definition) => {
      const details = audit[definition.key];
      const acquisition = definition.key === "acquisition" ? window.acquisition : null;
      const series = acquisition?.trades ?? window[definition.key];
      const panel = el("div", null, "ce-moa-market-readout");
      panel.dataset.moaGate = definition.key;
      const label = el("h4", definition.name);
      panel.append(label, el("p", definition.condition, "ce-note"));
      for (const quote of series.quotes) {
        const cx = x(quote.timestamp);
        const cy = y(quote.yes_price);
        const className = `ce-moa-price-${definition.key}`;
        const mark = definition.key === "production"
          ? svg("circle", { cx, cy, r: 2.6, class: className })
          : svg("rect", { x: cx - 2.6, y: cy - 2.6, width: 5.2, height: 5.2, class: className,
            ...(acquisition ? { transform: `rotate(45 ${cx} ${cy})` } : {}) });
        mark.append(svg("title", {}, `${definition.name} · ${displayTime(quote.timestamp)} · ${cents(quote.yes_price)} · ${number.format(quote.contracts)} contracts`));
        graph.append(mark);
      }
      const mark = series.quotes.at(-1);
      if (mark) panel.append(el("p", `Last trade ${cents(mark.yes_price)} · ${displayTime(mark.timestamp)}`));
      const unit = acquisition ? "in collateral" : "USDC";
      panel.append(el("p", `${number.format(series.fills)} fills · ${number.format(series.yes_buy_fills)} Yes buys · ${series.yes_buy_usdc.toFixed(2)} ${unit}${acquisition ? "" : " in Yes buys"}`, "ce-note"));
      const sources = [["Market rules", details.url], ["Public trade feed", details.source]];
      if (acquisition) {
        const high = series.quotes.reduce((peak, point) => !peak || point.yes_price > peak.yes_price ? point : peak, null);
        if (high) panel.append(el("p", `Highest Yes-equivalent price ${cents(high.yes_price)} on ${number.format(high.contracts)} contracts.`, "ce-note"));
        panel.append(el("p", `${number.format(series.contracts)} contracts settled across ${acquisition.settlement_receipts} transactions and ${acquisition.order_legs} order legs. Polygon receipts record ${(acquisition.fee_micropusd / 1_000_000).toFixed(6)} pUSD in exchange fees.`, "ce-note"));
        sources.push(["Polymarket catalogue", audit.acquisition_catalog]);
        if (/^0x[\da-f]{64}$/i.test(acquisition.highest_price_receipt)) {
          sources.push(["Highest-price execution receipt", `https://polygonscan.com/tx/${acquisition.highest_price_receipt}`]);
        }
      }
      sourceLinks(panel, sources);
      return panel;
    }));
    chart.replaceChildren(graph);
    summary.textContent = `${window.shared_yes_buy_proxies} public proxies bought Yes in both markets. Of ${audit.early_buyers} early strike Yes buyers, ${window.license.early_cohort_any} appeared in the license tape and ${window.production.early_cohort_any} in the production tape.`;
    if (window.acquisition) {
      const { acquisition } = window;
      summary.textContent = `${window.shared_yes_buy_proxies} public proxies bought Yes on both the license and production markets. Of the acquisition Yes buyers, ${acquisition.common_license_buyers} also bought Yes on the license contract, ${acquisition.common_production_buyers} on production, and ${acquisition.common_buyers_all_three} on all three. Of ${audit.early_buyers} early strike Yes buyers, ${window.license.early_cohort_any} appeared in the license taker tape, ${window.production.early_cohort_any} in production, and ${acquisition.early_cohort_any_side} on either side of the acquisition tape.`;
    }
  }
  select.addEventListener("change", draw);
  draw();
}

function renderFreshCohort(audit, through, container) {
  if (through && through < audit.observed_on) return;
  const panel = el("section", null, "ce-quantitative ce-order-sides ce-fresh-cohort");
  panel.id = "ce-fresh-cohort";
  panel.setAttribute("aria-labelledby", "ce-fresh-cohort-title");
  const title = el("h3", "How many new accounts held Cuba strike bets?");
  title.id = "ce-fresh-cohort-title";
  const controls = el("div", null, "ce-fresh-controls");
  function choice(label, options, initial) {
    const field = el("label", label);
    const select = el("select");
    select.setAttribute("aria-label", label.trim());
    for (const [key, text] of options) {
      const option = el("option", text);
      option.value = key;
      select.append(option);
    }
    select.value = initial;
    field.append(select);
    controls.append(field);
    return select;
  }
  const basis = choice("Position record ", [["activity", "Account activity"], ["tape", "Trade feed"]], "activity");
  const floor = choice("Position minimum ", [
    ["material", "100 Yes shares and 25 spent"],
    ["retained_minimum", "100 Yes shares and 25 retained"],
    ["any_positive", "Any positive purchased position"],
  ], "material");
  const age = choice("Profile age ", [
    ["any", "First buy within 7 days of opening"],
    ["recent", "Also opened in the prior 7 days"],
  ], "any");
  const chart = el("div", null, "ce-matched-night-chart ce-fresh-chart");
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", "Compare cohort counts by cutoff");
  const selected = el("div", null, "ce-order-selection");
  selected.setAttribute("aria-live", "polite");
  const label = el("p");
  const figures = el("dl", null, "ce-audit-figures");
  const coverage = el("p", null, "ce-note");
  const earlier = el("p", null, "ce-note");
  selected.append(label, figures, coverage, earlier);
  const details = el("details", null, "ce-fresh-method");
  details.append(
    el("summary", "How the accounts were counted"),
    el("p", "The main chart covers proxies with a Yes purchase on this contract since December 16. The opening date comes from Polymarket’s public profile and the first purchase can be on either side of the contract. Each cutoff excludes trades stamped in that second or later."),
    el("p", "The trade feed includes resting and taking orders. Account activity adds recorded splits and merges when deriving the Yes position. Gross spend adds Yes purchases before the cutoff. BETINT reports a $25 cost floor on the position held. The cost of the remaining shares depends on which lots were sold."),
    el("p", "The retained-cost setting counts an account only if the cheapest possible allocation of its recorded acquisition lots clears 25 in quoted collateral. The high end uses the dearest lots. Shares created by a split carry no assigned Yes purchase cost in this comparison."),
    el("p", "Earlier-only buyers appear in the separate count when the trade feed clears both position floors. The eight December 20–27 comparisons use the same Eastern clock as the written statement and carry forward positions still open. Adjacent counts can include the same account."),
    el("p", "A public profile can be absent, lack a date or disagree with the proxy. Control of those accounts and access to advance information remain unresolved."),
  );
  panel.append(
    title,
    el("p", "BETINT reported 61 qualifying accounts when Trump’s written statement appeared. Apply the thresholds below to the public records and compare the reported impact with the statement."),
    controls, chart, selected, details,
  );
  sourceLinks(panel, [
    ["BETINT’s original screen", "https://www.betint.net/p/61-brand-new-polymarket-wallets-bet"],
    ["Public profile documentation", audit.profile_docs],
    ["Account activity documentation", audit.activity_docs],
    ["Contract and settlement terms", audit.market],
    ["Download the cohort results", resource + "fresh-cohort-audit.json"],
  ]);
  const replay = el("a", "Reproduce with Blood");
  replay.href = "#ce-reproduce";
  panel.lastElementChild.append(replay);
  container.append(panel);

  const timestamp = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York",
  });
  const quoted = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let selectedId = "statement";
  const buttons = audit.snapshots.map((snapshot) => {
    const button = el("button");
    button.type = "button";
    button.dataset.event = String(!snapshot.baseline);
    const track = el("span", null, "ce-matched-night-track");
    const mark = el("span", null, "ce-matched-night-mark");
    track.setAttribute("aria-hidden", "true");
    track.append(mark);
    const short = snapshot.baseline
      ? new Date(snapshot.at * 1000).toLocaleDateString("en-US", { day: "numeric", timeZone: "America/New_York" })
      : { impact: "Impact", statement: "Post" }[snapshot.id];
    const total = el("small");
    button.append(track, el("small", short), total);
    button.addEventListener("click", () => {
      selectedId = snapshot.id;
      draw();
    });
    chart.append(button);
    return { button, mark, total, snapshot };
  });

  function draw() {
    const screen = (age.value === "recent" ? "recent_open_" : "") + floor.value;
    const series = audit.snapshots.map((snapshot) => snapshot[basis.value][screen]);
    const max = Math.max(1, ...series.map(({ accounts }) => accounts));
    buttons.forEach(({ button, mark, total, snapshot }, index) => {
      const accounts = series[index].accounts;
      button.setAttribute("aria-label", `${snapshot.label}, ${accounts} accounts`);
      button.setAttribute("aria-pressed", String(snapshot.id === selectedId));
      mark.style.height = `${accounts / max * 100}%`;
      total.textContent = number.format(accounts);
    });
    const snapshot = audit.snapshots.find(({ id }) => id === selectedId);
    const values = snapshot[basis.value][screen];
    label.textContent = `Just before ${timestamp.format(new Date(snapshot.at * 1000))} Eastern`;
    figures.replaceChildren(...[
      ["Qualifying public accounts", number.format(values.accounts)],
      ["First contract purchase within an hour of opening", number.format(values.new_in_hour)],
      ["Yes shares still recorded", number.format(Math.round(values.yes_microshares / 1e6))],
      ["Gross Yes purchases in quoted collateral", quoted.format(values.gross_yes_microunits / 1e6)],
    ].map(([name, value]) => {
      const group = el("div");
      group.append(el("dt", name), el("dd", value));
      return group;
    }));
    if (snapshot.baseline) {
      coverage.textContent = `${number.format(snapshot.yes_buyers)} late-period Yes buyers by this cutoff. ${number.format(snapshot.missing_profile)} lacked a usable profile date, including ${number.format(snapshot.missing_profile_at_floors)} whose trades cleared both floors.`;
    } else {
      const prior = audit.snapshots.filter(({ baseline }) => baseline)
        .map((record) => record[basis.value][screen].accounts);
      coverage.textContent = `The eight earlier sessions ranged from ${Math.min(...prior)} to ${Math.max(...prior)} accounts. Of ${number.format(snapshot.yes_buyers)} late-period buyers by this cutoff, ${number.format(snapshot.missing_profile)} lacked a usable profile date, including ${number.format(snapshot.missing_profile_at_floors)} whose trades cleared both floors.`;
    }
    const earlierBasis = `earlier_${basis.value}`;
    if (floor.value === "retained_minimum") {
      const uncertain = snapshot[basis.value][screen.replace("minimum", "possible")].accounts - values.accounts;
      const earlierMinimum = snapshot[`${earlierBasis}_retained_minimum`].accounts;
      const earlierMaximum = snapshot[`${earlierBasis}_retained_possible`].accounts;
      earlier.textContent = `${uncertain} additional late-period ${uncertain === 1 ? "account" : "accounts"} could clear the retained-cost floor depending on which recorded lots were sold. Earlier-only buyers add ${earlierMinimum}${earlierMaximum === earlierMinimum ? "" : `–${earlierMaximum}`} at this floor.`;
    } else {
      const events = snapshot[earlierBasis];
      earlier.textContent = `The earlier-only screen adds ${events.accounts} accounts at the fixed size floors and first-purchase age rule. ${number.format(snapshot.earlier_missing_profile)} earlier-only accounts cleared the trade floors and lacked a usable profile date.`;
    }
  }
  for (const select of [basis, floor, age]) select.addEventListener("change", draw);
  draw();
}

function renderProfilePanel(audit, through, container) {
  if (through && through < audit.as_of) return;
  const panel = el("section", null, "ce-quantitative ce-profile-panel");
  panel.id = "ce-profile-panel";
  panel.setAttribute("aria-labelledby", "ce-profile-panel-title");
  const title = el("h3", "Were new buyers concentrated in the strike contract?");
  title.id = "ce-profile-panel-title";
  const settings = el("div", null, "ce-fresh-controls");
  function choice(label, options, initial) {
    const field = el("label", label);
    const select = el("select");
    select.setAttribute("aria-label", label);
    for (const [value, text] of options) {
      const option = el("option", text);
      option.value = value;
      select.append(option);
    }
    select.value = initial;
    field.append(select);
    settings.append(field);
    return select;
  }
  const clock = choice("Comparison window", audit.clocks.map(({ id, label }) => [id, label]), "statement");
  const age = choice("Account age at first buy", [["week", "Seven days or less"], ["hour", "One hour or less"]], "week");
  const outcome = choice("Purchased outcome", [["yes", "Yes only"], ["outcome", "Either outcome"]], "yes");
  const minimum = choice("Purchases in the window", [["material", "At least 25"], ["any", "Any amount"]], "material");
  const metric = choice("Chart measure", [["buyers", "Share of buyers"], ["gross", "Share of quoted spend"]], "buyers");
  const legend = el("div", null, "ce-profile-legend");
  legend.append(el("span", "Dated new profiles"), el("span", "Unresolved profile dates"));
  const chart = el("div", null, "ce-profile-chart");
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", "Compare young accounts across contracts");
  const detail = el("div", null, "ce-order-selection");
  detail.setAttribute("aria-live", "polite");
  const time = el("p");
  const figures = el("dl", null, "ce-audit-figures");
  const selectedSource = el("p");
  const source = el("a", "Open the selected market");
  source.target = "_blank";
  source.rel = "noopener";
  selectedSource.append(source);
  detail.append(time, figures, selectedSource);
  const notes = el("details", null, "ce-fresh-method");
  notes.append(
    el("summary", "How the contracts and buyers were compared"),
    el("p", "The panel uses the five international Polymarket contracts in the existing Cuba screen that were listed before the comparison period and had a December 31 deadline. It includes the strike, invasion, Díaz-Canel custody, economic deal and regime contracts."),
    el("p", "Each buyer is counted once per contract and window. The age test uses the first purchase of the selected outcome inside the window. The purchase floor applies to the buyer’s total spend in quoted collateral for that window. Quoted spend is price times shares, including resting and taking buy orders."),
    el("p", "The striped portion shows how much larger the share could be if every buyer without a usable creation date qualified. Related markets share public news and can share the same buyers. These windows measure new buying. The holdings screen above measures positions still open."),
  );
  panel.append(title,
    el("p", "Compare five contracts that were already trading before the strike. Each bar shows the share tied to dated new profiles and the range left open by missing dates."),
    settings, legend, chart, detail, notes,
  );
  sourceLinks(panel, [
    ["Public profile documentation", audit.profile_docs],
    ["Download the matched results", resource + "profile-panel.json"],
  ]);
  container.append(panel);

  const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1, minimumFractionDigits: 1 });
  const quote = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const stamp = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York",
  });
  let selected = "strike";
  const rows = audit.markets.map((market) => {
    const button = el("button");
    button.type = "button";
    const name = el("span", market.label);
    const value = el("span", null, "ce-profile-rate");
    const track = el("span", null, "ce-profile-track");
    const dated = el("span", null, "ce-profile-dated");
    const unknown = el("span", null, "ce-profile-undated");
    track.setAttribute("aria-hidden", "true");
    track.append(dated, unknown);
    button.append(name, value, track);
    button.addEventListener("click", () => { selected = market.id; draw(); });
    chart.append(button);
    return { market, button, value, dated, unknown };
  });

  function draw() {
    const index = audit.clocks.findIndex(({ id }) => id === clock.value);
    const period = audit.clocks[index];
    const key = `${minimum.value}_${outcome.value}`;
    let current;
    for (const row of rows) {
      const sample = row.market.windows[index][key];
      const isPicked = row.market.id === selected;
      if (isPicked) current = { market: row.market, sample };
      const total = sample[metric.value];
      const counted = metric.value === "buyers" ? sample[`at_most_${age.value}`] : sample[`${age.value}_gross`];
      const missing = metric.value === "buyers" ? sample.undated : sample.unknown_gross;
      const rate = total === 0 ? 0 : counted / total;
      const uncertainty = total === 0 ? 0 : missing / total;
      row.dated.style.inlineSize = `${rate * 100}%`;
      row.unknown.style.inlineSize = `${uncertainty * 100}%`;
      row.value.textContent = total === 0 ? "No qualifying purchases"
        : missing === 0 ? percent.format(rate) : `${percent.format(rate)}–${percent.format(rate + uncertainty)}`;
      row.button.setAttribute("aria-label", `${row.market.label}, ${row.value.textContent}`);
      row.button.setAttribute("aria-pressed", String(isPicked));
    }
    const { market, sample } = current;
    time.textContent = `${market.label} · ${stamp.format(new Date(period.start * 1000))} to ${stamp.format(new Date(period.end * 1000))} Eastern`;
    const ageLabel = age.value === "hour" ? "an hour" : "seven days";
    figures.replaceChildren(...[
      ["Buyers", number.format(sample.buyers)],
      [`Opened within ${ageLabel} of first buy`, number.format(sample[`at_most_${age.value}`])],
      ["Buyers without a usable date", number.format(sample.undated)],
      ["Gross purchases in quoted collateral", quote.format(sample.gross / 1e6)],
      ["Gross purchases by dated new profiles", quote.format(sample[`${age.value}_gross`] / 1e6)],
    ].map(([label, text]) => {
      const group = el("div");
      group.append(el("dt", label), el("dd", text));
      return group;
    }));
    source.href = market.source;
    source.textContent = `Open the ${market.label} contract`;
  }

  for (const select of [clock, age, outcome, minimum, metric]) select.addEventListener("change", draw);
  draw();
}

function renderOrderSides(audit, through, container) {
  if (through && through < audit.observed_on) return;
  const panel = el("section", null, "ce-quantitative ce-order-sides");
  panel.id = "ce-order-sides";
  panel.setAttribute("aria-labelledby", "ce-order-title");
  const title = el("h3", "Who bought Yes before the Cuba strike?");
  title.id = "ce-order-title";
  panel.append(title, el("p", "Including resting orders brings pre-impact Yes buying to 5,859.10 in quoted collateral across 43 public proxies. The same hours on December 26 recorded 7,421.02 across 63 proxies."));
  const label = el("label", "Trading window ");
  const select = el("select");
  for (const window of audit.windows) {
    const option = el("option", window.label);
    option.value = window.id;
    select.append(option);
  }
  select.value = "pre-impact";
  label.append(select);
  const selected = el("div", null, "ce-order-selection");
  selected.setAttribute("aria-live", "polite");
  const time = el("p", null, "ce-note");
  const figures = el("dl", null, "ce-audit-figures");
  const bar = el("div", null, "ce-order-bar");
  bar.setAttribute("aria-hidden", "true");
  const takerBar = el("span", null, "ce-order-taker");
  const restingBar = el("span", null, "ce-order-resting");
  bar.append(takerBar, restingBar);
  const detail = el("p", null, "ce-note");
  selected.append(time, figures, bar, detail);
  panel.append(label, selected, el("p", "Prices multiplied by shares measure quoted Yes buying. Public proxy keys identify venue accounts. Account control, other positions and realized payouts need separate records.", "ce-note"));
  sourceLinks(panel, [
    ["Market and settlement terms", audit.market],
    ["Taker feed", audit.documents.find(({ taker_only }) => taker_only).first_url],
    ["Feed including resting orders", audit.documents.find(({ taker_only }) => !taker_only).first_url],
    ["December 30 Senate letter", "https://www.blumenthal.senate.gov/imo/media/doc/20261230polymarketcubabets.pdf"],
    ["Download the paired-feed results", resource + "order-sides-audit.json"],
  ]);
  container.append(panel);

  const formatTime = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York",
  });
  const decimal = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amount = (micros) => decimal.format(micros / 1e6);
  function update() {
    const window = audit.windows.find(({ id }) => id === select.value);
    const taker = window.taker.yes_buy_micro_notional;
    const resting = window.added.yes_buy_micro_notional;
    const total = window.both.yes_buy_micro_notional;
    time.textContent = `${formatTime.format(new Date(window.start * 1000))} to ${formatTime.format(new Date(window.end * 1000))} Eastern, ending just before the second time`;
    figures.replaceChildren(...[
      ["Taker Yes buying", amount(taker)],
      ["Additional Yes buying", amount(resting)],
      ["Combined Yes buying", amount(total)],
      ["Combined buyers", number.format(window.both.yes_buyers)],
    ].map(([key, text]) => {
      const item = el("div");
      item.append(el("dt", key), el("dd", text));
      return item;
    }));
    bar.hidden = !total;
    takerBar.style.flexGrow = String(total ? taker / total : 0);
    restingBar.style.flexGrow = String(total ? resting / total : 0);
    const extra = window.added_yes_buyers_without_taker_buy;
    detail.textContent = `All ${number.format(window.taker.rows)} taker rows matched. The combined feed has ${number.format(window.both.yes_buys)} Yes-buy rows and ${number.format(extra)} additional Yes-buying proxies.`;
    if (window.repeated_yes_buy_rows) {
      detail.append(` Counting identical visible rows once gives ${amount(total - window.repeated_yes_buy_micro_notional)} in quoted Yes buying.`);
    }
  }
  select.addEventListener("change", update);
  update();
}

function renderCubaSettlement(audit, clock, container) {
  const box = el("section", null, "ce-settlement");
  const heading = el("h4", "When did the settlement price cross the selected threshold?");
  heading.id = "ce-settlement-crossing";
  box.setAttribute("aria-labelledby", heading.id);
  const units = [
    ["maker_legs", "Maker leg"], ["taker_transactions", "Taker transaction"],
    ["orders_within_blocks", "Taker order within a block"], ["blocks", "Polygon block"],
  ];
  const controls = el("div", null, "ce-form4-controls");
  const unitLabel = el("label", "Price aggregation");
  const unit = el("select");
  for (const [key, label] of units) unit.add(new Option(label, key));
  unit.value = "taker_transactions";
  const cutoffLabel = el("label", "Price threshold");
  const cutoff = el("select");
  for (const { threshold_mills: mills } of audit.blocks.crossings) cutoff.add(new Option(`${mills / 10}¢`, mills));
  cutoff.value = "500";
  unitLabel.append(unit);
  cutoffLabel.append(cutoff);
  controls.append(unitLabel, cutoffLabel);
  const result = el("p", null, "ce-announcement-result");
  result.setAttribute("aria-live", "polite");
  const figure = el("figure", null, "ce-announcement-figure");
  const references = el("div");
  const cents = (row) => 100 * row.yes_cash / row.shares;
  const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

  function draw() {
    const series = audit[unit.value];
    const reading = unit.selectedOptions[0].textContent;
    const { first_strict: first, strict_count: strict, exact_count: exact } = series.crossings.find((entry) =>
      entry.threshold_mills === Number(cutoff.value));
    const threshold = Number(cutoff.value) / 10;
    const statement = audit.statement_timestamp;
    const start = statement - 10;
    const end = audit.window_end_exclusive;
    const x = (timestamp) => 35 + 334 * (timestamp - start) / (end - start);
    const y = (price) => 137 - 1.2 * price;
    const plot = svg("svg", { viewBox: "0 0 389 163", role: "img", "aria-labelledby": "ce-settlement-plot-title" });
    plot.append(svg("title", { id: "ce-settlement-plot-title" }, `${reading} settlement prices and the ${threshold}¢ threshold`));
    for (const price of [0, 25, 50, 75, 100]) {
      plot.append(svg("line", { x1: 35, y1: y(price), x2: 369, y2: y(price), class: "ce-office-grid" }),
        svg("text", { x: 30, y: y(price) + 3, "text-anchor": "end" }, `${price}¢`));
    }
    for (const seconds of [-10, 0, 15, 30, 45, 60]) {
      plot.append(svg("text", { x: x(statement + seconds), y: 155, "text-anchor": "middle" },
        seconds > 0 ? `+${seconds}s` : `${seconds}s`));
    }
    plot.append(svg("line", { x1: 35, y1: y(threshold), x2: 369, y2: y(threshold), class: "ce-announcement-marker" }),
      svg("line", { x1: x(statement), y1: y(100), x2: x(statement), y2: y(0), class: "ce-office-grid" }));
    for (const point of series.observations.filter((point) => point.timestamp >= start)) {
      plot.append(svg("circle", { cx: x(point.timestamp), cy: y(cents(point)), r: 2, class: "ce-office-print" }));
    }
    if (first && first.timestamp >= start) {
      plot.append(svg("circle", { cx: x(first.timestamp), cy: y(cents(first)), r: 5,
        class: "ce-settlement-first" }));
    }
    figure.replaceChildren(plot, el("figcaption", "Seconds from the archived written statement. The dashed line marks the selected threshold. The ring marks the first settlement strictly above it."));
    result.textContent = first
      ? `${clock(first.timestamp)} Eastern · ${number.format(cents(first))}¢ · ${number.format(first.shares / 1e6)} shares. ${number.format(strict)} above ${threshold}¢ and ${number.format(exact)} exactly at it in the audited window.`
      : `No settlement crossed ${threshold}¢ in the audited window. ${number.format(exact)} exactly at it.`;
    references.replaceChildren();
    if (first) {
      sourceLinks(references, [[`Polygon block ${first.block}`, `https://polygonscan.com/block/${first.block}`],
        ...(first.transaction ? [["Settlement receipt", `https://polygonscan.com/tx/${first.transaction}#eventlog`]] : [])]);
    }
  }

  unit.addEventListener("change", draw);
  cutoff.addEventListener("change", draw);
  box.append(heading, el("p", "The first taker transaction above 50¢ averaged 65.71¢ at 2:08:10 a.m. Eastern. That order settled in four transactions in the block, averaging 39.27¢ per share. The first whole block above 50¢ settled three seconds later."),
    controls, result, figure, references,
    el("p", "The source scan covers the reported impact minute through the first minute after the archived statement. Block timestamps record on-chain settlement. Off-chain execution and trader receipt times are unknown.", "ce-note"));
  sourceLinks(box, [["Download the Blood results", resource + "cuba-settlement-audit.json"],
    ["Download code and sources", resource + "cuba-settlement-reproduction.zip"]]);
  container.append(box);
  draw();
}

function renderCubaAnnouncement(audit, through, container, settlement) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-announcement");
  const heading = el("h3", "What traded as Trump posted about the strike");
  heading.id = "ce-cuba-announcement";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.as_of) {
    section.append(el("p", "The archive and execution comparison was completed on December 31.", "ce-note"));
    return;
  }

  const clock = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", hour: "numeric", minute: "2-digit", second: "2-digit",
  });
  const time = (epoch) => clock.format(new Date(epoch * 1000));
  const volume = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const cents = (price) => `${volume.format(price * 100)}¢`;
  const strike = audit.markets.find(({ id }) => id === "strike");
  const [firstAboveHalf, firstPrice] = audit.strike_first_above_half;
  const writtenAt = audit.markers.at(-1).timestamp;
  const lead = el("p", `Four strike-contract fills fell between the archived timestamps for the shipyard-labeled image and the written statement. Their Yes-equivalent prices stayed near 13¢. The first taker transaction above 50¢ in the reviewed tape carries a settlement timestamp ${firstAboveHalf - writtenAt} seconds after the archived statement time, at ${cents(firstPrice)}.`);

  const markerList = el("dl", null, "ce-announcement-clock");
  for (const { label, timestamp, source } of audit.markers) {
    const row = el("div");
    const labelNode = el("dd");
    appendLink(labelNode, label, source);
    row.append(el("dt", time(timestamp)), labelNode);
    markerList.append(row);
  }
  const controls = el("div", null, "ce-form4-controls");
  const label = el("label", "Contract");
  const picker = el("select");
  for (const venue of new Set(audit.markets.map((market) => market.venue))) {
    const options = el("optgroup");
    options.label = venue;
    for (const market of audit.markets.filter((entry) => entry.venue === venue)) {
      options.append(new Option(market.title, market.id));
    }
    picker.append(options);
  }
  picker.value = strike.id;
  label.append(picker);
  controls.append(label);

  const figure = el("figure", null, "ce-announcement-figure");
  const windowControls = el("div", null, "ce-announcement-windows");
  windowControls.setAttribute("role", "group");
  windowControls.setAttribute("aria-label", "Highlight a time window");
  const result = el("p", null, "ce-announcement-result");
  result.setAttribute("aria-live", "polite");
  const marketLinks = el("div");
  const shortLabels = ["Before the images", "First images", "Shipyard image to statement", "After the statement"];
  let selected = 2;

  function drawPlot(market) {
    const width = 404;
    const height = 183;
    const left = 36;
    const top = 15;
    const right = 383;
    const bottom = 151;
    const start = audit.markers[0].timestamp;
    const span = audit.through - start;
    const peak = Math.max(0, ...market.prints.map(([, price]) => price));
    const step = peak > 0.5 ? 0.25 : peak > 0.15 ? 0.1 : 0.05;
    const ceiling = Math.min(1, Math.max(2 * step, step * Math.ceil(peak / step)));
    const x = (when) => left + (right - left) * (when - start) / span;
    const y = (price) => bottom - (bottom - top) * price / ceiling;
    const plot = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-labelledby": "ce-announcement-plot-name" });
    plot.append(svg("title", { id: "ce-announcement-plot-name" },
      `${market.title}, ${market.prints.length} dated execution prices around the December 28 posts, Eastern time`));
    for (let index = 0; index <= Math.round(ceiling / step); index += 1) {
      const price = index * step;
      plot.append(svg("line", { x1: left, y1: y(price), x2: right, y2: y(price), class: "ce-office-grid" }),
        svg("text", { x: left - 6, y: y(price) + 3, "text-anchor": "end" }, `${Math.round(price * 100)}¢`));
    }
    if (selected !== null) {
      const phase = market.windows[selected];
      plot.append(svg("rect", { x: x(phase.start), y: top, width: x(phase.end) - x(phase.start),
        height: bottom - top, class: "ce-office-quiet" }));
    }
    for (const { timestamp } of audit.markers.slice(1)) {
      plot.append(svg("line", { x1: x(timestamp), x2: x(timestamp), y1: top, y2: bottom, class: "ce-announcement-marker" }));
    }
    for (const [when, price] of market.prints) {
      plot.append(svg("circle", { cx: x(when), cy: y(price), r: 2, class: "ce-office-print" }));
    }
    const ticks = [[0, "1:57"], [360, "2:03"], [780, "2:10"], [1200, "2:17"], [span, "2:23"]];
    for (const [offset, display] of ticks) {
      plot.append(svg("text", { x: x(start + offset), y: bottom + 18, "text-anchor": "middle" }, display));
    }
    figure.replaceChildren(plot, el("figcaption", "Yes-equivalent execution prices, Eastern time. The three dashed lines mark the first image, the shipyard-labeled image, and the written statement."));
  }

  function draw() {
    const market = audit.markets.find(({ id }) => id === picker.value);
    drawPlot(market);
    windowControls.replaceChildren();
    for (const [index, phase] of market.windows.entries()) {
      const button = el("button");
      button.type = "button";
      button.setAttribute("aria-pressed", String(selected === index));
      button.append(el("span", shortLabels[index]), el("span", `${volume.format(phase.fills)} ${phase.fills === 1 ? "fill" : "fills"}`));
      button.addEventListener("click", () => {
        selected = selected === index ? null : index;
        draw();
        windowControls.children[index].focus({ preventScroll: true });
      });
      windowControls.append(button);
    }
    result.textContent = market.prints.length === 0 ? "The reviewed tape had no fills during these windows."
      : selected === null ? `${volume.format(market.prints.length)} fills across the four windows.`
      : `${time(market.windows[selected].start)} to ${time(market.windows[selected].end)} Eastern. ${volume.format(market.windows[selected].contracts)} ${market.venue === "Polymarket International" ? "shares" : "contracts"} traded.`;
    marketLinks.replaceChildren();
    sourceLinks(marketLinks, [["Market rules", market.url], ["Venue tape", market.source]]);
  }

  picker.addEventListener("change", draw);
  section.append(lead, markerList, controls, figure, windowControls, result, marketLinks,
    el("p", "The independent archive records creation timestamps. Public display times, paid-feed delivery and traders’ information remain unverified.", "ce-note"));
  sourceLinks(section, [["Download the audit", resource + "cuba-announcement-audit.json"]]);
  draw();
  if (settlement) renderCubaSettlement(settlement, time, section);
  if (settlement === null) section.append(el("p", "The January 1 settlement audit could not load.", "ce-note"));
}

function renderCubaOfficeMarkets(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-office-market");
  const heading = el("h3", "Díaz-Canel departure trades around the strike");
  heading.id = "ce-cuba-office";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.as_of) {
    section.append(el("p", "This comparison of the public tapes was completed on December 31.", "ce-note"));
    return;
  }

  const eventDay = audit.sessions.find(({ date }) => date === audit.event_date);
  const precision = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const contracts = (size) => precision.format(size / 10000);
  const phaseNames = [
    "Previous evening", "Midnight–1:57 a.m.", "1:57–2:08 a.m.",
    "2:08–2:38 a.m.", "2:38 a.m.–5 p.m.",
  ];
  const controls = el("div", null, "ce-form4-controls");
  const label = el("label", "Polymarket US trading date");
  const picker = el("select");
  for (const { date } of audit.sessions) picker.add(new Option(formatDay(date), date));
  picker.value = audit.event_date;
  label.append(picker);
  controls.append(label);
  const daily = el("div");
  daily.setAttribute("aria-live", "polite");
  const graphSlot = el("div");

  const eventVolume = contracts(eventDay.daily_contracts);
  const earlyVolume = contracts(eventDay.phases[1].contracts_1e4);
  section.append(el("p", `Polymarket US recorded ${eventVolume} contracts on December 28, the busiest of the ${audit.sessions.length} sessions reviewed. Its contract paid on Díaz-Canel leaving his Cuban party office by December 31. Two earlier sessions had more volume than December 28 between midnight and the strike’s reported impact time. The December 28 count in that window was ${earlyVolume} contracts.`),
    controls, daily, graphSlot);

  function pricePlot(quotes) {
    const figure = el("figure", null, "ce-office-figure");
    const width = 384;
    const height = 190;
    const top = 14;
    const bottom = 150;
    const right = 368;
    const left = 34;
    const end = 3 * 3600;
    const x = (second) => left + (right - left) * second / end;
    const y = (price) => bottom - (bottom - top) * price / 30;
    const graph = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-labelledby": "ce-office-plot-title" });
    graph.append(svg("title", { id: "ce-office-plot-title" }, "December 28 transaction prices from midnight to 3 a.m. Eastern. No executions between reported impact at 1:57 and the public announcement at 2:08."));
    for (const price of [0, 10, 20, 30]) {
      graph.append(svg("line", { x1: left, x2: right, y1: y(price), y2: y(price), class: "ce-office-grid" }),
        svg("text", { x: left - 7, y: y(price) + 4, "text-anchor": "end" }, `${price}¢`));
    }
    graph.append(svg("rect", { x: x(audit.impact_second), y: top, width: x(audit.announcement_second) - x(audit.impact_second), height: bottom - top, class: "ce-office-quiet" }));
    for (const { second, yes } of quotes.filter(({ second }) => second >= 0 && second < end)) {
      graph.append(svg("circle", { cx: x(second), cy: y(yes / 100), r: 2.1, class: "ce-office-print" }));
    }
    for (const [index, text] of ["Midnight", "1 a.m.", "2 a.m.", "3 a.m."].entries()) {
      graph.append(svg("text", { x: x(index * 3600), y: 169,
        "text-anchor": ["start", "middle", "middle", "end"][index] }, text));
    }
    figure.append(graph, el("figcaption", "Yes contract prices on December 28, Eastern time. The shaded interval runs from reported impact to the public announcement. The last print before impact was 12¢. The first after the announcement was 14¢."));
    return figure;
  }

  function drawSession() {
    const session = audit.sessions.find(({ date }) => date === picker.value);
    const rows = el("dl", null, "ce-office-clock");
    for (const [index, phase] of session.phases.entries()) {
      const row = el("div");
      row.append(el("dt", phaseNames[index]),
        el("dd", `${contracts(phase.contracts_1e4)} contracts · ${number.format(phase.fills)} prints`));
      rows.append(row);
    }
    daily.replaceChildren(el("p", `${formatDay(session.date)} traded ${contracts(session.daily_contracts)} contracts. The daily report and execution tape agree.`), rows);
    graphSlot.replaceChildren(...(session.date === audit.event_date ? [pricePlot(session.quotes)] : []));
    sourceLinks(daily, [["Daily report (CSV)", session.daily_url], ["Execution tape (large CSV)", session.tape_url]]);
  }
  picker.addEventListener("change", drawSession);
  drawSession();

  const comparisons = el("details");
  comparisons.append(el("summary", "Polymarket International and Kalshi"));
  for (const market of audit.international) {
    const [before, gap, after] = market.windows.slice(-3);
    const paragraph = el("p", `${market.rule} The public taker tape shows ${before.fills} fills from midnight to reported impact, ${gap.fills} up to the announcement, and ${after.fills} through 5 p.m. Eastern.`);
    comparisons.append(el("h4", market.title), paragraph);
    sourceLinks(comparisons, [["Contract and rules", market.url]]);
  }
  comparisons.append(el("h4", "Kalshi’s Díaz-Canel series"),
    el("p", `The current and historical catalogues returned ${audit.kalshi.contracts_found} contracts. The latest closed ${formatDay(audit.kalshi.last_close.slice(0, 10))}, before the strike. Kalshi listed a separate Cuba trade-deal contract.`));
  sourceLinks(comparisons, [["Current catalogue", audit.kalshi.source], ["Historical catalogue", audit.kalshi.archive]]);
  const map = el("a", "See the U.S. contract in the network");
  map.href = "?case=cuba&entity=polymarket-us&item=polymarket-us-diaz-canel-office";
  section.append(comparisons,
    el("p", "The U.S. tape reports price and size. The initiating side and the identity of the trader remain unknown.", "ce-note"), map);
  sourceLinks(section, [["U.S. contract rules", audit.market_metadata], ["Audit data", resource + "cuba-office-audit.json"]]);
}

function renderPolymarketFollowup(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-polymarket-followup");
  const heading = el("h3", "Trading on the strike and related Cuba outcomes");
  heading.id = "ce-polymarket-followup";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.as_of) {
    section.append(el("p", "The seven-contract comparison was captured on December 31.", "ce-note"));
    return;
  }

  const form = el("div", null, "ce-form4-controls");
  const label = el("label", "Polymarket contract");
  const select = el("select");
  for (const market of audit.markets) select.add(new Option(market.title, market.id));
  select.value = "invasion";
  label.append(select);
  form.append(label);

  const result = el("div");
  result.setAttribute("aria-live", "polite");
  const cash = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const timestamp = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    timeZone: "America/New_York", timeZoneName: "short",
  });
  const field = (name, value) => {
    const group = el("div");
    group.append(el("dt", name), el("dd", value));
    return group;
  };

  function draw() {
    const market = audit.markets.find(({ id }) => id === select.value);
    const metadata = audit.metadata[market.id];
    const [before, , after] = market.windows.slice(-3);
    const phases = el("div", null, "ce-followup-intervals");
    for (const [index, phase] of market.windows.slice(-3).entries()) {
      const group = el("div");
      group.append(el("h4", phase.label));
      if (!metadata.listed_before_event && index < 2) {
        group.append(el("p", "Contract had yet to open", "ce-note"));
      } else {
        const values = el("dl", null, "ce-audit-figures");
        values.append(
          field("Taker fills", number.format(phase.fills)),
          field("Yes taker buying", `${cash.format(phase.yes_buy_notional)} USDC`),
          field("Last Yes-equivalent fill", phase.last_yes_price == null
            ? "No fill" : `${cash.format(100 * phase.last_yes_price)}¢`),
        );
        group.append(values);
      }
      phases.append(group);
    }

    result.replaceChildren(el("p", `Listing start ${timestamp.format(new Date(metadata.listing_start))}. Last window ends ${timestamp.format(new Date(after.end * 1000))}.`, "ce-note"), phases);
    if (metadata.listed_before_event) {
      result.append(el("p", before.yes_buy_notional > 0
        ? `${market.baseline_days_at_least_as_high} of ${market.baseline_days} earlier midnight-to-1:57 a.m. windows met or exceeded the pre-impact Yes buying.`
        : "The pre-impact window recorded no Yes taker buying."));
    }
    if (market.id !== "strike") {
      const beforeImpact = metadata.earlier_strike_proxies_buying_yes_before_impact;
      const afterAnnouncement = metadata.earlier_strike_proxies_buying_yes_after_announcement;
      const group = `the ${audit.early_strike_proxies} early Yes takers on the strike contract`;
      const overlap = metadata.listed_before_event
        ? `Of ${group}, ${beforeImpact} also bought Yes here before impact and ${afterAnnouncement} did so after the announcement.`
        : `${afterAnnouncement || "None"} of ${group} bought Yes here after the announcement.`;
      result.append(el("p", overlap, "ce-note"));
    }
    sourceLinks(result, [["Contract and resolution rules", market.url], ["Public taker feed", market.source]]);
    if (market.id === "moa") {
      const path = el("a", "See the Moa contract in the 3D map");
      path.href = "?case=cuba&entity=polymarket&item=polymarket-moa-followup";
      result.append(path);
    }
  }

  select.addEventListener("change", draw);
  draw();
  section.append(form, result, el("p", "The samples cover public taker fills. A shared proxy ID links observable trades across contracts and leaves beneficial ownership and information access open.", "ce-note"));
}

const memoContractTitles = {
  "KXTRUMPACTD-26DEC31-YES": "Any action on Dec 31",
  "KXTRUMPACT-26DEC27-T5": "5+ actions that week",
  "KXTRUMPACT-26DEC27-T6": "6+ actions that week",
  "KXTRUMPACT-26DEC27-T8": "8+ actions that week",
  custody: "Díaz-Canel custody",
  deal: "Year-end economic deal",
  regime: "Regime falls by Dec 31",
  "regime-next": "Regime falls by Jan 31",
  moa: "Moa license by Mar 31",
};

function memoContractOption({ id, title, venue }) {
  return [id, `${venue === "Kalshi" ? "Kalshi" : "Polymarket"} · ${memoContractTitles[id] ?? title}`];
}

function memoDialogueComparison(content, [full, local, receipt]) {
  const [contractField, contract] = autoSelect("Contract around the AP report",
    full.markets.map(memoContractOption));
  contract.value = "KXTRUMPACT-26DEC27-T8";
  const [windowField, sample] = autoSelect("Comparison around the AP report", [
    ["both", "Before, between and after both publications"],
    ["ap", "10 minutes on each side of the AP report"],
  ]);
  const [measureField, measure] = autoSelect("Volume measure", [
    ["total", "Total volume"], ["hour", "Volume per hour"],
  ]);
  const comparison = el("div");
  comparison.setAttribute("aria-live", "polite");
  const controls = el("div", null, "ce-form4-controls");
  controls.append(contractField, windowField, measureField);
  content.replaceChildren(
    el("p", "The indexed Associated Press report appeared at 4:35:36 p.m. Eastern, 24 minutes and 48 seconds before the White House memo. Deputy Foreign Minister Carlos Fernández de Cossío described the conditions under which Cuba was willing to talk."),
    controls, comparison,
    el("p", "The AP timestamp dates the indexed report. The interview time and first circulation remain unknown. Volume per hour adjusts for different window lengths. These windows describe trades and cannot establish their causes.", "ce-note"),
  );
  sourceLinks(content, [
    ["Indexed AP report", receipt.ap_publication.english_indexed_source],
    ["Later English syndication", receipt.ap_publication.english_syndication],
    ["Publication and trade receipt", resource + "cuba-ap-dialogue-receipt.json"],
    ["Download both publication windows", resource + "cuba-ap-dialogue-memo.json"],
    ["Download ten-minute AP windows", resource + "cuba-ap-dialogue-10.json"],
  ]);
  const graph = el("a", "See the AP interview in the network");
  graph.href = "?case=cuba&entity=associated-press&item=associated-press-cossio-dialogue";
  content.append(graph);

  const clock = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeStyle: "medium" });
  const volume = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const price = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
  const time = (seconds) => clock.format(new Date(seconds * 1000));
  const printed = (value) => price.format(value * 100) + "¢";

  function draw() {
    const close = sample.value === "ap";
    const market = (close ? local : full).markets.find((row) => row.id === contract.value);
    const windows = close ? market.windows.slice(1) : market.windows;
    const hourly = measure.value === "hour";
    const sizes = windows.map((row) => hourly ? row.contracts * 3600 / (row.end - row.start) : row.contracts);
    const max = Math.max(1, ...sizes);
    const list = el("ol", null, "ce-venue-windows");
    const unit = market.venue === "Kalshi" ? "contracts" : "shares";
    windows.forEach((row, index) => {
      const item = el("li");
      item.dataset.stage = String(index);
      const name = close ? row.label : ["Before the AP report", "Between the report and memo", "First hour after the memo"][index];
      const track = el("span", null, "ce-venue-track");
      track.setAttribute("aria-hidden", "true");
      const bar = el("span");
      bar.style.width = `${sizes[index] / max * 100}%`;
      track.append(bar);
      item.append(el("strong", name),
        el("span", `${volume.format(sizes[index])} ${unit}${hourly ? " per hour" : ""} · ${number.format(row.fills)} ${row.fills === 1 ? "fill" : "fills"}`),
        track,
        el("small", `${time(row.start)}–${time(row.end)} Eastern · ${row.fills
          ? `Executed Yes prices ${printed(row.first_yes_price)} → ${printed(row.last_yes_price)}`
          : "No observed execution price"}`));
      list.append(item);
    });
    comparison.replaceChildren(list);
    if (market.id === "invasion") {
      const print = receipt.invasion_fill;
      comparison.append(el("p", `At ${clock.format(new Date(print.timestamp_utc))} Eastern, the largest fill in the ten minutes after the AP report was a sale of ${volume.format(print.shares)} Yes shares at ${printed(print.price_usdc)} each, or approximately ${volume.format(print.gross_usdc_rounded)} USDC before fees.`, "ce-note"));
    }
    appendLink(comparison, market.venue + " execution tape", market.source);
  }
  for (const input of [contract, sample, measure]) input.addEventListener("change", draw);
  draw();
}

function memoClockComparison(content, [early, ap, truth, clocks, trade, historical], memo) {
  const anchors = [
    ["Earlier report on the law", clocks.cai, early],
    ["AP interview about talks", clocks.ap, ap],
    ["White House memorandum", clocks.memo, memo],
    ["Trump’s later post", clocks.truth, truth],
  ];
  const markets = memo.markets.filter(({ id }) => early.markets.some((row) => row.id === id)
    && ap.markets.some((row) => row.id === id));
  const [field, contract] = autoSelect("Contract across publication clocks", markets.map(memoContractOption));
  contract.value = "KXTRUMPACT-26DEC27-T8";
  const clock = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York",
  });
  const volume = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const price = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
  const comparison = el("div");
  comparison.setAttribute("aria-live", "polite");
  content.replaceChildren(el("p",
    "Sophia Cai reported that the administration was considering use of the law the previous evening. The AP interview, the official memorandum and Trump’s later post supply three other public clocks."),
    field, comparison,
    el("p", "Each comparison covers ten minutes on either side. The bars share a volume scale for the selected contract. Kalshi counts items published on the White House site. Who saw the reports and why they traded remain open.", "ce-note"));
  sourceLinks(content, [["Publication and coverage receipt", resource + "cuba-enforcement-clock-receipt.json"],
    ["Earlier report and its source", clocks.cai.confirmation], ["AP interview", clocks.ap.source],
    ["White House memorandum", clocks.memo.source], ["Archive of later post", clocks.truth.source]]);
  const graph = el("a", "See the earlier report in the evidence network");
  graph.href = "?case=cuba&entity=sophia-cai&item=cai-communist-control-act-report";
  content.append(graph);

  function draw() {
    const selected = markets.find(({ id }) => id === contract.value);
    const tapes = anchors.map(([, , tape]) => tape.markets.find(({ id }) => id === selected.id));
    const max = Math.max(1, ...tapes.flatMap((market) => market?.windows.slice(-2).map((row) => row.contracts) ?? []));
    const unit = selected.venue === "Kalshi" ? "contracts" : "shares";
    const list = el("ol", null, "ce-memo-clock-list");
    anchors.forEach(([title, source], index) => {
      const item = el("li");
      const release = el("time", `${clock.format(new Date(source.utc))} Eastern`);
      release.dateTime = source.utc;
      item.append(el("strong", title), release);
      const market = tapes[index];
      if (!market) {
        item.append(el("p", "The verified international tape ends before this post. No execution count or price is available for this window.", "ce-note"));
      } else {
        const rows = el("dl");
        market.windows.slice(-2).forEach((row, stage) => {
          const line = el("div");
          const track = el("span", null, "ce-venue-track");
          track.setAttribute("aria-hidden", "true");
          track.dataset.before = String(stage === 0);
          const bar = el("span");
          bar.style.width = `${row.contracts / max * 100}%`;
          track.append(bar);
          const descriptor = stage === 0 ? "Before" : "After";
          const caption = el("dd", `${volume.format(row.contracts)} ${unit} · ${number.format(row.fills)} ${row.fills === 1 ? "fill" : "fills"}`);
          if (row.last_yes_price !== null) caption.append(` · ${price.format(row.last_yes_price * 100)}¢ last Yes`);
          line.append(el("dt", descriptor), caption, track);
          rows.append(line);
        });
        item.append(rows);
      }
      if (index === 3) item.append(el("p", "Axios reported on the published memo three minutes and ten seconds before this post.", "ce-note"));
      list.append(item);
    });
    comparison.replaceChildren(list);
    if (selected.id === "invasion") {
      const history = historical.markets[0];
      const prior = history.windows.slice(0, history.baseline_days);
      const high = Math.max(...prior.map((row) => row.contracts));
      const fill = trade.largest_fill;
      const proof = el("details", null, "ce-chart-table");
      proof.append(el("summary", "What drove the volume after the earlier report"),
        el("p", `The largest of ${prior.length} preceding windows at the same time of day was ${volume.format(high)} shares. The first ten minutes after the report traded ${volume.format(Number(trade.shares_after))} shares. One No sale accounted for ${volume.format(Number(fill.shares))} shares and about ${money.format(Number(fill.gross_usdc))} USDC gross, before fees and cost basis.`),
        el("p", `Direct Yes buys totaled ${money.format(Number(trade.direct_yes_buys_gross_usdc))} USDC. Earlier direct Yes buying met or exceeded that amount in ${history.baseline_days_at_least_as_high} of ${prior.length} windows. The seven observed taker proxies had no exact matches among the 32 early Yes-buying proxies in the separate strike contract.`));
      sourceLinks(proof, [["Same-clock data", resource + "cuba-enforcement-invasion-reference.json"],
        ["Trade and proxy comparison", resource + "cuba-enforcement-invasion-fill.json"],
        ["International Polymarket tape", trade.source]]);
      comparison.append(proof);
    }
  }
  contract.addEventListener("change", draw);
  draw();
}

function attachMemoDisclosure(section, title, contentClass, files, render) {
  const disclosure = el("details", null, "ce-chart-table");
  const content = el("div", null, contentClass);
  disclosure.append(el("summary", title), content);
  section.append(disclosure);
  let started = false;
  disclosure.addEventListener("toggle", async () => {
    if (!disclosure.open || started) return;
    started = true;
    showStatus(content, "Loading the publication comparison…");
    try {
      const records = await Promise.all(files.map(load));
      if (disclosure.isConnected) render(content, records);
    } catch {
      started = false;
      if (disclosure.isConnected) showStatus(content, "The comparison could not load. Close and reopen it to try again.");
    }
  });
}

function renderMemoTrading([study, shortTapes, longTapes, context, archive], through, container) {
  if (through < study.as_of) return;
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-october-trading");
  const heading = el("h3", "Trading around the December 31 Cuba memo");
  heading.id = "ce-cuba-memo-trading";
  section.setAttribute("aria-labelledby", heading.id);
  const subject = study.comparisons.find(({ tape }) => tape.at === study.subject_at);
  const older = study.comparisons.filter(({ tape }) => tape.date < context.subject_week);
  section.append(heading, el("p", "At 5:00:24 p.m. Eastern, the White House posted its seventh action of the week. Kalshi’s eight-action contract still needed one more qualifying item. Two automobile proclamations had appeared that afternoon."));
  container.append(section);
  if (through >= "2027-01-01") attachMemoDisclosure(section, "Compare four public clocks", "ce-memo-public-clocks", [
    "cuba-enforcement-early-report.json", "cuba-ap-dialogue-10.json", "cuba-enforcement-later-post.json",
    "cuba-enforcement-clock-receipt.json", "cuba-enforcement-invasion-fill.json", "cuba-enforcement-invasion-reference.json",
  ], (content, records) => memoClockComparison(content, records, shortTapes));
  attachMemoDisclosure(section, "Compare trading around the earlier AP interview", "ce-memo-dialogue",
    ["cuba-ap-dialogue-memo.json", "cuba-ap-dialogue-10.json", "cuba-ap-dialogue-receipt.json"], memoDialogueComparison);

  const controls = el("div", null, "ce-form4-controls");
  const windowLabel = el("label", "Window on each side");
  const windowSize = el("select");
  windowSize.setAttribute("aria-label", "Window on each side");
  windowSize.append(new Option("10 minutes", "10"), new Option("60 minutes", "60"));
  windowLabel.append(windowSize);
  const comparisonLabel = el("label", "Inspect a publication");
  const comparison = el("select");
  comparison.setAttribute("aria-label", "Inspect a publication");
  comparisonLabel.append(comparison);
  const isolation = el("input");
  isolation.type = "checkbox";
  isolation.checked = true;
  const isolationLabel = el("label", null, "ce-memo-check");
  isolationLabel.append(isolation, "Exclude other publications in the window");
  controls.append(windowLabel, comparisonLabel, isolationLabel);
  const summary = el("p");
  summary.setAttribute("aria-live", "polite");
  const chartBox = el("div", null, "ce-chart ce-october-plot");
  const detail = el("p");
  detail.setAttribute("aria-live", "polite");
  const peers = el("p");
  const clockDetail = el("details", null, "ce-chart-table");
  const clockList = el("ul", null, "ce-venue-windows");
  clockDetail.append(el("summary", "Same-clock trades in the earlier eight-action contracts"), clockList,
    el("p", "These Thursdays match the strike and clock time. The weeks differed in how many actions remained and in whether news arrived near the anchor.", "ce-note"));
  const archiveDetail = el("details", null, "ce-chart-table");
  const archiveList = el("ul", null, "ce-venue-windows");
  archiveDetail.append(el("summary", "Older weeks that reached the eight-action threshold"), archiveList,
    el("p", "The July and September bundles included both the seventh and eighth postings at the same timestamp. On September 17 the eighth posting followed the seventh by 4 minutes and 56 seconds. The memo left the market one action short throughout its first hour.", "ce-note"));
  const marketDetail = el("details", null, "ce-chart-table");
  const marketList = el("ul", null, "ce-venue-windows");
  marketDetail.append(el("summary", "International Polymarket executions"), marketList,
    el("p", "The recovered U.S. departure-contract file ends before this memo’s publication. Toronto’s regular session had already closed.", "ce-note"));
  section.append(controls, summary, chartBox, detail, peers, clockDetail, archiveDetail, marketDetail);

  const prices = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const printPrice = (units) => units === null ? "no execution price" : `${prices.format(units / 100)}¢`;
  const printSize = (row) => `${prices.format(row.contract_hundredths / 100)} contracts across ${number.format(row.fills)} executions`;
  const gap = (row) => row.pre.last_yes_price_units === null || row.post.last_yes_price_units === null
    ? null : Math.abs(row.post.last_yes_price_units - row.pre.last_yes_price_units);
  const clockTime = new Intl.DateTimeFormat("en-US", {timeZone: "America/New_York", timeStyle: "medium"});
  const references = el("details", null, "ce-chart-table");
  const postings = el("ol", null, "ce-licensing-records");
  for (const item of context.postings) {
    const row = el("li");
    row.append(el("strong", filingDate(item.time.slice(0, 10)) + " · " + clockTime.format(new Date(item.time))));
    appendLink(row, item.title, item.source);
    postings.append(row);
  }
  references.append(el("summary", "The week’s White House publications"), postings,
    el("p", "The count comes from the recovered Presidential Actions listing. Kalshi’s rules use the visible publication dates. The memo directs a review of potential liability, subject to law.", "ce-note"));
  section.append(references);
  sourceLinks(section, [
    ["White House memorandum", subject.tape.source], ["Kalshi contract and rules", context.rules_url],
    ["Download the comparison and execution data", resource + "cuba-memo-thresholds.json"],
    ["Download publication and coverage records", resource + "cuba-memo-publications.json"],
  ]);

  function draw() {
    const minutes = Number(windowSize.value);
    const length = minutes * 60;
    const windowOf = (row) => row.windows.find((window) => window.minutes === minutes);
    const target = windowOf(subject);
    const comparable = older.filter((row) => {
      const window = windowOf(row);
      return window && (!isolation.checked || !window.has_other_publication);
    });
    const saved = comparison.value;
    comparison.replaceChildren(new Option("December 31 · Cuba memo", String(subject.tape.at)));
    for (const { tape } of comparable) {
      comparison.append(new Option(`${formatDay(tape.date)} · ${tape.title}`, String(tape.at)));
    }
    if ([...comparison.options].some((option) => option.value === saved)) comparison.value = saved;
    const selected = [subject, ...comparable].find(({ tape }) => String(tape.at) === comparison.value) ?? subject;
    const selectedWindow = windowOf(selected);
    const at = selected.tape.at;
    const x = (seconds) => 53 + (seconds + length) * 279 / (length * 2);
    const y = (units) => 124 - 98 * units / 10000;
    const chart = svg("svg", { viewBox: "0 0 360 158", role: "img", "aria-label": "Executed YES prices around the selected publication" });
    for (const units of [0, 5000, 10000]) {
      chart.append(svg("line", { x1: 52, x2: 335, y1: y(units), y2: y(units), class: "ce-axis-rule" }));
      chart.append(svg("text", { x: 45, y: y(units) + 3, "text-anchor": "end" }, printPrice(units)));
    }
    chart.append(svg("line", { x1: x(0), x2: x(0), y1: 22, y2: 125, class: "ce-october-range" }));
    for (const [seconds, label] of [[-length, `−${minutes} min`], [0, "Publication"], [length, `+${minutes} min`]]) {
      chart.append(svg("text", { x: x(seconds), y: 146, "text-anchor": "middle" }, label));
    }
    for (const fill of selected.tape.executions) {
      if (fill.at < at - length || fill.at >= at + length) continue;
      chart.append(svg("circle", { cx: x(fill.at - at), cy: y(fill.yes_price_units),
        r: 2.25, class: "ce-october-close", "data-release": String(fill.at >= at) }));
    }
    chartBox.replaceChildren(chart);
    summary.textContent = `In the first ${minutes} minutes after the Cuba memo, the weekly contract traded ${printSize(target.post)}. Its last YES price moved from ${printPrice(target.pre.last_yes_price_units)} before publication to ${printPrice(target.post.last_yes_price_units)} after it.`;
    if (target.has_other_publication) {
      summary.append(" The preceding hour includes both automobile proclamations.");
    }
    const tapeDescription = selected === subject
      ? `The eight-action contract traded ${printSize(selectedWindow.pre)} before publication. `
      : `The selected tape covers a contract for at least ${selected.tape.threshold} actions. ${printSize(selectedWindow.pre)} before publication and ${printSize(selectedWindow.post)} after. `;
    detail.replaceChildren(tapeDescription);
    appendLink(detail, "Publication", selected.tape.source);
    detail.append(" · ");
    appendLink(detail, "Exchange tape", selected.tape.trades_source);
    const asLarge = comparable.filter((row) => windowOf(row).post.contract_hundredths >= target.post.contract_hundredths).length;
    const paired = comparable.filter((row) => gap(windowOf(row)) !== null);
    const asLargePrice = paired.filter((row) => gap(windowOf(row)) >= gap(target)).length;
    peers.textContent = `${asLarge} of ${comparable.length} earlier publications matched or exceeded the memo’s subsequent volume. ${asLargePrice} of ${paired.length} with executions on both sides matched or exceeded its price move. None of the six weeks in this sample reached seven postings.`;
    clockList.replaceChildren(...context.same_clock.map((row) => {
      const [before, after] = row.windows[String(minutes)];
      const item = el("li");
      appendLink(item, filingDate(row.anchor.slice(0, 10)), row.pages[0].url);
      item.append(el("span", `${prices.format(Number(before.contracts))} contracts before · ${prices.format(Number(after.contracts))} after`));
      return item;
    }));
    archiveList.replaceChildren(...archive.comparisons.filter(({ tape }) => tape.at < archive.subject_at).map((row) => {
      const item = el("li");
      appendLink(item, filingDate(row.tape.date), row.tape.trades_source);
      const window = windowOf(row);
      item.append(el("span", window ? printSize(window.post) + " after the seventh posting" : "Exchange window unavailable"));
      return item;
    }));
    const crossVenue = minutes === 10 ? shortTapes : longTapes;
    marketList.replaceChildren(...crossVenue.markets.filter((market) => market.venue === "Polymarket international").map((market) => {
      const [, before, after] = market.windows;
      const item = el("li");
      appendLink(item, market.title, market.source);
      item.append(el("span", `${prices.format(before.contracts)} contracts before · ${prices.format(after.contracts)} after`));
      return item;
    }));
  }
  for (const input of [windowSize, comparison, isolation]) input.addEventListener("change", draw);
  draw();
}

function renderSherrittMay([clock, ranks, benchmark, shorts], through, container) {
  if (through < clock.start) return;
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-october-trading");
  const heading = el("h3", "Sherritt trading around the May sanctions and Gillon proposal");
  heading.id = "ce-sherritt-may-trading";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  const dateLabel = el("label", "Inspect date");
  const day = el("select");
  day.setAttribute("aria-label", "Inspect date");
  dateLabel.append(day);
  const marketLabel = el("label", "Market");
  const market = el("select");
  market.setAttribute("aria-label", "Market");
  market.append(new Option("Toronto · CAD", "0"), new Option("U.S. OTC · USD", "1"));
  marketLabel.append(market);
  const measureLabel = el("label", "Measure");
  const measure = el("select");
  measure.setAttribute("aria-label", "Measure");
  measure.append(new Option("Closing price and daily range", "price"), new Option("Reported share volume", "volume"));
  measureLabel.append(measure);
  const controls = el("div", null, "ce-form4-controls");
  controls.append(marketLabel, measureLabel, dateLabel);
  const plot = el("div", null, "ce-chart ce-october-plot");
  const result = el("div");
  result.setAttribute("aria-live", "polite");
  const cutoff = through < clock.end ? through : clock.end;
  const disclosures = clock.disclosures.filter((record) => record.date <= cutoff && (record.published ?? record.date) <= through);
  const fileByDay = new Map(shorts.us_sessions.filter(({ record }) => record.published <= through)
    .map((row) => [row.record.day, row]));
  const inspectedDates = [...new Set([
    ...clock.venues.flatMap((venue) => venue.sessions.map((row) => row.date)),
    ...disclosures.map((record) => record.date),
    ...[...fileByDay.keys()].filter((date) => date < "2026-05-23"),
  ])].filter((date) => date >= clock.start && date <= cutoff).sort();
  day.append(...inspectedDates.map((date) => new Option(filingDate(date), date)));
  day.value = inspectedDates.includes("2026-05-20") ? "2026-05-20" : inspectedDates.at(-1);
  if (through >= "2026-05-20") {
    section.append(el("p", "Sherritt’s site timestamps the Gillon announcement at 8:30:55 a.m. Eastern on May 20. The Toronto halt took effect at 8:33 a.m., before the regular session. Neither price feed has a May 20 quote."));
  }
  section.append(controls, plot, result);

  const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const compactVolume = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
  const axisPrice = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const printDay = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const printTime = new Intl.DateTimeFormat("en-US", { timeZone: "America/Toronto", timeStyle: "medium" });
  const milliseconds = (date) => Date.parse(date + "T00:00:00Z");
  const totalDays = Math.max(86400000, milliseconds(cutoff) - milliseconds(clock.start));
  const x = (date) => 67 + 270 * (milliseconds(date) - milliseconds(clock.start)) / totalDays;

  function draw() {
    const index = Number(market.value);
    const venue = clock.venues[index];
    const volumes = measure.value === "volume";
    const price = new Intl.NumberFormat("en-US", { style: "currency", currency: venue.currency, currencyDisplay: "code",
      minimumFractionDigits: 2, maximumFractionDigits: 4 });
    const printValue = (value) => volumes ? compactVolume.format(value) : axisPrice.format(value / 1e6);
    const quotes = venue.sessions.filter(({ date }) => date <= cutoff);
    const max = Math.max(...quotes.map((row) => volumes ? row.volume_shares : row.high_microunits));
    const min = volumes ? 0 : Math.min(...quotes.map((row) => row.low_microunits));
    const y = (value) => 115 - 85 * (value - min) / Math.max(1, max - min);
    const chart = svg("svg", { viewBox: "0 0 360 150", role: "img",
      "aria-label": `${venue.symbol} ${volumes ? "reported share volume" : "closing prices and daily ranges"}` });
    if (cutoff >= "2026-05-20") {
      const gapStart = x("2026-05-20");
      const gapWidth = x(cutoff) - gapStart;
      chart.append(svg("rect", { x: gapStart, y: 21,
        width: Math.max(1, gapWidth), height: 95, class: "ce-sherritt-chart-gap" }));
      if (gapWidth > 110) {
        chart.append(svg("text", { x: gapStart + gapWidth / 2, y: 72, "text-anchor": "middle" }, "No daily quotes"));
      }
    }
    for (const value of new Set([min, max])) {
      chart.append(svg("line", { x1: 64, x2: 343, y1: y(value), y2: y(value), class: "ce-axis-rule" }));
      chart.append(svg("text", { x: 60, y: y(value) + 3, "text-anchor": "end" }, printValue(value)));
    }
    chart.append(svg("line", { x1: x(day.value), x2: x(day.value), y1: 19, y2: 119, class: "ce-october-range" }));
    for (const quote of quotes) {
      const center = x(quote.date);
      const active = String(quote.date === day.value);
      const release = String(quote.date === clock.event);
      if (volumes) {
        chart.append(svg("rect", { x: center - 1.7, y: y(quote.volume_shares), width: 3.4,
          height: 115 - y(quote.volume_shares), class: "ce-october-volume", "data-picked": active, "data-release": release }));
      } else {
        chart.append(svg("line", { x1: center, x2: center, y1: y(quote.low_microunits), y2: y(quote.high_microunits), class: "ce-october-range" }));
        chart.append(svg("circle", { cx: center, cy: y(quote.close_microunits), r: active === "true" ? 4 : 2.4,
          class: "ce-october-close", "data-picked": active, "data-release": release }));
      }
    }
    const ticks = [...new Set([clock.start, clock.event, "2026-05-20", cutoff])]
      .filter((date) => date <= cutoff);
    let lastTick = -Infinity;
    for (const date of ticks) {
      if (x(date) - lastTick < 39) continue;
      chart.append(svg("text", { x: x(date), y: 139, "text-anchor": "middle" }, printDay.format(milliseconds(date))));
      lastTick = x(date);
    }
    chart.addEventListener("click", (event) => {
      const bounds = chart.getBoundingClientRect();
      const point = 360 * (event.clientX - bounds.left) / bounds.width;
      day.value = inspectedDates.reduce((closest, candidate) =>
        Math.abs(x(candidate) - point) < Math.abs(x(closest) - point) ? candidate : closest);
      draw();
    });
    plot.replaceChildren(chart);

    const quote = quotes.find(({ date }) => date === day.value);
    const finra = fileByDay.get(day.value);
    const filing = el("p");
    if (finra) {
      const message = finra.record.total === null
        ? "The FINRA OTC file contains no SHERF row for this date. "
        : `FINRA reports ${number.format(finra.record.short)} short-marked shares out of ${number.format(finra.record.total)} (${(finra.marked_millipct / 1000).toFixed(3)}%). `;
      filing.append(message);
      appendLink(filing, "FINRA daily file", finra.record.source);
    }
    const priceReport = quote
      ? `Opened at ${price.format(quote.open_microunits / 1e6)}, closed at ${price.format(quote.close_microunits / 1e6)}, and traded ${number.format(quote.volume_shares)} reported shares.`
      : index === 0 && day.value === "2026-05-18"
        ? "Toronto was closed for Victoria Day."
        : "The price feed has no quote for this date.";
    result.replaceChildren(el("p", priceReport));
    if (finra) result.append(filing);
    if (day.value === clock.event) {
      const rank = ranks.listings[index];
      const earlier = rank.earlier_windows.filter((row) => row.both_closes_inside_range);
      const asLarge = earlier.filter((row) => Math.abs(row.close_change_pct) >= Math.abs(rank.close_change_pct)).length;
      result.append(el("p", `The close moved ${signed.format(rank.close_change_pct)}%. ${rank.prior_volume_at_least} of ${rank.prior_quoted_sessions} earlier quoted sessions matched that day’s volume or exceeded it. ${asLarge} of ${earlier.length} earlier adjacent quoted returns were as large in absolute terms.`));
    }
  }
  for (const input of [market, measure, day]) input.addEventListener("change", draw);
  draw();
  if (through >= clock.event) {
    const comparisons = el("details", null, "ce-chart-table");
    const fit = el("select");
    const fitLabel = el("label", "Pre-order training model");
    fit.append(...benchmark.fits.map((row, index) => new Option(
      `${row.training_returns} sessions · ${row.factors === 2 ? "metals and broad market" : "metals"}`, String(index))));
    fitLabel.append(fit);
    const forecast = el("p");
    forecast.setAttribute("aria-live", "polite");
    const renderForecast = () => {
      const row = benchmark.fits[Number(fit.value)];
      forecast.textContent = `The model expected ${signed.format(row.first_expected_pct)}% on May 7. Sherritt’s return was ${signed.format(row.first_difference_pp)} percentage points from that estimate.`;
    };
    fit.addEventListener("change", renderForecast);
    renderForecast();
    const earlier = benchmark.rolling[0];
    comparisons.append(el("summary", "May 7 return models"), fitLabel, forecast,
      el("p", `The training cutoff is April 30, before the sanctions order. The 60-session two-factor model had ${earlier.earlier_abs_at_least} of ${earlier.earlier.length} comparably large one-session gaps in the earlier rolling fits. The gap measures an unusual move without assigning it to a particular cause or trader.`, "ce-note"));
    section.append(comparisons);
  }
  const positions = shorts.positions.filter((row) => row.published <= through);
  if (positions.length) {
    const detail = el("details", null, "ce-chart-table");
    const list = el("ol", null, "ce-licensing-records");
    for (const row of positions) {
      const item = el("li");
      item.append(el("strong", filingDate(row.day)));
      appendLink(item, `${number.format(row.shares)} reported shares short`, row.source);
      item.append(el("small", `Published ${filingDate(row.published)}`));
      list.append(item);
    }
    detail.append(el("summary", "Canadian outstanding short positions"), list,
      el("p", "These are snapshots of open positions. The April and May Canadian files on trades marked short could not be verified.", "ce-note"));
    section.append(detail);
  }
  if (disclosures.length) {
    const detail = el("details", null, "ce-chart-table");
    const list = el("ol", null, "ce-licensing-records ce-october-clock");
    for (const row of disclosures) {
      const item = el("li");
      const label = filingDate(row.date);
      item.append(el("strong", row.time ? label + " · " + printTime.format(new Date(row.time)) : label));
      appendLink(item, row.title, row.source);
      item.append(el("small", row.detail));
      list.append(item);
    }
    detail.append(el("summary", "Announcement and exchange clock · Eastern time"), list);
    section.append(detail);
  }
  if (through >= clock.end) {
    const pauseFiles = [...fileByDay.values()].filter(({ record }) => record.day >= "2026-05-20");
    const missing = pauseFiles.filter(({ record }) => record.total === null).length;
    section.append(el("p", `${missing} of ${pauseFiles.length} checked FINRA files from May 20 through July 10 lack a SHERF row. The U.S. price feed reports 94,000 shares on July 10, so missing FINRA rows cannot establish that trading stopped.`, "ce-note"));
  }
  if (through >= "2026-05-20") {
    const proposedWarrant = el("a", "Trace the proposed warrant in 3D");
    proposedWarrant.href = `?case=cuba&entity=sherritt&item=gillon-warrant&through=${through}`;
    section.append(proposedWarrant);
  }
  sourceLinks(section, [
    ["Toronto price history", clock.venues[0].source], ["U.S. OTC price history", clock.venues[1].source],
    ["FINRA coverage", "https://www.finra.org/sites/default/files/2019-07/information-notice-051019.pdf"],
    ["Download the release clock and market data", resource + "sherritt-may-clock.json"],
  ]);
}

function renderOctoberTrading([market, benchmark, clock], through, container) {
  const quoteSeries = market.listings[0];
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-october-trading");
  const heading = el("h3", "Sherritt trading around the October license release");
  heading.id = "ce-sherritt-october-trading";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < quoteSeries.baseline.date) {
    section.append(el("p", "The first session in this display is October 19, 2026."));
    return;
  }

  const quotes = [quoteSeries.baseline, ...quoteSeries.followup.map(({ session }) => session)]
    .filter(({ date }) => date <= through);
  const cents = new Intl.NumberFormat("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  const price = (value) => `C$${cents.format(value / 1e6)}`;
  const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const event = quoteSeries.reopening;
  if (through >= event.date) {
    const rank = quoteSeries.earlier_windows.filter(({ close_change_pct: move }) =>
      Math.abs(move) >= Math.abs(quoteSeries.close_change_pct)).length;
    section.append(el("p", `Sherritt closed at ${price(event.close_microunits)} on October 20, ${signed.format(quoteSeries.close_change_pct)}% from the previous close. ${number.format(quoteSeries.prior_volume_at_least)} of ${number.format(quoteSeries.prior_quoted_sessions)} earlier sessions matched or exceeded its displayed volume. ${number.format(rank)} of ${number.format(quoteSeries.earlier_windows.length)} earlier returns were at least as large in absolute terms.`));
  }

  const filters = el("div", null, "ce-form4-controls");
  const seriesLabel = el("label", "Chart measure");
  const series = el("select");
  series.append(new Option("Closing price and daily range", "price"), new Option("Reported share volume", "volume"));
  seriesLabel.append(series);
  const sessionLabel = el("label", "Toronto trading date");
  const session = el("select");
  session.append(...quotes.map(({ date }) => new Option(filingDate(date), date)));
  session.value = through >= event.date ? event.date : quotes.at(-1).date;
  sessionLabel.append(session);
  filters.append(seriesLabel, sessionLabel);
  const plot = el("div", null, "ce-chart ce-october-plot");
  const readout = el("dl", null, "ce-audit-figures");
  readout.setAttribute("aria-live", "polite");
  const detail = el("details", null, "ce-chart-table");
  detail.append(el("summary", "Expected-return comparisons"));
  const modelLabel = el("label", "Training sample and controls");
  const model = el("select");
  for (const [index, fit] of benchmark.fits.entries()) {
    model.append(new Option(`${fit.training_returns} sessions · ${fit.factors === 2 ? "metals and broad market" : "metals"}`, String(index)));
  }
  modelLabel.append(model);
  const modelResult = el("p");
  modelResult.setAttribute("aria-live", "polite");
  detail.append(modelLabel, modelResult, el("p", "These forecasts use data through October 16. They compare daily closes under three specifications. The dates and filing times do not identify which news moved an individual trade.", "ce-note"));

  function draw() {
    const volume = series.value === "volume";
    const top = volume ? Math.max(...quotes.map(({ volume_shares: shares }) => shares)) : Math.max(...quotes.map(({ high_microunits: high }) => high));
    const bottom = volume ? 0 : Math.min(...quotes.map(({ low_microunits: low }) => low));
    const y = (value) => 115 - 90 * (value - bottom) / Math.max(1, top - bottom);
    const x = (index) => 68 + 265 * (index + 0.5) / quotes.length;
    const chart = svg("svg", { viewBox: "0 0 360 148", role: "img",
      "aria-label": volume ? "Reported Sherritt share volume by date" : "Sherritt closing prices and daily ranges in Canadian dollars" });
    for (const value of [bottom, top]) {
      chart.append(svg("line", {x1: 64, x2: 344, y1: y(value), y2: y(value), class: "ce-axis-rule"}));
      chart.append(svg("text", {x: 60, y: y(value) + 4, "text-anchor": "end"}, volume ? number.format(value) : price(value)));
    }
    if (!volume && quotes.length > 1) {
      chart.append(svg("polyline", { points: quotes.map(({ close_microunits: close }, index) => `${x(index)},${y(close)}`).join(" "), class: "ce-short-position-line" }));
    }
    for (const [index, quote] of quotes.entries()) {
      const center = x(index);
      const active = String(quote.date === session.value);
      const release = String(quote.date === event.date);
      if (volume) {
        chart.append(svg("rect", {x: center - 10, y: y(quote.volume_shares), width: 20, height: 115 - y(quote.volume_shares),
          class: "ce-october-volume", "data-picked": active, "data-release": release}));
      } else {
        chart.append(svg("line", {x1: center, x2: center, y1: y(quote.low_microunits), y2: y(quote.high_microunits), class: "ce-october-range"}));
        chart.append(svg("circle", {cx: center, cy: y(quote.close_microunits), r: active === "true" ? 5 : 3.5,
          class: "ce-october-close", "data-picked": active, "data-release": release}));
      }
      chart.append(svg("text", {x: center, y: 139, "text-anchor": "middle"}, formatDay(quote.date)));
    }
    plot.replaceChildren(chart);
    const picked = quotes.find(({ date }) => date === session.value);
    readout.replaceChildren(...[
      ["Open", price(picked.open_microunits)], ["Daily range", `${price(picked.low_microunits)} to ${price(picked.high_microunits)}`],
      ["Close", price(picked.close_microunits)], ["Reported shares", number.format(picked.volume_shares)],
    ].map(([name, value]) => {
      const entry = el("div");
      entry.append(el("dt", name), el("dd", value));
      return entry;
    }));
    const expected = benchmark.fits[Number(model.value)].windows.find(({ date }) => date === picked.date);
    modelResult.textContent = expected ? `${filingDate(picked.date)} · Expected daily return ${signed.format(expected.daily_expected_pct)}%. The observed return was ${signed.format(expected.daily_difference_pp)} percentage points from that estimate.`
      : "The October 19 comparison day precedes the modeled event window.";
  }
  for (const input of [series, session, model]) input.addEventListener("change", draw);
  section.append(filters, plot, readout);
  if (through >= event.date) section.append(detail);
  draw();

  if (through >= clock.date) {
    const log = el("details", null, "ce-chart-table");
    const times = el("ol", null, "ce-licensing-records ce-october-clock");
    const printTime = new Intl.DateTimeFormat("en-US", { timeZone: clock.time_zone, timeStyle: "medium" });
    for (const record of clock.records) {
      const line = el("li");
      const stamp = el("time", printTime.format(new Date(record.timestamp)));
      stamp.dateTime = record.timestamp;
      line.append(stamp);
      appendLink(line, record.label, record.source);
      line.append(el("small", record.basis));
      times.append(line);
    }
    log.append(el("summary", "October 20 disclosure times · Eastern daylight time"), times,
      el("p", "Toronto’s regular session ended at 4 p.m. The exchange also offers an extended session at the regular closing price under separate rules.", "ce-note"));
    section.append(log);
    const graph = el("a", "Trace the license in 3D");
    graph.href = `?case=cuba&entity=sherritt&item=lobby-license&through=${through}`;
    section.append(graph);
    if (through >= market.capture_date) {
      const coverage = el("p", clock.coverage.sedi + " ", "ce-note");
      appendLink(coverage, "Official SEDI search", clock.coverage.sedi_source);
      section.append(coverage);
    }
    sourceLinks(section, [["Toronto price history", quoteSeries.source], ["Download daily comparisons", resource + "sherritt-october-sessions.json"]]);
  }
}

function renderShortExposure(audit, through, container, october = false) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-short-exposure");
  const heading = el("h3", october ? "Short positions and marked trades around the October release" : "Sherritt short positions and marked trades");
  heading.id = october ? "ce-sherritt-october-shorts" : "ce-short-exposure";
  section.setAttribute("aria-labelledby", heading.id);
  const controls = el("div", null, "ce-register-actions");
  const output = el("div");
  section.append(heading, controls, output);
  container.append(section);

  function showPositions() {
    const sets = new Map([
      ["S", "Sherritt · Canada"],
      ["SHERF", "Sherritt · U.S. OTC"],
      ["FM", "First Quantum · Canada"],
      ["LUN", "Lundin Mining · Canada"],
    ]);
    const visible = audit.positions.filter((record) => record.published <= through);
    const available = [...sets].filter(([symbol]) => visible.some((record) => record.symbol === symbol));
    if (!available.length) {
      output.append(el("p", "No reviewed short position was available by this date.", "ce-note"));
      return;
    }
    const filters = el("div", null, "ce-form4-controls");
    const securityLabel = el("label", "Security");
    const security = el("select");
    security.setAttribute("aria-label", "Security");
    for (const [symbol, label] of available) security.add(new Option(label, symbol));
    const sessionLabel = el("label", "Position date");
    const session = el("select");
    session.setAttribute("aria-label", "Position date");
    securityLabel.append(security);
    sessionLabel.append(session);
    filters.append(securityLabel, sessionLabel);
    const plot = el("div", null, "ce-chart ce-short-plot");
    const result = el("p");
    result.setAttribute("aria-live", "polite");
    const sources = el("p", null, "ce-note");
    output.append(filters, plot, result, sources);
    function draw() {
      const rows = visible.filter((row) => row.symbol === security.value);
      const selected = rows.find((row) => row.day === session.value);
      const graph = svg("svg", { viewBox: "0 0 360 150", role: "img",
        "aria-label": `${sets.get(security.value)} shares short over the available reporting dates` });
      const limit = Math.max(1, ...rows.map((row) => row.shares));
      const times = rows.map((row) => Date.parse(row.day));
      const start = times[0];
      const span = Math.max(1, times.at(-1) - start);
      const x = (index) => 46 + 296 * (times[index] - start) / span;
      const y = (value) => 121 - 101 * value / limit;
      for (const value of [0, limit]) {
        graph.append(svg("line", {x1: 46, y1: y(value), x2: 342, y2: y(value), class: "ce-axis-rule"}));
        graph.append(svg("text", {x: 40, y: y(value) + 4, "text-anchor": "end"}, value ? `${(value / 1e6).toFixed(2)}M` : "0"));
      }
      const path = rows.map((row, index) => `${index ? "L" : "M"}${x(index)},${y(row.shares)}`).join(" ");
      graph.append(svg("path", {d: path, class: "ce-short-position-line"}));
      rows.forEach((row, index) => graph.append(svg("circle", {
        cx: x(index), cy: y(row.shares), r: row === selected ? 4.8 : 2,
        class: row === selected ? "ce-short-position-active" : "ce-short-position-dot",
      })));
      for (const index of new Set([0, rows.length - 1])) {
        graph.append(svg("text", {x: x(index), y: 144, "text-anchor": index === 0 ? "start" : "end"}, formatDay(rows[index].day)));
      }
      plot.replaceChildren(graph);
      const change = new Intl.NumberFormat("en-US", { signDisplay: "always" }).format(selected.reported_change);
      result.textContent = `${selected.day} · ${number.format(selected.shares)} shares short · ${change} from the prior report` +
        (october ? ` · Published ${filingDate(selected.published)}` : "");
      sources.replaceChildren();
      appendLink(sources, selected.market === "CA-CIRO" ? "CIRO position report" : "FINRA positions via ChartExchange", selected.source);
      if (selected.market === "US-OTC") {
        sources.append(" · ");
        appendLink(sources, "FINRA release calendar", "https://www.finra.org/filing-reporting/regulatory-filing-systems/short-interest");
      }
    }
    function pickSecurity() {
      const rows = visible.filter((row) => row.symbol === security.value);
      session.replaceChildren(...rows.map((row) => new Option(row.day, row.day)));
      session.value = rows.at(-1).day;
      draw();
    }
    security.addEventListener("change", pickSecurity);
    session.addEventListener("change", draw);
    pickSecurity();
    if (!october && through >= audit.through) {
      output.append(el("p", "The latest Canadian and U.S. positions reviewed are dated December 15. The U.S. calendar lists January 12 for publication of its December 31 positions.", "ce-note"));
    }
  }

  function showCanada() {
    const rows = audit.ca_flows.filter(({ reported }) => reported.published <= through && reported.symbol === "S");
    if (!rows.length) {
      output.append(el("p", "No reviewed Canadian trading summary was available by this date.", "ce-note"));
      return;
    }
    const filters = el("div", null, "ce-form4-controls");
    const label = el("label", "Canadian reporting period");
    const period = el("select");
    period.setAttribute("aria-label", "Canadian reporting period");
    for (const { reported } of rows) period.add(new Option(`${reported.begin} to ${reported.end}`, reported.end));
    label.append(period);
    filters.append(label);
    period.value = rows.at(-1).reported.end;
    const summary = el("p");
    summary.setAttribute("aria-live", "polite");
    const sources = el("p", null, "ce-note");
    function draw() {
      const row = rows.find(({ reported }) => reported.end === period.value);
      const { reported, corrections } = row;
      const applicable = corrections.filter(({ published }) => published <= through);
      const marked = reported.marked_shares + applicable.reduce((sum, { change }) => sum + change, 0);
      summary.textContent = `${number.format(marked)} shares marked short · ${(reported.marked_millipct / 1000).toFixed(3)}% of volume in the original summary`;
      if (october) summary.append(" · Published " + filingDate(reported.published));
      sources.replaceChildren();
      appendLink(sources, "CIRO trading summary", reported.source);
      for (const correction of applicable) {
        sources.append(" · ");
        appendLink(sources, "Trade marker correction", correction.source);
      }
    }
    period.addEventListener("change", draw);
    output.append(filters, summary, sources,
      el("p", "Canada reports half-month totals across monitored markets. The share count includes the marker corrections available by the selected date. The percentage comes from the original summary.", "ce-note"));
    draw();
  }

  function showUnitedStates() {
    const visible = audit.us_sessions.filter(({ record }) => record.published <= through);
    const earlier = visible.filter(({ record }) => record.day < audit.event_date);
    const reported = earlier.filter(({ record }) => record.total !== null);
    const days = visible.filter(({ record }) => record.day >= audit.event_date);
    if (!visible.length) {
      output.append(el("p", "No reviewed U.S. OTC trading file was available by this date.", "ce-note"));
      return;
    }
    const month = october ? "October" : "December";
    output.append(el("p", `FINRA files report SHERF on ${reported.length} of ${earlier.length} earlier ${month} sessions. A missing row stays missing.`));
    if (!days.length) output.append(el("p", october ? "The date window ends before the October 20 trading file." : "The date window ends before the first post-strike trading file.", "ce-note"));
    const list = el("ul", null, "ce-venue-windows");
    for (const { record, marked_millipct, earlier_at_least_as_many_short, earlier_at_least_as_high_share } of days) {
      const item = el("li");
      item.append(el("strong", record.day));
      if (record.total === null) {
        item.append(el("span", "No SHERF row"));
      } else {
        item.append(el("span", `${number.format(record.short)} of ${number.format(record.total)} · ${(marked_millipct / 1000).toFixed(2)}%`));
        item.append(el("small", `${earlier_at_least_as_many_short} earlier sessions reached this share count. ${earlier_at_least_as_high_share} reached this proportion.`));
        const track = el("span", null, "ce-venue-track");
        track.setAttribute("aria-hidden", "true");
        const fill = el("span");
        fill.style.width = `${marked_millipct / 1000}%`;
        track.append(fill);
        item.append(track);
      }
      const link = el("small");
      appendLink(link, "FINRA daily file", record.source);
      item.append(link);
      list.append(item);
    }
    const details = el("details");
    details.append(el("summary", `Earlier ${month} sessions`));
    const comparison = el("ul", null, "ce-venue-windows");
    for (const { record, marked_millipct } of earlier) {
      const row = el("li");
      row.append(el("strong", record.day), el("span", record.total === null ? "No SHERF row" :
        `${number.format(record.short)} of ${number.format(record.total)} · ${(marked_millipct / 1000).toFixed(2)}%`));
      comparison.append(row);
    }
    details.append(comparison);
    output.append(list, details,
      el("p", "The ORF files describe regular-hours reported trades. They give no trader identities, closing transactions or open positions.", "ce-note"));
  }

  const views = [["Positions", showPositions], ["Canada trades", showCanada], ["U.S. OTC trades", showUnitedStates]];
  const buttons = views.map(([label]) => el("button", label));
  function selectView(index) {
    buttons.forEach((button, order) => button.setAttribute("aria-pressed", String(order === index)));
    output.replaceChildren();
    views[index][1]();
  }
  buttons.forEach((button, index) => {
    button.type = "button";
    button.addEventListener("click", () => selectView(index));
  });
  controls.append(...buttons);
  selectView(0);
}

function renderAdviserRegister(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit");
  const heading = el("h3", "Who gets paid at 1789 Capital?");
  heading.id = "ce-adviser-register";
  section.append(heading);
  section.setAttribute("aria-labelledby", heading.id);
  container.append(section);

  const snapshot = audit.measurement;
  const dollars = (value) => "US$" + number.format(value);
  if (through >= snapshot.published) {
    section.append(
      el("p", "The August 11 brochure identifies Omeed Malik and Christopher Buskirk as the adviser’s ultimate majority owners and control persons. Part 1 lists Trump Jr. in an advisory-affiliate disclosure."),
      el("p", `The ${snapshot.funds.length} private fund entries sum to ${dollars(audit.fund_total_usd)}, matching the adviser’s regulatory asset total. The brochure dates that total’s components to ${snapshot.assets_measured}.`),
    );
    const links = el("p", null, "ce-note");
    appendLink(links, "Search the August Form ADV", "?case=cuba&view=documents&document=fund-1789-adv");
    appendLink(links, " · Read the fee brochure", snapshot.brochure_url);
    section.append(links);
    section.append(el("p", `The brochure describes management fees of up to ${snapshot.management_fee_limit_bp / 100}% a year on commitments during the investment period and up to the same rate on invested capital afterward. Carry depends on each fund’s governing agreement. Trump Jr.’s allocation and actual payments remain unknown.`));

    const controls = el("div", null, "ce-form4-controls");
    const label = el("label", "Private fund");
    const choice = el("select");
    for (const fund of snapshot.funds) {
      choice.add(new Option(fund.name, fund.private_fund_id));
    }
    choice.value = snapshot.fund_under_review;
    label.append(choice);
    controls.append(label);
    const details = el("div");
    details.setAttribute("aria-live", "polite");
    function showFund() {
      const fund = snapshot.funds.find(({ private_fund_id }) => private_fund_id === choice.value);
      const fields = el("dl", null, "ce-audit-figures");
      for (const [title, value] of [
        ["Gross assets", dollars(fund.gross_assets_usd)],
        ["Approximate beneficial owners", number.format(fund.beneficial_owners)],
        ["Adviser and related persons", `${fund.related_person_pct}% approximate ownership`],
      ]) {
        const entry = el("div");
        entry.append(el("dt", title), el("dd", value));
        fields.append(entry);
      }
      const receipt = el("p", `SEC private fund ${fund.private_fund_id} · Form D file ${fund.form_d_file} · `, "ce-note");
      appendLink(receipt, "Read the filing entry", `${snapshot.adv_url}#page=${fund.page}`);
      details.replaceChildren(fields, receipt);
      if (fund.private_fund_id === snapshot.fund_under_review) {
        details.append(el("p", "The similarly sized Polymarket investment was reported separately. A holdings schedule or the issuer’s stock ledger would identify the investment vehicle."));
      }
    }
    choice.addEventListener("change", showFund);
    section.append(controls, details);
    showFund();
  } else {
    section.append(el("p", "The ownership, fees and fund register appear when the August 11, 2026 amendment enters the date window.", "ce-note"));
  }

  const filings = audit.offerings.filter(({ published }) => published <= through);
  if (!filings.length) return;
  const foot = el("details");
  foot.append(el("summary", "Pacific Alliance Special Situations offering notices"));
  const notices = el("ul", null, "ce-platform-stages");
  for (const filing of filings) {
    const item = el("li");
    const firstSale = filing.first_sale_pending ? "First sale pending. " : "";
    item.append(el("p", `${filing.published} · ${firstSale}${dollars(filing.amount_sold_usd)} sold, ${filing.investors} investors in that offering.`));
    appendLink(item, "SEC notice", filing.url);
    if (filing.transcription_url) appendLink(item, " · Sales transcription", filing.transcription_url);
    notices.append(item);
  }
  foot.append(notices);
  if (through >= snapshot.published) {
    foot.append(el("p", "The older notices count offering sales and investors. The later Form ADV measures fund gross assets and approximate beneficial owners.", "ce-note"));
  }
  section.append(foot);
}

function renderFeeReceipts(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit");
  const heading = el("h3", "What traders paid on the Cuba strike market");
  heading.id = "ce-market-fees";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < audit.as_of) {
    section.append(el("p", `The Polygon settlement comparison was compiled on ${formatDay(audit.as_of)}.`, "ce-note"));
    return;
  }

  const routes = audit.markets.find(({ id }) => id === "strike");
  const intervals = [
    ["pre-impact", "Before reported impact"],
    ["impact-to-announcement", "Impact to public announcement"],
    ["post-announcement", "Announcement to settlement"],
  ].map(([stage, label]) => [label, routes.windows.find((row) => row.stage === stage)]);
  const display = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 });
  const amount = (micros) => `${display.format(micros / 1_000_000)} pUSD`;
  const total = intervals.reduce((sum, [, row]) => sum + row.charge, 0);
  const receipts = intervals.reduce((sum, [, row]) => sum + row.count, 0);
  const charged = intervals.reduce((sum, [, row]) => sum + row.charged_transactions, 0);
  section.append(
    el("p", `Exchange receipts record ${amount(total)} in gross fees across ${charged} of the ${receipts} settlements reviewed. Every charged fill carried an app-routing code. Polymarket’s December 31 market settings showed no market fee schedule.`),
    el("p", "Two charged fills carried the code Polymarket identifies as MetaMask. They cost 8.00 pUSD before the reported impact and 250.741518 pUSD after the public announcement. MetaMask says it shares its 4% transaction fee with Polymarket. The split and any investor distribution remain unknown.")
  );
  const scenario = audit.metamask_scenario;
  section.append(el("p", `MetaMask’s December 31 mobile settings specify ${scenario.config.metamask_rate_bps / 100}% for MetaMask and ${scenario.config.provider_rate_bps / 100}% for Polymarket. Applying those settings to the two fills would allocate about ${(scenario.provider_micropusd / 1_000_000).toFixed(2)} pUSD to Polymarket. The receipts give the gross fees, and the eventual payout remains unverified.`));
  const switches = el("div", null, "ce-form4-controls");
  const label = el("label", "Settlement window");
  const choice = el("select");
  intervals.forEach(([name], index) => choice.add(new Option(name, String(index))));
  label.append(choice);
  switches.append(label);
  const readout = el("div");
  readout.setAttribute("aria-live", "polite");
  section.append(switches, readout);
  function drawWindow() {
    const [, row] = intervals[Number(choice.value)];
    readout.replaceChildren(
      el("p", `${row.charged_transactions} of ${row.count} settlements charged fees, totaling ${amount(row.charge)}.`),
    );
    if (!row.apps.length) return;
    const list = el("ul", null, "ce-platform-stages");
    for (const app of row.apps) {
      const entry = el("li");
      entry.append(el("strong", app.app), el("p", `${amount(app.charge)} across ${app.events} ${app.events === 1 ? "charged fill" : "charged fills"}.`));
      list.append(entry);
    }
    readout.append(list);
  }
  choice.addEventListener("change", drawWindow);
  drawWindow();

  const schedule = el("details");
  schedule.append(el("summary", "Market fee settings and other settlement samples"));
  const comparison = el("ul", null, "ce-platform-stages");
  for (const row of audit.markets) {
    const entry = el("li");
    entry.append(el("strong", row.title), el("p", row.enabled
      ? `Market fee curve on. Base parameter ${row.base_ppm / 10_000}%.`
      : "Market fee curve off at capture."));
    if (row.id !== "strike" && row.windows.length) {
      const [window] = row.windows;
      entry.append(el("p", `${window.count} settlement receipts · ${amount(window.charge)} in gross fees.`));
    }
    sourceLinks(entry, [["Market metadata", row.gamma], ["Order book settings", row.book]]);
    comparison.append(entry);
  }
  schedule.append(comparison);
  section.append(schedule,
    el("p", `A separate check reconciled ${audit.account_pusd_activity_rows} buys, sales and redemptions across four accounts to a combined net inflow of ${amount(audit.account_net_micropusd)}.`, "ce-note"));
  sourceLinks(section, [
    ["Polymarket’s app-routing fees", "https://docs.polymarket.com/programs/builders/fees"],
    ["MetaMask’s fee terms", "https://support.metamask.com/trade/predict/how-to-trade-predictions/"],
    ["Mobile fee configuration", scenario.config.source],
    ["12:02 a.m. Eastern settlement", "https://polygonscan.com/tx/0x81ea70c1c2c6e3b7f20166a6345f98625d19c545bc081517d81e5029cd830497"],
    ["2:10 a.m. Eastern settlement", "https://polygonscan.com/tx/0x44bfbb73bc5efa2bf6fc5c05bc0696cd6d9f68e8f7507f174753ba54bd053d8b"],
    ["Download the receipt audit", "/data/cuba-evidence/polymarket-fee-audit.json"],
  ]);
}

function renderPlatformCapital(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-platform-capital");
  const heading = el("h3", "Who financed Polymarket and who held ICE stock?");
  heading.id = "ce-platform-capital";
  section.setAttribute("aria-labelledby", heading.id);
  const controls = el("div", null, "ce-register-actions");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Investor records");
  const body = el("div");
  body.setAttribute("aria-live", "polite");
  section.append(heading, controls, body);
  container.append(section);
  const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
  const dollars = (amount) => (amount < 0 ? "−US" : "US") + currency.format(Math.abs(amount));
  const change = (amount) => (amount >= 0 ? "+" : "") + amount.toFixed(2) + "%";

  function figures(target, entries) {
    const list = el("dl", null, "ce-audit-figures");
    for (const [label, value] of entries) {
      const field = el("div");
      field.append(el("dt", label), el("dd", value));
      list.append(field);
    }
    target.append(list);
  }

  function drawCapital() {
    const snapshot = [...audit.capital_snapshots].reverse().find((entry) => entry.through <= through);
    if (!snapshot) {
      body.append(el("p", "The reviewed capital records begin on October 7, 2025.", "ce-note"));
      return;
    }
    const descriptions = {
      "announced-limit": "Investment limit announced in October 2025",
      "primary-preferred": "Preferred-share investment paid to Blockratize",
      "secondary-common": "Common shares bought from existing holders",
      "preferred-remeasurement": "Noncash gain from remeasuring Series D",
    };
    const list = el("ol", null, "ce-platform-stages");
    for (const entry of snapshot.entries) {
      const item = el("li");
      item.append(el("strong", `${dollars(entry.dollars)} · ${descriptions[entry.stage]}`));
      const detail = el("p", `Disclosed ${entry.published}`, "ce-note");
      appendLink(detail, " · Source", entry.source);
      item.append(detail);
      list.append(item);
    }
    body.append(list);
    if (snapshot.cash_invested > 0) {
      figures(body, [["Cash to the issuer", dollars(snapshot.cash_to_issuer)],
        ["Cash to existing holders", dollars(snapshot.cash_to_existing_holders)]]);
    }
    if (through >= "2026-08-31") {
      body.append(el("h4", "1789 Capital"),
        el("p", "In August a 1789 spokesperson described about US$200 million already invested and about US$300 million planned in the next round."));
      if (through >= "2026-12-09") body.append(el("p", "In December Polymarket said the round had been delayed. Trump Jr.’s personal allocation and proceeds remain unresolved.", "ce-note"));
    }
    if (through >= audit.as_of) {
      const map = el("a", "See ICE’s preferred investment in the 3D map");
      map.href = "?case=cuba&entity=intercontinental-exchange&item=ice-polymarket-series-d";
      body.append(map);
    }
  }

  function drawHoldings() {
    if (through < audit.as_of) {
      body.append(el("p", "The market comparison uses quotes verified on December 31.", "ce-note"));
      return;
    }
    const panel = audit.marked_positions;
    const filters = el("div", null, "ce-form4-controls");
    const label = el("label", "Session close");
    const date = el("select");
    panel.marks.forEach(({ quote }, index) => date.add(new Option(quote.record.date, String(index))));
    date.value = String(panel.marks.length - 1);
    label.append(date);
    filters.append(label);
    const comparison = el("div");
    const baseline = panel.marks[0].quote.close_microunits;
    function updateMarks() {
      const quote = panel.marks[Number(date.value)].quote.close_microunits;
      comparison.replaceChildren();
      figures(comparison, [
        ["ICE close", dollars(quote / 1_000_000)],
        ...panel.positions.map(({ position }) => [
          `${position.holder} · ${number.format(position.shares)} shares`,
          dollars(position.shares * (quote - baseline) / 1_000_000),
        ]),
      ]);
    }
    date.addEventListener("change", updateMarks);
    updateMarks();
    body.append(filters, comparison,
      el("p", "Dollar changes hold the November 17 ordinary-share positions fixed and compare the selected close with December 24. The Form 4 distinguishes restricted units from ordinary shares.", "ce-note"));
    const ice = audit.sessions.find(({ symbol }) => symbol === "ICE");
    body.append(el("p", `ICE traded ${number.format(ice.reopening.volume_shares)} shares on December 28, below every one of the 40 earlier full sessions reviewed.`));
    figures(body, audit.stock_returns.returns.map((row) => [
      `${row.series.symbol} · Dec 24 to Dec 30`, change(row.next_close_change_pct),
    ]));
    sourceLinks(body, [["Sprecher’s Form 4", panel.positions[0].position.disclosure.source], ["ICE quotes and volume", ice.source]]);
    const map = el("a", "Trace the disclosed ICE shares to Polymarket");
    map.href = "?case=cuba&entity=kelly-loeffler&item=path&to=polymarket&direction=forward";
    body.append(map);
  }

  function drawFilings() {
    const records = audit.filings.filings.filter(({ filed }) => filed <= through);
    if (!records.length) body.append(el("p", "The reviewed Form 4s were published after this date.", "ce-note"));
    const list = el("ul", null, "ce-platform-stages");
    for (const record of records) {
      const sales = record.rows.filter(({ entry }) => entry.treatment === "sale");
      const exercises = record.rows.filter(({ entry }) => entry.table_number === 1 && entry.code === "M" && entry.side === "A");
      const gifts = record.rows.filter(({ entry }) => entry.table_number === 1 && entry.treatment === "gift");
      const shares = sales.reduce((count, { entry }) => count + entry.quantity, 0);
      const gross = sales.reduce((amount, row) => amount + row.cash_ten_thousandths, 0) / 10_000;
      const item = el("li");
      item.append(el("strong", record.person));
      if (sales.length) item.append(el("p", `${sales[0].entry.date} · ${number.format(shares)} shares sold for about ${dollars(gross)} gross`));
      for (const { entry } of exercises) {
        item.append(el("p", `${entry.date} · ${number.format(entry.quantity)} shares acquired through an option exercise`));
      }
      for (const { entry } of gifts) {
        item.append(el("p", `${entry.date} · ${number.format(entry.quantity)} shares gifted`));
      }
      item.append(el("p", record.note, "ce-note"));
      appendLink(item, `Form 4 filed ${record.filed}`, record.source);
      list.append(item);
    }
    body.append(list);
    if (through >= audit.as_of) {
      body.append(el("p", "The SEC index at capture showed no Form 4 reporting an ICE transaction on or after December 28. Filings can arrive later.", "ce-note"));
    }
  }

  const views = [["Capital", drawCapital], ["Shareholdings", drawHoldings], ["Form 4 transactions", drawFilings]];
  const tabs = views.map(([label]) => el("button", label));
  function selectView(index) {
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(i === index)));
    body.replaceChildren();
    views[index][1]();
  }
  tabs.forEach((tab, index) => {
    tab.type = "button";
    tab.addEventListener("click", () => selectView(index));
  });
  controls.append(...tabs);
  selectView(0);
}

function renderCitgoEconomics(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-citgo-economics");
  const heading = el("h3", "CITGO bids and payments");
  heading.id = "ce-citgo-economics";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  const { amber, rival } = audit;
  if (through >= "2026-06-01") {
    auditLink(section, "Trace Crystallex’s own recoveries and lender rights", "venezuela", "ce-crystallex-recovery", through);
    const lobbying = el("div", null, "ce-audit-sources");
    auditLink(lobbying, "Compare Crystallex lobbying with the sale dates", "venezuela", "ce-crystallex-lobbying", through);
    section.append(lobbying);
  }
  if (through >= "2027-01-01") {
    const markets = el("div", null, "ce-audit-sources");
    auditLink(markets, "Check trading around Gold Reserve’s rival bid", "venezuela", "ce-gold-reserve-market", through);
    section.append(markets);
  }
  if (through >= "2025-05-19") {
    const funding = el("div", null, "ce-audit-sources");
    auditLink(funding, "Trace Gold Reserve’s commissions, bank fees and ownership dates", "venezuela", "ce-gold-reserve-finance", through);
    section.append(funding);
  }
  if (through >= "2026-05-06") {
    const mine = el("div", null, "ce-audit-sources");
    auditLink(mine, "Follow the proposed Siembra Minera spin-out", "venezuela", "ce-siembra-spinout", through);
    section.append(mine);
  }
  if (through < amber.published) {
    section.append(el("p", "The court entered the sale order on November 29, 2025.", "ce-note"));
    return;
  }

  const amount = (millions) => millions === 0 ? "$0" : millions >= 1000
    ? `$${number.format(millions / 1000)} billion`
    : `$${number.format(millions)} million`;
  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const body = el("div");
  const tabs = el("div", null, "ce-audit-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "CITGO records");
  section.append(tabs, body);

  function drawBids() {
    body.append(
      el("p", `The court selected Amber’s bid. Its opinion values the attached judgment consideration at ${amount(amber.creditor_value_m)}, including ${amount(amber.court_cash_m)} described as cash. A separate agreement with the 2020 bondholders adds ${amount(amber.bond_agreement_m)} in the court’s main comparison. The sale order excludes that agreement from its approval and requires Treasury authorization to transfer the shares.`),
      el("p", `One passage of the opinion gives ${amount(amber.alternative_bond_figure_m)} for the bond agreement. The opinion’s recommendation, discount calculation and payment comparison use ${amount(amber.bond_agreement_m)}. The dashboard follows that comparison.`, "ce-note"),
    );
    sourceLinks(body, [["Court comparison", amber.opinion], ["Cash discussion", amber.opinion_cash], ["Other bond figure", amber.alternative_figure], ["Sale order and agreement", amber.order]]);
    if (through < rival.published) return;

    body.append(el("p", `Gold Reserve proposed ${amount(audit.rival_total_m)} in cash and securities for creditors, compared with Amber’s ${amount(audit.amber_total_m)}. The estimates use ${filingDate(rival.valuation_date)} for Gold Reserve and ${filingDate(amber.valuation_date)} for Amber. Gold Reserve’s proposal needs ${amount(audit.total_cash_uses_m)} including ${amount(audit.other_cash_uses_m)} of other cash uses. Its ${amount(audit.debt_m)} of proposed debt was backed by financing letters subject to further conditions.`));
    const controls = el("div", null, "ce-form4-controls ce-citgo-funding");
    const label = el("label", "CITGO cash at closing");
    const cash = el("select");
    cash.setAttribute("aria-label", "CITGO cash at closing");
    cash.add(new Option(`${amount(rival.target_cash_low_m)} forecast low`, rival.target_cash_low_m));
    if (rival.target_cash_high_m !== rival.target_cash_low_m) cash.add(new Option(`${amount(rival.target_cash_high_m)} bid assumption`, rival.target_cash_high_m));
    cash.value = String(rival.target_cash_high_m);
    label.append(cash);
    const checkLabel = el("label", null, "ce-citgo-deposit");
    const deposit = el("input");
    deposit.type = "checkbox";
    checkLabel.append(deposit, document.createTextNode(` Count ${amount(rival.proposed_deposit_m)} of additional bidder cash`));
    controls.append(label, checkLabel);
    const balance = el("p", null, "ce-note");
    balance.setAttribute("aria-live", "polite");
    const refresh = () => {
      const row = audit.funding.find((item) => item.target_cash_m === Number(cash.value) && item.deposit_cash_m === (deposit.checked ? rival.proposed_deposit_m : 0));
      const result = row.balance_m === 0 ? "Balances under these assumptions." : row.balance_m < 0
        ? `Implied funding gap ${amount(-row.balance_m)}.` : `Implied excess ${amount(row.balance_m)}.`;
      balance.textContent = `${amount(row.available_m)} available after retaining ${amount(rival.retained_cash_m)} at CITGO. ${result}`;
    };
    controls.addEventListener("change", refresh);
    refresh();
    body.append(controls, balance, el("p", "The checkbox assumes the deposit is separately funded and credited toward the price. Gold Reserve proposed a deposit. Its public declaration leaves its funding and treatment in the financing table unresolved.", "ce-note"));
    sourceLinks(body, [["Gold Reserve declaration", `${rival.declaration}#page=3`], ["CITGO cash forecast", rival.forecast], ["Treasury approval rule", rival.license]]);
  }

  function drawWaterfall() {
    const label = el("label", "Recipient of the $3 billion reserve", "ce-form4-controls");
    const recipient = el("select");
    recipient.setAttribute("aria-label", "Recipient of the $3 billion reserve");
    recipient.add(new Option("2020 bondholders", "bonds"));
    recipient.add(new Option("ConocoPhillips’s junior claim", "writ"));
    label.append(recipient);
    const readout = el("p", null, "ce-note");
    readout.setAttribute("aria-live", "polite");
    const bars = el("div", null, "ce-citgo-bars");
    const details = el("details");
    details.append(el("summary", "See all 15 attached claims"));
    const lines = el("dl", null, "ce-moa-allocation");
    details.append(lines);
    body.append(el("p", "Gold Reserve filed two allocations. Either allocates the same total. The reserve changes which creditors would receive the cash."), label, bars, readout, details);
    const refresh = () => {
      const toBonds = recipient.value === "bonds";
      const bondCash = toBonds ? rival.reserve_m : 0;
      const writCash = audit.base_writ_cash_m + rival.reserve_m - bondCash;
      bars.replaceChildren(...[
        ["Cash for attached judgments", writCash, "cash"],
        ["Dalinar securities", audit.writ_securities_m, "securities"],
        ["Cash for bondholders", bondCash, "bonds"],
      ].map(([name, value, form]) => {
        const line = el("div");
        const meter = el("meter");
        meter.dataset.citgoForm = form;
        meter.max = audit.rival_total_m;
        meter.value = value;
        meter.setAttribute("aria-label", `${name} ${amount(value)}`);
        line.append(el("span", name), el("strong", amount(value)), meter);
        return line;
      }));
      const junior = rival.claims.find(({ holder }) => holder === rival.reserve_holder);
      const juniorCash = toBonds ? junior.base_m : rival.reserve_holder_full_m;
      readout.textContent = `ConocoPhillips’s junior claim receives ${amount(juniorCash)} of an estimated ${amount(junior.face_m)}. Gold Reserve’s own claim receives ${amount(rival.claims.find(({ holder }) => holder === "Gold Reserve").base_m)} in Dalinar securities in either scenario.`;
      lines.replaceChildren(...rival.claims.map((claim) => {
        const line = el("div");
        const value = claim.holder === junior.holder ? juniorCash : claim.base_m;
        line.append(el("dt", claim.holder), el("dd", `${amount(value)} · ${claim.form}`));
        return line;
      }));
    };
    recipient.addEventListener("change", refresh);
    refresh();
    sourceLinks(body, [["Bondholder scenario", `${rival.declaration}#page=7`], ["Judgment creditor scenario", `${rival.declaration}#page=8`]]);
  }

  function drawFees() {
    const reports = audit.fara.filter((report) => report.published <= through);
    if (!reports.length) {
      body.append(el("p", "The first of the two invoice schedules was filed on January 30, 2026.", "ce-note"));
      return;
    }
    const count = reports.reduce((total, report) => total + report.payments.length, 0);
    const cents = reports.reduce((total, report) => total + report.declared_cents, 0);
    body.append(el("p", `Vinson & Elkins reported ${dollars.format(cents / 100)} in ${count} invoice payments from PDV Chalmette for the PDVSA Ad Hoc Board. The filings cover legal and other representation. They give no matter-level amounts or personal distributions. These receipts are outside the proposed creditor payments.`));
    for (const report of reports) {
      const region = el("div", null, "ce-citgo-receipts");
      region.append(el("h4", `Statement filed ${filingDate(report.published)}`));
      const rows = el("dl", null, "ce-moa-allocation");
      for (const payment of report.payments) {
        const row = el("div");
        row.append(el("dt", filingDate(payment.date)), el("dd", dollars.format(payment.cents / 100)));
        rows.append(row);
      }
      region.append(rows);
      sourceLinks(region, [["Item 14(a) invoice schedule", report.source]]);
      body.append(region);
    }
  }

  const views = [["Bids and funding", drawBids], ["Reported fees", drawFees]];
  if (through >= rival.published) views.splice(1, 0, ["Creditor payments", drawWaterfall]);
  const buttons = views.map(([label]) => el("button", label));
  function select(index) {
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    body.replaceChildren();
    views[index][1]();
  }
  buttons.forEach((button, index) => {
    button.type = "button";
    button.addEventListener("click", () => select(index));
  });
  tabs.append(...buttons);
  select(0);
}

function renderMesaProperty(audit, benchmark, through, container) {
  const date = through || audit.through;
  const purchases = audit.purchases.filter(({ purchase }) => purchase.known <= date);
  if (!purchases.length) return;
  const positions = audit.positions.filter(({ milestone }) => milestone.known <= date);
  const loans = audit.loans.filter(({ known }) => known <= date);
  const trusts = audit.trusts.filter(({ known }) => known <= date);
  const dollars = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 0,
  });
  const formatMoney = (cents) => dollars.format(cents / 100);
  const calendar = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
  const fullDate = (day) => calendar.format(new Date(day + "T00:00:00Z"));
  const panel = el("section", null, "ce-quantitative ce-mesa");
  panel.id = "ce-mesa-transactions";
  const title = el("h3", "When the Florida properties changed hands");
  title.id = "ce-mesa-title";
  panel.setAttribute("aria-labelledby", title.id);
  panel.append(title, el("p", "The people named in Florida property records also appear in the fuel inquiry. The timeline compares the seven purchases with the U.S. oil order and the reported Magenta fuel sales."));
  container.append(panel);

  const controls = el("div", null, "ce-fuel-measures");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Property evidence views");
  const body = el("div");
  panel.append(controls, body);
  const figure = (items) => {
    const row = el("dl", null, "ce-audit-figures");
    for (const [label, value] of items) {
      const group = el("div");
      group.append(el("dt", label), el("dd", value));
      row.append(group);
    }
    return row;
  };
  const markerLink = new URLSearchParams({
    case: "cuba", entity: "tbtm-global", to: "yuniel-mesa-garcia",
  });
  if (through) markerLink.set("through", through);
  const graph = el("a", "Follow the company roles in 3D");
  graph.href = "?" + markerLink;
  panel.append(graph);

  function drawTiming() {
    const label = el("label", "Compare with ");
    const menu = el("select");
    for (const { milestone } of positions) {
      const option = el("option", `${milestone.label} · ${fullDate(milestone.date)}`);
      option.value = milestone.id;
      menu.append(option);
    }
    menu.value = positions.some(({ milestone }) => milestone.id === "oil-order") ? "oil-order" : positions.at(-1)?.milestone.id;
    label.append(menu);
    const figures = el("div");
    const records = el("ol", null, "ce-fuel-records");
    records.setAttribute("aria-label", "Acquisition records");
    figures.setAttribute("aria-live", "polite");
    body.append(label, figures, records);
    function update() {
      const selected = positions.find(({ milestone }) => milestone.id === menu.value);
      const { milestone } = selected;
      figures.replaceChildren(figure([
        ["Acquisitions before", number.format(selected.purchases_before)],
        ["Consideration before, upper estimate", formatMoney(selected.upper_before_cents)],
        ["Acquisitions on or spanning date", number.format(selected.purchases_same_or_overlapping)],
        ["Acquisitions after", number.format(selected.purchases_after)],
      ]));
      records.replaceChildren(...purchases.map(({ purchase, upper_cents }) => {
        const side = purchase.date_to < milestone.date ? "Before"
          : purchase.date_from > milestone.date ? "After" : "Date overlaps";
        const evidence = purchase.basis === "stamps" ? "Deed-stamp estimate"
          : purchase.basis === "recorded" ? "Clerk’s stated consideration" : "Reported price";
        const item = el("li");
        item.append(el("strong", purchase.label), el("p", `${formatMoney(upper_cents)} · ${evidence}`),
          el("p", purchase.recorded ? `${side} · Recorded ${fullDate(purchase.recorded)}`
            : `${side} · Reported acquisition in May 2026`, "ce-note"));
        appendLink(item, purchase.instrument ? `Look up clerk file ${purchase.instrument}` : "Reported acquisition", purchase.source);
        return item;
      }));
      const tax = el("a", "Florida documentary stamp rules");
      tax.href = audit.sources.stamp_rules;
      const milestoneSource = el("a", "Source for this comparison");
      milestoneSource.href = milestone.source;
      figures.append(el("p", "Five deed amounts use the upper end of the consideration implied by the base stamp tax. The Collier clerk gives a price directly. The May Midtown price comes from reporting.", "ce-note"));
      const links = el("div", null, "ce-audit-sources");
      links.append(tax, milestoneSource);
      figures.append(links);
    }
    menu.addEventListener("change", update);
    update();
  }

  function drawFinancing() {
    const amounts = { purchase: 0, later: 0, credit_limit: 0, affidavit: 0 };
    for (const loan of loans) {
      const asset = purchases.find(({ purchase }) => purchase.id === loan.asset)?.purchase;
      if (!asset) continue;
      const category = loan.kind === "mortgage" ? (loan.recorded === asset.recorded ? "purchase" : "later") : loan.kind;
      amounts[category] += loan.principal_cents;
    }
    const totals = [["Mortgage recorded with purchase", formatMoney(amounts.purchase)],
      ["Principal in later mortgages", formatMoney(amounts.later)]];
    if (amounts.credit_limit) totals.push(["Revolving credit limit", formatMoney(amounts.credit_limit)]);
    totals.push(["Mortgage authority in affidavit", formatMoney(amounts.affidavit)]);
    body.append(figure(totals));
    body.append(el("p", "A mortgage records an obligation. Later borrowing may replace an earlier loan. The Midtown affidavit authorizes a mortgage and the reviewed packet leaves execution and disbursement open."));
    const debt = el("ul", null, "ce-fuel-records");
    debt.setAttribute("aria-label", "Loan and affidavit records");
    for (const item of loans) {
      const asset = purchases.find(({ purchase }) => purchase.id === item.asset)?.purchase;
      if (!asset) continue;
      const entry = el("li");
      const kindLabel = { mortgage: "Recorded mortgage", credit_limit: "Secured revolving credit limit",
        affidavit: "Affidavit of authority" };
      entry.append(el("strong", `${asset.label} · ${formatMoney(item.principal_cents)}`),
        el("p", `${fullDate(item.recorded)} · ${item.lender} · ${kindLabel[item.kind]}`));
      appendLink(entry, `Look up clerk file ${item.instrument}`, item.source);
      debt.append(entry);
    }
    body.append(debt);
    if (amounts.credit_limit) {
      body.append(el("p", "The revolving mortgage directs the initial advance toward the purchase. Its $321,500 ceiling sets the borrowing limit. The amount advanced remains unknown.", "ce-note"));
      body.append(el("p", "The lot search returned three satisfactions. Each releases a City of Marco Island code-enforcement lien. The original mortgage and the 2024 mortgage have no linked satisfaction in the reviewed index.", "ce-note"));
      sourceLinks(body, [
        ["Release 6779455", "https://app.collierclerk.com/CORPublicAccess/Document/Detail/8155605"],
        ["Release 6779456", "https://app.collierclerk.com/CORPublicAccess/Document/Detail/8155606"],
        ["Release 6832288", "https://app.collierclerk.com/CORPublicAccess/Document/Detail/8226581"],
      ]);
    }
    const title = el("h4", "Transfers to trustees");
    const deeds = el("ul", null, "ce-fuel-records");
    deeds.setAttribute("aria-label", "Trustee deed records");
    for (const item of trusts) {
      const asset = purchases.find(({ purchase }) => purchase.id === item.asset)?.purchase;
      if (!asset) continue;
      const entry = el("li", `${asset.label} · ${fullDate(item.recorded)} · ${item.trustee} `);
      appendLink(entry, `Trustee deed ${item.instrument}`, item.source);
      deeds.append(entry);
    }
    body.append(title, el("p", "Three trustee deeds change who holds title in the public record. The deeds leave the beneficiaries and any new cash flows unverified."), deeds);
    sourceLinks(body, [["Read the investigation and annex index", audit.sources.published_investigation],
      ["Download the Blood calculation", resource + "mesa-property-audit.json"]]);
  }
  function drawMortgageSizes() {
    const groups = new Map();
    for (const { cohort, ranks } of benchmark.results) {
      for (const loan of cohort.loans) {
        if (!loans.some(({ instrument }) => instrument === loan.instrument)) continue;
        const rank = ranks.find(({ instrument }) => instrument === loan.instrument);
        if (!rank) continue;
        if (!groups.has(loan.instrument)) groups.set(loan.instrument, { loan, peers: [] });
        groups.get(loan.instrument).peers.push({ cohort, rank });
      }
    }
    const scopeName = { originations: "Originations", "first-lien": "First-lien originations", reported: "All reported actions" };
    const loanMenu = el("select");
    loanMenu.id = "ce-mortgage-instrument";
    for (const [instrument, { loan }] of groups) {
      const option = el("option", `${dollars.format(loan.principal_usd)} · ${loan.asset}`);
      option.value = instrument;
      loanMenu.append(option);
    }
    if (groups.has("20240064977")) loanMenu.value = "20240064977";
    const scopeMenu = el("select");
    scopeMenu.id = "ce-mortgage-cohort";
    const loanLabel = el("label", "Recorded principal");
    const scopeLabel = el("label", "Compare with");
    loanLabel.append(loanMenu);
    scopeLabel.append(scopeMenu);
    const selectors = el("div", null, "ce-mortgage-selectors");
    selectors.append(loanLabel, scopeLabel);
    const display = el("div", null, "ce-mortgage-result");
    display.setAttribute("aria-live", "polite");
    body.append(selectors, display,
      el("p", "The federal public data give the midpoint of each $10,000 amount band. The counts describe loan size for the lender and place shown. They leave borrower identity, reporting coverage, loan terms and the source of the money unverified.", "ce-note"));
    function draw() {
      const { loan, peers } = groups.get(loanMenu.value);
      const { cohort, rank } = peers.find(({ cohort }) => cohort.id === scopeMenu.value);
      const band = el("p", `${dollars.format(rank.bucket_lower_usd)} to under ${dollars.format(rank.bucket_upper_exclusive_usd)}`, "ce-mortgage-band");
      const labels = [["Below this band", rank.lower_count, "lower"], ["In this band", rank.same_count, "same"],
        ["Above this band", rank.higher_count, "higher"]];
      const bar = el("div", null, "ce-mortgage-strip");
      bar.setAttribute("aria-hidden", "true");
      for (const [, count, bandClass] of labels) {
        if (!count) continue;
        const segment = el("span", null, `ce-mortgage-${bandClass}`);
        segment.style.flexGrow = String(count);
        bar.append(segment);
      }
      display.replaceChildren(el("p", `${loan.lender} · ${cohort.year} · ${number.format(cohort.rows)} records`),
        band, bar, figure(labels.map(([label, count]) => [label, number.format(count)])));
      sourceLinks(display, [["FFIEC source extract", cohort.source], ["CFPB disclosure method", benchmark.disclosure],
        ["Download benchmark and aggregate data", resource + "mesa-mortgage-benchmark.json"]]);
    }
    function updateScopes() {
      const { peers } = groups.get(loanMenu.value);
      scopeMenu.replaceChildren(...peers.map(({ cohort }) => {
        const option = el("option", `${cohort.place} · ${scopeName[cohort.scope]}`);
        option.value = cohort.id;
        return option;
      }));
      draw();
    }
    loanMenu.addEventListener("change", updateScopes);
    scopeMenu.addEventListener("change", draw);
    updateScopes();
  }
  const modes = [["Purchase timing", drawTiming], ["Loans and trust transfers", drawFinancing]];
  if (benchmark && benchmark.observed <= date && loans.some(({ kind }) => kind === "mortgage")) {
    modes.push(["Mortgage sizes", drawMortgageSizes]);
  }
  const buttons = modes.map(([name]) => el("button", name));
  const select = (index) => {
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    body.replaceChildren();
    modes[index][1]();
  };
  buttons.forEach((button, index) => {
    button.type = "button";
    button.addEventListener("click", () => select(index));
  });
  controls.append(...buttons);
  const requested = new URLSearchParams(location.search).get("mortgage");
  select(requested === "sizes" && modes.length === 3 ? 2 : requested === "records" ? 1 : 0);
}

function renderFuelRoutes(audit, through, container) {
  const { input, periods, returns } = audit;
  const available = (date) => !through || through >= date;
  const showManifest = available(input.manifest.published);
  const showCrs = available(input.crs.published);
  const showCalculation = available("2026-12-31");
  const showMatches = available(input.crosscheck.observed);
  if (!showManifest && !showCrs) return;

  const panel = el("section", null, "ce-quantitative ce-fuel");
  panel.id = "ce-fuel-routes";
  const title = el("h3", "Where the Cuba fuel records lead");
  title.id = "ce-fuel-routes-title";
  panel.setAttribute("aria-labelledby", title.id);
  panel.append(title);

  const tabs = el("div", null, "ce-fuel-measures");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Fuel evidence views");
  const body = el("div");
  panel.append(tabs, body);
  container.append(panel);

  const dollars = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 0,
  });
  const stamp = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });
  const fullDate = (day) => stamp.format(new Date(day + "T00:00:00Z"));
  const periodName = ({ year, month: end }) => end === 12 ? String(year)
    : `January–${month.format(new Date(Date.UTC(year, end - 1, 1)))} ${year}`;
  function figures(entries) {
    const list = el("dl", null, "ce-audit-figures");
    for (const [label, value] of entries) {
      const group = el("div");
      group.append(el("dt", label), el("dd", value));
      list.append(group);
    }
    return list;
  }

  function drawExports() {
    body.append(el("p", "The December 30 CRS report compares a full year in 2025 with the first nine months of 2026. It uses heading 2710, which covers noncrude petroleum oils, specified preparations and waste oils."));
    if (!showCalculation) {
      body.append(figures(input.crs.rows.map((row) => [periodName(row), dollars.format(row.rounded_usd)])));
      sourceLinks(body, [["CRS report, page 5 and note 28", input.crs.source]]);
      return;
    }

    const label = el("label", "Export period ");
    const selector = el("select");
    for (const period of periods) {
      const option = el("option", periodName(period));
      option.value = `${period.year}-${period.month}`;
      selector.append(option);
    }
    selector.value = "2026-9";
    const controls = el("div", null, "ce-fuel-controls");
    label.append(selector);
    controls.append(label);
    const printout = el("div");
    printout.setAttribute("aria-live", "polite");
    body.append(controls, printout);
    const update = () => {
      const period = periods.find((row) => `${row.year}-${row.month}` === selector.value);
      const { archive } = input.exports.find(({ year, archive }) =>
        year === period.year && archive.month === period.month);
      printout.replaceChildren(figures([
        ["Heading 2710", dollars.format(period.heading_ytd)],
        ["Chapter 27", dollars.format(period.chapter_ytd)],
        ["Other Chapter 27 headings", dollars.format(period.outside_heading_ytd)],
        ["Domestic-origin heading 2710", dollars.format(period.heading_domestic_ytd)],
        ...(period.crs_rounded_usd === null ? [["October only, heading 2710", dollars.format(period.heading_value)]]
          : [["CRS, rounded", dollars.format(period.crs_rounded_usd)]]),
      ]));
      const comparison = period.matches_crs_rounding === null
        ? "The October release extends the CRS comparison by one month."
        : (period.matches_crs_rounding ? "The Census sum reproduces the CRS figure after rounding."
          : "The Census sum differs from the CRS figure after rounding.");
      printout.append(el("p", `${comparison} Declared export values describe trade in goods. The Census rows give no firm, payment or profit figures.`, "ce-note"));
      sourceLinks(printout, [
        ["Census merchandise ZIP", archive.source],
        ["Schedule B heading 2710", "https://www.census.gov/foreign-trade/schedules/b/2026/c27.pdf#page=5"],
        ["CRS report, page 5 and note 28", input.crs.source],
        ["Download the calculation and source rows", resource + "fuel-routes-audit.json"],
      ]);
    };
    selector.addEventListener("change", update);
    update();
  }

  function drawManifest() {
    body.append(el("p", "The published manifest table follows tank containers arriving in Florida from Cuba. All 35 bills describe gasoline residue. Thirty explicitly say the tanks were empty and uncleaned. The kilograms shown are gross shipment weights."));
    const matched = showMatches ? new Set(returns.matched_bills) : new Set();
    const details = showMatches ? new Set(returns.tank_verified_bills) : new Set();
    body.append(figures([
      ["Bills of lading", number.format(returns.bills)],
      ["Distinct tanks", number.format(returns.unique_tanks)],
      ["Arrivals", number.format(returns.arrivals)],
      ...(showMatches ? [["Matched public display rows", number.format(matched.size)]] : []),
    ]));
    body.append(el("p", "Four of the nine tanks that appear more than once arrived under Grupo Yes in June and under Magenta in July. TBTM Global appears as consignee on each bill."));
    if (showMatches) {
      body.append(el("p", "Five public ImportGenius rows match the same customs records compiled by the reporters. The detailed display for CLAMCWPN26194849 also confirms tank CRXU8634695 and the Quetzal voyage."));
    }

    const list = el("ul", null, "ce-fuel-records");
    list.setAttribute("aria-label", "Matching return bills");
    const controls = el("div", null, "ce-fuel-controls");
    const dateLabel = el("label", "Arrival ");
    const dates = el("select");
    const arrivals = [...new Set(input.manifest.rows.map(({ date }) => date))].sort();
    const all = el("option", "All arrivals");
    all.value = "";
    dates.append(all);
    for (const date of arrivals) {
      const option = el("option", fullDate(date));
      option.value = date;
      dates.append(option);
    }
    const searchLabel = el("label", "Search bill, tank or shipper ");
    const search = el("input");
    search.type = "search";
    dateLabel.append(dates);
    searchLabel.append(search);
    controls.append(dateLabel, searchLabel);
    const count = el("p", null, "ce-note");
    count.setAttribute("role", "status");
    body.append(controls, count, list);
    const update = () => {
      const query = search.value.trim().toLowerCase();
      const rows = input.manifest.rows.filter((row) => (!dates.value || row.date === dates.value) &&
        `${row.bill} ${row.tank} ${row.shipper} ${row.vessel} ${row.consignee}`.toLowerCase().includes(query));
      count.textContent = `${number.format(rows.length)} ${rows.length === 1 ? "bill" : "bills"} shown`;
      list.replaceChildren(...rows.map((row) => {
        const entry = el("li");
        entry.append(el("strong", `${row.tank} · ${row.bill}`),
          el("p", `${fullDate(row.date)} · ${row.vessel} ${row.voyage} · ${row.shipper} → ${row.consignee}`),
          el("p", `${row.explicit_empty ? "Empty, uncleaned. Gasoline residue." : "Gasoline residue recorded."} ${number.format(row.gross_kg)} kg gross.`));
        if (matched.has(row.bill)) {
          entry.append(el("p", details.has(row.bill)
            ? "Public display matches the bill and tank details."
            : "Public display matches the bill.", "ce-note"));
        }
        appendLink(entry, `Manifest table, page ${row.page}`, input.manifest.source + "#page=" + row.page);
        return entry;
      }));
    };
    dates.addEventListener("change", update);
    search.addEventListener("input", update);
    update();

    body.append(el("p", "ADN Cuba and Martí Noticias report a separate Magenta sale to CIMEX involving at least two tankloads. The released records leave the outbound bills, price, authorization and payment unresolved."));
    if (available("2026-12-02")) {
      body.append(el("p", "Miami-Dade announced a local business-tax review on December 2. The announcement establishes the scope of the review."));
    }
    sourceLinks(body, [
      ["Fuel sale investigation", "https://investigaciones.adncuba.com/combustible-cuba/magenta-enjoy-gran-azul-hijos-ministro/"],
      ...(available("2026-12-02") ? [["December 2 county announcement", "https://www.mdctaxcollector.gov/blog/miami-dade-tax-collector-dariel-fernandez-announces-in-depth-investigation-following-reports-of-fuel-transactions-involving-cubas-cimex"]] : []),
      ...(showMatches ? [["ImportGenius public sample", input.crosscheck.source]] : []),
    ]);
    const graph = el("a", "See Magenta’s connections in 3D");
    const params = new URLSearchParams({ case: "cuba", entity: "magenta-logistica", item: "magenta-tbtm-tank-returns" });
    if (through) params.set("through", through);
    graph.href = "?" + params;
    body.append(graph);
  }

  const views = [];
  if (showCrs) views.push(["Declared exports", drawExports]);
  if (showManifest) views.push(["Tank returns", drawManifest]);
  const buttons = views.map(([label]) => el("button", label));
  function selectView(index) {
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    body.replaceChildren();
    views[index][1]();
  }
  buttons.forEach((button, index) => {
    button.type = "button";
    button.addEventListener("click", () => selectView(index));
  });
  if (buttons.length === 1) tabs.remove();
  else tabs.append(...buttons);
  selectView(0);
}

function renderFuelTrade(audit, eia, through, container) {
  if (through && through < "2026-12-31") return;
  const amounts = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const measure = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const name = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });
  const observed = new Map(eia.series[0].observations.filter(({ year }) => year === audit.year)
    .map(({ month, thousand_barrels }) => [month, thousand_barrels * 1000]));
  const replays = new Map(audit.replays.map((replay) => [replay.month, replay]));
  const matched = new Map(audit.matches.map(({ errata_line, archive_lines }) => [errata_line, archive_lines]));
  const monthName = (month) => name.format(new Date(Date.UTC(audit.year, month - 1)));
  const panel = el("section", null, "ce-quantitative ce-fuel");
  panel.id = "ce-fuel-trade";
  panel.setAttribute("aria-labelledby", "ce-fuel-title");
  const title = el("h3", "U.S. fuel exports to Cuba");
  title.id = "ce-fuel-title";
  panel.append(title, el("p", "The July Census records reproduce EIA’s 3.222 million barrels after rounding. Replaying the published corrections gives about 410,261 barrels and leaves the declared value at $61.14 million."));

  const tools = el("div", null, "ce-fuel-controls");
  const monthLabel = el("label", "Export month ");
  const select = el("select");
  for (const { month } of audit.months) {
    const option = el("option", monthName(month));
    option.value = String(month);
    select.append(option);
  }
  select.value = "7";
  monthLabel.append(select);
  const measures = el("div", null, "ce-fuel-measures");
  measures.setAttribute("role", "group");
  measures.setAttribute("aria-label", "Chart measure");
  const volume = el("button", "Volume");
  const value = el("button", "Export value");
  volume.type = value.type = "button";
  measures.append(volume, value);
  tools.append(monthLabel, measures);
  const chart = el("div", null, "ce-fuel-chart");
  chart.setAttribute("role", "group");
  const legend = el("p", null, "ce-fuel-legend");
  const figures = el("dl", null, "ce-audit-figures");
  figures.setAttribute("aria-live", "polite");
  const caveat = el("p", null, "ce-note");
  const sources = el("div");
  const corrections = el("details", null, "ce-method");
  const correctionTitle = el("summary", "Census correction records");
  const correctionRows = el("ol", null, "ce-fuel-records");
  corrections.append(correctionTitle, correctionRows);
  const records = el("details", null, "ce-method");
  const recordTitle = el("summary", "Search the selected month’s Census rows");
  const searchLabel = el("label", "Search by product code, description or district ");
  const search = el("input");
  search.type = "search";
  searchLabel.append(search);
  const recordList = el("ul", null, "ce-fuel-records");
  records.append(recordTitle, searchLabel, recordList);
  panel.append(tools, legend, chart, figures, caveat, sources, corrections, records);
  panel.append(el("p", "Chapter 27 covers petroleum and other mineral fuels. Volume adds quantities reported in barrels to quantities reported in cubic meters, using EIA’s petroleum-barrel conversion. Rows measured in kilograms have no volume in this comparison. A customs value can locate trade by district and product. Invoices, costs, payment records and ownership are needed to determine who profited.", "ce-note"));
  container.append(panel);

  let mode = "volume";
  function renderChart() {
    const showVolume = mode === "volume";
    volume.setAttribute("aria-pressed", String(showVolume));
    value.setAttribute("aria-pressed", String(!showVolume));
    chart.setAttribute("aria-label", showVolume ? "Monthly export volume in barrels" : "Monthly export value in U.S. dollars");
    legend.textContent = showVolume
      ? "Bars show Census archive volume. Amber marks show the result where all posted corrections match."
      : "Declared export value in U.S. dollars";
    const series = audit.months.map((entry) => showVolume ? entry.barrel_equivalent : entry.value);
    const maximum = Math.max(...series);
    chart.replaceChildren(...audit.months.map(({ month }, i) => {
      const button = el("button", null, "ce-fuel-month");
      button.type = "button";
      const key = monthName(month);
      const estimate = replays.get(month).barrel_equivalent;
      button.setAttribute("aria-label", `${key}, ${showVolume ? `${measure.format(series[i])} barrels` : amounts.format(series[i])}`);
      button.setAttribute("aria-pressed", String(month === Number(select.value)));
      const plot = el("span", null, "ce-fuel-plot");
      const bar = el("i", null, "ce-fuel-bar");
      bar.style.setProperty("--ce-fuel-height", `${100 * series[i] / maximum}%`);
      plot.append(bar);
      if (showVolume && estimate !== null) {
        const tick = el("i", null, "ce-fuel-tick");
        tick.style.setProperty("--ce-fuel-height", `${100 * estimate / maximum}%`);
        plot.append(tick);
      }
      const label = el("span", key.slice(0, 3));
      plot.setAttribute("aria-hidden", "true");
      label.setAttribute("aria-hidden", "true");
      button.append(plot, label);
      button.addEventListener("click", () => {
        select.value = String(month);
        renderMonth();
        for (const mark of chart.children) mark.setAttribute("aria-pressed", String(mark === button));
      });
      return button;
    }));
  }

  function renderRecords() {
    const archive = audit.archives.find(({ month }) => month === Number(select.value));
    const query = search.value.trim().toLowerCase();
    const rows = archive.rows.filter((row) => (row.quantity || row.value) &&
      `${row.code} ${row.description} ${row.district_name}`.toLowerCase().includes(query))
      .sort((left, right) => right.value - left.value);
    recordList.replaceChildren(...rows.map((row) => el("li",
      `${row.code} · ${row.district_name} · ${row.description}. ${measure.format(row.quantity)} ${row.unit} · ${amounts.format(row.value)} · line ${row.line}`)));
    if (!rows.length) recordList.append(el("li", "No rows match this search."));
  }

  function renderMonth() {
    const month = Number(select.value);
    const census = audit.months.find((entry) => entry.month === month);
    const archive = audit.archives.find((entry) => entry.month === month);
    const replay = replays.get(month);
    const displayEia = observed.has(month) ? `${measure.format(observed.get(month))} bbl` : "Outside November release";
    const displayReplay = replay.barrel_equivalent === null
      ? (replay.unresolved_groups.length ? "Unmatched correction groups" : "No corrections listed")
      : `${measure.format(replay.barrel_equivalent)} bbl`;
    figures.replaceChildren(...[
      ["Export value", amounts.format(census.value)],
      ["Value year to date", amounts.format(census.value_ytd)],
      ["Census archive volume", `${measure.format(census.barrel_equivalent)} bbl`],
      ["EIA November 30 table", displayEia],
      ["After matching corrections", displayReplay],
    ].map(([label, amount]) => {
      const group = el("div");
      group.append(el("dt", label), el("dd", amount));
      return group;
    }));
    caveat.textContent = replay.revised_units
      ? `The replay uses ${replay.applied_groups.length} matched correction groups. Declared value after replay is ${amounts.format(replay.revised_units.value)}. This calculation applies the workbook to the archived file.`
      : (replay.unresolved_groups.length
        ? `${replay.unresolved_groups.length} correction groups lack a unique match or a usable replacement. The archive volume is shown as published.`
        : "The selected Census workbook has no Chapter 27 correction groups for this month.");
    sources.replaceChildren();
    sourceLinks(sources, [
      [`Census ${monthName(month)} ZIP`, archive.source],
      ["Census corrections workbook", audit.errata.source],
      ["EIA series", eia.series[0].source],
      ["EIA conversion factors", "https://www.eia.gov/totalenergy/conversion/factors/"],
      ["Download the calculation and rows", resource + "fuel-trade-audit.json"],
    ]);
    const groups = audit.errata.groups.filter((group) => group.month === month);
    corrections.hidden = !groups.length;
    correctionRows.replaceChildren(...groups.map((group) => {
      const first = group.rows[0];
      const sourceLines = matched.get(first.line);
      const rows = group.rows.map((row) => `${row.code} ${row.quantity === null ? "quantity unavailable" : `${measure.format(row.quantity)} ${row.unit}`} (${amounts.format(row.value)})`);
      const state = replay.repeated_groups.includes(first.line) ? "Repeated instruction" :
        (sourceLines ? `Census archive line ${sourceLines.join(", ")}` : "Original row lacks a district-level match");
      return el("li", `${group.posted} · Workbook rows ${first.line}–${group.rows.at(-1).line} · ${first.district_name || "National"} · ${state}. ${rows[0]} → ${rows.slice(1).join(" + ")}.`);
    }));
    renderRecords();
  }

  select.addEventListener("change", () => { renderMonth(); renderChart(); });
  volume.addEventListener("click", () => { mode = "volume"; renderChart(); });
  value.addEventListener("click", () => { mode = "value"; renderChart(); });
  search.addEventListener("input", renderRecords);
  renderChart();
  renderMonth();
}

function renderCopperTariff(audit, through, container) {
  const panel = el("section", null, "ce-quantitative ce-copper");
  panel.id = "ce-copper-tariff";
  panel.setAttribute("aria-labelledby", "ce-copper-heading");
  const heading = el("h3", "The refined copper tariff");
  heading.id = "ce-copper-heading";
  panel.append(heading);
  container.append(panel);

  if (through && through < audit.observed_on) {
    panel.append(el("p", "The matched import and market comparison was compiled on December 31. Earlier sources are available under Records."));
    return;
  }

  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const unitPrice = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const percent = new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const band = (low, high) => dollars.format(low) + "–" + dollars.format(high);
  const metrics = (rows) => {
    const list = el("dl", null, "ce-audit-figures");
    for (const [key, value] of rows) {
      const group = el("div");
      group.append(el("dt", key), el("dd", value));
      list.append(group);
    }
    return list;
  };
  const sources = [
    ["December 30 proclamation", audit.proclamation],
    ["Tariff annex", audit.annex_source],
  ];
  panel.append(el("p", "Seven refined copper classifications face an additional duty of 15% from January 1, 2027 and 30% from January 1, 2028. The proclamation sets conditions for manufacturing drawback."));
  const controls = el("div", null, "ce-audit-tabs");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Copper evidence");
  const content = el("div");
  content.id = "ce-copper-content";
  panel.append(controls, content);
  sourceLinks(panel, [...sources, ["Download the Blood audit", resource + "copper-tariff-audit.json"]]);

  function imports() {
    const product = el("select");
    const productLabel = el("label", "Tariff classification", "ce-copper-filter");
    productLabel.append(product);
    for (const scope of audit.scopes) product.add(new Option(scope.label + (scope.hts === "all" ? "" : " · " + scope.hts), scope.hts));
    const summary = el("div", null, "ce-copper-summary");
    summary.setAttribute("aria-live", "polite");
    const countries = el("div", null, "ce-copper-countries");
    const detail = el("div", null, "ce-copper-country-detail");
    detail.setAttribute("aria-live", "polite");
    content.replaceChildren(productLabel, summary, detail, countries);
    sourceLinks(content, [["October Census archive", audit.imports.source], ["Census file layouts", audit.imports.layout]]);
    function showScope() {
      const scope = audit.scopes.find((entry) => entry.hts === product.value);
      const total = scope.total;
      summary.replaceChildren(el("strong", dollars.format(total.value_ytd)),
        el("p", "U.S. import value for consumption, January–October 2026"));
      countries.replaceChildren(el("h4", "Countries of origin"));
      detail.replaceChildren();
      const entries = el("ul");
      countries.append(entries);
      const chooseCountry = (origin, item) => {
        if (item) item.append(detail);
        else countries.before(detail);
        detail.replaceChildren(el("h4", origin.origin), metrics([
          ["October import value", dollars.format(origin.value_oct)],
          ["January–October import value", dollars.format(origin.value_ytd)],
          ["Quantity, kg", number.format(origin.kilograms_ytd)],
          ["Calculated duties in Census", dollars.format(origin.calculated_duty_ytd)],
          ["15% on the same base", dollars.format(origin.rate_2027_on_base_cents / 100)],
          ["30% on the same base", dollars.format(origin.rate_2028_on_base_cents / 100)],
        ]), el("p", "The rate scenarios hold January–October import values fixed. They exclude changes in trade and duty drawback."));
        for (const row of entries.querySelectorAll("button")) {
          row.setAttribute("aria-pressed", String(row.dataset.country === origin.origin));
        }
      };
      for (const origin of scope.origins.filter((item) => item.value_ytd > 0)) {
        const share = 100 * origin.value_ytd / Math.max(1, total.value_ytd);
        const button = el("button");
        button.type = "button";
        button.dataset.country = origin.origin;
        button.setAttribute("aria-controls", "ce-copper-country-detail");
        const bar = el("span", null, "ce-copper-bar");
        bar.style.setProperty("--ce-copper-share", share + "%");
        bar.setAttribute("aria-hidden", "true");
        button.append(el("span", origin.origin), el("strong", new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(share) + "%"), bar);
        const item = el("li");
        button.addEventListener("click", () => chooseCountry(origin, item));
        item.append(button);
        entries.append(item);
      }
      chooseCountry(total);
    }
    detail.id = "ce-copper-country-detail";
    product.addEventListener("change", showScope);
    showScope();
  }

  function holdings() {
    const annual = el("details", null, "ce-licensing-records");
    annual.append(el("summary", "Seven rows in Trump’s 2025 annual disclosure"));
    const positions = el("ul", null, "ce-copper-filings");
    for (const position of audit.annual) {
      const row = el("li", band(position.low, position.high));
      appendLink(row, `PDF p. ${position.page}, row ${position.row}`, position.source);
      positions.append(row);
    }
    annual.append(positions);
    const trades = el("ul", null, "ce-copper-filings");
    for (const trade of audit.trades) {
      const item = el("li");
      item.append(el("strong", `${trade.filer} · ${trade.action} · ${trade.traded}`),
        el("span", band(trade.low, trade.high)));
      appendLink(item, `Filed ${trade.published} · PDF p. ${trade.page}, row ${trade.row}`, trade.source);
      trades.append(item);
    }
    content.replaceChildren(el("h4", "Freeport-McMoRan"), metrics([
      ["Trump’s 2025 holdings, reported bands", band(audit.annual_value_low, audit.annual_value_high)],
      ["Trump’s four 2026 purchases, reported bands", band(audit.trump_purchase_low, audit.trump_purchase_high)],
    ]), el("p", "Reviewed Trump transaction reports run through " + audit.latest_trump_ptr + ". Current positions, trading authority and realized gains require separate account records."),
    annual, trades, el("h4", "U.S. government equity in Trilogy Metals"), metrics([
      ["Common shares acquired", number.format(audit.trilogy_common_shares)],
      ["Paid for both legs", dollars.format(audit.trilogy_paid_cents / 100)],
      ["Common-share value at the December 31 capture", dollars.format(audit.trilogy_stock_only_microunits / 1e6)],
      ...(audit.trilogy_stock_only_completed_microunits ? [
        ["Common-share value at the December 31 close", dollars.format(audit.trilogy_stock_only_completed_microunits / 1e6)],
      ] : []),
    ]), el("p", "The federal purchase also conveyed warrants and an option on existing South32 shares. Their value is outside the common-share estimate."));
    sourceLinks(content, [["September 11 closing announcement", audit.trilogy.source], ["SEC exhibit with exercise terms", audit.trilogy.terms]]);
  }

  function market() {
    const symbols = { FCX: "Freeport-McMoRan", SCCO: "Southern Copper", TMQ: "Trilogy Metals", COPX: "Copper miners ETF", SPY: "S&P 500 ETF" };
    const label = el("label", "Security", "ce-copper-filter");
    const choices = el("select");
    for (const quote of audit.market) choices.add(new Option(`${quote.symbol} · ${symbols[quote.symbol]}`, quote.symbol));
    label.append(choices);
    const result = el("div", null, "ce-copper-market-result");
    result.setAttribute("aria-live", "polite");
    content.replaceChildren(label, result);
    function showMarket() {
      const quote = audit.market.find((item) => item.symbol === choices.value);
      const pct = (value) => percent.format(value / 100);
      result.replaceChildren(metrics([
        ["December 30 close", unitPrice.format(quote.prior.close_microunits / 1e6)],
        ["December 31 opening gap", pct(quote.opening_gap_pct)],
        ["December 31 change at capture", pct(quote.live_change_pct)],
        ["Volume before the announcement", number.format(quote.prior.volume_shares)],
        ["December 31 volume at capture", number.format(quote.live.volume_shares)],
      ]), el("p", `${quote.reference_abs_gap_at_least} of the preceding ${quote.reference_sessions} full sessions had an opening gap at least as large in absolute terms. ${quote.reference_volume_at_least_live} reached the volume already traded by the December 31 capture.`),
      el("p", `Capture time ${quote.captured_label}. The December 31 session was in progress. Volume counts compare with completed sessions and cannot identify who traded.`));
      sourceLinks(result, [[`${quote.symbol} price history`, quote.source]]);
      if (quote.completed) {
        const { quote: closing, change_pct, opening_gap_pct, ohlc_revised, source_check,
          reference_abs_change_at_least, reference_volume_at_least } = quote.completed;
        const section = el("section");
        const title = el("h4", "Completed December 31 session");
        title.id = "ce-copper-final-session";
        section.setAttribute("aria-labelledby", title.id);
        section.append(title, metrics([
          ["Close", unitPrice.format(closing.session.close_microunits / 1e6)],
          ["Closing change", pct(change_pct)],
          ["Session volume", number.format(closing.session.volume_shares)],
        ]), el("p", `${reference_abs_change_at_least} of the preceding ${quote.reference_sessions} full sessions matched or exceeded the absolute closing change. ${reference_volume_at_least} matched or exceeded the completed volume.`));
        if (ohlc_revised) {
          section.append(el("p", `The provider revised the trading range or opening quote after the intraday capture. The completed opening gap was ${pct(opening_gap_pct)}.`, "ce-note"));
        }
        const links = [[`${quote.symbol} completed trading record`, closing.source]];
        if (source_check) {
          section.append(el("p", `A second provider reports a close of ${unitPrice.format(source_check.session.close_microunits / 1e6)} and ${number.format(source_check.session.volume_shares)} shares.`));
          links.push(["Second provider’s completed record", source_check.source]);
        }
        sourceLinks(section, links);
        result.append(section);
      }
    }
    choices.addEventListener("change", showMarket);
    showMarket();
  }

  const modes = [["Imports", imports], ["Holdings", holdings], ["Market", market]];
  const buttons = modes.map(([text, render]) => {
    const button = el("button", text);
    button.type = "button";
    button.setAttribute("aria-controls", content.id);
    button.addEventListener("click", () => activate(button, render));
    controls.append(button);
    return button;
  });
  function activate(active, render) {
    for (const button of buttons) button.setAttribute("aria-pressed", String(active === button));
    render();
  }
  activate(buttons[0], imports);
}

function renderCopperPositions(audit, through, container) {
  const panel = el("section", null, "ce-quantitative ce-copper-positioning");
  panel.id = "ce-copper-positioning";
  panel.setAttribute("aria-labelledby", "ce-copper-position-heading");
  const heading = el("h3", "Copper futures around the tariff announcements");
  heading.id = "ce-copper-position-heading";
  panel.append(heading);
  container.append(panel);

  const titles = {
    "july-signal": "July 8, 2025 · Trump floats 50%",
    "july-scope": "July 30, 2025 · Signed tariff narrows scope",
    "december-scope": "December 30, 2026 · Before the refined tariff",
  };
  const visible = audit.windows.filter((row) => !through || row.published <= through);
  if (!visible.length) {
    panel.append(el("p", "The first position report in this comparison was released on July 11, 2025."));
    return;
  }
  const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
  const signedPercent = new Intl.NumberFormat("en-US", {
    style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero",
  });
  const price = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 4,
  });
  const showDate = (value) => date.format(new Date(value + "T00:00:00Z"));
  const receipts = {
    "july-signal": ["Original CFTC position report", "https://www.cftc.gov/MarketReports/CommitmentsofTraders/HistoricalViewable/cot070825"],
    "july-scope": ["Original CFTC position report", "https://www.cftc.gov/MarketReports/CommitmentsofTraders/HistoricalViewable/cot080525"],
    "december-scope": ["CFTC release calendar", audit.inputs.schedule],
  };
  const quoteDates = {
    "july-signal": ["2025-07-08"],
    "july-scope": ["2025-07-29", "2025-07-30", "2025-07-31"],
    "december-scope": [],
  };
  const control = (name) => {
    const label = el("label", name, "ce-copper-filter");
    const select = el("select");
    label.append(select);
    return { label, select };
  };
  const window = control("Policy announcement");
  for (const row of visible.filter(({ basis }) => basis === "FutOnly")) {
    window.select.add(new Option(titles[row.id], row.id));
  }
  const positions = control("Position report");
  positions.select.add(new Option("Futures only", "FutOnly"));
  positions.select.add(new Option("Futures and options combined", "Combined"));

  const controls = el("div", null, "ce-copper-position-controls");
  controls.append(window.label, positions.label);
  const summary = el("div", null, "ce-copper-summary");
  summary.setAttribute("aria-live", "polite");
  const groupRows = el("ul", null, "ce-copper-position-bars");
  groupRows.setAttribute("aria-label", "Net position changes by trader category");
  const context = el("p");
  const quotes = el("div", null, "ce-copper-price-area");
  panel.append(el("p", "Open interest measures outstanding positions at each CFTC snapshot. Trading volume counts contracts exchanged during a session."),
    controls, summary, el("h4", "Changes in net positions"), groupRows, context, quotes);
  const links = el("div");
  panel.append(links);

  function render() {
    const row = visible.find((item) => item.id === window.select.value && item.basis === positions.select.value);
    const start = showDate(row.before);
    const end = showDate(row.snapshot);
    const units = row.basis === "FutOnly" ? "contracts" : "futures equivalents";
    summary.replaceChildren(el("strong", signed.format(row.open_interest_change)),
      el("p", `Change in open interest, ${start} to ${end} (${units})`),
      el("p", `${number.format(row.prior_open_interest)} → ${number.format(row.snapshot_open_interest)}`));
    const max = Math.max(1, ...row.groups.map(({ change }) => Math.abs(change)));
    const items = row.groups.map((group) => {
      const item = el("li");
      const line = el("div", null, "ce-copper-signed-line");
      line.dataset.direction = group.change < 0 ? "down" : "up";
      line.style.setProperty("--ce-change-share", `${50 * Math.abs(group.change) / max}%`);
      line.setAttribute("aria-hidden", "true");
      item.append(el("span", group.group), el("strong", signed.format(group.change)), line);
      return item;
    });
    groupRows.replaceChildren(...items);
    const range = row.reference
      ? `${row.equally_large} of the preceding ${row.reference} weekly changes in open interest were at least as large in absolute terms.`
      : "The latest available positions precede the December 30 evening announcement. The CFTC schedules the next release for January 4.";
    context.textContent = `${range} The aggregate rows give neither order times nor account identities.`;
    if (row.open_interest_change !== row.reported_oi_change) {
      context.append(document.createTextNode(` The CFTC lists a change of ${signed.format(row.reported_oi_change)}. The value above subtracts its published snapshot totals.`));
    }
    const reports = audit.quotes.filter(({ date }) => quoteDates[row.id].includes(date) && (!through || date <= through));
    quotes.replaceChildren();
    if (reports.length) {
      quotes.append(el("h4", "September 2025 copper futures"));
      const list = el("ul", null, "ce-copper-filing-quotes");
      for (const quote of reports) {
        const item = el("li");
        const volume = quote.following_report_volume ?? quote.estimated_volume;
        const volumeLabel = quote.following_report_volume === null ? "same-day volume estimate" : "volume in the following report";
        item.append(el("strong", showDate(quote.date)),
          el("span", `${price.format(quote.last_ticks / 2000)} per lb · ${signedPercent.format(quote.return_pct / 100)}`),
          el("span", `${number.format(volume)} ${volumeLabel}, all contract months`));
        appendLink(item, "AP futures table", quote.source);
        list.append(item);
      }
      quotes.append(list);
    }
    links.replaceChildren();
    sourceLinks(links, [receipts[row.id], ["CFTC data and definitions", audit.inputs.dataset],
      ["Download the positions and calculations", resource + "copper-positions-audit.json"]]);
  }
  window.select.addEventListener("change", render);
  positions.select.addEventListener("change", render);
  render();
  if (!through || through >= "2026-12-23") {
    const inquiry = el("details", null, "ce-licensing-records");
    inquiry.append(el("summary", "The closed Susquehanna inquiry"));
    inquiry.append(el("p", "Reuters reported that a CFTC closing memo identified Susquehanna Securities as the largest buyer of copper futures and options in the trading examined. The CFTC said staff closed the inquiry on February 2, 2026 and found no evidence of wrongdoing. The published account supplies no firm-level order times, net exposure or realized gain."));
    const inquirySources = [["Reuters on the closing report", "https://www.investing.com/news/economy-news/us-probed-susquehannas-copper-trades-closed-case-document-shows-5102713"]];
    if (!through || through >= audit.inputs.as_of) {
      inquirySources.push(["FINRA BrokerCheck filing", "https://files.brokercheck.finra.org/firm/firm_35874.pdf#page=8"]);
    }
    sourceLinks(inquiry, inquirySources);
    panel.append(inquiry);
  }
}

function renderCopperVenues(audit, through, container) {
  if (through && through < audit.as_of) return;
  const panel = el("section", null, "ce-quantitative ce-copper-venues");
  panel.id = "ce-copper-venues";
  panel.setAttribute("aria-labelledby", "ce-copper-venues-title");
  const heading = el("h3", "Trading around the copper tariff release");
  heading.id = "ce-copper-venues-title";

  const qty = (value) => number.format(value / 1e6);
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const fmtTime = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", hour: "numeric", minute: "2-digit", second: "2-digit",
  });
  const time = (value) => fmtTime.format(new Date(value * 1000));
  const market = el("select");
  market.id = "ce-copper-venue-contract";
  const marketLabel = el("label", "Prediction-market contract", "ce-copper-filter");
  marketLabel.htmlFor = market.id;
  market.setAttribute("aria-label", "Prediction-market contract");
  marketLabel.append(market);
  for (const row of audit.series) market.add(new Option(row.title, row.id));
  const strike = el("select");
  strike.id = "ce-copper-venue-threshold";
  const strikeLabel = el("label", "Copper price threshold", "ce-copper-filter");
  strikeLabel.htmlFor = strike.id;
  strikeLabel.append(strike);
  const selectors = el("div", null, "ce-copper-position-controls");
  selectors.append(marketLabel, strikeLabel);
  const result = el("div", null, "ce-copper-tape");
  result.setAttribute("aria-live", "polite");
  const detail = el("div", null, "ce-copper-venue-results");
  panel.append(heading, el("p", "The White House proclamation page records publication at 9:39:01 p.m. Eastern on December 30, 2026."),
    selectors, result, detail);
  sourceLinks(panel, [["White House proclamation", audit.publication_source],
    ["Kalshi minute data", audit.venue_source], ["Download the trade and volume comparison", resource + "copper-venues-audit.json"]]);
  container.append(panel);

  function addVolumes(series, tape, selected) {
    const figures = el("dl", null, "ce-audit-figures");
    const values = [];
    for (const group of tape.windows) {
      const row = el("div", null, "ce-copper-volume-cell");
      const label = el("dt", group.label);
      const metric = el("dd", qty(group.shares_micro));
      const measure = series.quote === "USD" ? "contracts" : "shares";
      metric.append(el("small", " " + measure));
      row.append(label, metric, el("dd", `${number.format(group.fills)} fills`, "ce-copper-tape-fills"));
      figures.append(row);
      const info = el("li");
      const stake = group.yes_turnover_micro + group.no_turnover_micro;
      const priceLabel = selected && group.last_yes_ticks !== null
        ? ` · Last Yes-equivalent price ${(group.last_yes_ticks / 10000).toFixed(2)}¢` : "";
      const turnover = series.quote === "USDC" ? `${(stake / 1e6).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC` : usd.format(stake / 1e6);
      info.textContent = `${group.label} · Turnover ${turnover}${priceLabel}`;
      values.push(info);
    }
    result.replaceChildren(figures);
    const more = el("details", null, "ce-licensing-records");
    const stats = el("ul");
    stats.append(...values);
    more.append(el("summary", "Turnover" + (selected ? " and last prices" : "")), stats);
    result.append(more);
  }

  function addKalshi(series) {
    const anchor = audit.anchors.find(({ ticker }) => ticker === series.id);
    const intervals = anchor.volumes.reduce((bins, volume, index) => {
      if (index !== 179) {
        const offset = index < 179 ? index : index - 180;
        const bucket = (index < 179 ? 0 : 6) + Math.floor(offset / 30);
        bins[bucket] += volume;
      }
      return bins;
    }, Array(12).fill(0));
    const max = Math.max(1, ...intervals);
    const bars = el("div", null, "ce-copper-minute-chart");
    bars.setAttribute("role", "group");
    bars.setAttribute("aria-label", "Contract volume by time before and after publication");
    const caption = el("p", null, "ce-copper-minute-caption");
    caption.setAttribute("aria-live", "polite");
    const highlighted = intervals.map((volume, index) => {
      const bar = el("button");
      bar.type = "button";
      bar.style.setProperty("--ce-copper-bar-height", `${(volume / max) * 100}%`);
      const start = (index < 6 ? anchor.start : anchor.split_end) + index % 6 * 1800;
      const text = `${time(start)} to ${time(start + (index % 6 === 5 ? 1740 : 1800))} Eastern · ${qty(volume)} contracts`;
      bar.setAttribute("aria-label", text);
      bar.addEventListener("click", () => caption.textContent = text);
      bar.addEventListener("focus", () => caption.textContent = text);
      return bar;
    });
    for (const [index, label] of ["Before publication", "After publication"].entries()) {
      const group = el("div");
      const columns = el("div", null, "ce-copper-minute-columns");
      columns.append(...highlighted.slice(index * 6, index * 6 + 6));
      group.append(el("strong", label), columns);
      bars.append(group);
    }
    detail.append(el("h4", `${series.label} event across all strikes`), bars, caption);
    caption.textContent = "Select a bar to inspect its time interval and volume.";
    detail.append(el("p", "Kalshi settles both events on the Pyth copper price at 5 p.m. Eastern on December 31. The public tape includes executions and their initiating side. Account identities and unexecuted orders require other records."));
    if (series.label === "Daily") {
      const multiple = (anchor.after_micro / audit.max_after_micro).toFixed(1);
      const comparison = el("p", `${audit.before_at_least} of ${audit.baseline_count} earlier daily windows matched or exceeded the before volume. The after window traded ${multiple} times the largest prior comparison of ${qty(audit.max_after_micro)} contracts.`);
      const matches = el("details", null, "ce-licensing-records");
      matches.append(el("summary", "Matched overnight sessions"));
      const list = el("ul", null, "ce-copper-venue-baselines");
      for (const row of [...audit.matched].sort((a, b) => b.date.localeCompare(a.date))) {
        const item = el("li");
        item.append(el("span", row.date), el("span", `${qty(row.before_micro)} before`), el("span", `${qty(row.after_micro)} after`));
        list.append(item);
      }
      matches.append(el("p", "The dates give the contracts’ settlement days. Each comparison uses 179 whole minutes on each side of the same clock, with the minute containing the publication time removed. Two early-close events fell outside the comparison."), list);
      detail.append(comparison, matches);
    }
  }

  function render() {
    const series = audit.series.find(({ id }) => id === market.value);
    const isKalshi = series.quote === "USD";
    const selected = isKalshi ? series.markets.find(({ id }) => id === strike.value) : series.markets[0];
    detail.replaceChildren();
    addVolumes(series, selected || series, Boolean(selected));
    if (isKalshi) {
      addKalshi(series);
    } else if (series.winner) {
      detail.append(el("p", "This contract opened July 11, after the July 8 cabinet remark. The July 30 middle window covers the reporting and White House publication. The last fill from 3 to 6 p.m. paid 92.49¢ for No. The contract later resolved Yes."));
    } else {
      detail.append(el("p", "The rules cover tariff line 8544.49.3040 for insulated copper conductors. The December 30 proclamation lists seven refined copper classifications in Chapter 74."));
    }
    sourceLinks(detail, [["Open the original contract", series.url]]);
  }

  function selectSeries() {
    const series = audit.series.find(({ id }) => id === market.value);
    strikeLabel.hidden = series.quote !== "USD";
    strike.replaceChildren(new Option("All listed strikes", ""));
    if (!strikeLabel.hidden) {
      for (const item of [...series.markets].sort((a, b) => a.slot - b.slot)) {
        strike.add(new Option(`Above ${usd.format(item.slot / 100)} per pound`, item.id));
      }
    }
    render();
  }

  market.addEventListener("change", selectSeries);
  strike.addEventListener("change", render);
  selectSeries();
}

const autoMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const autoCompactMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 });

function autoSelect(label, options) {
  const field = el("label", label);
  const select = el("select");
  select.setAttribute("aria-label", label);
  for (const [value, text] of options) {
    const option = el("option", text);
    option.value = value;
    select.append(option);
  }
  field.append(select);
  return [field, select];
}

function shareBar(portion, total) {
  const bar = el("div", null, "ce-vca-access-chart");
  bar.setAttribute("aria-hidden", "true");
  const observed = el("span");
  observed.dataset.status = "approved";
  observed.style.flexGrow = String(portion / total);
  const rest = el("span");
  rest.dataset.status = "without_dated_action";
  rest.style.flexGrow = String((total - portion) / total);
  bar.append(observed, rest);
  return bar;
}

function autoMeasure(parent, label, value) {
  const row = el("div");
  row.append(el("dt", label), el("dd", value));
  parent.append(row);
}

function renderCanadaAutoCapacity(data, parent) {
  const section = el("section", null, "ce-auto-section");
  const heading = el("h4", "Model the capacity expansion allowance");
  heading.id = "ce-canada-auto-capacity";
  section.setAttribute("aria-labelledby", heading.id);
  const [projectField, project] = autoSelect("Company project", data.projects.map((row) => [row.id, row.company]));
  project.value = "honda-ohio";
  const projectControls = el("div", null, "ce-auto-controls");
  projectControls.append(projectField);
  const projectNote = el("div");
  function showProject() {
    const row = data.projects.find((item) => item.id === project.value);
    const figures = el("dl", null, "ce-audit-figures");
    autoMeasure(figures, "Proposed annual plant capacity", row.proposed_plant_capacity == null
      ? "Undisclosed in this source" : number.format(row.proposed_plant_capacity));
    autoMeasure(figures, "Projected annual U.S. capacity", row.aggregate_us_capacity == null
      ? "Undisclosed in this source" : number.format(row.aggregate_us_capacity));
    autoMeasure(figures, "Commerce approval and eligible volume", "Unverified");
    projectNote.replaceChildren(el("p", row.plant + " · " + row.announced), figures, el("p", row.observation));
    sourceLinks(projectNote, [["Company announcement", row.source]]);
  }

  const [presetField, preset] = autoSelect("Illustrative scenario",
    data.results.map(({ scenario }, index) => [String(index), scenario.name]));
  const custom = new Option("Custom inputs", "custom");
  custom.disabled = true;
  preset.add(custom);
  const [rateField, rate] = autoSelect("Passenger-vehicle baseline",
    [["announced", "Announced 35% rate"], ["prior_passenger", "Earlier 25% rate"]]);
  const [routeField, route] = autoSelect("Hypothetical approval route", [
    ["usmca", "20% on non-U.S. content"],
    ["combined-usmca", "10% combined · USMCA-qualified"],
    ["combined", "10% combined · nonpreferential"],
  ]);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(presetField, rateField, routeField);
  function addInput(label, max, step, min = 0) {
    const field = el("label", label);
    const input = el("input");
    input.type = "number";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    field.append(input);
    controls.append(field);
    return input;
  }
  const capacity = addInput("Hypothetical net U.S. capacity per year", 1_000_000, 1);
  const entries = addInput("Comparable imports per year", 1_000_000, 1);
  const value = addInput("Customs value per entry (USD)", 250_000, 0.01);
  const content = addInput("Verified U.S. content share (%)", 100, 1);
  const ordinary = addInput("Ordinary Column 1 duty (%)", 50, 0.01);
  const years = addInput("Years at these volumes", 5, 1, 1);
  const cap = addInput("Optional total cap (USD)", 1_000_000_000_000, 0.01);
  const estimates = el("dl", null, "ce-audit-figures");
  estimates.setAttribute("aria-live", "polite");
  const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

  function update() {
    const usmca = route.value !== "combined";
    content.disabled = !usmca;
    ordinary.disabled = usmca;
    estimates.replaceChildren();
    const required = [capacity, entries, value, years, usmca ? content : ordinary];
    if (required.some((input) => !input.validity.valid || input.value === "") || !cap.validity.valid) {
      autoMeasure(estimates, "Scenario", "Enter values within the allowed field ranges.");
      return;
    }
    const rates = data.rates_bps;
    const nonUSPercent = 100 - (usmca ? content.valueAsNumber : 0);
    const ordinaryBps = usmca ? 0 : Math.round(ordinary.valueAsNumber * 100);
    const valueCents = Math.round(value.valueAsNumber * 100);
    const dutyCents = (perMillion) => Math.round(valueCents * perMillion / 1_000_000);
    const baseline = dutyCents(nonUSPercent * rates[rate.value] + 100 * ordinaryBps);
    const relief = dutyCents(route.value === "usmca"
      ? nonUSPercent * rates.approved_usmca_auto : 100 * rates.approved_combined);
    const eligible = Math.min(capacity.valueAsNumber, entries.valueAsNumber);
    const annual = (baseline - relief) * eligible;
    const period = annual * years.valueAsNumber;
    const capped = cap.value === "" ? period : Math.min(period, Math.round(cap.valueAsNumber * 100));
    autoMeasure(estimates, "Modeled eligible entries per year", number.format(eligible));
    autoMeasure(estimates, "Baseline duty per entry", dollars.format(baseline / 100));
    autoMeasure(estimates, "Duty per entry with hypothetical approval", dollars.format(relief / 100));
    autoMeasure(estimates, "Annual duty reduction", dollars.format(annual / 100));
    autoMeasure(estimates, "Total duty reduction", dollars.format(period / 100));
    if (cap.value !== "") autoMeasure(estimates, "Total reduction after modeled cap", dollars.format(capped / 100));
  }

  function loadPreset() {
    const { scenario } = data.results[Number(preset.value)];
    rate.value = scenario.apply_announced_rate ? "announced" : "prior_passenger";
    route.value = scenario.relief_route === "usmca" ? "usmca" : scenario.usmca ? "combined-usmca" : "combined";
    capacity.value = scenario.prospective_net_capacity;
    entries.value = scenario.comparable_entries_per_year;
    value.value = scenario.customs_value_cents / 100;
    content.value = scenario.us_content_percent;
    ordinary.value = scenario.ordinary_duty_bps / 100;
    years.value = scenario.years;
    cap.value = scenario.cumulative_cap_cents == null ? "" : scenario.cumulative_cap_cents / 100;
    update();
  }

  project.addEventListener("change", showProject);
  controls.addEventListener("input", (event) => {
    if (event.target === preset) return;
    preset.value = "custom";
    update();
  });
  preset.addEventListener("change", loadPreset);
  section.append(heading, el("p", "Commerce can grant an annual allowance up to the approved net increase in U.S. capacity for comparable imports. It can limit the duration and value, tie relief to milestones, and recover duties if conditions fail."),
    projectControls, projectNote, controls, estimates, el("p", "The scenario uses the smaller of hypothetical net capacity and comparable imports and holds annual volumes constant. A negative reduction means higher modeled duty. Companies’ announced capacity figures stay separate from the scenario inputs."));
  sourceLinks(section, [["Capacity expansion proclamation", data.policy_url],
    ["Download the Blood input", resource + "canada-auto-capacity-input.json"],
    ["Download the Blood results", resource + "canada-auto-capacity.json"]]);
  parent.append(section);
  showProject();
  loadPreset();
}

function renderCanadaAutoLobbying(data, through, parent) {
  const section = el("section", null, "ce-auto-section");
  const heading = el("h4", "Lobbying before the auto proclamations");
  heading.id = "ce-canada-auto-lobbying";
  section.setAttribute("aria-labelledby", heading.id);
  const [groupField, group] = autoSelect("Lobbying client group", [
    ["all", "All 11 groups"], ...Object.entries(data.groups),
  ]);
  const [periodField, period] = autoSelect("Lobbying reporting quarter", [
    ["all", "2025 and 2026"], ["2025", "2025"], ["2026", "2026"],
    ...[2025, 2026].flatMap((year) => [1, 2, 3, 4].map((quarter) =>
      [`${year}-${quarter}`, `${year} Q${quarter}`])),
  ]);
  const [topicField, topic] = autoSelect("Topic named in filing", [
    ["all", "All filings"], ...data.topics.map((label) => [label, label]),
  ]);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(groupField, periodField, topicField);
  const metrics = el("dl", null, "ce-audit-figures");
  metrics.setAttribute("aria-live", "polite");
  const agencyList = el("div");
  const rowsList = el("ul", null, "ce-auto-codes");
  const details = el("details");
  const summary = el("summary");
  const more = el("button", "Show older filings");
  more.type = "button";
  details.append(summary, rowsList, more);
  const selected = new Map();
  for (const filing of data.filings) {
    if (filing.kind === "registration" || filing.posted.slice(0, 10) > through) continue;
    const key = `${filing.firm_id}/${filing.client_id}/${filing.year}/${filing.quarter}`;
    const prior = selected.get(key);
    if (!prior || Date.parse(filing.posted) > Date.parse(prior.posted)) selected.set(key, filing);
  }
  const current = [...selected.values()].sort((a, b) => Date.parse(b.posted) - Date.parse(a.posted) || a.id.localeCompare(b.id));
  let visible = [];
  let drawn = 0;
  const billingLabels = {
    in_house: "In-house expenses", direct: "Outside firm income", subcontract: "Subcontract income",
  };
  const mapLinks = {
    "d19a31aa-5750-47a8-a228-31ef9c48ad2f": ["ford-motor-company", "canada-auto-ford-lda-q3-edge"],
    "ff65e162-c498-4c5d-8c4d-a338ee2fe839": ["general-motors", "canada-auto-gm-lda-q3-edge"],
    "1efa3a5a-0f4f-4f68-ae4b-f36300f7d3ce": ["american-automotive-policy-council", "canada-auto-aapc-lda-q3-edge"],
    "41cb4fbb-a764-424c-a35c-58d808a25076": ["american-honda-motor", "canada-auto-honda-lda-q3-edge"],
    "c529805a-5260-4d53-bba1-52ae6e2ca7d1": ["toyota-motor-north-america", "canada-auto-toyota-lobby-congress"],
  };
  const matches = (issue) => topic.value === "all" || issue.description.split(" · ").includes(topic.value);

  function appendRows() {
    for (const row of visible.slice(drawn, drawn + 15)) {
      const item = el("li");
      const cents = row.expenses_cents ?? row.income_cents;
      const when = `${row.year} Q${row.quarter} · posted ${row.posted.slice(0, 10)}`;
      const amount = cents === null ? "Amount undisclosed" : autoMoney.format(cents / 100);
      const notes = row.issues.filter(matches).map((issue) => issue.description);
      const receipt = el("span");
      appendLink(receipt, "Original LD-2 filing", row.source);
      item.append(el("strong", row.named_client), el("span", row.firm + " · " + when),
        el("span", `${billingLabels[row.billing]} · ${amount}${row.kind === "no_activity" ? " · No activity reported" : ""}`));
      if (notes.length) item.append(el("span", [...new Set(notes)].join(" • ")));
      item.append(receipt);
      if (mapLinks[row.id]) {
        const [entity, edge] = mapLinks[row.id];
        const link = el("a", "See the relationship in the network");
        link.href = "?" + new URLSearchParams({ case: "canada-auto", entity, item: edge, through });
        item.append(link);
      }
      rowsList.append(item);
    }
    drawn += 15;
    more.hidden = drawn >= visible.length;
  }

  function update() {
    const [year, quarter] = period.value.split("-");
    visible = current.filter((row) =>
      (group.value === "all" || row.group === group.value)
      && (year === "all" || row.year === Number(year))
      && (!quarter || row.quarter === Number(quarter))
      && (topic.value === "all" || row.issues.some(matches)));
    const cents = { in_house: 0, direct: 0, subcontract: 0 };
    const recipients = new Map();
    for (const row of visible) {
      cents[row.billing] += row.expenses_cents ?? row.income_cents ?? 0;
      const offices = new Set(row.issues.filter(matches).flatMap((issue) => issue.agencies));
      for (const office of offices) recipients.set(office, (recipients.get(office) ?? 0) + 1);
    }
    metrics.replaceChildren();
    autoMeasure(metrics, "Latest filings available by cutoff", number.format(visible.length));
    for (const [kind, label] of Object.entries(billingLabels)) {
      autoMeasure(metrics, label, visible.length ? autoMoney.format(cents[kind] / 100) : "—");
    }
    agencyList.replaceChildren();
    if (recipients.size) {
      const ranked = [...recipients].sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b));
      const body = el("ul", null, "ce-auto-codes");
      for (const [office, count] of ranked) body.append(el("li", `${office} · ${number.format(count)} filings`));
      const agencies = el("details");
      agencies.append(el("summary", "Government bodies named alongside matched issues"), body);
      agencyList.append(agencies);
    }
    summary.textContent = `Read ${number.format(visible.length)} original filing links`;
    rowsList.replaceChildren();
    drawn = 0;
    if (!visible.length) rowsList.append(el("li", "No filings match these filters at this cutoff."));
    appendRows();
  }
  controls.addEventListener("change", update);
  more.addEventListener("click", appendRows);
  section.append(heading,
    el("p", "These quarterly reports cover a selected set of manufacturers, suppliers and trade associations. For each registrant, client and quarter, the screen uses the latest filing available by the cutoff and tags topics from the issue descriptions."),
    controls, metrics, el("p", "Dollar amounts cover every issue in a filing. The subcontract category uses client names that say one firm filed on behalf of another party. The three billing categories can describe overlapping activity. A government body listed alongside an issue gives no individual meeting, position or decision."),
    agencyList, details,
    el("p", "LDA.gov data retrieved December 31, 2026 Eastern. Senate Office of Public Records cannot vouch for the data or analyses derived from these data after the data have been retrieved from LDA.gov."));
  sourceLinks(section, [["Senate LDA search", "https://lda.gov/filings/public/filing/search/"],
    ["Blood audit of the quarterly filings", resource + "canada-auto-lobbying.json"],
    ["Search coverage and archived query receipts", resource + "canada-auto-lobbying-coverage.json"]]);
  parent.append(section);
  update();
}

function renderCanadaAuto(data, market, disclosures, capacity, lobbying, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-canada-auto");
  const heading = el("h3", "Canadian auto tariffs and import exposure");
  heading.id = "ce-canada-auto";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (through < data.input.as_of) {
    section.append(el("p", "The White House published these two actions on December 31, 2026."));
    if (lobbying) renderCanadaAutoLobbying(lobbying, through, section);
    renderCanadaAutoDisclosures(disclosures, through, section);
    return;
  }
  section.append(el("p", "The December 31 actions raised the announced Canadian passenger-vehicle rate from 25% to 35%, set a 35% rate on listed core parts, and created conditional relief for approved U.S. capacity expansions. Commerce is to set the entry-effective date."));
  const jump = el("nav", null, "ce-audit-sources");
  jump.setAttribute("aria-label", "Canada auto research tools");
  const panels = [
    ...(capacity ? [["Capacity allowance", "ce-canada-auto-capacity"]] : []),
    ...(lobbying ? [["Lobbying filings", "ce-canada-auto-lobbying"]] : []),
    ["Disclosed trades", "ce-canada-auto-disclosures"],
    ["Market windows", "ce-canada-auto-markets"],
  ];
  for (const [label, id] of panels) {
    const link = el("a", label);
    link.href = "#" + id;
    jump.append(link);
  }
  section.append(jump);

  const exposure = el("section", null, "ce-auto-section");
  exposure.append(el("h4", "What crossed the border"));
  const controls = el("div", null, "ce-auto-controls");
  const [categoryField, category] = autoSelect("Product lines", [
    ["all", "All annex lines"], ["passenger vehicles", "Passenger vehicles"], ["core automobile parts", "Core automobile parts"],
  ]);
  const [periodField, period] = autoSelect("Import period", [["ytd", "January–October 2026"], ["oct", "October 2026"]]);
  controls.append(categoryField, periodField);
  const metrics = el("dl", null, "ce-audit-figures");
  const bars = el("div", null, "ce-auto-bars");
  const details = el("details");
  details.append(el("summary", "Inspect the matching ten-digit codes"));
  const [lineField, linePicker] = autoSelect("Annex line", [["", "All selected lines"]]);
  const lineControls = el("div", null, "ce-auto-controls");
  lineControls.append(lineField);
  const list = el("ul", null, "ce-auto-codes");
  details.append(lineControls, list);
  exposure.append(controls, metrics, bars, details, el("p", "The values are imports for consumption under the listed classifications. The match uses the annex’s code column. References in its descriptions are outside the calculation. Census customs value does not provide the U.S.-only content deduction."));
  sourceLinks(exposure, [["Official annex", data.input.annex_source], ["Census archive", data.input.census_source],
    ["Download the Blood input", resource + "canada-auto-exposure-input.json"]]);
  section.append(exposure);

  function updateExposure() {
    const lines = data.lines.filter((line) => category.value === "all" || category.value === line.category);
    const prefixes = new Set(lines.map((line) => line.prefix));
    const canada = "canada_" + period.value;
    const world = "world_" + period.value;
    const total = lines.reduce((sum, line) => sum + line[canada], 0);
    const worldTotal = lines.reduce((sum, line) => sum + line[world], 0);
    const pct = worldTotal ? (100 * total / worldTotal).toFixed(1) : "0.0";
    metrics.replaceChildren();
    autoMeasure(metrics, "From Canada", autoMoney.format(total));
    autoMeasure(metrics, "From all origins", autoMoney.format(worldTotal));
    autoMeasure(metrics, "Canadian share", pct + "%");
    autoMeasure(metrics, "Annex lines", number.format(lines.length));
    bars.replaceChildren();
    const ranked = lines.slice().sort((a, b) => b[canada] - a[canada]);
    const max = ranked[0]?.[canada] || 1;
    const matching = data.input.records.filter((record) => prefixes.has(record.prefix));
    linePicker.length = 1;
    linePicker.value = "";
    for (const line of lines) {
      const option = el("option", `${line.prefix} · ${line.category}`);
      option.value = line.prefix;
      linePicker.append(option);
    }
    const filterLine = (prefix) => {
      linePicker.value = prefix;
      for (const button of bars.querySelectorAll("button")) {
        button.setAttribute("aria-pressed", String(button.dataset.prefix === prefix));
      }
      list.replaceChildren();
      const rows = prefix ? matching.filter((record) => record.prefix === prefix) : matching;
      for (const record of rows.slice().sort((a, b) => b[canada] - a[canada])) {
        const item = el("li");
        item.append(el("strong", record.hts + " · " + autoMoney.format(record[canada])), el("span", record.description));
        list.append(item);
      }
      if (!rows.length) list.append(el("li", "This annex line has no matching commodity code in the October file."));
    };
    for (const line of ranked.slice(0, 6)) {
      const button = el("button");
      button.type = "button";
      button.dataset.prefix = line.prefix;
      button.setAttribute("aria-pressed", "false");
      button.style.setProperty("--ce-auto-share", (100 * line[canada] / max) + "%");
      button.append(el("span", line.prefix), el("strong", autoCompactMoney.format(line[canada])));
      button.addEventListener("click", () => {
        const active = button.getAttribute("aria-pressed") === "true";
        filterLine(active ? "" : line.prefix);
        details.open = true;
      });
      bars.append(button);
    }
    linePicker.onchange = () => filterLine(linePicker.value);
    filterLine("");
  }
  category.addEventListener("change", updateExposure);
  period.addEventListener("change", updateExposure);
  updateExposure();

  const scenario = el("section", null, "ce-auto-section");
  const scenarioTitle = el("h4", "Model a Canadian passenger-vehicle entry");
  const scenarioInputs = el("div", null, "ce-auto-controls");
  const valueField = el("label", "Customs value (USD)");
  const value = el("input");
  value.type = "number";
  value.min = "0";
  value.max = "1000000000";
  value.step = "1";
  value.value = "40000";
  valueField.append(value);
  const [eligibilityField, eligibility] = autoSelect("Preferential USMCA treatment", [["yes", "Qualifies"], ["no", "Does not qualify"]]);
  const contentField = el("label", "Verified U.S. content (%)");
  const content = el("input");
  content.type = "number";
  content.min = "0";
  content.max = "100";
  content.step = "1";
  content.value = "40";
  contentField.append(content);
  scenarioInputs.append(valueField, eligibilityField, contentField);
  const estimates = el("dl", null, "ce-audit-figures");
  estimates.setAttribute("aria-live", "polite");
  scenario.append(scenarioTitle, scenarioInputs, estimates,
    el("p", "The first two values show Section 232 duty only. The approved 10% path includes applicable Column 1 duty. The separate 20% path applies to non-U.S. content on a qualifying automobile. Both relief paths require a Commerce-approved expansion plan, comparable imports and available approved quantities."));
  sourceLinks(scenario, [["Canadian tariff proclamation", data.input.tariff_source], ["Capacity expansion proclamation", data.input.expansion_source]]);
  section.append(scenario);

  function updateScenario() {
    const eligible = eligibility.value === "yes";
    content.disabled = !eligible;
    estimates.replaceChildren();
    if (!value.validity.valid || value.value === "" || (eligible && (!content.validity.valid || content.value === ""))) {
      autoMeasure(estimates, "Scenario", "Enter a valid customs value and a whole-number percentage from 0 to 100.");
      return;
    }
    const rate = data.scenario[eligible ? Number(content.value) : 0];
    const amount = (key) => autoMoney.format(Number(value.value) * rate[key] / 1_000_000);
    autoMeasure(estimates, "Earlier 25% rate", amount("earlier_passenger_per_million"));
    autoMeasure(estimates, "Announced 35% rate", amount("announced_per_million"));
    autoMeasure(estimates, "If approved · 10% combined", amount("approved_combined_per_million"));
    if (eligible) autoMeasure(estimates, "If approved · 20% on non-U.S. content", amount("approved_usmca_auto_per_million"));
  }
  scenarioInputs.addEventListener("input", updateScenario);
  scenarioInputs.addEventListener("change", updateScenario);
  updateScenario();
  if (capacity) renderCanadaAutoCapacity(capacity, section);
  if (lobbying) renderCanadaAutoLobbying(lobbying, through, section);

  const stocks = el("details");
  stocks.append(el("summary", "What the companies had already disclosed"),
    el("p", "Ford reported about $500 million in earlier tariff-related receipts and expected about $2.2 billion across reimbursements and supplier offsets. GM described a $500 million favorable net tariff effect in a nine-month cost comparison. Stellantis reported €600 million in net tariff costs through September. Magna identified recoveries and lower tariffs as contributors to its adjusted EBIT change."),
    el("p", "GM CFO Paul Jacobson reported selling 75,000 common shares on December 21 at a weighted average of $87.69. Two December 22 Ford filings report December 18 gifts and a share-class exchange, with no open-market sale in either form. These are selected issuer filings."),
    el("p", "These reports predate the December program. The regular December 31 stock closes precede both White House page clocks, and neither a timestamped after-hours tape nor post-announcement holdings are included here."));
  sourceLinks(stocks, [
    ["Ford Form 10-Q", "https://web.archive.org/web/20261217154535id_/https://www.sec.gov/Archives/edgar/data/37996/000003799626000191/f-20260930.htm"],
    ["General Motors Form 10-Q", "https://web.archive.org/web/20261217194016id_/https://www.sec.gov/Archives/edgar/data/1467858/000146785826000059/gm-20260930.htm"],
    ["Stellantis Q3 results", "https://www.stellantis.com/en/news/press-releases/2026/october/third-quarter-2026-financial-results"],
    ["Magna Q3 review", "https://www.magna.com/docs/default-source/financial-disclosures/2026/q3/magna_q3-2026-report.pdf#page=2"],
    ["Jacobson’s Form 4", "https://investors.gm.com/static-files/35280084-510e-420e-9753-824bfe2891c4"],
    ["Ford Class B gifts", "https://d18rn0p25nwr6d.cloudfront.net/CIK-0000037996/72a6f937-84da-46a1-a753-6d8cf1d5beea.pdf"],
    ["Ford share exchange", "https://d18rn0p25nwr6d.cloudfront.net/CIK-0000037996/2876ca3e-df78-4386-93d4-a96354e14cfd.pdf"],
  ]);
  section.append(stocks);
  renderCanadaAutoDisclosures(disclosures, through, section);
  renderCanadaAutoMarkets(market, section);
}

function renderCanadaAutoDisclosures(audit, through, parent) {
  const section = el("section", null, "ce-auto-section");
  const heading = el("h4", "Reported trades in exposed issuers");
  heading.id = "ce-canada-auto-disclosures";
  section.setAttribute("aria-labelledby", heading.id);
  const visible = new Map(audit.reports.filter((row) => row.published <= through).map((row) => [row.id, row]));
  const issuerNames = new Map(audit.assets.map((issuer) => [issuer.id, issuer.name]));
  const [field, issuer] = autoSelect("Issuer in OGE reports", [["all", "All issuers"], ...issuerNames]);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(field);
  const count = el("p");
  const details = el("details");
  details.append(el("summary", "Read each disclosure row"));
  const list = el("ul", null, "ce-auto-codes");
  details.append(list);
  section.append(heading, el("p", "The screen checks Ford, GM, Stellantis, Magna and Toyota Motor Credit in archived periodic transaction reports for ten U.S. officials. The reviewed matches come from Trump’s reports. Toyota Motor Credit is Toyota’s U.S. financing subsidiary. The date filter follows OGE publication, and the dollar bands describe transactions. December holdings and realized gains remain unverified."), controls, count, details);
  sourceLinks(section, [["OGE public index", audit.index], ["Download the reviewed disclosure rows", resource + "canada-auto-disclosures.json"]]);
  parent.append(section);
  const instruments = { bond: "Debt", equity: "Common stock", unspecified: "Security type unspecified" };

  function update() {
    list.replaceChildren();
    const rows = audit.trades.filter((trade) => visible.has(trade.report) && (issuer.value === "all" || trade.asset === issuer.value));
    const reportsMatched = new Set(rows.map((trade) => trade.report)).size;
    const debt = rows.filter((trade) => trade.security === "bond").length;
    count.textContent = `${rows.length} reviewed rows in ${reportsMatched} reports · ${visible.size} reports screened by this date · ${debt} debt transactions`;
    for (const trade of rows.sort((a, b) => b.traded.localeCompare(a.traded) || a.row - b.row)) {
      const report = visible.get(trade.report);
      const item = el("li");
      const row = el("span", `${trade.traded} · ${trade.action} · ${instruments[trade.security]} · ${autoMoney.format(trade.minimum)}–${autoMoney.format(trade.maximum)}`);
      const receipt = el("span");
      appendLink(receipt, `OGE ${report.published}, page ${trade.page}, row ${trade.row}`, report.source + "#page=" + trade.page);
      item.append(el("strong", issuerNames.get(trade.asset)), row, receipt);
      if (trade.asset === "toyota-credit") {
        const link = el("a", "See the bond purchase in the network");
        link.href = "?" + new URLSearchParams({ case: "canada-auto", entity: "donald-trump", item: "canada-auto-trump-toyota-bond-edge", through });
        item.append(link);
      }
      list.append(item);
    }
    if (!rows.length) list.append(el("li", "No verified matching rows in the archived reports available by this date."));
  }
  issuer.addEventListener("change", update);
  update();
}

function renderCanadaAutoMarkets(study, parent) {
  const section = el("section", null, "ce-auto-section");
  const title = el("h4", "Trading around the auto announcements");
  title.id = "ce-canada-auto-markets";
  section.setAttribute("aria-labelledby", title.id);
  const terms = {
    "KXCANAUTOSTEEL50-27": "Kalshi requires an effective 50% tariff on Canadian cars, trucks, auto parts and steel.",
    "2730834": "This Polymarket contract requires an effective increase in the general tariff on Canadian imports. The announced product-specific duty does not meet that criterion.",
    "3840852": "This Polymarket contract requires both countries to publicly accept a qualifying agreement lowering U.S. tariffs on Canada.",
    "7126246": "This Polymarket contract requires an agreement and a signed U.S. action reducing Section 338 tariffs. The December 31 auto proclamation uses Section 232.",
  };
  const [contractField, contract] = autoSelect("Contract", study.markets.map((row) => [row.id, row.venue + " · " + row.title]));
  const [clockField, clock] = autoSelect("News clock", [
    ["wire", "35% tariff headline"],
    ["press", "Canadian Press coverage"],
  ]);
  const controls = el("div", null, "ce-auto-controls ce-auto-market-controls");
  controls.append(contractField, clockField);
  const pressUrl = "https://toronto.citynews.ca/2026/12/31/auto-sector-braces-for-impact-as-u-s-tariff-deadline-approaches/";
  const clocks = el("details");
  const chronology = el("ol", null, "ce-venue-clock");
  for (const [time, iso, event] of [
    ["3:17 p.m.", "15:17", "The earlier indexed Canadian Press story describes continued talks and the possibility of delaying a tariff increase."],
    ["4:16 p.m.", "16:16", "CityNews records a revision to that version. The timestamp gives the minute."],
    ["4:17:20 p.m.", "16:17:20", "The surviving FinancialJuice headline gives the 35% rate and records an update at 4:18:55 p.m."],
    ["4:22:31 p.m.", "16:22:31", "The archived White House capacity-program page records this publication time."],
    ["4:30 p.m.", "16:30", "The archived White House page for the Canada tariff records this publication time."],
    ["6:00 p.m.", "18:00", "FinancialJuice carries Prime Minister Mark Carney’s response. He said Canada was reviewing the measures and would respond if they took effect."],
  ]) {
    const entry = el("li");
    const timestamp = el("time", time);
    timestamp.dateTime = "2026-12-31T" + iso + "-05:00";
    entry.append(timestamp, el("span", event));
    chronology.append(entry);
  }
  clocks.append(el("summary", "Publication clocks in Eastern time"), chronology,
    el("p", "The current CityNews page carries a later version of the story. The receipt records the earlier indexed version and its timestamps. The original wording of both the Canadian Press story and the FinancialJuice headline remains unverified."));
  sourceLinks(clocks, [["CityNews story", pressUrl], ["Canadian Press clock receipt", resource + "canada-auto-press-clock-receipt.json"],
    ["Carney’s response", "https://www.pm.gc.ca/en/news/statements/2026/12/31/statement-prime-minister-carney-proposed-us-auto-tariffs"]]);
  const graph = el("a", "See the earlier report in the network");
  graph.href = "?" + new URLSearchParams({ case: "canada-auto", entity: "the-canadian-press", item: "canada-auto-cp-reported-delay" });
  clocks.append(graph);
  const result = el("div");
  const evening = el("details");
  const later = el("div");
  later.setAttribute("aria-live", "polite");
  evening.append(el("summary", "Trading after the first hour"), later);
  section.append(title, el("p", "An earlier indexed Canadian Press story discusses a possible tariff delay and carries a 3:17 p.m. Eastern posting time. The surviving FinancialJuice headline specifies a 35% rate and carries a 4:17:20 p.m. publication timestamp."),
    clocks, controls, result, evening);
  parent.append(section);
  const price = (value) => (value === null ? "—" : number.format(Math.round(value * 10000) / 100) + "¢");
  const vol = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  let pressStudy;

  function update() {
    const press = clock.value === "press";
    if (press && !pressStudy) {
      showStatus(result, "Loading the Canadian Press comparison…");
      load("canada-auto-press-clock.json").then((report) => {
        pressStudy = report;
        if (result.isConnected && clock.value === "press") update();
      }).catch(() => {
        if (result.isConnected && clock.value === "press") showStatus(result, "The Canadian Press comparison could not load. Switch clocks to try again.");
      });
      return;
    }
    const selected = (press ? pressStudy : study).markets.find((row) => row.id === contract.value);
    const windows = selected.windows.slice(-3);
    const prior = selected.windows.slice(0, -3);
    const atLeast = prior.filter((window) => window.contracts >= windows[0].contracts).length;
    const rows = el("dl", null, "ce-auto-trade-windows");
    for (const window of windows) {
      const row = el("div");
      row.append(el("dt", window.label), el("dd", vol.format(window.contracts) + " contracts · " + window.fills + " fills"),
        el("dd", window.fills ? "First and last executed Yes prices · " + price(window.first_yes_price) + " → " + price(window.last_yes_price) : "No observed executions"));
      rows.append(row);
    }
    const span = press ? "between the publication minute and the revision minute" : "before the first verified wire clock";
    const rank = windows[0].fills
      ? `${atLeast} of ${prior.length} prior same-clock windows had as much or more volume than the interval ${span}.`
      : `No execution ${span}. ${prior.filter((day) => day.fills).length} of ${prior.length} prior same-clock windows had trades.`;
    const comparisons = el("details");
    comparisons.append(el("summary", `Compare ${prior.length} previous days at the same clock time`));
    const chart = el("div", null, "ce-auto-market-days");
    const selectedDay = el("p", null, "ce-note");
    selectedDay.setAttribute("aria-live", "polite");
    const max = Math.max(1, ...prior.map((day) => day.contracts), windows[0].contracts);
    for (const day of [...prior, windows[0]]) {
      const button = el("button", day === windows[0] ? "31" : day.label.slice(-2));
      button.type = "button";
      button.style.setProperty("--ce-auto-share", (100 * day.contracts / max) + "%");
      const label = (day === windows[0] ? "2026-12-31" : day.label)
        + " · " + vol.format(day.contracts) + " contracts · " + day.fills + " fills";
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-pressed", String(day === windows[0]));
      if (day === windows[0]) selectedDay.textContent = label;
      button.addEventListener("click", () => {
        for (const other of chart.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === button));
        selectedDay.textContent = label;
      });
      chart.append(button);
    }
    comparisons.append(chart, selectedDay);
    result.replaceChildren(el("p", terms[selected.id]), rows, el("p", rank), comparisons);
    if (selected.id === "KXCANAUTOSTEEL50-27") result.append(el("p", press
      ? "Both No-initiated fills occurred at 4:16:27 p.m. Eastern, inside the recorded revision minute. Their order relative to the revision is unresolved. The next 22 fills in the burst began after the wire clock and totaled 8,355 contracts. Multiple fills can come from one order."
      : "Two No-initiated fills totaling 180 contracts preceded the wire clock by about 52 seconds. The remaining 22 fills in that burst totaled 8,355 contracts and started about four seconds after the wire timestamp. Multiple fills may come from one order. The tape gives no beneficial account identifiers."));
    if (selected.id === "3840852") result.append(el("p", press
      ? "The four No buys took place from 3:31:27 to 3:53:40 p.m. Eastern, after the article’s publication minute. The largest volume in a prior matched interval was 16.3 shares. The tape identifies executions, and the traders’ sources remain unknown."
      : "All four pre-wire executions were No buys. The largest volume in a prior same-clock window was 45 contracts."));
    sourceLinks(result, [["Contract rules", selected.url], ["Public execution endpoint", selected.source],
      ["First verified wire headline", "https://beta.financialjuice.com/news/11z8NB/white-house-strengthening-actions-taken-to-adjust-imports-of-automobiles-and"],
      ["Download the trade-window results", resource + (press ? "canada-auto-press-clock.json" : "canada-auto-market-windows.json")]]);
  }

  async function updateEvening() {
    const id = contract.value;
    showStatus(later, "Loading the evening comparison…");
    try {
      const [report, midnight] = await Promise.all([
        load("canada-auto-evening-trades.json"),
        load("canada-auto-midnight-coverage.json").catch(() => null),
      ]);
      if (!later.isConnected || contract.value !== id || !evening.open) return;
      const base = study.markets.find((row) => row.id === id);
      const full = report.markets.find((row) => row.id === id).windows.at(-1);
      const hour = base.windows.at(-1);
      const units = base.venue === "Kalshi" ? "contracts" : "shares";
      const fills = full.fills - hour.fills;
      const volume = full.contracts - hour.contracts;
      later.replaceChildren(el("p", fills
        ? `${vol.format(volume)} ${units} · ${fills} fills from 5:30 to 9:50 p.m. Eastern. The earlier hour is shown in the headline comparison.`
        : "The captured tape shows no executions in this later interval."),
      el("p", "The extended Blood replay ends at 9:50 p.m. Eastern."));
      if (id === "KXCANAUTOSTEEL50-27") later.append(el("p",
        "Seven No-initiated fills at 7:11 p.m. totaled 5,031 contracts. A Yes-initiated fill of 512 contracts followed at 9:04:57 p.m."));
      if (id === "3840852") later.append(el("p",
        "The four executions include three Yes sales and one No buy. A sale can close an existing Yes position."));
      const links = [["Download the extended replay results", resource + "canada-auto-evening-trades.json"]];
      const checked = midnight?.markets.find((row) => row.id === id);
      if (checked) {
        later.append(el("p", checked.fills
          ? `The separate check from 9:50 p.m. to midnight Eastern returned ${checked.fills} additional fills.`
          : "A check just after midnight found no reported executions in this contract from 9:50 p.m. to midnight Eastern."));
        links.push(["Midnight tape coverage", resource + "canada-auto-midnight-coverage.json"]);
      }
      sourceLinks(later, links);
    } catch {
      if (later.isConnected && contract.value === id && evening.open) showStatus(later, "The evening comparison could not load. Reopen it to try again.");
    }
  }
  contract.addEventListener("change", () => {
    update();
    if (evening.open) void updateEvening();
  });
  clock.addEventListener("change", update);
  evening.addEventListener("toggle", () => { if (evening.open) void updateEvening(); });
  update();
}

const vcaDollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const vcaMonth = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const vcaShortMonth = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const vcaMoney = (cents) => vcaDollars.format(cents / 100);
const vcaPeriod = (period) => vcaMonth.format(new Date(period + "-01T00:00:00Z"));

function custodyGraphLink(parent, through, entity, item, label) {
  const link = el("a", label);
  link.href = "?" + new URLSearchParams({ case: "venezuela", entity, item, through });
  parent.append(link);
}

function custodyBalances(container, custody, audit) {
  const [field, month] = autoSelect("Statement month", custody.months.map((entry) => [entry.period, vcaPeriod(entry.period)]));
  month.value = custody.months.at(-1).period;
  const plot = el("div", null, "ce-vca-month-bars");
  plot.setAttribute("role", "group");
  plot.setAttribute("aria-label", "Monthly deposits and debits");
  plot.style.setProperty("--months", custody.months.length);
  const max = Math.max(...custody.months.flatMap((entry) => [entry.deposits_cents, entry.outflows_cents]));
  const marks = new Map();
  for (const entry of custody.months) {
    const mark = el("button");
    mark.type = "button";
    mark.value = entry.period;
    mark.setAttribute("aria-label", vcaPeriod(entry.period));
    mark.title = `Deposits ${vcaMoney(entry.deposits_cents)} · Debits ${vcaMoney(entry.outflows_cents)}`;
    for (const [kind, value] of [["deposit", entry.deposits_cents], ["debit", entry.outflows_cents]]) {
      const bar = el("span", null, "ce-vca-month-bar");
      bar.dataset.flow = kind;
      bar.style.height = `${value / max * 100}%`;
      bar.setAttribute("aria-hidden", "true");
      mark.append(bar);
    }
    const tick = el("span", vcaShortMonth.format(new Date(entry.period + "-01T00:00:00Z")), "ce-vca-month-tick");
    tick.setAttribute("aria-hidden", "true");
    mark.append(tick);
    mark.addEventListener("click", () => {
      month.value = entry.period;
      draw();
    });
    plot.append(mark);
    marks.set(entry.period, mark);
  }
  const details = el("dl", null, "ce-audit-figures");
  details.setAttribute("aria-live", "polite");
  const checks = el("details", null, "ce-chart-table");
  const match = el("p", null, "ce-note");
  checks.append(el("summary", "Trace how closing balances reconcile"), match);
  const totals = el("dl", null, "ce-audit-figures");
  for (const [label, amount] of [
    ["Deposits across both accounts", custody.summary.deposits_cents],
    ["Debits across both accounts", audit.reported_outflow_cents],
    ["Combined closing balance", audit.combined_closing_cents],
  ]) autoMeasure(totals, label, vcaMoney(amount));
  const channels = el("details", null, "ce-chart-table");
  const allocations = el("dl", null, "ce-auto-trade-windows");
  for (const row of custody.channels) autoMeasure(allocations, row.label, vcaMoney(row.amount_cents));
  autoMeasure(allocations, "Venezuelan central bank operating balance", vcaMoney(custody.reported_bcvo_residual_cents));
  channels.append(el("summary", "See where the report allocates the debits"), allocations);
  container.append(totals, field, plot, el("p", "Teal bars show deposits. Outlined bars show debits.", "ce-note"),
    details, checks, channels);
  const accounts = { [custody.interim_account_id]: "Interim account in Qatar", [custody.active_account_id]: "Active Treasury-administered account" };
  function draw() {
    for (const [id, mark] of marks) mark.setAttribute("aria-pressed", String(id === month.value));
    const row = custody.months.find(({ period }) => period === month.value);
    const check = audit.checks.find(({ item }) => item === `${row.account} ${row.period}`);
    details.replaceChildren();
    for (const [label, value] of [
      ["Account", accounts[row.account]], ["Deposits", vcaMoney(row.deposits_cents)],
      ["Debits", vcaMoney(row.outflows_cents)], ["Interest", vcaMoney(row.interest_cents)],
      ["Reported closing balance", vcaMoney(row.reported_ending_cents)],
    ]) autoMeasure(details, label, value);
    match.textContent = `For ${vcaPeriod(row.period)}, the opening balance plus deposits and interest less debits gives ${vcaMoney(check.calculated_cents)}. The difference from the reported close is ${vcaMoney(check.difference_cents)}.`;
  }
  month.addEventListener("change", draw);
  draw();
}

function custodyVendors(container, vendors, showAward, through) {
  const name = el("label", "Vendor name");
  const query = el("input");
  query.type = "search";
  name.append(query);
  const [statusField, status] = autoSelect("Debit status", [["all", "All reported debits"], ["returned", "Marked returned"]]);
  const fields = el("div", null, "ce-form4-controls");
  fields.append(name, statusField);
  const total = el("p", null, "ce-venue-readout");
  total.setAttribute("role", "status");
  const list = el("ul", null, "ce-venue-windows");
  const awardLink = el("button", "Trace KPMG’s federal award");
  awardLink.type = "button";
  awardLink.addEventListener("click", showAward);
  const legalLink = el("div", null, "ce-audit-sources");
  auditLink(legalLink, "Trace Greenberg Traurig’s legal payments", "venezuela", "ce-venezuela-legal-vendor", through);
  container.append(fields, total, awardLink, legalLink, list,
    el("p", "Figure 25 includes original debits marked returned. Later rows for the same vendor remain separate entries.", "ce-note"));
  function draw() {
    const term = query.value.trim().toLowerCase();
    const rows = vendors.filter((row) => row.vendor.toLowerCase().includes(term) && (status.value !== "returned" || row.returned));
    const gross = rows.reduce((sum, row) => sum + row.amount_cents, 0);
    const returned = rows.reduce((sum, row) => sum + (row.returned ? row.amount_cents : 0), 0);
    total.textContent = `${rows.length} ${rows.length === 1 ? "debit" : "debits"} · ${vcaMoney(gross)} gross · ${vcaMoney(returned)} marked returned`;
    awardLink.hidden = !rows.some(({ vendor }) => vendor === "KPMG LLP");
    legalLink.hidden = !rows.some(({ vendor }) => vendor === "Greenberg Traurig LLP");
    list.replaceChildren(...rows.map((row) => {
      const li = el("li");
      li.append(el("strong", row.vendor), el("span", vcaMoney(row.amount_cents)),
        el("small", filingDate(row.date) + (row.returned ? " · Marked returned" : "") + " · " + row.sector));
      return li;
    }));
  }
  query.addEventListener("input", draw);
  status.addEventListener("change", draw);
  draw();
}

function custodyBanknotes(container, data, audit) {
  const [field, month] = autoSelect("Banknote distribution month", [
    ["all", "All reported months"], ...data.monthly_totals.map((row) => [row.month, vcaPeriod(row.month)]),
  ]);
  const summary = el("dl", null, "ce-audit-figures");
  const lines = el("ul", null, "ce-venue-windows");
  const services = el("details", null, "ce-chart-table");
  const fees = el("dl", null, "ce-auto-trade-windows");
  for (const row of audit.service_vendors) autoMeasure(fees, row.vendor, vcaMoney(row.gross_debits_cents));
  services.append(el("summary", "See banknote service debits"), fees,
    el("p", "These service debits are included in the report’s gross vendor debits.", "ce-note"));
  container.append(field, summary, lines, services,
    el("p", "The distribution rows end at Venezuelan commercial banks. Receipts of their customers remain open.", "ce-note"));
  function draw() {
    summary.replaceChildren();
    const entire = month.value === "all";
    if (entire) {
      autoMeasure(summary, "Banknote allocations", vcaMoney(audit.delivered_cents));
      autoMeasure(summary, "Reported distributed", vcaMoney(audit.distributed_cents));
      autoMeasure(summary, "Awaiting authorization", vcaMoney(audit.pending_cents));
    } else {
      const selected = data.monthly_totals.find((row) => row.month === month.value);
      autoMeasure(summary, "Reported distributed this month", vcaMoney(selected.distributed_cents));
    }
    const selectedRows = entire ? audit.by_bank : data.distributions.filter((row) => row.month === month.value)
      .map((row) => ({ bank: row.bank, distributed_cents: row.cents }));
    lines.replaceChildren(...selectedRows.slice().sort((a, b) => b.distributed_cents - a.distributed_cents).map((row) => {
      const item = el("li");
      item.append(el("strong", row.bank), el("span", vcaMoney(row.distributed_cents)));
      return item;
    }));
  }
  month.addEventListener("change", draw);
  draw();
}

function custodyKpmg(container, through, debit, award) {
  const amounts = el("dl", null, "ce-audit-figures");
  autoMeasure(amounts, "Custody debit to KPMG", vcaMoney(debit.amount_cents));
  container.append(amounts);
  if (!award) {
    container.append(el("p", "The federal account extracts were verified on January 1, 2027 and fall outside this view.", "ce-note"));
    custodyGraphLink(container, through, "venezuela-custody-account", "vca-kpmg-debit", "Read the custody debit’s evidence");
    return;
  }
  const records = award.records;
  autoMeasure(amounts, "State Department obligations", vcaMoney(award.action_obligations_cents));
  autoMeasure(amounts, "Funding rows with reported outlays", `${award.funding_rows_with_outlays} of ${records.funding.length}`);
  container.append(el("p",
    `Order ${records.piid} reconciles across the five federal actions and two account funding rows. The custody debit and the federal obligations differ by ${vcaMoney(award.custody_debit_minus_obligations_cents)}. The payment agreement, invoices and remittances would show how those amounts relate.`));
  const date = (row) => new Date(Date.UTC(row.fiscal_year - 1, 8 + row.fiscal_month)).toISOString().slice(0, 7);
  const [field, period] = autoSelect("Federal reporting period", records.funding.map((row) => [row.key, vcaPeriod(date(row))]));
  period.value = records.funding.at(-1).key;
  const funding = el("dl", null, "ce-auto-trade-windows");
  funding.setAttribute("aria-live", "polite");
  function drawFunding() {
    const row = records.funding.find(({ key }) => key === period.value);
    funding.replaceChildren();
    autoMeasure(funding, "Federal account", `${row.account} · ${row.account_title}`);
    autoMeasure(funding, "Object class", `${row.object_class} · ${row.object_title}`);
    autoMeasure(funding, "Reported obligation", vcaMoney(row.obligation_cents));
    autoMeasure(funding, "Gross outlay", row.gross_outlay_cents === null ? "Unreported" : vcaMoney(row.gross_outlay_cents));
  }
  period.addEventListener("change", drawFunding);
  drawFunding();
  const actions = el("details", null, "ce-chart-table");
  const list = el("ol", null, "ce-venue-windows");
  for (const row of records.actions) {
    const item = el("li");
    item.append(el("strong", `${filingDate(row.action_on)} · ${row.modification === "0" ? "Initial order" : row.modification}`),
      el("span", vcaMoney(row.obligation_cents)));
    list.append(item);
  }
  actions.append(el("summary", "Read the five award actions"), list,
    el("p", `${vcaMoney(records.potential_value_cents)} is the potential value including options. Both detailed federal funding rows leave gross outlays blank.`, "ce-note"));
  container.append(field, funding, actions);
  sourceLinks(container, [["USAspending award", records.award_source], ["Federal funding fields", records.funding_method_source],
    ["Senate request for payment records", records.oversight_source]]);
  custodyGraphLink(container, through, "kpmg-llp", "kpmg-federal-funding-account", "Trace the federal obligations in the network");
}

function renderVenezuelaCustody([custody, audit, award], through, container) {
  if (!custody) return;
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca");
  const heading = el("h3", "Venezuela custody account");
  heading.id = "ce-venezuela-custody";
  section.setAttribute("aria-labelledby", heading.id);
  const tabs = el("div", null, "ce-register-actions ce-vca-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Custody account view");
  const panel = el("div");
  const views = [
    ["Monthly balances", () => custodyBalances(panel, custody, audit)],
    ["Vendor debits", () => custodyVendors(panel, custody.vendors, () => select(3), through)],
    ["Banknotes", () => {
      custodyBanknotes(panel, custody.banknotes, audit.banknotes);
      if (through >= "2026-12-18") {
        const analyses = el("div", null, "ce-audit-sources");
        if (through >= "2027-01-01") {
          auditLink(analyses, "Compare Moneycorp and Numisma", "venezuela", "ce-banknote-providers", through);
        }
        auditLink(analyses, "Trace Numisma’s debits and Fed access", "venezuela", "ce-numisma-access", through);
        panel.append(analyses);
      }
    }],
    ["KPMG award", () => custodyKpmg(panel, through, custody.vendors.find((row) => row.vendor === "KPMG LLP"), award)],
  ];
  const buttons = views.map(([title], index) => {
    const button = el("button", title);
    button.type = "button";
    button.addEventListener("click", () => select(index));
    return button;
  });
  function select(index) {
    buttons.forEach((button, position) => button.setAttribute("aria-pressed", String(position === index)));
    panel.replaceChildren();
    views[index][1]();
  }
  tabs.append(...buttons);
  section.append(heading, el("p", "The State Department released the first nine months of custody-account records on November 12. The report tracks transfers through the custody accounts, the Venezuelan central bank and commercial banks."),
    tabs, panel);
  sourceLinks(section, [["Custody report, figures 3 and 16–25", "https://thecatchengine.com/records/pins/state-custody-report-2026-11-12/"],
    ["Documented cash rows", resource + "venezuela-custody-input.json"], ["Blood custody reconciliation", resource + "venezuela-custody-audit.json"],
    ...(award ? [["Blood funding reconciliation", resource + "kpmg-award-funding.json"]] : [])]);
  custodyGraphLink(section, through, "venezuela-custody-account", "vca-kpmg-debit", "Trace the custody debit in the network");
  select(0);
  container.append(section);
}

function renderBanknoteProviders(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca");
  const heading = el("h3", "Compare the banknote vendors");
  heading.id = "ce-banknote-providers";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading, el("p", "The custody report names Moneycorp Bank Limited and Numisma Bank in the wholesale banknote agreements. Use the provider selector to compare the listed gross debits against the amount of currency each bank reportedly handled."));
  const [field, provider] = autoSelect("Banknote provider", data.burdens.map((row) => [row.name, row.name]));
  const amounts = el("dl", null, "ce-auto-trade-windows");
  amounts.setAttribute("aria-live", "polite");
  const debits = el("ol", null, "ce-venue-windows");
  const explanation = el("p", null, "ce-note");
  function draw() {
    const row = data.burdens.find((record) => record.name === provider.value);
    const ratio = (row.burden_hundredths_of_basis_point / 10_000).toFixed(3);
    amounts.replaceChildren();
    autoMeasure(amounts, "Gross custody debits", vcaMoney(row.gross_debits_cents));
    autoMeasure(amounts, "Attributed shipment principal", vcaMoney(row.principal_cents));
    autoMeasure(amounts, "Gross debits per dollar of principal", `${ratio}%`);
    explanation.textContent = `${row.principal_basis}. The numerator comes from the dated vendor rows. The ratio is descriptive. Invoices and delivery contracts would establish what each bank charged for different services, and costs would establish its margin.`;
    debits.replaceChildren(...row.debits.map((debit) => {
      const item = el("li");
      item.append(el("strong", filingDate(debit.date)),
        el("span", vcaMoney(debit.amount_cents) + (debit.returned ? " · reported returned" : "")));
      return item;
    }));
  }
  provider.addEventListener("change", draw);
  draw();
  section.append(field, amounts, explanation, debits);
  sourceLinks(section, [["Custody report, figures 15 and 25", data.sources.custody_source],
    ["Amounts attributed by provider", data.sources.provider_source]]);
  const ownership = el("section");
  ownership.append(el("h4", "Moneycorp’s Gibraltar bank and U.S. applicant"),
    el("p", "Moneycorp’s audited accounts identify the Gibraltar bank as wholly owned by Moneycorp Group Limited at year-end 2025. Moneta Bidco was the immediate parent of Moneycorp Group. Moneta Topco was its group holding company. Bridgepoint Europe IV (Nominees) Limited controlled Moneta Topco. The filings leave any distributions from the Venezuela work unresolved."),
    el("p", "The Fed lists the Gibraltar bank’s services access from November 13, 2019. Moneycorp describes a limited-purpose foreign-bank cash-services account for that business. The separate Moneycorp Bank US request, filed July 7, 2023, was still pending on November 30, 2026. Connecticut extended the U.S. applicant’s temporary certificate to organize through October 25, 2027."));
  sourceLinks(ownership, [["Audited accounts, note 36", data.sources.accounts_source + "#page=92"],
    ["Fed existing access", data.sources.access_source], ["Fed access requests", data.sources.requests_source],
    ["Connecticut extension", data.sources.charter_source], ["Blood provider comparison", resource + "banknote-provider-comparison.json"]]);
  custodyGraphLink(ownership, through, "moneycorp-bank-limited", "moneycorp-group-gib-bank", "Trace Moneycorp’s ownership in the network");
  section.append(ownership);
  container.append(section);
}

function renderLibertyFiling(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca");
  const heading = el("h3", "Liberty Numisma’s filing and the bank’s sponsor");
  heading.id = "ce-liberty-numisma";
  section.setAttribute("aria-labelledby", heading.id);
  const notice = data.notice;
  const terms = el("dl", null, "ce-auto-trade-windows");
  autoMeasure(terms, "Equity Liberty Numisma reported sold", vcaMoney(notice.sold_cents));
  autoMeasure(terms, "Reported first sale", filingDate(notice.first_sale));
  autoMeasure(terms, "Ordinary Form D deadline", filingDate(data.ordinary_due));
  autoMeasure(terms, "Public notice entered", filingDate(notice.filed));
  section.append(heading, el("p", "Liberty Numisma LLC shares executives with Numisma Bank. The notice names the Delaware LLC as the issuer and gives no buyer identities or disposition of its proceeds."), terms,
    el("p", `The notice reports ${notice.investor_count} investors and appeared ${data.filing_days} days after the reported first sale, ${data.days_after_ordinary_due} days after the ordinary deadline. The SEC treats filing timeliness and eligibility for the exemption as separate questions.`));
  sourceLinks(section, [["EDGAR filing", notice.source],
    ["SEC guidance on filing deadlines", "https://www.sec.gov/resources-small-businesses/exempt-offerings/filing-form-d-notice"],
    ["SEC guidance on exemption eligibility", "https://www.sec.gov/about/divisions-offices/division-corporation-finance/frequently-asked-questions-answers-form-d"]]);
  custodyGraphLink(section, through, "liberty-numisma", "numisma-liberty-personnel", "Trace the shared executives");

  if (through >= data.quarter_available) {
    const benchmark = el("section", null, "ce-liberty-benchmark");
    const labels = [
      ["equity", "All eligible 506(b) equity notices"],
      ["banking", "Other Banking and Financial Services"],
      ["similar-size", "Same industry, $5 million to $50 million sold"],
    ];
    const [field, select] = autoSelect("Compare the filing interval", labels);
    select.value = "banking";
    const summary = el("p");
    summary.setAttribute("role", "status");
    const histogram = el("ol", null, "ce-liberty-intervals");
    histogram.setAttribute("aria-label", "Comparison notices by calendar days from first sale to filing");
    const scope = el("p", null, "ce-note");
    const number = new Intl.NumberFormat("en-US");
    function draw() {
      const cohort = data.comparisons.find((entry) => entry.id === select.value);
      const measured = number.format(cohort.measured);
      const atLeast = number.format(cohort.at_least_subject);
      summary.textContent = `${atLeast} of ${measured} measured notices took ${data.filing_days} days or longer. The median was ${cohort.median_half_days / 2} days.`;
      const peak = Math.max(1, ...cohort.bands.map((band) => band.count));
      const selected = cohort.bands.find((band) => data.filing_days <= band.through);
      histogram.replaceChildren(...cohort.bands.map((band) => {
        const item = el("li");
        const label = el("span", band.label);
        const count = el("strong", number.format(band.count));
        const track = el("span", null, "ce-liberty-interval-track");
        const bar = el("span", null, "ce-liberty-interval-bar");
        bar.style.setProperty("--ce-interval-width", `${100 * band.count / peak}%`);
        track.setAttribute("aria-hidden", "true");
        track.append(bar);
        item.append(label, count, track);
        if (band === selected) {
          item.dataset.libertyInterval = "issuer";
          label.append(el("small", `Liberty took ${data.filing_days} days`));
        }
        return item;
      }));
      scope.textContent = `${number.format(cohort.candidates)} comparison notices filed in Q4 2025. ${number.format(cohort.candidates - cohort.measured)} lacked a usable first-sale interval. Liberty is excluded from every count. These are calendar-day intervals for filings observed in the quarter.`;
    }
    select.addEventListener("change", draw);
    draw();
    benchmark.append(el("h4", "How long did comparable filings take?"), field, summary, histogram, scope);
    sourceLinks(benchmark, [["SEC quarterly data", data.quarter_source], ["Archived quarter file", data.quarter_archive],
      ["Download the Blood comparison", resource + "liberty-numisma-filing-audit.json"]]);
    section.append(benchmark);
  }

  if (through >= data.ownership.filed_on) {
    const ownership = data.ownership;
    const band = ownership.ownership_range;
    const terms = el("section");
    terms.append(el("h4", "Quarles’s trust and Cynosure"),
      el("p", `In the Form ADV filed ${filingDate(ownership.filed_on)}, ${ownership.advisor} reports the ${ownership.trust} in the ${band.lower_pct}% to under ${band.upper_pct_exclusive}% ownership band. The filing identifies Randal Quarles as chairman and trustee and marks him a control person.`),
      el("p", "Numisma identifies Cynosure as a sponsor. The adviser’s filing leaves the bank ownership percentage, any stake in the separate LLC and distributions from the Venezuela contracts unresolved."));
    sourceLinks(terms, [["Form ADV ownership schedule, PDF p. 289", ownership.source + "#page=289"],
      ["Form ADV reporting structure, PDF p. 294", ownership.source + "#page=294"]]);
    custodyGraphLink(terms, through, "cynosure-group", "numisma-quarles-trust-cynosure", "Trace the trust’s interest in Cynosure");
    section.append(terms);
  }
  container.append(section);
}

function renderGoldReserveFinance(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca ce-gold-finance");
  const heading = el("h3", "Gold Reserve’s financing and Cantor’s ownership");
  heading.id = "ce-gold-reserve-finance";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading, el("p", "Gold Reserve raised money through Cantor Fitzgerald Canada and separately settled fees with banks from its first CITGO bid. Move the publication date to see when the amounts and ownership terms entered the record."));
  const publications = new Set(audit.frames.filter(({ date }) => date <= through).map(({ date }) => date));
  publications.add(through);
  const [dateLabel, date] = autoSelect("Records published by", [...publications].sort().map((d) => [d, filingDate(d)]));
  date.value = through;
  const controls = el("div", null, "ce-auto-controls");
  controls.append(dateLabel);
  const tabs = el("div", null, "ce-gold-finance-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Financing records");
  const groups = [
    { label: "Placements", categories: ["offering", "commission-paid", "commission-filed", "commission-estimate"] },
    { label: "Bank fees", categories: ["debt-commitment", "facility-limit", "facility-prefund", "bank-demand", "bank-paid", "bank-accrued", "bank-settled-accrual", "contingent"] },
    { label: "Control and oversight", categories: ["ownership", "oversight"] },
  ];
  const stats = el("dl", null, "ce-auto-trade-windows");
  stats.setAttribute("aria-live", "polite");
  const trade = el("ol", null, "ce-contact-timeline");
  trade.setAttribute("aria-label", "Selected financing records");
  const note = el("p", null, "ce-note");
  note.setAttribute("role", "status");
  const links = el("div");
  const money = (cents) => cents ? vcaMoney(cents) : "No dated record";
  let selected = 0;
  const buttons = groups.map(({ label }, index) => {
    const button = el("button", label);
    button.type = "button";
    button.addEventListener("click", () => {
      selected = index;
      draw();
    });
    return button;
  });
  tabs.append(...buttons);

  function draw() {
    const frame = audit.frames.findLast((entry) => entry.date <= date.value);
    buttons.forEach((button, index) => button.setAttribute("aria-pressed", String(index === selected)));
    stats.replaceChildren();
    if (selected === 0) {
      autoMeasure(stats, "Gross proceeds from the two placements", money(frame.offering_cents));
      autoMeasure(stats, "Exact commissions reported", money(frame.commission_cents));
      autoMeasure(stats, "Broker commission expressly reported paid", money(frame.broker_paid_cents));
      note.textContent = date.value >= "2026-03-19"
        ? "Gold Reserve expressly confirmed payment of the July commission. The February Form D identifies the broker and records the expense. The parties’ personal distributions remain open."
        : "The totals use exact amounts already disclosed by the selected date.";
    } else if (selected === 1) {
      autoMeasure(stats, "Payments reported by Gold Reserve", money(frame.bank_paid_cents));
      autoMeasure(stats, "Fees still shown as accrued", money(frame.bank_accrued_cents));
      autoMeasure(stats, "Original fee demand", money(frame.bank_demand_cents));
      note.textContent = date.value >= "2026-03-19"
        ? "Gold Reserve reports the bank payments in aggregate. The financing parties appear in the bid documents. The settlement note leaves each recipient’s share unresolved."
        : "The financing documents available by this date describe proposed facility terms.";
    } else {
      note.textContent = date.value >= "2027-01-01"
        ? "Signing, economic terms and legal closing have separate dates. The DFC board listing establishes an office. The reports about the mine identify other officials in the discussions."
        : "This view distinguishes the date of an agreement from the date its terms became public.";
    }
    stats.hidden = selected === 2;
    const rows = audit.records.filter((row) =>
      row.published <= date.value && groups[selected].categories.includes(row.category));
    trade.replaceChildren(...rows.map((row) => {
      const item = el("li");
      const publication = row.date === row.published ? filingDate(row.date)
        : `${filingDate(row.date)} · record public ${filingDate(row.published)}`;
      item.append(el("h4", row.title),
        el("p", row.amount_cents == null ? publication : `${publication} · ${vcaMoney(row.amount_cents)}`, "ce-note"),
        el("p", row.description));
      sourceLinks(item, [["Read the record", row.source]]);
      return item;
    }));
    if (!rows.length) trade.append(el("li", "No records in this view were public by the selected date."));
    links.replaceChildren();
    if (selected === 0 && date.value >= "2025-08-08") {
      sourceLinks(links, [["July placement Form D", "https://www.sec.gov/Archives/edgar/data/1072725/000107272525000070/xslFormDX01/primary_doc.xml"]]);
      custodyGraphLink(links, date.value, "gold-reserve", "gold-reserve-cantor-2025-fee", "Trace the July commission in 3D");
    }
    if (selected === 1 && date.value >= "2025-07-02") {
      custodyGraphLink(links, date.value, "gold-reserve", "gold-reserve-dalinar-2025", "Trace the 2025 lenders in 3D");
    }
    if (selected === 2 && date.value >= "2025-08-28") {
      sourceLinks(links, [["Download the July waiver PDF", resource + "lutnick-july-waiver.pdf"]]);
      custodyGraphLink(links, date.value, "howard-lutnick", "lutnick-cantor-may-terms", "Trace the Cantor transfer in 3D");
    }
    if (date.value === audit.as_of) sourceLinks(links, [["Download the Blood audit", resource + "gold-reserve-finance.json"]]);
  }
  date.addEventListener("change", draw);
  section.append(controls, tabs, stats, note, trade, links);
  container.append(section);
  draw();
}

function renderSiembraSpinout(audit, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca ce-siembra");
  const heading = el("h3", "Who could own Siembra Minera?");
  heading.id = "ce-siembra-spinout";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading, el("p", through < "2026-05-14"
    ? "Gold Reserve proposed a U.S. spin-out for its Venezuelan mining interests and Alaskan property."
    : "Gold Reserve is seeking to recover rights to the Venezuelan gold and copper project. Its proposed U.S. spin-out and Augusta’s earn-in would affect who ultimately holds those rights."));
  const body = el("div");
  const tabs = el("div", null, "ce-audit-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Siembra Minera records");
  const mayPlan = "https://goldreserve.bm/news/gold-reserve-announces-spin-out-of-american-heralds-mining-corporation-a-new-us-domiciled-western-hemisphere-mining-platform-supporting-us-critical-mineral-prioritiesnbsp";
  const earnIn = "https://goldreserve.bm/news/gold-reserve-announces-signing-of-an-earn-in-agreement-with-augusta-capital-to-expedite-venezuela-mining-and-schedules-update-conference-call";
  const decemberPlan = "https://goldreserve.bm/news/gold-reserve-announces-the-formation-of-new-us-companies-and-provides-an-update-on-proposed-spin-out";
  const petition = "https://goldreserve.bm/s/Original-Texas-Petition.pdf#page=20";
  const gazette = "https://www.royalgazette.com/international-business/business/article/20261231/gold-reserve-cites-us-priorities-in-mining-spin-off/";
  const reuters = "https://whbl.com/2026/12/21/exclusive-an-emirati-firm-with-trump-family-ties-wanted-a-venezuela-gold-mine-the-white-houses-help-sparked-a-fight/";
  const reutersClock = "https://www.analyzednews.com/article/6360330/An-Emirati-firm-with-Trump-family-ties-wanted-a-Venezuela-gold-mine.-The-White-House%27s-help-sparked-a-fight";
  const q3 = "https://static1.squarespace.com/static/678169d94a42245884c4f0f3/t/6aed19279449bf6f373b9825/1793923367922/Sep2026final.pdf#page=26";
  const price = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const percent = (value) => `${number.format(value)}%`;
  const usdMillions = (value) => `US$${number.format(value / 1e6)} million`;

  function drawPlan() {
    const rows = [
      ["2026-05-06", "The first plan would have moved Gold Reserve’s Venezuelan mining interests and its Alaskan property to American Heralds Mining Corporation. Gold Reserve shareholders would receive shares in that company.", "Read the May announcement", mayPlan],
      ["2026-11-06", "The September quarter report still described the Florida vehicle and the Alaska transfer. It also said the Augusta term sheet depended on Gold Reserve’s negotiations with Venezuelan officials.", "Read the September quarter report", q3],
      ["2026-12-09", "Gold Reserve announced SM America Mining Corp. in Nevada and its wholly owned Wyoming subsidiary, SM American Mining Ltd. The Wyoming company would acquire ultimate ownership of the Barbados subsidiary pursuing the live Siembra Minera arbitration. Gold Reserve would keep Alaska, its earlier Brisas award recovery and its renamed Florida subsidiary.", "Read the revised December plan", decemberPlan],
      ["2026-12-11", "Gold Reserve’s Texas petition describes a draft split of 60% for International Resources Holding, 20% for Eurozuela and 20% for Gold Reserve. It alleges that IRH later demanded US$1.2 billion for the 20% position. The complaint is a party’s account.", "Read the original petition", petition],
      ["2026-12-21", "IRH disputed the allegations. It told Reuters it had struck a mine deal with an unnamed party and was awaiting a U.S. Treasury license. Reuters reported that Gold Reserve had sought Michael Boulos’s help and that Marco Rubio raised concerns about possible conflicts, including ties between Trump family businesses and an investor linked to IRH.", "Read the Reuters investigation", reuters],
      ["2026-12-31", "The Royal Gazette reported that management expected the spin-out in the second or third quarter of 2027. Management described a small minority interest for Gold Reserve and said the allocation of geological data was still under review.", "Read the shareholder-call account", gazette],
    ];
    const list = el("ol", null, "ce-contact-timeline");
    for (const [published, description, label, url] of rows) {
      if (published > through) continue;
      const item = el("li");
      item.append(el("strong", filingDate(published)), el("p", description));
      sourceLinks(item, [[label, url]]);
      list.append(item);
    }
    body.append(list);
    if (through >= "2026-12-09") {
      body.append(el("p", "Gold Reserve proposed a minority holding and a distribution of SM America shares to its shareholders. The December announcement called for a shareholder circular and approval by shareholders and the TSX Venture Exchange. It gave no distribution ratio or exact retained stake.", "ce-note"));
    }
    if (through >= "2027-01-01") {
      body.append(el("p", "The records reviewed through January 1 leave mine title, a specific U.S. authorization, completed earn-in spending, and any resulting personal payment unverified.", "ce-note"));
    }
  }

  function drawOwnership() {
    const scenarios = [
      ["historical", "Historical 45%"],
      ["ceiling", "May ceiling of 100%"],
    ];
    if (through >= "2026-12-11") scenarios.splice(1, 0, ["draft", "Disputed draft 20%"]);
    const [field, selected] = autoSelect("Starting interest", scenarios);
    const proportions = el("div", null, "ce-vca-access-chart ce-siembra-proportions");
    proportions.setAttribute("aria-hidden", "true");
    const ownership = el("dl", null, "ce-auto-trade-windows");
    ownership.setAttribute("aria-live", "polite");
    const payments = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(payments, "Augusta’s total spending commitment to earn the interest", usdMillions(audit.commitment_usd));
    autoMeasure(payments, "Augusta’s initial milestone", usdMillions(audit.initial_augusta_usd));
    autoMeasure(payments, "Gold Reserve’s initial match", usdMillions(audit.initial_gold_reserve_usd));
    const explanation = el("p", null, "ce-note");
    const graph = el("div", null, "ce-audit-sources");
    custodyGraphLink(graph, through, "gold-reserve", "siembra-augusta-funding-option", "Trace the Augusta agreement in 3D");
    function draw() {
      const row = audit.splits.find((item) => item.id === selected.value);
      proportions.replaceChildren();
      for (const [owner, share] of [
        ["reserve", row.gold_reserve_percent], ["augusta", row.augusta_percent], ["outside", row.other_percent],
      ]) {
        const segment = el("span");
        segment.dataset.stake = owner;
        segment.style.flexGrow = String(share);
        proportions.append(segment);
      }
      ownership.replaceChildren();
      autoMeasure(ownership, "Assumed project share before the earn-in", percent(row.before_percent));
      autoMeasure(ownership, "Gold Reserve after a full earn-in", percent(row.gold_reserve_percent));
      autoMeasure(ownership, "Augusta after a full earn-in", percent(row.augusta_percent));
      autoMeasure(ownership, "Project share outside this agreement", percent(row.other_percent));
      explanation.textContent = row.id === "draft"
        ? "This calculation applies the May terms to the disputed 20% draft. It assumes the earn-in survives and completes under those terms."
        : "This calculation assumes Gold Reserve secures the selected share and Augusta completes the milestones. It describes equity shares in the project.";
    }
    selected.addEventListener("change", draw);
    body.append(el("p", "Augusta could earn half of Gold Reserve’s eventual project interest. The term sheet required Augusta to fund the initial milestone within one year, with an equal match from Gold Reserve."),
      field, proportions, ownership, explanation, payments,
      el("p", "The disclosed milestones describe qualifying project spending and a full earn-in. The available terms leave interim vesting and cash remittances unverified.", "ce-note"));
    sourceLinks(body, [["Read the Augusta terms", earnIn]]);
    body.append(graph);
    draw();
  }

  function drawTape() {
    const events = [
      ["structure", "Dec 9 spin-out", "The release crossed Business Wire at 4:30 p.m. Eastern. December 10 was the first regular session after it.", "https://www.streetinsider.com/Business%2BWire/Gold%2BReserve%2BAnnounces%2Bthe%2BFormation%2Bof%2BNew%2BU.S.%2BCompanies%2Band%2BProvides%2Ban%2BUpdate%2Bon%2BProposed%2BSpin-Out/27457481.html"],
      ["call", "Dec 14 call", "Gold Reserve scheduled the call for 8:30 a.m. Eastern. The next day it also published an update on responses to its rival CITGO bid.", decemberPlan],
      ["reporting", "Dec 21 Reuters", "The archived Reuters edition is stamped 4:10 p.m. Eastern, after the regular close. December 22 was the first regular session after that edition.", reuters],
    ];
    const [eventField, event] = autoSelect("Disclosure", events.map(([id, title]) => [id, title]));
    event.value = "call";
    const [venueField, venue] = autoSelect("Listing", [["us", "U.S. · GDRZF"], ["ca", "Canada · GRZ"]]);
    const eventControls = el("div", null, "ce-auto-controls");
    eventControls.append(eventField, venueField);
    const output = el("div");
    output.setAttribute("aria-live", "polite");
    function draw() {
      const [, , clock, source] = events.find(([id]) => id === event.value);
      const { n, first, last, median_shares, previous, rows } = audit.events.find(({ id }) => id === event.value)[venue.value];
      const currency = venue.value === "us" ? "US$" : "C$";
      const benchmark = venue.value === "us" ? "GDX in U.S. dollars" : "GDX translated to Canadian dollars";
      const volume = el("dl", null, "ce-siembra-volume");
      volume.setAttribute("aria-label", "Reported shares on a common scale");
      const levels = [["Reference median", median_shares], ...rows.map((row) => [filingDate(row.date), row.shares])];
      const max = Math.max(...levels.map(([, shares]) => shares));
      for (const [label, shares] of levels) {
        const entry = el("div");
        const value = el("dd");
        const track = el("span", null, "ce-siembra-volume-track");
        const fill = el("span");
        track.setAttribute("aria-hidden", "true");
        fill.style.inlineSize = `${100 * shares / max}%`;
        track.append(fill);
        value.append(track, el("span", number.format(shares)));
        entry.append(el("dt", label), value);
        volume.append(entry);
      }
      const list = el("ol", null, "ce-contact-timeline");
      for (const row of rows) {
        const item = el("li");
        const values = el("dl", null, "ce-auto-trade-windows");
        autoMeasure(values, "Closing price and daily change", `${currency}${price.format(row.close)} · ${signed.format(row.day_return)}%`);
        autoMeasure(values, "Daily change minus the benchmark", `${signed.format(row.relative_return)} pp`);
        autoMeasure(values, "Reported shares and multiple of median", `${number.format(row.shares)} · ${row.multiple.toFixed(2)}×`);
        autoMeasure(values, "Reference sessions with greater volume", `${row.larger} of ${n}${row.equal ? ` · ${row.equal} tied` : ""}`);
        item.append(el("strong", filingDate(row.date)), values);
        if (venue.value === "us") {
          sourceLinks(item, [["Read FINRA’s daily volume file", `https://cdn.finra.org/equity/regsho/daily/FORFshvol${row.date.replaceAll("-", "")}.txt`]]);
        }
        list.append(item);
      }
      output.replaceChildren(el("p", clock), volume, el("p", `The prior close was ${currency}${price.format(previous.close / 1e6)} on ${filingDate(previous.date)}. The volume reference uses ${n} listing sessions from ${filingDate(first)} to ${filingDate(last)}, with a median of ${number.format(median_shares)} shares. The return benchmark is ${benchmark}.`, "ce-note"), list);
      sourceLinks(output, [["Read the disclosure", source]]);
      if (event.value === "reporting") sourceLinks(output, [["Check the archived Reuters timestamp", reutersClock]]);
      if (event.value === "call") {
        output.append(el("p", "Two public copies of a December 24 SEDI filing report that Gold Reserve director James Johnston bought 4,700 shares on December 15 at US$3.42, for US$16,074. The entry records a purchase and leaves any later gain unresolved.", "ce-note"));
        sourceLinks(output, [["Read the reproduced insider disclosures", "https://insiderfootprint.ca/insider/johnston-james-michael-30d2ab/"]]);
        const graph = el("div", null, "ce-audit-sources");
        custodyGraphLink(graph, through, "gold-reserve", "siembra-december14-market", "Trace the volume observation in 3D");
        output.append(graph);
        sourceLinks(output, [["Read the December 15 CITGO update", "https://goldreserve.bm/news/gold-reserve-provides-update-on-responses-filed-to-its-rule-60-motion-new-12-1-billion-bid-in-citgo-sale-proceedings"]]);
      }
    }
    event.addEventListener("change", draw);
    venue.addEventListener("change", draw);
    body.append(eventControls, output,
      el("p", "The comparison uses daily closes and published volumes. The available records leave execution times, trader identities and the contribution of each disclosure unresolved.", "ce-note"));
    auditLink(body, "Open the full Gold Reserve trading record", "venezuela", "ce-gold-reserve-market", through);
    sourceLinks(body, [["Download the Blood results", resource + "siembra-spinout-audit.json"],
      ["Download the Blood reproduction", resource + "siembra-spinout-replay.zip"]]);
    draw();
  }

  const views = [["Spin-out record", drawPlan]];
  if (through >= "2026-05-14") views.push(["Model the earn-in", drawOwnership]);
  if (through >= "2027-01-01") views.push(["Check trading", drawTape]);
  const buttons = views.map(([label]) => el("button", label));
  function show(index) {
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    body.replaceChildren();
    views[index][1]();
  }
  buttons.forEach((button, i) => {
    button.type = "button";
    button.addEventListener("click", () => show(i));
  });
  tabs.append(...buttons);
  if (views.length > 1) section.append(tabs);
  section.append(body);
  container.append(section);
  show(0);
}

function renderGoldReserveMarket(audit, receipts, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca ce-gold-market");
  const heading = el("h3", "Gold Reserve trading around the rival CITGO bid");
  heading.id = "ce-gold-reserve-market";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading, el("p", "Gold Reserve’s $12.1 billion bid crossed the wire on November 30 at 5:44 p.m. Eastern, after both regular sessions. The court motion carries the same date. Its public docket time remains open."));
  const sourceDates = new Map(audit.sessions.map((row) => [row.date, row]));
  const finra = new Map(receipts.finra.map((row) => [row.date, row.url]));
  const timeline = new Set([
    "2026-11-23", "2026-11-27", audit.announcement, "2026-12-01", "2026-12-02", "2026-12-03",
    "2026-12-04", "2026-12-14",
  ]);
  const pct = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const fx = { USD: "US$", CAD: "C$" };
  const change = (value) => value == null ? "Unavailable" : `${value > 0 ? "+" : ""}${pct.format(value)}%`;
  const [venueLabel, venue] = autoSelect("Listing", [["us", "U.S. OTC · GDRZF"], ["ca", "TSX Venture · GRZ"]]);
  const [historyLabel, history] = autoSelect("Volume comparison", [["full", "All prior sessions"], ["recent", "Last 20 prior sessions"]]);
  const [sessionLabel, session] = autoSelect("Trading session", []);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(venueLabel, historyLabel, sessionLabel);
  const chart = el("div", null, "ce-crystallex-lobby-years ce-gold-session-bars");
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", "Trading volume near the announcement");
  const stats = el("dl", null, "ce-auto-trade-windows");
  stats.setAttribute("aria-live", "polite");
  const comparison = el("p", null, "ce-note");
  comparison.setAttribute("role", "status");
  const tape = el("details", null, "ce-chart-table");
  const tapeContent = el("div");
  tape.append(el("summary", "Review the five-minute sample"), tapeContent);
  const files = el("div");
  const picks = el("details", null, "ce-chart-table");
  picks.append(el("summary", "Read the disclosed insider trades"));

  for (const trade of receipts.disclosures) {
    const line = el("p",
      `${filingDate(trade.traded)} · ${trade.name} ${trade.shares < 0 ? "sold" : "bought"} ${number.format(Math.abs(trade.shares))} at ${fx[trade.currency]}${pct.format(trade.price_cents / 100)} · filed ${filingDate(trade.filed)}. `);
    appendLink(line, "Filing summary", trade.source);
    picks.append(line);
  }
  picks.append(el("p", "The reviewed SEDI mirrors show no named trade between November 23 and December 4. The mirrors can omit filings, and the daily market files give no account identities. Camac’s October sale gives a dated comparison. The disclosure does not name a trading venue.", "ce-note"));
  picks.append(el("p", "Gold Reserve announced an automatic buyback through Canadian trading facilities in September. The authorization gives a ceiling of 7,393,451 shares. Purchases during the bid window remain unverified.", "ce-note"));
  sourceLinks(picks, [["SEDI filings mirror", receipts.disclosure_sources.mirror],
    ["Official SEDI search", receipts.disclosure_sources.official],
    ["Gold Reserve buyback authorization", receipts.disclosure_sources.buyback],
    ["Issuer’s SEC reporting status", receipts.disclosure_sources.deregistration],
    ["SEC offering notice filed in March", receipts.disclosure_sources.form_d]]);

  function renderSelection() {
    const row = audit[venue.value].find((entry) => entry.date === session.value);
    const isUs = venue.value === "us";
    const currency = isUs ? "USD" : "CAD";
    const symbol = isUs ? "GDRZF" : "GRZ.V";
    const original = sourceDates.get(row.date);
    const rank = row[history.value];
    for (const mark of chart.querySelectorAll("button")) mark.setAttribute("aria-pressed", String(mark.value === row.date));
    stats.replaceChildren();
    autoMeasure(stats, isUs ? "FINRA reported shares" : "TSX Venture vendor shares", number.format(row.shares));
    autoMeasure(stats, "Closing price", fx[currency] + number.format(row.close / 1e6));
    autoMeasure(stats, "Change from prior traded close", change(row.day_change_pct));
    autoMeasure(stats, isUs ? "GDX over the same dates" : "GDX in CAD over the same dates", change(row.benchmark_day_pct));
    if (row.date >= audit.announcement) {
      autoMeasure(stats, "Change from the Nov. 30 close", change(row.wire_change_pct));
      autoMeasure(stats, "GDX from the Nov. 30 close", change(row.benchmark_wire_pct));
    }
    if (isUs) {
      const short = original.us_short;
      autoMeasure(stats, "Short-marked shares", `${number.format(short)} · ${pct.format(100 * short / row.shares)}%`);
    }
    comparison.textContent = rank
      ? `${rank.larger} of ${rank.n} comparison sessions had more shares and ${rank.equal} tied. Volume was ${pct.format(rank.multiple)}× the median of ${number.format(rank.median)} from ${formatDay(rank.from)} through ${formatDay(rank.through)}.`
      : "There are no prior observations in this sample.";
    tapeContent.replaceChildren();
    const bars = audit.intraday.filter((entry) => entry.symbol === symbol && entry.date === row.date);
    if (!bars.length) {
      tapeContent.append(el("p", "No positive-volume five-minute bars were captured for this session. The available daily observation remains in the chart."));
    } else {
      tapeContent.append(el("p", `The sample sums to ${number.format(row.captured_bar_shares)} shares, or ${pct.format(100 * row.captured_bar_shares / row.shares)}% of the daily figure. The two feeds can differ in scope. Bar starts are in Eastern time.`));
      const list = el("ul", null, "ce-contact-timeline");
      for (const entry of bars) list.append(el("li",
        `${entry.time_et} · ${number.format(entry.shares)} shares · ${fx[currency]}${number.format(entry.close / 1e6)} close`));
      tapeContent.append(list);
    }
    files.replaceChildren();
    const urls = isUs ? [["FINRA row for the selected date", finra.get(row.date)],
      ["FINRA explanation of short-sale reports", "https://www.finra.org/sites/default/files/2019-07/information-notice-051019.pdf#page=2"]] :
      [["TSX Venture history", "https://stockanalysis.com/quote/tsxv/GRZ/history/"],
        ["Bank of Canada exchange rates", "https://www.bankofcanada.ca/rates/exchange/daily-exchange-rates/"]];
    sourceLinks(files, [...urls, ["Timestamped wire release", receipts.clocks.wire], ["Court motion", receipts.clocks.court],
      ["November 25 Siembra Minera release", receipts.clocks.mining],
      ["Download the Blood calculations", resource + "gold-reserve-market.json"],
      ["Download the source receipts", resource + "gold-reserve-market-receipts.json"]]);
    custodyGraphLink(files, through, "gold-reserve", "gold-reserve-citgo-rebid", "Trace the rival bid in 3D");
  }

  function renderVenue() {
    const rows = audit[venue.value].filter(({ date }) => date >= "2026-10-16");
    const selected = session.value || "2026-12-02";
    session.replaceChildren(...rows.map(({ date }) => new Option(filingDate(date), date)));
    session.value = rows.some(({ date }) => date === selected) ? selected : "2026-12-02";
    const plotted = rows.filter(({ date }) => timeline.has(date));
    const max = Math.max(...plotted.map(({ shares }) => shares));
    chart.replaceChildren(...plotted.map(({ date, shares }) => {
      const mark = el("button");
      mark.type = "button";
      mark.value = date;
      mark.setAttribute("aria-label", `${filingDate(date)} · ${number.format(shares)} shares`);
      if (date === audit.announcement) mark.dataset.event = "true";
      const track = el("span", null, "ce-crystallex-lobby-track");
      const bar = el("span");
      bar.style.inlineSize = `${100 * shares / max}%`;
      track.setAttribute("aria-hidden", "true");
      track.append(bar);
      mark.append(el("span", formatDay(date)), track, el("strong", number.format(shares)));
      mark.addEventListener("click", () => {
        session.value = date;
        renderSelection();
      });
      return mark;
    }));
    renderSelection();
  }
  venue.addEventListener("change", renderVenue);
  history.addEventListener("change", renderSelection);
  session.addEventListener("change", renderSelection);
  section.append(controls, chart, stats, comparison, tape, picks, files);
  section.append(el("p", "The comparison uses the preceding traded sessions up to November 27. Zero-volume Canadian quotes stay out of the ranks and return comparisons. GDX is a gold-miner comparison. It is converted with the Bank of Canada daily rate for the Canadian listing.", "ce-note"));
  container.append(section);
  renderVenue();
}

function renderCrystallexLobbying(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca ce-crystallex-lobby");
  const heading = el("h3", "Who lobbied on Crystallex’s award?");
  heading.id = "ce-crystallex-lobbying";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading, el("p", "The quarterly filings record firms’ estimates of lobbying income. Each report has a publication date and a period of activity. One filing can list several offices."));

  const dates = data.milestones.filter(({ date }) => date <= through).map(({ date, label }) => [
    date, `${filingDate(date)} · ${label}`,
  ]);
  if (!dates.some(([date]) => date === through)) dates.push([through, filingDate(through)]);
  const [dateField, date] = autoSelect("Filings public by", dates);
  date.value = through;
  const totals = el("dl", null, "ce-auto-trade-windows");
  totals.setAttribute("aria-live", "polite");
  const annual = el("div", null, "ce-crystallex-lobby-years");
  annual.setAttribute("role", "group");
  annual.setAttribute("aria-label", "Lobbying income by reporting year");
  const [officeField, office] = autoSelect("Office named in the filing", []);
  const rows = el("ol", null, "ce-contact-timeline");
  rows.setAttribute("aria-label", "Selected lobbying reports");
  const readout = el("p", null, "ce-note");
  readout.setAttribute("role", "status");
  const byId = new Map(data.records.map((entry) => [entry.id, entry]));
  const receipts = el("details", null, "ce-chart-table");
  const registrations = el("ul", null, "ce-contact-timeline");
  receipts.append(el("summary", "Registrations and amendments"), registrations);
  const targets = el("div", null, "ce-audit-sources");
  let comparison;
  let year = 2026;
  let active;
  function filings(yearRecords) {
    const matching = yearRecords.filter((r) => !office.value || r.issues.some(({ agencies }) => agencies.includes(office.value)));
    readout.textContent = `${matching.length} ${matching.length === 1 ? "report" : "reports"} for ${year}. Dollar figures cover each whole quarterly filing.`;
    rows.replaceChildren(...matching.map((record) => {
      const row = el("li");
      const agencies = [...new Set(record.issues.flatMap((issue) => issue.agencies))];
      row.append(el("h4", `Q${record.quarter} · ${record.firm}`),
        el("p", `${vcaMoney(record.income_cents)} reported · posted ${filingDate(record.posted.slice(0, 10))}`));
      if (agencies.length) row.append(el("p", agencies.join(" · "), "ce-note"));
      sourceLinks(row, [["Original lobbying report", record.source]]);
      return row;
    }));
  }
  function drawYear() {
    const yearRecords = active.selected_ids.map((id) => byId.get(id)).filter((r) => r.year === year).reverse();
    const offices = [...new Set(yearRecords.flatMap((r) => r.issues.flatMap(({ agencies }) => agencies)))].sort();
    const previous = office.value;
    office.replaceChildren(new Option("All reported offices", ""), ...offices.map((name) => new Option(name, name)));
    if (offices.includes(previous)) office.value = previous;
    annual.querySelectorAll("button").forEach((button) =>
      button.setAttribute("aria-pressed", String(Number(button.value) === year)));
    office.onchange = () => filings(yearRecords);
    filings(yearRecords);
  }
  function draw() {
    active = data.frames.findLast((frame) => frame.date <= date.value);
    totals.replaceChildren();
    autoMeasure(totals, "Reported income across all years", vcaMoney(active.totals.direct_income_cents));
    autoMeasure(totals, "Quarterly reports counted", number.format(active.totals.selected_quarters));
    autoMeasure(totals, "Earlier filing versions superseded", number.format(active.superseded));
    if (!active.by_year.some((row) => row.year === year)) year = active.by_year.at(-1)?.year ?? 2026;
    const maximum = Math.max(1, ...active.by_year.map((row) => row.totals.direct_income_cents));
    annual.replaceChildren(...active.by_year.map((row) => {
      const button = el("button");
      button.type = "button";
      button.value = String(row.year);
      const track = el("span", null, "ce-crystallex-lobby-track");
      const bar = el("span");
      bar.style.inlineSize = `${100 * row.totals.direct_income_cents / maximum}%`;
      track.setAttribute("aria-hidden", "true");
      track.append(bar);
      button.append(el("span", String(row.year)),
        track, el("strong", vcaMoney(row.totals.direct_income_cents)));
      button.addEventListener("click", () => {
        year = row.year;
        drawYear();
      });
      return button;
    }));
    annual.hidden = !active.selected_ids.length;
    officeField.hidden = annual.hidden;
    drawYear();
    if (annual.hidden) readout.textContent = "The registration was public. The first quarterly activity report came later.";
    registrations.replaceChildren(...data.records
      .filter((row) => row.kind === "registration" && row.posted.slice(0, 10) <= date.value)
      .map((entry) => {
        const record = el("li");
        record.append(el("strong", entry.firm), el("p",
          `${entry.filing_type === "RA" ? "Amendment" : "Registration"} posted ${filingDate(entry.posted.slice(0, 10))}`));
        sourceLinks(record, [["Original registration", entry.source]]);
        return record;
      }));
    targets.replaceChildren();
    if (date.value >= "2026-10-20") {
      custodyGraphLink(targets, date.value, "harbinger-strategies", "kry-harbinger-treasury", "Trace the Treasury connection");
    }
    if (date.value >= "2021-04-27") {
      custodyGraphLink(targets, date.value, "luxembourg-investment-company-31", "kry-lda-foreign-lender", "Trace the disclosed lender");
    }
    if (comparison) comparison.hidden = date.value < data.as_of;
  }
  date.addEventListener("change", draw);

  section.append(dateField, totals, annual, officeField, readout, rows, receipts, targets);
  if (through >= data.as_of) {
    comparison = el("details", null, "ce-chart-table");
    comparison.append(el("summary", "2025–26 checks for other named parties"),
      el("p", "We checked the returned issue descriptions for CITGO, Crystallex, Venezuela, PDVSA, Amber Energy or OFAC. The checks cover client names returned by these searches. Other affiliates and work described in broader terms can fall outside them.", "ce-note"));
    const names = el("ul", null, "ce-venue-windows");
    for (const group of data.comparison_queries) {
      const item = el("li");
      const entries = group.queries.reduce((acc, q) => acc + q.records, 0);
      const hits = group.queries.flatMap((q) => q.specific_matches).length;
      item.append(el("strong", group.query), el("span", `${entries} filings · ${hits} explicit matches`));
      for (const query of group.queries) appendLink(item, String(query.year), query.url);
      names.append(item);
    }
    comparison.append(names);
    section.append(comparison);
    sourceLinks(section, [["Download the Blood audit", resource + "crystallex-lobbying-audit.json"],
      ["Filing IDs, coverage and lender disclosures", resource + "crystallex-lobbying-filing-receipts.json"]]);
  }
  section.append(el("p", "Senate Office of Public Records cannot vouch for the data or analyses derived from these data after the data have been retrieved from LDA.gov.", "ce-note"));
  draw();
  container.append(section);
}

function renderCrystallexRecovery(data, through, ledger, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca ce-crystallex");
  const heading = el("h3", "Crystallex’s recoveries and lender rights");
  heading.id = "ce-crystallex-recovery";
  section.setAttribute("aria-labelledby", heading.id);

  const record = data.records;
  const usd = (value) => "US" + disclosureMoney.format(value);
  const cad = (cents) => "C" + vcaMoney(cents);
  const known = (key) => {
    const row = ledger.evidenceById.get(key);
    return row?.date <= through && row.citation?.published <= through ? row : null;
  };
  const links = (parent, proofs) => sourceLinks(parent, proofs.flatMap(([label, key]) => {
    const row = known(key);
    return row ? [[label, row.citation.url]] : [];
  }));

  const [field, select] = autoSelect("Show Crystallex records", [
    ["allocation", "Contractual split"], ["claims", "Cash, securities and claims"], ["court", "Court dates and sale conditions"],
    ["market", "OTC coverage"],
  ]);
  const body = el("div");
  function drawAllocation() {
    const share = record.lender_earned_share_thousandths_pct / 1000;
    body.append(el("p", `The 2015 amendment gives the lender ${share}% of defined net arbitration proceeds after the full fourth advance. The original share was ${record.credit_initial_share_thousandths_pct / 1000}%. Luxembourg Investment Company 31 is the lender named in the amendment.`),
      el("p", "Enter a hypothetical net amount after the contract’s deductions and adjustments. The remainder is available for other entitlements, including management and shareholders.", "ce-note"));
    const label = el("label", "Illustrative defined net proceeds");
    const slider = el("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = String(data.allocated.length - 1);
    slider.step = "1";
    slider.value = "20";
    const totals = el("dl", null, "ce-auto-trade-windows");
    totals.setAttribute("aria-live", "polite");
    const bar = el("div", null, "ce-crystallex-split");
    bar.setAttribute("aria-hidden", "true");
    const lender = el("span");
    bar.append(lender);
    label.append(slider);
    function drawSplit() {
      const row = data.allocated[Number(slider.value)];
      slider.setAttribute("aria-valuetext", usd(row.defined_proceeds_usd));
      totals.replaceChildren();
      autoMeasure(totals, "Defined net proceeds", usd(row.defined_proceeds_usd));
      autoMeasure(totals, "Lender’s contingent share", usd(row.lender_contingent_usd));
      autoMeasure(totals, "Remaining for other entitlements", usd(row.residual_usd));
      lender.style.inlineSize = row.defined_proceeds_usd ? `${share}%` : "0%";
    }
    slider.addEventListener("input", drawSplit);
    drawSplit();
    body.append(label, bar, totals);
    links(body, [["Exhibit F and its calculation rules", "kry-credit-priority"], ["Fourth credit amendment", "kry-credit-participation"]]);
    custodyGraphLink(body, through, "luxembourg-investment-company-31", "kry-lux-conditional-share", "Trace the lender in the network");
  }
  function drawClaims() {
    const amounts = el("dl", null, "ce-auto-trade-windows");
    if (known("kry-settlement-receipts")) {
      autoMeasure(amounts, "Cash from prior Venezuela settlements", usd(record.settlement_cash_usd));
      autoMeasure(amounts, "Securities valued when transferred", usd(record.transfer_value_usd));
    }
    if (known("kry-monitor-finance")) {
      autoMeasure(amounts, "DIP principal", usd(record.dip_principal_usd));
      autoMeasure(amounts, "Reported principal plus interest at October 31", `About ${usd(record.dip_balance_usd)}`);
      autoMeasure(amounts, "Cash at September 30", usd(record.closing_cash_actual_thousand_usd * 1000));
      autoMeasure(amounts, "June 2027 projected cash in the monitor report", usd(record.forecast_cash_thousand_usd * 1000));
    }
    if (known("kry-noteholder-dispute")) {
      autoMeasure(amounts, "Trustee’s claim", "US" + vcaMoney(record.notes_claim_usd_cents));
      autoMeasure(amounts, "Independent Director’s allowance", cad(record.director_position_cad_cents));
    }
    if (!amounts.hasChildNodes()) {
      body.append(el("p", "The recovery and claim figures reviewed here fall after the selected publication cutoff.", "ce-note"));
      return;
    }
    body.append(amounts, el("p", "The securities figure uses their agreed value at transfer. The trustee and director use different currencies and treatments of interest. The allowance is the director’s position in the dispute.", "ce-note"));
    links(body, [["Affidavit and revised cash statement", "kry-settlement-receipts"], ["Court-appointed monitor", "kry-monitor-finance"]]);
  }
  function drawCourt() {
    const items = [
      ["kry-citgo-sale-conditions", "U.S. sale conditions"],
      ["kry-ontario-stay", "Ontario court stay and motions"],
      ["kry-lux-historical-shares", "Lender’s historical share register"],
    ];
    for (const [key, title] of items) {
      const row = known(key);
      if (!row) continue;
      const entry = el("section", null, "ce-legal-record");
      entry.append(el("h4", title), el("p", row.observation), el("p", row.qualification, "ce-note"));
      links(entry, [[row.locator, key]]);
      body.append(entry);
    }
  }
  function drawMarket() {
    const disclosure = known("kry-sec-delisting");
    if (disclosure) body.append(el("p", disclosure.observation));
    const screen = known("kry-finra-december-screen");
    if (screen) {
      const totals = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(totals, "December sessions screened", number.format(record.finra.length));
      autoMeasure(totals, "OTC Reporting Facility rows inspected", number.format(data.finra_rows_reviewed));
      autoMeasure(totals, "Sessions with a CRYFQ row", number.format(data.finra_days_with_symbol));
      body.append(totals, el("p", screen.qualification, "ce-note"));
      const daily = el("details", null, "ce-chart-table");
      daily.append(el("summary", "Open the daily FINRA files"));
      const rows = el("ol", null, "ce-venue-windows");
      for (const session of record.finra) {
        const row = el("li");
        appendLink(row, filingDate(session.date), session.source);
        row.append(el("span", `${number.format(session.rows)} rows`));
        rows.append(row);
      }
      daily.append(rows);
      body.append(daily);
    } else {
      body.append(el("p", "The December file screen was verified on January 1, 2027.", "ce-note"));
    }
    links(body, [["SEC registration order", "kry-sec-delisting"], ["FINRA file scope", "kry-finra-december-screen"]]);
  }
  const views = { allocation: drawAllocation, claims: drawClaims, court: drawCourt, market: drawMarket };
  function draw() {
    body.replaceChildren();
    views[select.value]();
  }
  select.addEventListener("change", draw);
  section.append(heading, field, body);
  if (through >= record.as_of) sourceLinks(section, [["Download the Blood audit", resource + "crystallex-recovery-audit.json"]]);
  draw();
  container.append(section);
}

function renderLegalVendor(data, through, ledger, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca");
  const heading = el("h3", "Venezuela’s legal payments and contracts");
  heading.id = "ce-venezuela-legal-vendor";
  section.setAttribute("aria-labelledby", heading.id);

  const records = el("div");
  function evidence(id, label) {
    const row = ledger.evidenceById.get(id);
    if (!row || row.date > through || row.citation.published > through) return;
    const card = el("section", null, "ce-legal-record");
    card.append(el("h4", label), el("p", row.observation), el("p", row.qualification, "ce-note"));
    sourceLinks(card, [[row.locator, row.citation.url]]);
    records.append(card);
    return card;
  }
  const views = [
    ["payments", "Custody payments"],
    ["engagements", "Litigation and oil contracts"],
    ["disclosures", "Federal and FARA disclosures"],
  ];
  const [field, select] = autoSelect("Show legal records", views);
  select.value = through >= data.records.debit_publication ? "payments" : "engagements";
  function draw() {
    records.replaceChildren();
    if (select.value === "payments") {
      if (through < data.records.debit_publication) {
        records.append(el("p", `The custody report containing the debits became public on ${filingDate(data.records.debit_publication)}.`, "ce-note"));
        return;
      }
      const totals = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(totals, "Gross debits to Greenberg Traurig", vcaMoney(data.custody_gross_cents));
      autoMeasure(totals, "Share of all reported gross vendor debits", `${(data.custody_share_hundredths_of_percent / 100).toFixed(2)}%`);
      const chart = el("ol", null, "ce-liberty-intervals");
      chart.setAttribute("aria-label", "Greenberg Traurig custody debits");
      for (const debit of data.records.debits) {
        const row = el("li");
        const track = el("span", null, "ce-liberty-interval-track");
        const bar = el("span", null, "ce-liberty-interval-bar");
        bar.style.setProperty("--ce-interval-width", `${100 * debit.amount_cents / data.custody_gross_cents}%`);
        track.setAttribute("aria-hidden", "true");
        track.append(bar);
        row.append(el("strong", filingDate(debit.date)), el("span", vcaMoney(debit.amount_cents)), track);
        chart.append(row);
      }
      const debit = ledger.evidenceById.get("vca-gt-debit-september");
      records.append(totals, chart, el("p", "Both entries describe legal and professional advisory services. Invoices or matter numbers would show which work the account paid for."));
      sourceLinks(records, [[debit.locator, debit.citation.url]]);
      custodyGraphLink(records, through, "greenberg-traurig", "custody-gt-legal-debits", "Trace the debits in the network");
      return;
    }
    if (select.value === "engagements") {
      evidence("ven-gt-crystallex-appointment", "Venezuela appoints counsel in the Crystallex case");
      evidence("ven-gt-pdvsa-advice", "Greenberg Traurig confirms oil-contract advice for PDVSA");
      evidence("ven-gt-crystallex-motion", "The firm files for Venezuela in the Third Circuit");
      const contract = evidence("ven-hogan-pdvsa-fees", "PDVSA hires Hogan Lovells for debt advice");
      if (contract) {
        const totals = el("dl", null, "ce-auto-trade-windows");
        autoMeasure(totals, "Hogan Lovells fees", vcaMoney(data.records.comparison_fees_cents));
        autoMeasure(totals, "Tax", vcaMoney(data.records.comparison_tax_cents));
        autoMeasure(totals, "Reimbursable expense cap", vcaMoney(data.records.comparison_expense_cap_cents));
        autoMeasure(totals, "Contract total with maximum expenses", vcaMoney(data.comparison_maximum_cents));
        contract.append(totals);
      }
      return;
    }
    const awards = evidence("ven-gt-usa-award-search", "USAspending award search");
    if (awards) sourceLinks(awards, [["Download the award queries and results", resource + "venezuela-legal-federal-search.json"]]);
    evidence("ven-gt-fara-november", "Greenberg Traurig’s November FARA filing");
    evidence("ven-hogan-pdvsa-fara-receipts", "Hogan Lovells’ disclosed receipts through August");
    if (!records.hasChildNodes()) {
      records.append(el("p", "The reviewed federal and FARA disclosures fall after the selected date.", "ce-note"));
    }
  }
  select.addEventListener("change", draw);
  section.append(heading, field, records);
  if (through >= data.records.as_of) {
    sourceLinks(section, [["Download the Blood comparison", resource + "venezuela-legal-vendor-audit.json"]]);
  }
  draw();
  container.append(section);
}

function renderNumismaContacts(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca ce-numisma-contacts");
  const heading = el("h3", "Numisma’s banknote work and U.S. contacts");
  heading.id = "ce-numisma-contacts";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading, el("p", "The clock starts at the August 13 public account of a BCV meeting with Numisma and U.S. State Department officials. The exact meeting date and any earlier contacts remain open."));

  const [cutoffField, cutoff] = autoSelect("Read records available by",
    [...new Set([data.reference_day, data.debit_publication, through])]
      .filter((date) => date <= through).map((date) => [date, filingDate(date)]));
  cutoff.value = through;
  const [filterField, filter] = autoSelect("Show timeline records", [
    ["all", "All records"], ["contact", "Reported meetings"], ["operations", "Agreements, deliveries and review"],
    ["debit", "Custody debits"], ["policy", "Regulatory statements"],
  ]);
  const controls = el("div", null, "ce-contact-controls");
  controls.append(cutoffField, filterField);

  const totals = el("dl", null, "ce-auto-trade-windows");
  autoMeasure(totals, "Debited before the report", vcaMoney(data.gross_before_cents));
  autoMeasure(totals, "Debited on the report date", vcaMoney(data.gross_same_day_cents));
  autoMeasure(totals, "Debited after the report", vcaMoney(data.gross_after_cents));
  const status = el("p", null, "ce-note");
  status.setAttribute("role", "status");
  const rows = el("ol", null, "ce-contact-timeline");
  rows.setAttribute("aria-label", "Dated Numisma records");

  function draw() {
    const debitsVisible = cutoff.value >= data.debit_publication;
    totals.hidden = !debitsVisible;
    const visible = data.rows.filter(({entry}) =>
      entry.published <= cutoff.value && (filter.value === "all" || filter.value === entry.kind));
    status.textContent = debitsVisible
      ? `${visible.length} ${visible.length === 1 ? "record" : "records"}. Custody amounts are gross account debits.`
      : `${visible.length} ${visible.length === 1 ? "record" : "records"}. The custody report became public on ${filingDate(data.debit_publication)}.`;
    rows.replaceChildren();
    for (const { entry, days_from_report: days } of visible) {
      const item = el("li");
      item.dataset.contactReference = String(days === 0 && entry.kind === "contact");
      const date = el("time", filingDate(entry.date));
      date.dateTime = entry.date;
      const relative = days === 0 ? "Public report date"
        : `${Math.abs(days)} days ${days < 0 ? "before" : "after"} the report`;
      const title = entry.amount_cents ? `${entry.title} · ${vcaMoney(entry.amount_cents)}` : entry.title;
      item.append(date, el("small", relative), el("h4", title), el("p", entry.note));
      sourceLinks(item, [[entry.locator, entry.source]]);
      if (entry.id === "numisma-bcv-public-contact") {
        custodyGraphLink(item, cutoff.value, "numisma-bank", "state-numisma-bcv-contact", "Trace the reported contact in 3D");
      }
      rows.append(item);
    }
  }
  cutoff.addEventListener("change", draw);
  filter.addEventListener("change", draw);
  section.append(controls, totals, status, rows);
  if (through >= data.debit_publication) {
    sourceLinks(section, [["Download the Blood chronology", resource + "numisma-contact-audit.json"]]);
  }
  draw();
  container.append(section);
}

function renderNumismaAccess(data, through, container) {
  if (!data) return;
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca");
  const heading = el("h3", "Numisma’s banknote debits and Fed access");
  heading.id = "ce-numisma-access";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading, el("p", "The custody account lists three debits for Numisma’s banknote services in 2026. The bank obtained access to Federal Reserve services in 2024. An earlier private offering belongs to the separately incorporated Liberty Numisma LLC."));
  const amounts = el("dl", null, "ce-auto-trade-windows");
  autoMeasure(amounts, "Gross custody debits", vcaMoney(data.gross_debits_cents));
  autoMeasure(amounts, "Fed access effective", filingDate(data.access_effective));
  autoMeasure(amounts, "Equity sold by Liberty Numisma LLC", vcaMoney(data.issuer.sold_cents));
  section.append(amounts);

  const payments = el("details", null, "ce-chart-table");
  const debits = el("ol", null, "ce-venue-windows");
  for (const row of data.debits) {
    const item = el("li");
    item.append(el("strong", filingDate(row.date)),
      el("span", vcaMoney(row.amount_cents) + (row.returned ? " · reported returned" : "")));
    debits.append(item);
  }
  payments.append(el("summary", "Read the three custody debits"), debits,
    el("p", "The rows record gross debits from the custody account. The bank’s costs, remittances and any distributions to investors require separate records.", "ce-note"));
  sourceLinks(payments, [["Custody report, figure 25", data.custody_source]]);
  custodyGraphLink(payments, through, "venezuela-custody-account", "vca-numisma-debits", "Trace the custody debits in the network");
  section.append(payments);
  auditLink(section, "Compare the debits with the reported State Department contact", "venezuela", "ce-numisma-contacts", through);

  const [dateField, date] = autoSelect("Reconstruct Fed decisions through", data.windows.map((window) => [
    window.through, filingDate(window.through),
  ]));
  const statusRows = [
    ["Approved", "approved"], ["Rejected", "rejected"],
    ["Withdrawn", "withdrawn"], ["Without a dated action", "without_dated_action"],
  ];
  const [statusField, status] = autoSelect("Show request status", [
    ["all", "All statuses"], ...statusRows.map(([label]) => [label, label]),
  ]);
  const comparison = el("section", null, "ce-vca-access");
  comparison.append(el("h4", "Compare the Fed’s Tier 3 decisions"),
    el("p", `This comparison uses the Fed’s ${filingDate(data.snapshot_on)} export, published ${filingDate(data.published_on)}. Set a date to count the requests filed by then and their dated actions. The export retains the latest recorded action for each row.`));
  const measures = el("dl", null, "ce-auto-trade-windows");
  measures.setAttribute("aria-live", "polite");
  const chart = el("div", null, "ce-vca-access-chart");
  chart.setAttribute("aria-hidden", "true");
  const details = el("details", null, "ce-chart-table");
  const count = el("p");
  count.setAttribute("role", "status");
  const list = el("ol", null, "ce-venue-windows");
  details.append(el("summary", "Inspect the Fed request rows"), statusField, count, list);
  function draw() {
    const selected = data.windows.find((window) => window.through === date.value);
    measures.replaceChildren();
    autoMeasure(measures, "Requests filed by this date", String(selected.submitted));
    chart.replaceChildren();
    for (const [label, key] of statusRows) {
      const value = selected[key];
      autoMeasure(measures, label, String(value));
      const bar = el("span");
      bar.dataset.status = key;
      bar.style.flexGrow = String(value);
      chart.append(bar);
    }
    const visible = selected.rows.filter((row) => status.value === "all" || row.action === status.value);
    count.textContent = `${visible.length} ${visible.length === 1 ? "request" : "requests"}`;
    list.replaceChildren(...visible.map((row) => {
      const item = el("li");
      item.append(el("strong", row.institution),
        el("span", `${row.district} · Filed ${filingDate(row.submitted)}`),
        el("span", row.acted ? `${row.action} ${filingDate(row.acted)}` : row.action));
      return item;
    }));
  }
  date.addEventListener("change", draw);
  status.addEventListener("change", draw);
  draw();
  comparison.append(dateField, chart, measures, details);
  sourceLinks(comparison, [["Fed requests CSV", data.request_source], ["Fed existing access CSV", data.access_source]]);
  custodyGraphLink(comparison, through, "numisma-bank", "numisma-fed-access", "Trace the Fed approval in the network");
  section.append(comparison);

  const capital = el("section");
  capital.append(el("h4", "The bank and the private offering"),
    el("p", `Liberty Numisma, LLC reported ${vcaMoney(data.issuer.sold_cents)} sold to ${data.issuer.investor_count} investors in a ${data.issuer.exemption} offer. The first sale was ${filingDate(data.issuer.first_sale)}. The public notice was filed ${filingDate(data.issuer.filed)} and names ${data.issuer.shared_personnel.join(" and ")} as directors. It leaves the buyers, the LLC’s rights in the bank and the disposition of its proceeds unidentified.`),
    el("p", "CT Insider identified Cynosure as a Numisma investor and former Fed governor Randal Quarles as Cynosure’s chair in 2024. Quarles previously described his interest in the bank’s predecessor as a modest investment. He and Numisma’s chief executive said he had no role in the approval process. His stake at the time of the 2026 debits and any investor distributions remain unverified."));
  sourceLinks(capital, [["SEC Form D", data.issuer.source],
    ["CT Insider, 2024", "https://www.ctinsider.com/business/article/numisma-bank-fintech-greenwich-ct-19787340.php"],
    ["Quarles’s reported investment", "https://www.bankingdive.com/news/small-bank-receives-rare-conditional-fed-master-account-numisma/717125/"],
    ["Blood audit and row-level data", resource + "numisma-access-audit.json"]]);
  custodyGraphLink(capital, through, "numisma-bank", "numisma-cynosure-sponsorship", "Trace the sponsor in the network");
  auditLink(capital, "Compare the SEC filing and ownership records", "venezuela", "ce-liberty-numisma", through);
  section.append(capital);
  container.append(section);
}

function renderGlencoreShortAndTape(data, parent) {
  if (!data) return;
  const section = el("section", null, "ce-glencore-depth");
  const heading = el("h4", "Short positions and minute bars");
  heading.id = "ce-glencore-position-tape";
  section.setAttribute("aria-labelledby", heading.id);
  const [symbolField, symbol] = autoSelect("U.S. instrument", [["GLCNF", "Ordinary shares · GLCNF"], ["GLNCY", "Depositary receipts · GLNCY"]]);
  const [dateField, date] = autoSelect("Short-interest settlement", []);
  const [dayField, day] = autoSelect("Minute-bar session", data.tapes[0].days.map((row) => [row.date, filingDate(row.date)]));
  const [intervalField, interval] = autoSelect("Bar interval", [["1", "One minute"], ["5", "Five minutes"]]);
  day.value = "2026-12-10";
  const choices = el("div", null, "ce-glencore-views");
  choices.setAttribute("role", "group");
  choices.setAttribute("aria-label", "Short positions and volume coverage");
  const positionTab = el("button", "Short positions");
  const tapeTab = el("button", "Minute-bar coverage");
  const output = el("div");
  const controls = el("div", null, "ce-auto-controls");
  for (const button of [positionTab, tapeTab]) button.type = "button";
  choices.append(positionTab, tapeTab);
  controls.append(symbolField, dateField, dayField, intervalField);
  const precise = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero" });
  const clock = (minute) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
  let mode = "positions";
  const uk = el("details", null, "ce-chart-table");
  const fca = data.fca;
  const latest = fca.historic.at(-1);
  uk.append(el("summary", "Check the UK short-position register"),
    el("p", fca.current.length
      ? `The FCA file dated ${filingDate(fca.file_date)} lists an aggregate of ${precise.format(fca.current[0].basis_points / 100)}% for Glencore.`
      : `The FCA file dated ${filingDate(fca.file_date)} has no current row for Glencore’s London ISIN ${fca.isin}.`),
    el("p", "The UK register combines reported individual net shorts at or above 0.2% of issued capital. Its entries are anonymous and its percentages have a different basis from the FINRA share counts."));
  if (latest) uk.append(el("p", `The latest archived Glencore entry was ${precise.format(latest.basis_points / 100)}% dated ${filingDate(latest.date)}. It became historical on ${filingDate(latest.superseded)}.`));
  sourceLinks(uk, [["FCA reporting rules", fca.reporting], ["Current FCA file", fca.current_source], ["Historical FCA file", fca.historic_source]]);

  function drawPositions() {
    const series = data.positions.find((row) => row.symbol === symbol.value);
    const point = series.rows.find(({ row }) => row.date === date.value);
    const { row } = point;
    const peak = Math.max(1, ...series.rows.map(({ row: snapshot }) => snapshot.shares));
    const graph = el("div", null, "ce-glencore-spark");
    graph.style.gridTemplateColumns = `repeat(${series.rows.length}, minmax(0, 1fr))`;
    graph.setAttribute("role", "img");
    graph.setAttribute("aria-label", `${series.rows.length} FINRA settlement balances in chronological order. Select a settlement to read its reported shares.`);
    for (const { row: snapshot } of series.rows) {
      const bar = el("span");
      bar.style.blockSize = `${100 * snapshot.shares / peak}%`;
      if (snapshot.date === row.date) bar.dataset.selected = "true";
      graph.append(bar);
    }
    const labels = el("div", null, "ce-glencore-spark-labels");
    labels.append(el("span", formatDay(series.rows[0].row.date)), el("strong", `Selected ${formatDay(row.date)}`), el("span", formatDay(series.rows.at(-1).row.date)));
    const measures = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(measures, "Reported shares short", number.format(row.shares));
    autoMeasure(measures, "Change from previous settlement", `${signed.format(row.change)} shares${point.change_pct == null ? "" : ` · ${precise.format(point.change_pct)}%`}`);
    if (row.published) autoMeasure(measures, "FINRA publication date", filingDate(row.published));
    const compare = point.prior_count
      ? `${point.higher_balances} of ${point.prior_count} earlier balances were higher and ${point.equal_balances} matched. ${point.bigger_changes} earlier changes were larger in signed shares.`
      : "This is the first settlement in the comparison.";
    output.replaceChildren(graph, labels, measures, el("p", compare),
      el("p", `FINRA’s balance is a snapshot at settlement. The reports leave the trade dates, accounts and motive open. FINRA schedules publication of the ${filingDate(data.next_settlement)} snapshot for ${filingDate(data.next_publication)}.`));
    sourceLinks(output, [["FINRA OTC short-interest register", data.source], ["FINRA reporting calendar", data.calendar]]);
  }

  function drawTape() {
    const series = data.tapes.find((row) => row.symbol === symbol.value && row.interval === Number(interval.value));
    const session = series.days.find((row) => row.date === day.value);
    const measures = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(measures, "Volume in available minute bars", `${number.format(session.shares)} shares`);
    autoMeasure(measures, "FINRA session volume", session.finra_shares == null ? "No symbol row" : `${number.format(session.finra_shares)} shares`);
    if (session.volume_ratio_pct != null) autoMeasure(measures, "Minute-bar sum as a share of FINRA volume", `${precise.format(session.volume_ratio_pct)}%`);
    const bins = el("ol", null, "ce-glencore-hours");
    const peak = Math.max(1, ...session.bins.map((bin) => bin.shares));
    for (const bin of session.bins) {
      const item = el("li");
      if (bin.start === data.split && session.date === "2026-12-11") item.dataset.hearing = "true";
      const track = el("span", null, "ce-crystallex-lobby-track");
      track.setAttribute("aria-hidden", "true");
      const bar = el("span");
      bar.style.inlineSize = `${100 * bin.shares / peak}%`;
      track.append(bar);
      item.append(el("span", `${clock(bin.start)}–${clock(bin.end)}`), track,
        el("strong", bin.positive ? number.format(bin.shares) : "No positive bars"));
      bins.append(item);
    }
    const hearing = session.date === "2026-12-11"
      ? `At the scheduled 12:30 p.m. Eastern hearing start, the archived bars split into ${number.format(session.before)} shares before and ${number.format(session.after)} from 12:30 to the close. `
      : "";
    output.replaceChildren(measures, el("p", hearing + "These bars are a partial vendor feed. Changing the interval can change the total. The gaps leave the timing of the rest of the FINRA volume unresolved."),
      el("p", "Hours shown in Eastern time."), bins);
    sourceLinks(output, [["Open the archived-series source endpoint", series.source]]);
  }

  function draw() {
    const showPositions = mode === "positions";
    positionTab.setAttribute("aria-pressed", String(showPositions));
    tapeTab.setAttribute("aria-pressed", String(!showPositions));
    dateField.hidden = !showPositions;
    dayField.hidden = showPositions;
    intervalField.hidden = showPositions;
    if (showPositions) drawPositions();
    else drawTape();
  }
  function listDates() {
    const keep = date.value;
    const series = data.positions.find((row) => row.symbol === symbol.value);
    date.replaceChildren(...series.rows.toReversed().map(({ row }) => new Option(filingDate(row.date), row.date)));
    if (series.rows.some(({ row }) => row.date === keep)) date.value = keep;
    draw();
  }
  positionTab.addEventListener("click", () => { mode = "positions"; draw(); });
  tapeTab.addEventListener("click", () => { mode = "tape"; draw(); });
  symbol.addEventListener("change", listDates);
  for (const control of [date, day, interval]) control.addEventListener("change", draw);
  section.append(heading, choices, controls, output, uk);
  listDates();
  parent.append(section);
}

function renderGlencoreReviewMarket(audit, through, container) {
  if (!audit) return;
  const { context, markets, london_benchmark: benchmark } = audit;
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-glencore-market");
  const heading = el("h3", "Glencore trading around the Congo review");
  heading.id = "ce-glencore-review-market";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading, el("p", "Compare Glencore’s London listing with its U.S. depositary receipts and ordinary-share quotation. Each listing keeps its own trading hours, units and source coverage."));
  const [eventField, event] = autoSelect("Reference event", context.events.map((row) => [row.id, row.title]));
  event.value = context.default_event;
  const [marketField, market] = autoSelect("Glencore listing", markets.map((row) => [row.symbol, `${row.name} · ${row.symbol}`]));
  market.value = "GLNCY";
  const [sampleField, sample] = autoSelect("Volume comparison", [
    ["reference", "Full sessions through December 2"], ["quarter", "All full sessions in October–December"],
  ]);
  const [sessionField, session] = autoSelect("Trading session", []);
  const [fitField, fit] = autoSelect("London return model", benchmark.fits.map((row, index) => [
    String(index), `${row.training_returns} sessions · ${row.factors === 2 ? "Antofagasta and FTSE 100" : "Antofagasta"}`,
  ]));
  const controls = el("div", null, "ce-auto-controls");
  controls.append(eventField, marketField, sampleField, sessionField, fitField);
  const clock = el("p", null, "ce-note");
  const chart = el("div", null, "ce-crystallex-lobby-years ce-gold-session-bars");
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", "Five sessions around the selected reference");
  const measures = el("dl", null, "ce-auto-trade-windows");
  measures.setAttribute("aria-live", "polite");
  const status = el("p", null, "ce-note");
  status.setAttribute("role", "status");
  const sources = el("div");
  const price = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
  const ratio = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const signed = (value) => value == null ? "Unavailable" : `${value > 0 ? "+" : ""}${ratio.format(value)}`;
  const coverage = el("p", null, "ce-note");
  const contextDetails = el("details", null, "ce-chart-table");
  const repurchases = el("ol", null, "ce-venue-windows");
  for (const notice of audit.issuer_notices) {
    const item = el("li");
    item.append(el("strong", `${number.format(notice.shares)} ordinary shares`),
      el("span", `Purchased ${filingDate(notice.trade_date)} · published ${filingDate(notice.posted_date)} at ${notice.posted_time} London time`));
    sourceLinks(item, [["Issuer notice", notice.url]]);
    repurchases.append(item);
  }
  const dealer = el("ol", null, "ce-venue-windows");
  for (const row of audit.ubs_sessions) {
    const item = el("li");
    item.append(el("strong", filingDate(row.date)),
      el("span", `${number.format(row.shares)} London shares across ${number.format(row.n)} trades`),
      el("small", `${row.first} to ${row.last} as printed in the annex`));
    dealer.append(item);
  }
  contextDetails.append(el("summary", "Read the issuer and broker trading disclosures"),
    el("p", context.sec_note), repurchases, el("h4", "UBS purchases reported with the December 14 notice"),
    el("p", `The annex reports ${number.format(context.ubs.trade_count)} London executions totaling ${number.format(context.ubs.shares)} ordinary shares across five sessions. These are purchases by UBS for its own account under the buyback arrangements. The issuer’s transaction and publication dates appear above.`),
    dealer);
  contextDetails.append(el("p", "FINRA’s ShortVolume field already includes exempt short trades. It measures executed trades reported to the facility during the session."));
  sourceLinks(contextDetails, [["UBS execution annex", context.ubs.source], ["Issuer announcements", context.links.issuer_archive],
    ["August buyback announcement", context.links.buyback_program], ["April SEC depositary registration", context.links.sec_registration]]);
  const provenance = el("div");
  sourceLinks(provenance, [["FINRA file definitions", context.links.finra], ["London Exchange trading hours", context.links.london_rules],
    ["U.S. ADR terms", context.links.adr], ["U.S. ordinary-share listing", context.links.ordinary],
    ["Independent London close reference", context.links.london_crosscheck], ["December Federal Reserve decision", context.links.fed],
    ["Download the Blood audit and session rows", resource + "glencore-review-market.json"]]);
  if (audit.short_and_tape) {
    const nearbyContract = el("details", null, "ce-chart-table");
    nearbyContract.append(el("summary", "Check the related Polymarket contract"),
      el("p", "The public taker tape for the Tshisekedi presidency contract reported no fills in the 24 hours on either side of the hearing. Its three December 3–16 UTC fills were December 7 No buys. The contract’s outcome depended on whether the president left office."));
    sourceLinks(nearbyContract, [["Read the Polymarket contract", "https://polymarket.com/event/tshisekedi-out-as-president-of-the-drc-by-end-of-2026"],
      ["Download the tape receipt", resource + "drc-tshisekedi-market-receipt.json"]]);
    provenance.append(nearbyContract);
  }
  auditLink(provenance, "Examine the proposed mine financing", "drc", "ce-dfc-mine-review", through);
  const marketPath = el("a", "Trace the disclosed broker purchases in the network");
  marketPath.href = "?" + new URLSearchParams({ case: "drc", entity: "glencore-plc", item: "drc-ubs-glencore-executions", through });
  provenance.append(marketPath);
  section.append(controls, clock, chart, measures, status, coverage, sources);
  renderGlencoreShortAndTape(audit.short_and_tape, section);
  section.append(contextDetails, provenance);

  function drawSession(listing) {
    const row = listing.rows.find(({ session: observation }) => observation.date === session.value);
    const day = row.session;
    const selected = context.events.find(({ id }) => id === event.value);
    const isLondon = listing.symbol === "GLEN.L";
    measures.replaceChildren();
    autoMeasure(measures, isLondon ? "London vendor volume" : "FINRA ORF volume",
      day.shares == null ? "No symbol row" : `${number.format(day.shares)} shares`);
    autoMeasure(measures, "Vendor closing price", day.close == null ? "No positive-volume quote" :
      isLondon ? `${price.format(day.close / 1e6)}p` : `US$${price.format(day.close / 1e6)}`);
    if (row.return_pct != null) autoMeasure(measures, `Return since ${formatDay(row.prior_close_date)}`, `${signed(row.return_pct)}%`);
    if (!isLondon && day.short != null && day.shares > 0) {
      autoMeasure(measures, "FINRA short-marked shares", `${number.format(day.short)} · ${ratio.format(100 * day.short / day.shares)}%`);
    }
    if (isLondon) {
      const fitted = benchmark.fits[Number(fit.value)].windows.find(({ date }) => date === day.date);
      if (fitted) {
        autoMeasure(measures, "Expected London return", `${signed(fitted.daily_expected_pct)}%`);
        autoMeasure(measures, "Actual less expected", `${signed(fitted.daily_difference_pp)} percentage points`);
      }
      const ubs = audit.ubs_sessions.find(({ date }) => date === day.date);
      if (ubs) autoMeasure(measures, "UBS shares in the December 14 annex", number.format(ubs.shares));
    }
    const rank = row[sample.value];
    status.textContent = rank
      ? `${rank.larger} of ${rank.n} comparison sessions exceeded this volume and ${rank.equal} matched it. This session was ${ratio.format(rank.multiple)}× the comparison median of ${number.format(rank.median)} shares.`
      : "No comparison rank is available for this observation.";
    coverage.textContent = `${listing.full_sessions - listing.missing_full_rows} of ${listing.full_sessions} full sessions in the quarter have a volume row. ${listing.reference_days - listing.reference_missing} of ${listing.reference_days} full sessions through December 2 have a row. Shortened sessions stay visible and are omitted from comparison samples.`;
    for (const point of chart.querySelectorAll("button")) point.setAttribute("aria-pressed", String(point.value === day.date));
    sources.replaceChildren();
    sourceLinks(sources, [[isLondon ? "London quote series" : "Original FINRA file for this day", day.source],
      ...(isLondon ? [] : [["U.S. closing quote series", listing.quote_source]]), ["Reference event record", selected.source]]);
  }

  function drawWindow() {
    const listing = markets.find(({ symbol }) => symbol === market.value);
    const selected = context.events.find(({ id }) => id === event.value);
    const isLondon = listing.symbol === "GLEN.L";
    const anchor = isLondon ? selected.london : selected.us;
    const position = listing.rows.findIndex(({ session: row }) => row.date === anchor);
    const window = listing.rows.slice(Math.max(0, position - 2), position + 3);
    const largest = Math.max(1, ...listing.rows.map(({ session: row }) => row.shares ?? 0));
    fitField.hidden = !isLondon;
    clock.textContent = `${selected.clock} Reference in this listing ${filingDate(anchor)}.`;
    session.replaceChildren(...window.map(({ session: row }) => new Option(filingDate(row.date), row.date)));
    session.value = anchor;
    chart.replaceChildren(...window.map(({ session: row }) => {
      const button = el("button");
      button.type = "button";
      button.value = row.date;
      if (row.date === anchor) button.dataset.event = "true";
      const printed = row.shares == null ? "No row" : number.format(row.shares);
      button.setAttribute("aria-label", `${filingDate(row.date)} · ${printed}${row.shares == null ? "" : " shares"}`);
      const track = el("span", null, "ce-crystallex-lobby-track");
      const bar = el("span");
      bar.style.inlineSize = `${100 * (row.shares ?? 0) / largest}%`;
      track.setAttribute("aria-hidden", "true");
      track.append(bar);
      button.append(el("span", formatDay(row.date)), track, el("strong", printed));
      button.addEventListener("click", () => {
        session.value = row.date;
        drawSession(listing);
      });
      return button;
    }));
    drawSession(listing);
  }
  for (const input of [event, market]) input.addEventListener("change", drawWindow);
  for (const input of [sample, session, fit]) input.addEventListener("change", () => {
    drawSession(markets.find(({ symbol }) => symbol === market.value));
  });
  drawWindow();
  container.append(section);
}

function renderDfcMineReview(payload, through, container) {
  if (!payload) return;
  const { data, summary, scopes } = payload;
  const panel = el("section", null, "ce-market-benchmark ce-field-audit ce-mine-review");
  const heading = el("h3", "Kamoto and Mutanda financing review");
  heading.id = "ce-dfc-mine-review";
  panel.setAttribute("aria-labelledby", heading.id);
  panel.append(heading, el("p", `DFC lists ${filingDate(data.comment_open)} through ${filingDate(data.comment_close)} for public comment on the two mines. The published draft identifies Orion and DFC as potential financing sources and sets out proposed conditions for Glencore.`));
  const topLinks = el("div");
  sourceLinks(topLinks, [["Review DFC’s public comment instructions", data.links.disclosure], ["Verify the dates in DFC’s register", data.links.registry],
    ["Read DFC’s statement on approval status", resource + "dfc-congo-mine-review-disclaimer.pdf"]]);
  auditLink(topLinks, "Trace Orion’s federal awards and outlays", "venezuela", "ce-dfc-pipeline", through);
  auditLink(topLinks, "Check Glencore trading around the public review", "drc", "ce-glencore-review-market", through);
  panel.append(topLinks);

  const [mineField, mine] = autoSelect("Mine coverage", [
    ["all", "Both mines"], ["KCC", "Kamoto and shared actions"], ["MUMI", "Mutanda and shared actions"], ["Both", "Shared actions only"],
  ]);
  const [yearField, year] = autoSelect("Proposed year", [
    ["0", "All years"], ["1", "Year 1"], ["2", "Year 2"], ["3", "Year 3"],
  ]);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(mineField, yearField);
  const headingActions = el("h4", "Proposed corrective actions");
  const groupChart = el("div", null, "ce-mine-topics");
  groupChart.setAttribute("role", "group");
  groupChart.setAttribute("aria-label", "Filter actions by topic");
  const actions = new Map(data.actions.map((action) => [action.id, action]));
  const assetNames = { Both: "Both mines", KCC: "Kamoto", MUMI: "Mutanda" };
  const status = el("p", null, "ce-note");
  status.setAttribute("role", "status");
  const full = el("details", null, "ce-chart-table");
  const fullSummary = el("summary");
  const records = el("ol", null, "ce-venue-windows");
  full.append(fullSummary, records);
  const overview = el("dl", null, "ce-auto-trade-windows");
  for (const [label, value] of [["Apply to both mines", summary.both], ["Kamoto only", summary.kcc], ["Mutanda only", summary.mumi]]) {
    autoMeasure(overview, label, String(value));
  }
  let topic = 0;
  const topicButtons = data.groups.map((name, index) => {
    const button = el("button");
    button.type = "button";
    const label = el("span", name);
    const tally = el("span", null, "ce-mine-topic-count");
    const track = el("span", null, "ce-mine-topic-track");
    track.setAttribute("aria-hidden", "true");
    button.append(label, tally, track);
    button.addEventListener("click", () => {
      topic = topic === index + 1 ? 0 : index + 1;
      full.open = true;
      draw();
    });
    groupChart.append(button);
    return { button, tally, track };
  });
  function draw() {
    const scope = scopes.find((entry) => entry.asset === mine.value && entry.year === Number(year.value));
    const largest = Math.max(1, ...summary.topics);
    for (const [index, { button, tally, track }] of topicButtons.entries()) {
      const count = scope.count.topics[index];
      tally.textContent = String(count);
      track.style.setProperty("--ce-mine-share", `${count / largest * 100}%`);
      button.setAttribute("aria-pressed", String(index + 1 === topic));
    }
    const rows = scope.actions.map((id) => actions.get(id)).filter((action) => topic === 0 || action.group === topic);
    status.textContent = `${rows.length} of ${summary.total} proposed actions match${topic ? ` · ${data.groups[topic - 1]}` : ""}.`;
    fullSummary.textContent = `Read ${rows.length} ${rows.length === 1 ? "matching action" : "matching actions"}`;
    records.replaceChildren(...rows.map((action) => {
      const row = el("li");
      const when = action.first_year === action.last_year ? `Year ${action.first_year}` : `Years ${action.first_year}–${action.last_year}`;
      row.append(el("strong", `${action.id} ${action.title}`), el("span", `${assetNames[action.asset]} · ${when}`));
      sourceLinks(row, [[`Corrective plan, p. ${action.page}`, action.url]]);
      return row;
    }));
  }
  for (const input of [mine, year]) input.addEventListener("change", draw);
  draw();
  panel.append(headingActions, el("p", "Years are relative to the draft plan. An action that spans two years appears under either year."),
    overview, controls, groupChart, status, full);

  const comment = data.receipts.find(({ file }) => file === "cajj-submission.pdf");
  const agenda = data.receipts.find(({ file }) => file === "december-hearing-agenda.pdf");
  const comments = el("details", null, "ce-chart-table");
  const requests = el("ol", null, "ce-venue-windows");
  for (const request of data.requests) {
    const row = el("li");
    row.append(el("strong", request.title), el("p", request.request), el("p", request.evidence_needed));
    sourceLinks(row, [[`Submission, p. ${request.page}`, `${comment.url}#page=${request.page}`],
      ...request.related_actions.map((id) => [`Related draft action ${id}`, actions.get(id).url])]);
    requests.append(row);
  }
  comments.append(el("summary", "Read five requests from the Congolese legal-aid group"),
    el("p", "The December 11 hearing agenda lists a written submission from the Centre d’Aide Juridico-Judiciaire. The links below pair its requests with related draft provisions and identify records that could show how DFC responds."),
    requests);
  const royalties = el("section");
  const royaltyTotal = data.term_scans.flatMap((scan) => scan.hits).reduce((sum, value) => sum + value, 0);
  royalties.append(el("h4", "Royalties and approval"),
    el("p", "Human Rights Watch reports that groups at the December 11 hearing asked DFC to address Gertler-linked royalties before the transaction proceeds."),
    el("p", `A text search for Gertler, Ventora and royalty variants returned ${royaltyTotal} matches in the public corrective plan and redacted baseline audit. The operative royalty agreements, licensing decisions and actual payments require their own records.`),
    el("p", "The agency’s project decision, its responses to the comments, and the executed financing terms remain unresolved in the records reviewed."));
  sourceLinks(royalties, [["December 11 hearing agenda", resource + "dfc-december-public-hearing-agenda.pdf"], ["Original agency agenda", agenda.url],
    ["Human Rights Watch on the hearing", data.links.rights_watch],
    ...data.term_scans.map((scan) => [scan.file === "corrective-action-plan.pdf" ? "Draft corrective plan" : "Redacted baseline audit", scan.url])]);
  const graphLinks = el("p", null, "ce-document-actions");
  for (const [label, entity, item] of [
    ["Trace Kamoto in the network", "kamoto-copper-company", "drc-orion-kcc"],
    ["Trace Mutanda in the network", "mutanda-mining", "drc-orion-mutanda"],
  ]) {
    const link = el("a", label);
    link.href = "?" + new URLSearchParams({ case: "drc", entity, item, through });
    graphLinks.append(link);
  }
  panel.append(comments, royalties, graphLinks);
  sourceLinks(panel, [["Download the Blood audit and action index", resource + "dfc-mine-review.json"]]);
  container.append(panel);
}

function dfcPipelineAnalysis(through, group = "") {
  const files = through >= "2027-01-01" ? ["dfc-pipeline.json"] : [];
  return ["ce-dfc-pipeline", "DFC financing and country limits", group, files,
    ([data], container) => renderDfcPipeline(data, through, container)];
}

function renderDfcEquityOutlays(parent, records) {
  const months = records.equity_outlay_months;
  const [field, month] = autoSelect("Reporting month", months.map((point) => [point.period, vcaPeriod(point.period)]));
  month.value = months.at(-1).period;
  const controls = el("div", null, "ce-auto-controls");
  controls.append(field);
  const plot = el("div", null, "ce-vca-month-bars");
  plot.setAttribute("role", "group");
  plot.setAttribute("aria-label", "Cumulative equity outlays by reporting month");
  plot.style.setProperty("--months", months.length);
  const maximum = Math.max(1, ...months.map((point) => point.cents));
  const details = el("dl", null, "ce-audit-figures");
  details.setAttribute("aria-live", "polite");
  const buttons = months.map((point) => {
    const button = el("button");
    button.type = "button";
    button.value = point.period;
    button.setAttribute("aria-label", `${vcaPeriod(point.period)} outlay snapshot`);
    button.title = vcaMoney(point.cents);
    const bar = el("span", null, "ce-vca-month-bar");
    bar.style.height = `${Math.max(0, point.cents) / maximum * 100}%`;
    const tick = el("span", vcaShortMonth.format(new Date(point.period + "-01T00:00:00Z")), "ce-vca-month-tick");
    bar.setAttribute("aria-hidden", "true");
    tick.setAttribute("aria-hidden", "true");
    button.append(bar, tick);
    button.addEventListener("click", () => {
      month.value = point.period;
      draw();
    });
    plot.append(button);
    return button;
  });
  function draw() {
    const amount = months.find((point) => point.period === month.value).cents;
    for (const button of buttons) button.setAttribute("aria-pressed", String(button.value === month.value));
    details.replaceChildren();
    autoMeasure(details, "Cumulative reported outlay", vcaMoney(amount));
  }
  month.addEventListener("change", draw);
  draw();
  parent.append(el("h4", "Outlays on the original equity award"),
    el("p", `The ${records.equity_account_title} (${records.equity_account}) reports a running total for this award. Each bar shows that month’s submission.`),
    controls, plot, details);
}

function renderDfcAwards(output, measures, audit, activeAward, through) {
  const records = audit.source_records;
  const award = records.records.find(({ id }) => id === activeAward);
  autoMeasure(measures, "Loan principal plus equity obligations", vcaMoney(audit.current_declared_capital_cents));
  autoMeasure(measures, "Matched to September register", vcaMoney(audit.matched_register_cents));
  autoMeasure(measures, "Older equity outside that register", vcaMoney(audit.beyond_register_cents));
  autoMeasure(measures, "Award total less approved capacity", vcaMoney(audit.difference_from_approval_cents));
  output.append(el("p", `Award actions reduced the original loan’s face value by ${vcaMoney(-audit.reversal_cents)}. USAspending still includes the original equity, which accounts for the numerical difference between the two September register entries and the board ceiling.`));
  const facts = el("dl", null, "ce-auto-trade-windows");
  autoMeasure(facts, "Award ID", award.id);
  autoMeasure(facts, "Assistance program", award.assistance_program);
  if (award.instrument === "loan") {
    autoMeasure(facts, "Net face value", vcaMoney(award.face_cents));
    autoMeasure(facts, "Net credit subsidy estimate", vcaMoney(award.subsidy_cents));
    if (award.face_cents && award.phase === "expansion") {
      autoMeasure(facts, "Subsidy as a share of net loan principal", `${(audit.current_subsidy_bps / 100).toFixed(1)}%`);
    }
  } else {
    autoMeasure(facts, "Equity obligation", vcaMoney(award.obligation_cents));
  }
  autoMeasure(facts, "Reported outlays", award.outlay_cents === null ? "No linked outlay entries" : vcaMoney(award.outlay_cents));
  const transactions = el("ol", null, "ce-venue-windows");
  for (const action of award.actions) {
    const item = el("li");
    item.append(el("strong", filingDate(action.date)), el("span", action.action));
    if (award.instrument === "loan") {
      item.append(el("span", `Face value change ${vcaMoney(action.face_change_cents)}`),
        el("span", `Subsidy change ${vcaMoney(action.subsidy_change_cents)}`));
    } else {
      item.append(el("span", `Equity obligation ${vcaMoney(action.obligation_change_cents)}`));
    }
    transactions.append(item);
  }
  output.append(el("h4", "Selected award"), facts, el("h4", "Reported award actions"), transactions);
  if (award.instrument === "loan") {
    output.append(el("p", "The credit subsidy estimates the government’s long-term cost in present value. It has its own budget measure and adds nothing to the loan’s face value."));
  }
  if (award.instrument === "equity" && award.phase === "initial") {
    renderDfcEquityOutlays(output, records);
    const graph = el("a", "Trace the original equity outlay in the network");
    graph.href = "?" + new URLSearchParams({ case: "drc", entity: "orion-cmc", item: "dfc-orion-original-equity-account", through });
    output.append(graph);
  }
  output.append(el("p", `USAspending lists ${award.place} as the place of performance. DFC describes the vehicle as worldwide. The award records identify the vehicle and leave any allocation to particular mines unresolved.`));
  sourceLinks(output, [["Selected USAspending award", award.source], ["DFC announcement of the original close", records.initial_close],
    ["Federal credit cost definition", records.credit_definition], ["USAspending account data guide", records.funding_definition]]);
}

function renderDfcPipeline(data, through, container) {
  if (!data) return;
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vca ce-dfc");
  const heading = el("h3", "DFC financing and country limits");
  heading.id = "ce-dfc-pipeline";
  section.setAttribute("aria-labelledby", heading.id);
  const [viewField, view] = autoSelect("Compare", [
    ["vehicles", "Funding vehicles"], ...(data.award_audit ? [["awards", "Orion award records"]] : []),
    ["register", "FY2026 register"], ["countries", "Eligibility and contacts"],
  ]);
  const [vehicleField, vehicle] = autoSelect("Funding vehicle", data.stages.map(({ program }) => [program.id, program.title]));
  const [regionField, region] = autoSelect("Register region", data.regions.map((name) => [
    name, { All: "All regions", "Western Hem": "Western Hemisphere", MENA: "Middle East and North Africa" }[name] ?? name,
  ]));
  region.value = "All";
  const [scopeField, scope] = autoSelect("Project types", [["finance", "Financial commitments"], ["all", "Include project development"]]);
  const coverage = data.coverage;
  const countries = [...new Set([...coverage.law_countries, ...coverage.valor_exclusions])].sort();
  const [countryField, country] = autoSelect("Country", countries.map((name) => [name, name]));
  country.value = "Cuba";
  const [awardField, award] = autoSelect("Orion award", (data.award_audit?.source_records.records ?? []).map((row) => [
    row.id, `${row.phase === "initial" ? "Original" : "September"} ${row.instrument}`,
  ]));
  award.value = data.award_audit?.source_records.records.find((row) => row.phase === "expansion" && row.instrument === "loan").id ?? "";
  const controls = el("div", null, "ce-auto-controls");
  controls.append(viewField, vehicleField, awardField, regionField, scopeField, countryField);
  const output = el("div");
  const measures = el("dl", null, "ce-auto-trade-windows");
  measures.setAttribute("aria-live", "polite");
  const recordList = (entries) => {
    const list = el("ol", null, "ce-venue-windows");
    for (const { label, description, cents, source } of entries) {
      const item = el("li");
      item.append(el("strong", label), el("span", description), el("span", vcaMoney(cents)));
      if (source) sourceLinks(item, [["Project record", source]]);
      list.append(item);
    }
    return list;
  };
  const commitmentRows = (rows) => rows.map((row) => ({
    label: row.name, description: `${row.country} · ${row.kind}`, cents: row.gross_cents,
    source: row.source === data.source ? null : row.source,
  }));
  function drawVehicles() {
    const row = data.stages.find(({ program }) => program.id === vehicle.value);
    const program = row.program;
    autoMeasure(measures, program.stage === "proposal" ? "Proposed DFC amount" : "Approved DFC capacity", vcaMoney(row.dfc_ceiling_cents));
    if (row.other_cents) autoMeasure(measures, "Proposed partner contribution", vcaMoney(row.other_cents));
    if (row.recorded_cents !== null) {
      autoMeasure(measures, "Binding commitments in register", vcaMoney(row.recorded_cents));
      autoMeasure(measures, "Difference from approved capacity", vcaMoney(row.gap_cents));
      output.append(shareBar(row.recorded_cents, row.dfc_ceiling_cents),
        el("p", "The register reports gross amounts under binding terms."));
      if (program.id === "orion" && data.award_audit) {
        output.append(el("p", `USAspending records ${vcaMoney(data.award_audit.beyond_register_cents)} in original equity outside these two register entries.`));
        const button = el("button", "Compare Orion’s award records");
        button.type = "button";
        button.addEventListener("click", () => {
          view.value = "awards";
          draw();
          view.focus();
        });
        output.append(button);
      }
    }
    output.append(el("p", program.context), el("h4", "Board materials"), recordList(program.components.map((leg) => ({
      label: leg.label, description: leg.payer, cents: leg.cents,
    }))));
    if (row.recorded_commitments.length) {
      output.append(el("h4", "Separate register entries"), recordList(commitmentRows(row.recorded_commitments)));
    }
    sourceLinks(output, [["Board materials", program.source], ["DFC announcement", program.confirm]]);
    if (program.id === "orion") {
      if (data.award_audit) sourceLinks(output, [["Download the Orion project summary", resource + "dfc-orion-project-summary.pdf"]]);
      const graph = el("a", "Trace Orion’s consortium in the network");
      graph.href = "?" + new URLSearchParams({ case: "drc", entity: "orion-cmc", item: "dfc-orion-binding-2026", through });
      output.append(graph);
    }
  }
  function drawRegister() {
    const includeDevelopment = scope.value === "all";
    const summary = data.scopes.find((item) => item.region === region.value && item.include_development === includeDevelopment);
    autoMeasure(measures, "Register rows", String(summary.count));
    autoMeasure(measures, "Initial gross commitments", vcaMoney(summary.gross_cents));
    autoMeasure(measures, "Rows with redacted project names", String(summary.redacted_count));
    autoMeasure(measures, "Commitments on those rows", vcaMoney(summary.redacted_cents));
    const rows = data.commitments.filter((row) => (region.value === "All" || row.region === region.value)
      && (includeDevelopment || row.kind !== "Project Development"));
    const full = el("details", null, "ce-chart-table");
    full.append(el("summary", "Inspect each register row"), recordList(commitmentRows(rows)));
    if (summary.gross_cents) output.append(shareBar(summary.redacted_cents, summary.gross_cents));
    output.append(el("p", `The agency’s ${filingDate(data.snapshot)} register had ${data.source_rows.toLocaleString("en-US")} active rows across fiscal years. This view shows the selected FY${data.fiscal_year} entries. Shown amounts are initial gross commitments.`), full);
    sourceLinks(output, [["DFC active-project register", data.source]]);
  }
  function drawCountries() {
    const name = country.value;
    const listed = coverage.law_countries.includes(name);
    const excluded = coverage.valor_exclusions.includes(name);
    autoMeasure(measures, "Statutory country-of-concern list", listed ? "Listed" : "Outside this list");
    autoMeasure(measures, "Valor fund’s country exclusions", excluded ? "Expressly excluded" : "Outside these exclusions");
    output.append(el("p", listed ? `Federal law bars DFC project support in ${name}. The published sector exceptions apply to a separate restriction on wealthy countries.`
      : `The cited country-of-concern provision omits ${name}. Other statutory restrictions and DFC’s country agreements still govern project eligibility.`));
    output.append(el("p", `A review of ${coverage.notice_count} public materials for ${coverage.board_dates.length} board dates found Cuba and Venezuela together in Valor’s exclusions. Reuters reported that DFC chief of staff Conor Coleman joined interagency discussions on Venezuelan mining. The public notices leave participants, recusals and any private payment unresolved.`));
    sourceLinks(output, [["Country list", coverage.authority_source], ["Project limitations", coverage.eligibility_source],
      ["DFC country requirements", coverage.bilateral_source], ["Public board notices", coverage.notice_source],
      ["Reuters on the mining discussions", coverage.contacts_source]]);
  }
  function draw() {
    vehicleField.hidden = view.value !== "vehicles";
    awardField.hidden = view.value !== "awards";
    regionField.hidden = view.value !== "register";
    scopeField.hidden = view.value !== "register";
    countryField.hidden = view.value !== "countries";
    measures.replaceChildren();
    output.replaceChildren();
    if (view.value === "register") drawRegister();
    else if (view.value === "countries") drawCountries();
    else if (view.value === "awards") renderDfcAwards(output, measures, data.award_audit, award.value, through);
    else drawVehicles();
  }
  for (const input of [view, vehicle, award, region, scope, country]) input.addEventListener("change", draw);
  draw();
  section.append(heading, controls, measures, output);
  sourceLinks(section, [["Download the Blood audit and row-level data", resource + "dfc-pipeline.json"],
    ["Download June board materials", resource + "dfc-board-june-2026.pdf"],
    ["Download December board materials", resource + "dfc-board-december-2026.pdf"]]);
  container.append(section);
}

function renderCubaFollowup(data, ledger, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-cuba-followup");
  const heading = el("h3", "What did traders price after the strike?");
  heading.id = "ce-cuba-followup-strikes";
  section.setAttribute("aria-labelledby", heading.id);
  container.append(section);
  section.append(heading);
  if (!data) {
    section.append(el("p", "This comparison uses tapes captured on January 1, 2027."));
    return;
  }
  const clock = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "America/New_York" });
  const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
  const stamp = (seconds) => clock.format(seconds * 1000) + " ET";
  const strike = (row) => row.group === "further-strike";
  const probabilityPrice = (row, yes) => yes === null ? "No executions" : `${(100 * (strike(row) ? 1 - yes : yes)).toFixed(1)}¢`;
  const share = (value) => number.format(Math.round(value * 100) / 100);
  const title = (row) => strike(row) ? `Further strike · through ${shortDate.format(row.deadline * 1000)}`
    : row.group === "pemex-oil" ? `Pemex shipment · before ${shortDate.format((row.deadline + 60) * 1000)}`
      : row.group === "moa-license" ? "Moa restart authorization · through Mar 31" : "U.S.–Cuba trade agreement · by year end";
  const source = (id) => ledger.sources.find((entry) => entry.id === id)?.url;
  const [dateField, date] = autoSelect("Contract", data.markets.map((row) => [row.id, title(row)]));
  const [eventField, event] = autoSelect("Public release", data.anchors.map((row) => [row.id, row.label]));
  const [widthField, width] = autoSelect("Minutes before and after", [[10, "10 minutes"], [30, "30 minutes"], [60, "60 minutes"]]);
  date.value = "8123291";
  const selectors = el("div", null, "ce-auto-controls");
  selectors.append(dateField, eventField, widthField);
  const marketText = el("div");
  const readout = el("div");
  readout.setAttribute("aria-live", "polite");
  const chart = el("div");
  section.append(el("p", `The exchange tapes run through ${stamp(data.cutoff)}. The further-strike contracts opened after the December 28 attack.`),
    selectors, chart, readout, marketText);

  function drawChart(market, anchor) {
    const low = Math.floor(market.observed_from / 3600) * 3600;
    const high = data.cutoff;
    const x = (at) => 38 + 374 * (at - low) / (high - low);
    const y = (price) => 156 - 135 * (strike(market) ? 1 - price : price);
    const description = strike(market) ? "Hourly share-weighted price of a further strike"
      : "Hourly share-weighted Yes price";
    const plot = svg("svg", { viewBox: "0 0 430 180", role: "img", "aria-label": description, class: "ce-followup-price-chart" });
    for (const price of [0, 0.5, 1]) {
      const height = 156 - 135 * price;
      plot.append(svg("path", { d: `M38 ${height}H412`, class: "ce-followup-guide" }),
        svg("text", { x: 3, y: height + 4 }, `${price * 100}¢`));
    }
    if (anchor.at >= low) {
      const left = x(anchor.at - Number(width.value) * 60);
      const right = x(anchor.at + Number(width.value) * 60);
      plot.append(svg("rect", { x: left, width: right - left, y: 21, height: 135, class: "ce-followup-window" }),
        svg("path", { d: `M${x(anchor.at)} 21V156`, class: "ce-followup-release" }));
    }
    for (const hour of market.hours) {
      const point = svg("circle", { cx: x(hour.start), cy: y(hour.weighted_yes), r: 2.5,
        class: hour.start < market.deadline ? "ce-followup-hour" : "ce-followup-after" });
      point.append(svg("title", {}, `${stamp(hour.start)} · ${probabilityPrice(market, hour.weighted_yes)} · ${share(hour.shares)} shares`));
      plot.append(point);
    }
    const list = el("details", null, "ce-chart-table");
    const values = el("ul");
    for (const hour of market.hours) {
      values.append(el("li", `${stamp(hour.start)} · ${probabilityPrice(market, hour.weighted_yes)} · ${share(hour.shares)} shares`));
    }
    list.append(el("summary", "Read the hourly prices and volumes"), values);
    chart.replaceChildren(el("h4", description), plot,
      el("p", `${shortDate.format(low * 1000)} to ${shortDate.format(high * 1000)} · The vertical line marks the selected release. Each dot is an hour with fills.`), list);
  }

  function draw() {
    const market = data.markets.find((row) => row.id === date.value);
    const anchor = data.anchors.find((row) => row.id === event.value);
    const latest = market.entire_tape;
    const timing = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(timing, "Contract deadline", stamp(market.deadline));
    autoMeasure(timing, `Last matched ${strike(market) ? "No" : "Yes"} price`, `${probabilityPrice(market, latest.last_yes)} · ${stamp(latest.last_at)}`);
    autoMeasure(timing, "Taker fills after the event deadline", share(market.after_deadline.fills));
    autoMeasure(timing, "Total shares and gross fill notional", `${share(latest.shares)} shares · ${share(latest.cash_notional)} ${market.venue === "Kalshi" ? "USD" : "USDC"}`);
    if (market.catalog_volume !== null) autoMeasure(timing, "Venue catalog volume field", share(market.catalog_volume));
    if (market.outcome) autoMeasure(timing, "Exchange settlement", `${market.outcome === "no" ? "No" : "Yes"} · ${stamp(market.settled_at)}`);
    marketText.replaceChildren(timing);
    if (strike(market)) {
      marketText.append(el("p", "A further qualifying strike pays No on this contract. The chart displays that side. Earlier December contracts could still trade after the deadline while the exchange gathered evidence for resolution."));
    } else if (market.group === "pemex-oil") {
      marketText.append(el("p", "The Kalshi contract requires a qualifying Pemex cargo to depart Mexico within its date range and confirmation by a named source. Announcing a plan to ship fuel does not qualify."));
    } else if (market.group === "moa-license") {
      marketText.append(el("p", "The contract requires OFAC authorization for both mining and processing at Moa. An authorization for fuel alone does not qualify."));
    } else {
      marketText.append(el("p", "The agreement had to be announced by the United States and acknowledged by Cuba. The contract settled No."));
    }
    sourceLinks(marketText, [["Market and settlement rules", market.url], ["Public execution tape", market.tape]]);
    drawChart(market, anchor);
    const comparison = market.comparisons.find((row) => row.event === anchor.id && row.minutes === Number(width.value));
    const selection = el("h4", anchor.label);
    readout.replaceChildren(selection, el("p", stamp(anchor.at)));
    if (!comparison) {
      readout.append(el("p", "This contract does not cover the full event window before its deadline."));
    } else {
      const measures = el("dl", null, "ce-auto-trade-windows");
      for (const [name, row] of [["Before", comparison.before], ["After", comparison.after]]) {
        autoMeasure(measures, `${name} publication`, `${share(row.shares)} shares · ${number.format(row.fills)} fills · ${probabilityPrice(market, row.weighted_yes)}`);
        const paid = strike(market) ? row.no_paid : row.yes_paid;
        const ccy = market.venue === "Kalshi" ? "USD" : "USDC";
        autoMeasure(measures, `Direct ${strike(market) ? "No" : "Yes"} purchases ${name.toLowerCase()}`, `${paid.toFixed(2)} ${ccy}`);
      }
      autoMeasure(measures, "Volume rank for the combined window", `Rank ${comparison.higher_volume + 1} of ${comparison.prior_windows + 1}${comparison.tied_volume ? ` · ${comparison.tied_volume} earlier ties` : ""}`);
      readout.append(measures, el("p", "The comparison uses nonoverlapping windows of the same length in the previous 48 hours, starting no earlier than the contract opened."));
      const half = Number(width.value) * 60;
      const overlaps = data.anchors.filter((item) => item.id !== anchor.id && item.at >= anchor.at - half && item.at < anchor.at + half);
      if (overlaps.length) {
        const releases = el("ul");
        for (const item of overlaps) releases.append(el("li", `${stamp(item.at)} · ${item.label}`));
        readout.append(el("p", "Other public releases inside this window"), releases);
      }
    }
    sourceLinks(readout, [["Read the selected release", source(anchor.source)]]);
  }

  for (const picker of [date, event, width]) picker.addEventListener("change", draw);
  draw();
  const detail = el("details", null, "ce-chart-table");
  const ladder = el("dl", null, "ce-auto-trade-windows");
  for (const row of data.markets.filter(strike)) {
    const quote = `${probabilityPrice(row, row.yes_ask)}–${probabilityPrice(row, row.yes_bid)}`;
    const deadline = row.deadline <= data.cutoff ? " · event deadline passed" : "";
    autoMeasure(ladder, shortDate.format(row.deadline * 1000),
      `${quote} displayed No price range · opened ${stamp(row.listed)}${deadline}`);
  }
  detail.append(el("summary", "Compare the nine strike deadlines"), ladder,
    el("p", "The displayed ranges use the exchange’s Yes bid and ask for the complementary outcome. The contracts start at their own creation times, with a second set of deadlines added on December 29."));
  const cohort = el("details", null, "ce-chart-table");
  cohort.append(el("summary", "Follow the earlier strike-buying addresses"),
    el("p", `${data.cohort_followup_addresses} of the ${data.cohort_size} addresses that bought the original strike contract before impact appeared in this follow-up tape. ${data.cohort_followup_no_buyers} bought No on at least one contract and ${data.cohort_followup_yes_buyers} bought Yes on at least one. Addresses can appear on both sides. The comparison gives no net positions or identities.`));
  const oil = el("details", null, "ce-chart-table");
  const oilReadout = el("dl", null, "ce-auto-trade-windows");
  const pemex = data.pemex;
  autoMeasure(oilReadout, "January–September 2025", `${number.format(pemex.crude_2025_bpd)} b/d crude · ${number.format(pemex.refined_2025_bpd)} b/d products`);
  autoMeasure(oilReadout, "January–September 2026", `${number.format(pemex.refined_2026_bpd)} b/d products reported`);
  autoMeasure(oilReadout, "Change in reported product volume", `${data.refined_change_pct.toFixed(0)}%`);
  autoMeasure(oilReadout, "Change in all reported oil volumes", `${data.all_disclosed_oil_change_pct.toFixed(1)}%`);
  autoMeasure(oilReadout, "Cumulative 2026 sales at March, June and September", `MXN ${pemex.sales_2026_q1}m · ${pemex.sales_2026_h1}m · ${pemex.sales_2026_million_mxn}m`);
  oil.append(el("summary", "Compare Pemex’s actual reported exports"), oilReadout,
    el("p", "The 2026 filing reports refined products without a separate crude volume. The reported peso total was flat across the three filings. Their repeated rounded daily rates do not establish cargo dates or a later restart."));
  sourceLinks(oil, [["Pemex 2025 6-K", source("cuba-pemex-nine-month-2025")], ["March 2026", source("cuba-pemex-q1-2026")], ["June 2026", source("cuba-pemex-q2-2026")], ["September 2026", source("cuba-pemex-nine-month-2026")]]);
  const graph = el("a", "Trace the Pemex fuel relationship");
  graph.href = "?" + new URLSearchParams({ case: "cuba", entity: "pemex", to: "cuba", through: data.as_of });
  const graphLinks = el("div", null, "ce-audit-sources");
  graphLinks.append(graph);
  oil.append(graphLinks);
  section.append(detail, cohort, oil);
  sourceLinks(section, [["Download the Blood results", resource + "cuba-followup-strikes.json"]]);
}

const moaCitationStatuses = {
  "same-locator": "Same citation",
  "same-file": "Different locator in the same document",
  "identical-copy": "Identical copy",
  "alternate-edition": "Alternate edition",
  "added-source": "Added source",
  "related": "Related record only",
  "unresolved": "Unresolved",
};

function renderMoaCrosswalk(data, through, ledger, container) {
  const section = el("section", null, "ce-quantitative ce-citation-audit");
  section.id = "ce-moa-source-crosswalk";
  section.setAttribute("aria-labelledby", "ce-moa-source-crosswalk-title");
  const heading = el("h3", "Audit of the original Moa bibliography");
  heading.id = "ce-moa-source-crosswalk-title";
  section.append(heading);
  container.append(section);
  if (!data || data.reviewed > through) {
    section.append(el("p", "This analysis was unavailable by the selected date."));
    return;
  }

  section.append(el("p", "Find any of the 60 citations from the original Moa paper. Alternate editions are versions of the same reporting or document. The notes show where a later record covers only part of the earlier citation."));
  const query = el("input");
  query.type = "search";
  query.autocomplete = "off";
  query.placeholder = "Person, source, or citation number";
  const queryLabel = el("label", "Search the original bibliography");
  queryLabel.append(query);
  const filter = el("select");
  filter.add(new Option("All results", "all"));
  for (const { status, count } of data.counts) {
    filter.add(new Option(`${moaCitationStatuses[status]} (${count})`, status));
  }
  const filterLabel = el("label", "Citation status");
  filterLabel.append(filter);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(queryLabel, filterLabel);
  const total = el("p");
  total.setAttribute("role", "status");
  const rows = el("ul", null, "ce-citation-rows");
  section.append(controls, total, rows);
  const download = el("a", "Download the complete citation audit as JSON");
  download.href = resource + "moa-source-crosswalk.json";
  download.download = "";
  section.append(download);

  function render() {
    const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const visible = data.rows.filter((row) => {
      if (filter.value !== "all" && row.status !== filter.value) return false;
      const searchable = [row.original_number, row.original_label, row.note, row.original_url,
        ...row.catalog_ids.map((id) => ledger.sourceById.get(id)?.title)].join(" ").toLowerCase();
      return terms.every((term) => searchable.includes(term));
    });
    total.textContent = `${visible.length} of ${data.rows.length} citations`;
    rows.replaceChildren(...visible.map((row) => {
      const item = el("li");
      item.append(el("h4", `${row.original_number}. ${row.original_label}`),
        el("p", moaCitationStatuses[row.status], "ce-note"), el("p", row.note));
      const links = el("div", null, "ce-audit-sources");
      appendLink(links, "Original citation", row.original_url);
      for (const id of row.catalog_ids) {
        const source = ledger.sourceById.get(id);
        if (!source) continue;
        const catalog = el("a", source.title);
        catalog.href = "?" + new URLSearchParams({ case: "all", view: "documents", document: id, through });
        links.append(catalog);
      }
      item.append(links);
      return item;
    }));
  }
  query.addEventListener("input", render);
  filter.addEventListener("change", render);
  render();
}

function renderMoaRestartFunding(data, through, container) {
  const panel = el("section", null, "ce-quantitative ce-moa-capital");
  panel.id = "ce-moa-restart-funding";
  panel.setAttribute("aria-labelledby", "ce-moa-restart-funding-title");
  const heading = el("h3", "How much of the Moa restart could warrant proceeds cover?");
  heading.id = "ce-moa-restart-funding-title";
  panel.append(heading);
  container.append(panel);
  if (!data || through < data.known_by) {
    panel.append(el("p", "This comparison was unavailable by the selected date."));
    return;
  }

  const money = (mills) => `C$${(mills / 1e9).toFixed(2)} million`;
  const priceText = (mills) => `C$${(mills / 1000).toFixed(3)}`;
  const sourceFloor = data.restart_floor_mills;
  const shareNames = {
    basic: "Existing common shares only",
    concurrent: "December creditor top-up and options",
  };
  panel.append(el("p", "Sherritt estimated that Moa would require more than C$500 million to restart. Its May term sheet contemplated a 55% Gillon stake at an exercise price expected below the C$0.11 May 15 close. The final price and amount raised remain open."));
  const selects = el("div", null, "ce-auto-controls");
  const fields = [
    ["Share base", data.scenarios.map(({ id }) => [id, shareNames[id]])],
    ["Buyer exercise price per share", data.scenarios[0].prices.map(({ exercise_price_mills: strike }) =>
      [String(strike), strike === data.price_reference_mills ? `${priceText(strike)} · May 15 reference` : priceText(strike)])],
    ["Count gross bridge proceeds", [["full", "Count the full C$50 million"], ["exclude", "Exclude the bridge"]]],
  ];
  const [share, price, bridge] = fields.map(([text, options]) => {
    const label = el("label", text);
    const select = el("select");
    for (const [value, name] of options) select.add(new Option(name, value));
    label.append(select);
    selects.append(label);
    return select;
  });
  share.value = "concurrent";
  price.value = String(data.price_reference_mills);
  const headline = el("p", null, "ce-restart-funding-headline");
  headline.setAttribute("role", "status");
  const chart = el("div", null, "ce-moa-slices");
  chart.setAttribute("aria-hidden", "true");
  const rows = el("dl", null, "ce-moa-allocation");
  const sensitivity = el("p");
  panel.append(selects, headline, chart, rows, sensitivity,
    el("p", "The second share base assumes both warrants are exercised, including the modeled creditor top-up, and includes existing options in the share count. Proceeds exclude any cash from option exercises, a warrant purchase payment or other financing. The bridge toggle counts gross proceeds as an optimistic comparison. Cash already spent, restrictions on its use, and any later financing affect the actual funding gap.", "ce-note"));
  function update() {
    const scenario = data.scenarios.find(({ id }) => id === share.value);
    const quote = scenario.prices.find(({ exercise_price_mills: strike }) => strike === Number(price.value));
    const countBridge = bridge.value === "full";
    const remainder = countBridge ? quote.remainder_with_full_bridge_mills : quote.remainder_exercise_only_mills;
    const total = countBridge ? quote.total_with_full_bridge_mills : quote.exercise_gross_mills;
    headline.textContent = `${money(total)} against a ${money(sourceFloor)} floor`;
    const scale = Math.max(sourceFloor, total);
    const values = [
      ["Buyer warrant exercise", quote.buyer_gross_mills, "buyer"],
      ["Creditor warrant exercise", quote.creditor_gross_mills, "creditor"],
      ["Gross interim bridge counted", countBridge ? data.bridge_gross_mills : 0, "other"],
      ["Uncovered against the floor", remainder, "existing"],
    ];
    const marks = [];
    const items = values.map(([label, amount, category]) => {
      if (amount > 0) {
        const mark = el("span");
        mark.dataset.slice = category;
        mark.style.setProperty("--ce-share", `${amount / scale * 100}%`);
        marks.push(mark);
      }
      const row = el("div");
      row.dataset.slice = category;
      row.append(el("dt", label), el("dd", money(amount)));
      return row;
    });
    chart.replaceChildren(...marks);
    rows.replaceChildren(...items);
    const needed = countBridge ? scenario.buyer_price_to_cover_after_bridge_mills : scenario.buyer_price_to_cover_floor_mills;
    sensitivity.textContent = `At ${number.format(scenario.buyer_shares)} buyer shares, the buyer would need to pay at least ${priceText(needed)} per share for these sources to reach the C$500 million floor. The price rounds up to the nearest C$0.001.`;
  }
  for (const select of [share, price, bridge]) select.addEventListener("change", update);
  update();
  const financing = el("p", "Eligible U.S. backstoppers could elect to use a segregated account that excludes specified Cuba-related transactions. The signed agreement’s public copy redacts Exhibit B, which governs those restrictions. ");
  const bridgeLink = el("a", "Read the signed financing terms");
  bridgeLink.href = "?" + new URLSearchParams({ case: "cuba", view: "data", through }) + "#ce-sherritt-bridge";
  financing.append(bridgeLink);
  panel.append(financing);
  sourceLinks(panel, data.sources.map(({ label, url }) => [label, url]));
  const download = el("a", "Download the Blood calculation");
  download.href = resource + "moa-restart-funding.json";
  download.download = "";
  panel.append(download);
}

function renderMaralagoPayments(audit, through, container) {
  const panel = el("section", null, "ce-venue-activity ce-field-audit ce-maralago-payments");
  const heading = el("h3", "Who paid Mar-a-Lago?");
  heading.id = "ce-maralago-payments";
  panel.setAttribute("aria-labelledby", heading.id);
  panel.append(heading);
  container.append(panel);
  if (!audit || through < audit.study.as_of) {
    panel.append(el("p", "The campaign-spending audit was compiled January 1."));
    return;
  }
  const { study, years } = audit;
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const money = (cents) => usd.format(cents / 100);
  const pretty = (label) => label.toLowerCase().replace(/\b[\w]+\b/g, (part) =>
    ["nrcc", "pac", "dc", "jfc", "us"].includes(part) ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1));
  panel.append(el("p", `Federal committees reported ${money(audit.total_named_operating_cents)} in itemized disbursements naming Mar-a-Lago in the available 2025 and 2026 filings.`));

  const [yearField, yearSelect] = autoSelect("Transaction year", [...years].reverse().map(({ year }) => [year, year]));
  const [viewField, viewSelect] = autoSelect("Filing entries", [
    ["payments", "Itemized disbursements"], ["memo", "Memo entries"], ["refunds", "Reported refunds"],
  ]);
  const [payerField, payerSelect] = autoSelect("Committee", []);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(yearField, viewField, payerField);
  const figures = el("dl", null, "ce-audit-figures");
  const rows = el("ol", null, "ce-venue-comparisons");
  const details = el("details", null, "ce-chart-table");
  const summary = el("summary");
  details.append(summary, rows);
  panel.append(controls, figures, details,
    el("p", `The latest named 2026 payment in the extract was ${filingDate(years.at(-1).latest)}. The 2026 year-end reports are due ${filingDate(study.year_end_deadline)}. The extract leaves late December and strike-week spending unresolved.`, "ce-note"));
  sourceLinks(panel, [["FEC operating expenditure file", study.bulk_source], ["FEC field definitions", study.bulk_description],
    ["FEC reporting calendar", study.filing_calendar], ["Reproduce the Blood audit", resource + "maralago-payments-reproduction.zip"]]);
  const annualRevenue = el("dl", null, "ce-audit-figures");
  for (const item of study.disclosures) {
    autoMeasure(annualRevenue, `${item.year} resort revenue in the ethics disclosure`, money(item.gross_cents));
  }
  panel.append(el("h4", "Ownership and reported resort revenue"), annualRevenue, el("p",
    "Both ethics filings put the club interest above $50 million and list 99.99% ownership by Trump’s revocable trust. The financial disclosures report gross resort revenue."));
  sourceLinks(panel, study.disclosures.map(({ year, pdf_page, source }) => [`${year} revenue · OGE PDF page ${pdf_page}`, source])
    .concat([["Florida annual report", study.registry_source]]));
  const claim = el("a", "Examine the strike-motive evidence");
  claim.href = "?" + new URLSearchParams({ case: "cuba", view: "questions", item: "strike-motive", through }) + "#ce-explorer";
  const claimLine = el("p");
  claimLine.append(claim);
  panel.append(claimLine);

  function entries() {
    const year = yearSelect.value;
    if (viewSelect.value === "refunds") return study.refunds.filter(({ date }) => date.startsWith(year));
    return study.rows.filter(({ date, memo }) => date.startsWith(year) && memo === (viewSelect.value === "memo"));
  }
  function draw() {
    const report = years.find(({ year }) => String(year) === yearSelect.value);
    const isRefund = viewSelect.value === "refunds";
    const isMemo = viewSelect.value === "memo";
    const selection = entries().filter(({ committee_id }) => !payerSelect.value || committee_id === payerSelect.value);
    const total = selection.reduce((sum, row) => sum + row.amount_cents, 0);
    figures.replaceChildren();
    autoMeasure(figures, isRefund ? "Refund receipts in the reviewed filings" : isMemo ? "Amounts shown in memo entries"
      : "Itemized disbursements naming the club", money(total));
    if (!isMemo && !isRefund) {
      const payer = report.payers.find(({ id }) => id === payerSelect.value);
      autoMeasure(figures, "January 1 to November 23", money(payer?.matched_cents ?? report.matched_cents));
      autoMeasure(figures, "Memo entries excluded for this selection",
        number.format(study.rows.filter(({ date, memo, committee_id }) =>
          date.startsWith(yearSelect.value) && memo && (!payerSelect.value || committee_id === payerSelect.value)).length));
    }
    summary.textContent = `Inspect ${number.format(selection.length)} ${selection.length === 1 ? "filing entry" : "filing entries"}`;
    rows.replaceChildren(...[...selection].sort((a, b) => b.date.localeCompare(a.date)).map((row) => {
      const li = el("li");
      li.append(el("strong", `${filingDate(row.date)} · ${money(row.amount_cents)}`),
        el("p", `${pretty(row.committee)} · ${row.purpose}`));
      if (isRefund) li.append(el("p", row.original_id
        ? "The same filing reports the matching disbursement."
        : `${row.stated_payment_date ? `The refund cites a payment on ${filingDate(row.stated_payment_date)}. ` : ""}The exact payment remains unresolved.`, "ce-note"));
      const source = el("p");
      appendLink(source, `FEC report ${row.report} · ${row.transaction}`, row.source);
      source.append(document.createTextNode(` · filed ${filingDate(row.published)}`));
      li.append(source);
      return li;
    }));
    if (isMemo) rows.prepend(el("li", "The filings flag these as memo entries. The disbursement totals exclude them."));
  }
  function selectSample() {
    const options = new Map(entries().map(({ committee_id, committee }) => [committee_id, pretty(committee)]));
    payerSelect.replaceChildren(new Option("All committees", ""), ...[...options].sort((a, b) => a[1].localeCompare(b[1]))
      .map(([id, label]) => new Option(label, id)));
    draw();
  }
  yearSelect.addEventListener("change", selectSample);
  viewSelect.addEventListener("change", selectSample);
  payerSelect.addEventListener("change", draw);
  selectSample();
}

function renderDiplomaticAlternatives(ledger, through, market, container) {
  const panel = el("section", null, "ce-venue-activity ce-field-audit ce-diplomacy");
  const heading = el("h3", "What alternatives were on the table?");
  heading.id = "ce-diplomatic-alternatives";
  panel.setAttribute("aria-labelledby", heading.id);
  panel.append(heading);
  container.append(panel);
  const dated = [
    ["caricom-rubio-february-channel", "CARICOM and Rubio discuss Cuba", "Contacts"],
    ["asset-auction-reported-dec14", "Reported proposal for state assets", "Terms"],
    ["cuba-cossio-dec16-channels", "Cuba describes open channels", "Contacts"],
    ["caricom-dec27-conditional-mediation", "CARICOM offers to mediate", "Mediation"],
    ["caricom-dec27-guyana-reservation", "Guyana reserves its position", "Mediation"],
    ["caricom-dec27-trinidad-disassociation", "Trinidad and Tobago disassociates", "Mediation"],
    ["cuba-strike-truth-post-time", "Trump announces the strike", "Use of force"],
    ["cuba-trump-eve-contact", "Trump describes contact on the eve of the strike", "Contacts"],
    ["cuba-rubio-rod-castro-poststrike", "Reported call after the strike", "Contacts"],
    ["cuba-trump-poststrike-terms-claim", "Trump says Rubio was sent to convey terms", "Terms"],
    ["cuba-cossio-dec30-contact-not-talks", "Cuba acknowledges contact and denies ongoing negotiations", "Contacts"],
    ["cuba-ap-dialogue-publication", "Cuba describes conditions for structured talks", "Contacts"],
    ["cuba-reuters-rubio-alternatives", "Reuters reports on deliberations before the strike", "Mediation"],
  ].flatMap(([id, title, type]) => {
    const row = ledger.evidenceById.get(id);
    const source = row && ledger.sourceById.get(row.source);
    return row && source && row.date <= through && source.published <= through ? [{ row, source, title, type }] : [];
  });
  const offer = dated.find(({ row }) => row.id === "caricom-dec27-conditional-mediation");
  if (offer) {
    panel.append(el("p", offer.row.observation), el("p",
      "Guyana reserved its position. Trinidad and Tobago disassociated itself. A reply or agreement from either government remains unverified.", "ce-note"));
    const graph = el("a", "Follow the mediation offer in 3D");
    graph.href = `?${new URLSearchParams({ case: "cuba", through, entity: "caribbean-community",
      item: "caricom-us-cuba-mediation-us" })}`;
    const line = el("p");
    line.append(graph);
    panel.append(line);
  }

  if (market && through >= market.as_of) {
    const [clockField, clock] = autoSelect("Publication clock", market.clocks.map(({ clock }) => [clock.id, clock.label]));
    const [durationField, duration] = autoSelect("Minutes on either side", [[15, 15], [30, 30], [60, 60]]);
    duration.value = "30";
    const [sampleField, sample] = autoSelect("Earlier Sundays", [["all", "All 50"], ["recent", "Most recent 8"]]);
    const controls = el("div", null, "ce-auto-controls");
    controls.append(clockField, durationField, sampleField);
    const figures = el("dl", null, "ce-audit-figures");
    const statement = el("p");
    const annotatedClock = el("p", null, "ce-note");
    const tradeBars = el("div", null, "ce-diplomacy-bars");
    const details = el("details", null, "ce-chart-table");
    details.append(el("summary", "Compare the diplomatic record and the trade window"),
      el("p", "The two timestamps date coverage of the same offer. The first public release and readership are unknown. These are executions for the Polymarket contract on a U.S. strike by December 31. Earlier Sundays use the same Eastern time and include zero-trade windows. The market was close to expiration on December 27."));
    const supporting = el("div");
    sourceLinks(supporting, market.clocks.map(({ clock }) => [clock.label, clock.url]).concat([
      ["Polymarket contract", market.market], ["Exchange tape", market.tape],
      ["Reproduce the Blood comparison", resource + "caricom-market-reproduction.zip"],
    ]));
    details.append(supporting);
    panel.append(el("h4", "Trading around news of the offer"), controls, annotatedClock, figures, tradeBars, statement, details);
    const shares = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
    const price = (value) => value === null ? "Unavailable" : (value / 10000).toFixed(2) + "¢";
    function drawMarket() {
      const series = market.clocks.find((item) => item.clock.id === clock.value);
      const result = series.comparisons.find(({ minutes }) => String(minutes) === duration.value);
      const { before, after } = result;
      const ref = result[sample.value];
      const [hour, minute, second] = series.clock.local.split(":");
      const formattedClock = `${Number(hour) % 12 || 12}:${minute}${second === "00" ? "" : ":" + second} ${Number(hour) < 12 ? "a.m." : "p.m."}`;
      annotatedClock.textContent = `December 27, ${formattedClock} Eastern. Each side covers ${result.minutes} minutes.`;
      figures.replaceChildren();
      autoMeasure(figures, "Shares traded before", shares.format(before.volume_micro / 1e6));
      autoMeasure(figures, "Shares traded after", shares.format(after.volume_micro / 1e6));
      autoMeasure(figures, "Last Yes execution before and after", `${price(before.last_yes_micro)} → ${price(after.last_yes_micro)}`);
      autoMeasure(figures, "Direct Yes buys after", shares.format(after.direct_yes_micro / 1e6));
      const total = before.volume_micro + after.volume_micro;
      if (total) tradeBars.replaceChildren(shareBar(before.volume_micro, total));
      statement.textContent = `${ref.at_least_before} of ${ref.sundays} earlier Sundays reached the pre-publication volume. ${ref.at_least_after} of ${ref.sundays} reached the post-publication volume. ${ref.at_least_direct_yes_after} reached the post-publication volume of direct Yes buys.`;
    }
    for (const select of [clock, duration, sample]) select.addEventListener("change", drawMarket);
    drawMarket();
  }

  const [filterField, filter] = autoSelect("Diplomatic record", [
    ["all", "All records"], ["Mediation", "Mediation"], ["Contacts", "Contacts"],
    ["Terms", "Terms"], ["Use of force", "Use of force"],
  ]);
  const records = el("ol", null, "ce-citation-rows");
  const controls = el("div", null, "ce-auto-controls");
  controls.append(filterField);
  panel.append(el("h4", "What was public at the time?"), controls, records);
  function drawRecords() {
    const shown = dated.filter(({ type }) => filter.value === "all" || type === filter.value);
    records.replaceChildren(...shown.map(({ row, source, title }) => {
      const entry = el("li");
      const date = row.date === source.published ? filingDate(row.date)
        : `${filingDate(row.date)} · published ${filingDate(source.published)}`;
      entry.append(el("small", date), el("h4", title), el("p", row.observation), el("p", row.qualification, "ce-note"));
      sourceLinks(entry, [[source.publisher, source.url]]);
      return entry;
    }));
    if (!shown.length) records.append(el("li", "No matching records were available by the selected date."));
  }
  filter.addEventListener("change", drawRecords);
  drawRecords();
}
function havanaDocksReturns(baseline, company, benchmark, labels) {
  const trajectories = [company, benchmark].map((series) => [0, ...series.daily.map((row) => row.cumulative_pct)]);
  const low = Math.floor(Math.min(0, ...trajectories.flat()));
  const high = Math.ceil(Math.max(0, ...trajectories.flat()));
  const x = (i) => 39 + i * 258 / company.daily.length;
  const y = (r) => 19 + 106 * (high - r) / (high - low || 1);
  const chart = svg("svg", {
    viewBox: "0 0 320 149", role: "img",
    "aria-label": `Price returns from the ${formatDay(baseline)} close for ${labels.join(" and ")}. Exact values follow in the table.`,
  });
  for (const level of new Set([high, 0, low])) {
    chart.append(svg("line", { x1: 36, x2: 300, y1: y(level), y2: y(level), class: "ce-axis-rule" }));
    chart.append(svg("text", { x: 32, y: y(level) + 4, "text-anchor": "end" }, `${level}%`));
  }
  for (const [index, values] of trajectories.entries()) {
    chart.append(svg("polyline", { points: values.map((value, i) => `${x(i)},${y(value)}`).join(" "),
      class: index ? "ce-havana-peer" : "ce-havana-company" }));
  }
  chart.append(svg("text", { x: x(0), y: 143 }, formatDay(baseline)),
    svg("text", { x: x(company.daily.length), y: 143, "text-anchor": "end" }, formatDay(company.daily.at(-1).date)));
  const legend = el("figcaption", null, "ce-havana-legend");
  legend.append(...labels.map((label) => el("span", label)));
  return [chart, legend];
}

const cruiseNames = { CCL: "Carnival", RCL: "Royal Caribbean", NCLH: "Norwegian", VIK: "Viking", SPY: "S&P 500 ETF" };
const cruiseMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const fractionalShares = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const cruiseFilerLinks = {
  "0000815097-26-000124": ["josh-weinstein", "weinstein-carnival-vesting"],
  "0001568915-26-000016": ["jason-liberty", "liberty-royal-gift"],
  "0001193125-26-499931": ["richard-marnell", "marnell-viking-sales"],
  "0001697820-26-000014": ["robert-alexander-lake", "lake-royal-sale"],
  "0001193125-26-494777": ["richard-marnell", "marnell-viking-dec11-sales"],
};

function renderCruiseFilings(forms, through, panel) {
  const visible = forms.filter(({ original }) => original.filed <= through);
  if (!visible.length) return;
  const details = el("details", null, "ce-chart-table");
  const [companyField, company] = autoSelect("Ownership filing issuer", [["all", "All four cruise lines"],
    ...Object.entries(cruiseNames).filter(([ticker]) => ticker !== "SPY")]);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(companyField);
  const list = el("ol", null, "ce-citation-rows");
  const count = el("p");
  count.setAttribute("aria-live", "polite");
  details.append(el("summary", "Review cruise ownership filings"), controls, count, list,
    el("p", "The screen covers retrieved public records. Filing windows can remain open for two business days, and the records cover specified insiders and transactions.", "ce-note"));
  sourceLinks(details, [["SEC Form 4 instructions", "https://www.sec.gov/file/form4pdf#page=6"]]);

  function draw() {
    const matches = visible.filter(({ original }) => company.value === "all" || original.symbol === company.value);
    count.textContent = matches.length ? `${matches.length} verified Form 4 ${matches.length === 1 ? "filing" : "filings"} by ${filingDate(through)}.`
      : `No Form 4 for ${cruiseNames[company.value]} was verified in this screen by ${filingDate(through)}. Coverage remains incomplete.`;
    list.replaceChildren(...matches.map((record) => {
      const { original } = record;
      const item = el("li");
      const measures = el("dl", null, "ce-audit-figures");
      if (record.sale_shares) {
        autoMeasure(measures, "Shares sold", number.format(record.sale_shares));
        autoMeasure(measures, "Gross at reported prices", cruiseMoney.format(record.sale_gross_usd_10000 / 10_000));
      }
      if (record.awarded_shares) autoMeasure(measures, "Shares vested", number.format(record.awarded_shares));
      if (record.withheld_shares) {
        autoMeasure(measures, "Shares withheld for taxes", number.format(record.withheld_shares));
        autoMeasure(measures, "Shares remaining from vesting", number.format(record.awarded_shares - record.withheld_shares));
      }
      if (record.gifted_shares) autoMeasure(measures, "Shares given", number.format(record.gifted_shares));
      const days = [...new Set(original.transactions.map(({ date }) => formatDay(date)))].join(", ");
      const title = el("h4", `${original.owner} · ${cruiseNames[original.symbol]}`);
      item.append(title, el("p", `Transaction dates ${days} · filed ${filingDate(original.filed)} at ${original.accepted_et} ET`),
        measures, el("p", original.explanation, "ce-note"));
      const links = [["Form 4", original.detail_url], ["EDGAR filing detail", original.filing_url]];
      if (original.accession === "0000815097-26-000124") {
        links.push(["November 27 award disclosure", "https://www.sec.gov/Archives/edgar/data/815097/000081509726000117/ccl-20261124.htm"]);
      }
      if (original.accession === "0001697820-26-000014") {
        links.push(["December 11 Form 144 notice", "https://www.sec.gov/Archives/edgar/data/884887/000195004726012152/xsl144X01/primary_doc.xml"]);
      }
      sourceLinks(item, links);
      const target = cruiseFilerLinks[original.accession];
      if (target) {
        const [entity, relationship] = target;
        const graph = el("a", "Trace this filing in 3D");
        graph.href = `?${new URLSearchParams({ case: "cuba", through, entity, item: relationship })}`;
        item.append(graph);
      }
      return item;
    }));
  }
  company.addEventListener("change", draw);
  draw();
  panel.append(details);
}

function renderCruiseShorts(shorts, panel) {
  const section = el("section", null, "ce-cruise-shorts");
  section.setAttribute("aria-labelledby", "ce-cruise-shorts");
  const title = el("h4", "How unusual was off-exchange short-sale volume?");
  title.id = "ce-cruise-shorts";
  const [tickerField, ticker] = autoSelect("Short-sale ticker", shorts.map(({ symbol }) => [symbol, cruiseNames[symbol]]));
  const [lookbackField, lookback] = autoSelect("Short-sale reference sample", [["40", "Up to 40 earlier full sessions"], ["20", "20 earlier full sessions"]]);
  ticker.value = "NCLH";
  let selectedDay = "2026-12-28";
  const controls = el("div", null, "ce-auto-controls");
  controls.append(tickerField, lookbackField);
  const chart = el("div", null, "ce-profile-chart ce-cruise-days");
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-label", "Daily share sold short in FINRA-reported trading");
  const readout = el("div");
  readout.setAttribute("aria-live", "polite");
  section.append(title, controls, chart, readout,
    el("p", "FINRA covers trades publicly reported through its facilities. The short-volume column includes short-exempt trades. The files leave account identities, open positions and executions reported by exchanges outside this comparison.", "ce-note"));
  sourceLinks(section, [["FINRA’s guide to short-sale volume", "https://www.finra.org/rules-guidance/notices/information-notice-051019"]]);
  const archive = el("a", "Reproduce the short-volume and ownership audit");
  archive.href = resource + "cruise-ownership-reproduction.zip";
  archive.download = "";
  section.append(archive);
  panel.append(section);

  function show(row) {
    selectedDay = row.date;
    for (const button of chart.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.date === selectedDay));
    }
    const comparison = lookback.value === "20" ? row.previous_20 : row.previous_40;
    const measures = el("dl", null, "ce-audit-figures");
    autoMeasure(measures, "Reported short share", `${row.short_pct.toFixed(2)}%`);
    autoMeasure(measures, "Reported short volume", fractionalShares.format(row.activity.short_micros / 1_000_000));
    autoMeasure(measures, "Total volume reported to FINRA", fractionalShares.format(row.activity.total_micros / 1_000_000));
    const summary = el("p", `On ${filingDate(row.date)}${row.short_session ? ", a shortened session," : ""} ${comparison.as_high_short_share} of ${comparison.sessions} earlier full sessions had a short share at least this high. ${comparison.as_high_short_volume} matched or exceeded the short volume, and ${comparison.as_high_total_volume} matched or exceeded the total volume.`);
    readout.replaceChildren(measures, summary);
    const links = [["Original FINRA daily file", row.source_url]];
    if (row.date === "2026-12-31") {
      if (ticker.value === "NCLH") {
        readout.append(el("p", "Compared with December 28, short volume fell from 6.166 million to 6.108 million shares. Total reported volume fell faster, from 8.961 million to 8.047 million, so the short share rose."));
      }
      readout.append(el("p", "Oil rose sharply that day as reports of possible new U.S. strikes on Iran circulated. Norwegian reported that as of October 15 it had hedged about 42% of its projected 2027 fuel consumption.", "ce-note"));
      links.push(["December 31 oil reporting", "https://uk.marketscreener.com/news/oil-prices-up-over-4-after-report-that-us-is-weighing-new-iran-strikes-ce7959d9d980ff20"],
        ["Norwegian’s fuel disclosure", "https://www.nclhltd.com/news-media/press-releases/detail/835/norwegian-cruise-line-holdings-reports-third-quarter-2026"]);
    }
    sourceLinks(readout, links);
  }

  function draw() {
    const { rows } = shorts.find(({ symbol }) => symbol === ticker.value);
    chart.replaceChildren(...rows.map((row) => {
      const button = el("button");
      button.type = "button";
      button.dataset.date = row.date;
      button.setAttribute("aria-label", `${formatDay(row.date)}, ${row.short_pct.toFixed(2)} percent`);
      const track = el("span", null, "ce-profile-track");
      track.setAttribute("aria-hidden", "true");
      const fill = el("span", null, "ce-profile-dated");
      fill.style.inlineSize = `${row.short_pct}%`;
      track.append(fill);
      button.append(el("span", formatDay(row.date)), el("span", `${row.short_pct.toFixed(1)}%`, "ce-profile-rate"), track);
      button.addEventListener("click", () => show(row));
      return button;
    }));
    show(rows.find(({ date }) => date === selectedDay));
  }
  ticker.addEventListener("change", draw);
  lookback.addEventListener("change", () => show(shorts.find(({ symbol }) => symbol === ticker.value).rows.find(({ date }) => date === selectedDay)));
  draw();
}

function renderHavanaDocks(ledger, through, court, forms, market, shorts, container) {
  const panel = el("section", null, "ce-field-audit ce-venue-activity ce-havana-docks");
  const title = el("h3", "What could Havana Docks recover?");
  title.id = "ce-havana-docks";
  panel.setAttribute("aria-labelledby", title.id);
  panel.append(title);
  container.append(panel);
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const dollars = (value) => usd.format(value / 100);
  const publicRecord = (id) => {
    const row = ledger.evidenceById.get(id);
    const source = row && ledger.sourceById.get(row.source);
    return row && source && row.date <= through && source.published <= through ? { row, source } : null;
  };
  if (court) {
    const measures = el("dl", null, "ce-audit-figures");
    autoMeasure(measures, "Certified principal", dollars(court.original.certified_principal_cents));
    autoMeasure(measures, "Four district court judgments from 2022", dollars(court.combined_cents));
    autoMeasure(measures, "Fees and costs included in that total", dollars(court.fees_cents + court.costs_cents));
    panel.append(measures, el("p", "The district court amounts preceded appeal and exclude post-judgment interest. The amount ultimately collectible and any cash recovery remain unresolved.", "ce-note"));
    const original = el("details", null, "ce-chart-table");
    const cases = el("ol", null, "ce-citation-rows");
    for (const row of court.original.rows) {
      const entry = el("li");
      entry.append(el("h4", row.name), el("p", `Damages ${dollars(row.damages_cents)} · agreed fees ${dollars(row.fees_cents)} · costs ${dollars(row.costs_cents)}`));
      cases.append(entry);
    }
    original.append(el("summary", "Inspect the four judgments"), cases);
    sourceLinks(original, [["District court order, pages 2–3", court.original.source]]);
    panel.append(original);
  }

  const ethics = el("ol", null, "ce-citation-rows");
  const rows = [
    ["havana-docks-landau-counsel", "Landau’s March 6 petition"],
    ["landau-deputy-secretary-entry", "Landau takes office"],
    ["landau-nominee-fee-interest", "An unnamed contingency interest"],
    ["landau-ethics-fee-conditions", "Conditions for recusal and forfeiture"],
    ["landau-july-compliance", "July compliance filing"],
    ["landau-august-compliance", "August compliance filing"],
    ["us-amicus-havana", "The United States supports the petitioner"],
    ["havana-docks-house-support", "Six House members support the petitioner"],
  ];
  const filings = [
    ["havana-docks-bond-separation", "Appeal security"],
    ["havana-docks-scotus-scope", "Supreme Court opinion"],
    ["havana-docks-carnival-sept-note", "Carnival’s quarterly disclosure"],
    ["havana-docks-october-posture", "Request to reinstate the judgments"],
    ["havana-docks-rcl-booking", "Royal Caribbean’s charge and release"],
    ["havana-docks-ncl-accounting-hearing", "Norwegian’s bond and accounting treatment"],
    ["havana-docks-jan19-hearing", "Next appellate hearing"],
  ];
  function records(list, entries) {
    for (const [id, heading] of entries) {
      const current = publicRecord(id);
      if (!current) continue;
      const { row, source } = current;
      const item = el("li");
      item.append(el("h4", heading), el("p", row.observation), el("p", row.qualification, "ce-note"));
      sourceLinks(item, [[`${source.publisher} · ${filingDate(source.published)}`, source.url]]);
      list.append(item);
    }
  }
  records(ethics, rows);
  if (ethics.childElementCount) {
    const details = el("details", null, "ce-chart-table");
    details.append(el("summary", "Former counsel and disclosed fee interest"), ethics);
    if (publicRecord("havana-docks-landau-counsel")) {
      const graph = el("a", "Trace the documented representation in 3D");
      graph.href = `?${new URLSearchParams({ case: "cuba", through, entity: "christopher-landau",
        item: "landau-havana-docks-prior-counsel" })}`;
      const openQuestion = el("a", "Review the unresolved fee and participation questions");
      openQuestion.href = `?${new URLSearchParams({ case: "cuba", through, view: "questions",
        item: "havana-docks-landau-interest" })}#ce-explorer`;
      const links = el("div", null, "ce-audit-sources");
      links.append(graph, openQuestion);
      details.append(links);
    }
    panel.append(details);
  }
  const accounting = el("ol", null, "ce-citation-rows");
  records(accounting, filings);
  if (accounting.childElementCount) {
    const details = el("details", null, "ce-chart-table");
    details.append(el("summary", "Read the court and company filings"), accounting);
    panel.append(details);
  }
  if (forms) renderCruiseFilings(forms, through, panel);
  if (!market) {
    if (!court && !ethics.childElementCount && !accounting.childElementCount) {
      panel.append(el("p", "No records in this analysis were available by the selected date."));
    }
    return;
  }
  const [eventField, event] = autoSelect("Market event", [...market.episodes].reverse().map(({ event, label }) => [event, label]));
  const [stockField, stock] = autoSelect("Cruise company", market.listings.slice(0, 3).map(({ symbol, name }) => [symbol, name]));
  const [peerField, peer] = autoSelect("Comparison", [["VIK", "Viking"], ["SPY", "S&P 500 ETF"]]);
  const [sampleField, sample] = autoSelect("Earlier full sessions", [["40", "40 sessions"], ["20", "20 sessions"]]);
  const controls = el("div", null, "ce-auto-controls ce-havana-return-controls");
  controls.append(eventField, stockField, peerField, sampleField);
  const metrics = el("dl", null, "ce-audit-figures");
  const ranks = el("p");
  ranks.setAttribute("aria-live", "polite");
  const chart = el("figure", null, "ce-havana-chart");
  const detail = el("details", null, "ce-chart-table");
  const list = el("ol", null, "ce-citation-rows");
  detail.append(el("summary", "Inspect closes and vendor differences"), list);
  const sources = el("div");
  panel.append(el("h4", "How did cruise shares trade?"), controls, metrics, ranks, chart, detail, sources);
  const pct = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(2)}`;

  function draw() {
    const study = market.episodes.find((entry) => entry.event === event.value);
    const series = study.listings.find((entry) => entry.symbol === stock.value);
    const other = study.listings.find((entry) => entry.symbol === peer.value);
    const earlier = sample.value === "20" ? series.prior_20 : series.prior_40;
    const againstVik = peer.value === "VIK";
    const priceRank = againstVik ? earlier.at_least_absolute_vik_spread : earlier.at_least_absolute_spy_spread;
    metrics.replaceChildren();
    autoMeasure(metrics, "Event session return", pct(series.daily[0].daily_pct) + "%");
    autoMeasure(metrics, "Opening gap from prior close", pct(series.overnight_pct) + "%");
    autoMeasure(metrics, "Open to close", pct(series.regular_pct) + "%");
    autoMeasure(metrics, "Difference from selected comparison", pct(againstVik ? series.vik_spread_pp : series.spy_spread_pp) + " pp");
    ranks.textContent = `Of ${earlier.sessions} earlier full sessions, ${earlier.at_least_volume} matched or exceeded the stock’s volume, and ${priceRank} matched or exceeded the absolute gap against the comparison. The return starts from the ${filingDate(study.baseline_date)} close${study.baseline_short ? " after a shortened session" : ""}.`;
    list.replaceChildren(...series.daily.map(({ date, price, cumulative_pct }, i) => {
      const item = el("li");
      item.append(el("h4", filingDate(date)), el("p",
        `${dollars(price.close)} close · ${number.format(price.volume)} shares · ${pct(cumulative_pct)}% since prior close · comparison ${pct(other.daily[i].cumulative_pct)}%`));
      if (price.yahoo_close !== null && price.yahoo_close !== price.close) {
        item.append(el("p", `Yahoo Finance shows a ${dollars(price.yahoo_close)} close. The comparison uses the ChartExchange table.`, "ce-note"));
      }
      return item;
    }));
    const listing = market.listings.find(({ symbol }) => symbol === series.symbol);
    const benchmark = market.listings.find(({ symbol }) => symbol === other.symbol);
    chart.replaceChildren(...havanaDocksReturns(study.baseline_date, series, other, [listing.name, benchmark.name]));
    sources.replaceChildren();
    sourceLinks(sources, [["ChartExchange for " + listing.symbol, listing.chart], ["Yahoo Finance for " + listing.symbol, listing.yahoo],
      ["ChartExchange for " + benchmark.symbol, benchmark.chart],
      ["NYSE trading calendar", "https://www.nyse.com/trade/hours-calendars"]]);
    if (study.event === "2026-12-28") {
      sources.append(el("p", "Carnival filed earnings and guidance on December 18. Investors also faced wider uncertainty about Caribbean itineraries after the strike. This comparison uses daily market prices and leaves individual accounts and motives unresolved.", "ce-note"));
      sourceLinks(sources, [["Carnival’s earnings filing", "https://www.sec.gov/Archives/edgar/data/815097/000081509726000121/a20264qearningsrelease8-k.htm"],
        ["Reporting on Caribbean itinerary risks", "https://www.axios.com/2026/12/29/cruise-line-cuba"]]);
    }
  }
  for (const picker of [event, stock, peer, sample]) picker.addEventListener("change", draw);
  draw();
  const reproduce = el("a", "Reproduce the Blood audit");
  reproduce.href = resource + "havana-docks-reproduction.zip";
  reproduce.download = "";
  panel.append(reproduce);
  if (shorts) renderCruiseShorts(shorts, panel);
}

function cubaAnalyses(through, ledger) {
  const publicServices = "Infrastructure, trade and oversight";
  const companies = "Companies, financing and ownership";
  const trading = "Trading and market prices";
  const disclosures = "Government and securities disclosures";
  const one = (file, render) => [[file], ([data], container) => render(data, through, container)];
  const marketFile = through < "2026-12-31" ? "tsx-return-benchmark.json" : "tsx-yearend-return-benchmark.json";
  const equityFile = through < "2026-12-31" ? "us-equities.json" : "us-equities-yearend.json";

  return [
    dfcPipelineAnalysis(through, companies),
    ["ce-electricity-grid", "Cuba’s electricity shortfall", publicServices, ...one("cuba-grid-daily.json", renderGrid)],
    ["ce-cuba-crs", "Congressional record", disclosures,
      through >= "2026-03-12" ? ["cuba-crs-editions-audit.json"] : [],
      ([data], container) => renderCubaCrs(data, ledger, through, container)],
    ["ce-oversight-production", "Oversight requests and responses", publicServices, ["oversight-production.json"],
      ([data], container) => renderLicensingClock(data, through, container, "cuba")],
    ["ce-diplomatic-alternatives", "Diplomacy before and after", disclosures,
      through >= "2027-01-01" ? ["caricom-market-audit.json"] : [],
      ([market], container) => renderDiplomaticAlternatives(ledger, through, market, container)],
    ["ce-havana-docks", "Havana Docks claims and trading", disclosures,
      through >= "2027-01-01" ? ["havana-docks-court.json", "cruise-ownership-forms.json", "havana-docks-market.json", "cruise-short-volume.json"]
        : through >= "2026-12-11" ? ["havana-docks-court.json", "cruise-ownership-forms.json"]
          : through >= "2022-12-30" ? ["havana-docks-court.json"] : [],
      ([court, forms, market, shorts], container) => renderHavanaDocks(ledger, through, court, forms, market, shorts, container)],
    ["ce-fuel-routes", "Fuel shipments and route evidence", publicServices, ...one("fuel-routes-audit.json", renderFuelRoutes)],
    ["ce-mexico-fuel", "Pemex sales and payments", publicServices,
      through >= "2025-04-30" ? ["mexico-fuel-audit.json"] : [],
      ([data], container) => renderMexicoFuel(data, ledger, through, container)],
    ["ce-mesa-transactions", "Florida property transactions", companies, ["mesa-property-audit.json", "mesa-mortgage-benchmark.json"],
      ([audit, benchmark], container) => renderMesaProperty(audit, benchmark, through, container)],
    ["ce-maralago-payments", "Mar-a-Lago campaign spending", companies,
      through >= "2027-01-01" ? ["maralago-payments-audit.json"] : [],
      ([audit], container) => renderMaralagoPayments(audit, through, container)],
    ["ce-fuel-trade", "Fuel exports to Cuba", publicServices, ["fuel-trade-audit.json", "cuba-us-fuel.json"],
      ([audit, eia], container) => renderFuelTrade(audit, eia, through, container)],
    ["ce-moa-restart-funding", "Moa warrant proceeds and restart costs", companies,
      through >= "2026-12-21" ? ["moa-restart-funding.json"] : [],
      ([data], container) => renderMoaRestartFunding(data, through, container)],
    ["ce-moa-offtake", "Who would control Moa’s metal?", companies,
      through >= "2025-03-25" ? ["moa-offtake-audit.json"] : [],
      ([data], container) => renderMoaOfftake(data, through, ledger, container)],
    ["ce-citi-market", "Citigroup trading around Cuba decisions", trading,
      through >= "2026-05-01" ? ["citi-market-audit.json"] : [],
      ([data], container) => renderCitiMarket(data, through, container)],
    ["ce-cuba-waltz", "Waltz and TC Energy", disclosures,
      through >= "2020-12-29" ? ["waltz-market-audit.json"] : [],
      ([data], container) => renderWaltz(data, ledger, through, container)],
    ["ce-citi-disclosures", "Citigroup positions and trade dates", disclosures,
      through >= "2025-12-20" ? ["citi-disclosure-audit.json"] : [],
      ([data], container) => renderCitiDisclosures(data, through, ledger, container)],
    ["ce-moa-swap", "Where did the Cobalt Swap payments go?", companies,
      through >= "2023-02-08" ? ["moa-swap-audit.json"] : [],
      ([data], container) => renderMoaSwap(data, through, ledger, container)],
    ["ce-moa-capital-title", "Sherritt ownership and warrants", companies, ...one("moa-capital-structure.json", renderMoaCapital)],
    ["ce-gillon-ownership", "Gillon ownership and Glencore cobalt orders", companies, ["gillon-texas-register.json", "glencore-cobalt-orders-audit.json",
      ...(through >= "2027-01-02" ? ["glencore-cobalt-account-audit.json"] : [])],
      (data, container) => renderGillonRecords(data, through, container)],
    ["ce-gillon-transition", "Doffermyre’s lobbying chronology", disclosures, ["doffermyre-transition.json"],
      ([data], container) => renderLicensingClock(data, through, container, "gillon-transition")],
    ["ce-sherritt-may-trading", "Sherritt trading around the May disclosures", trading,
      ["sherritt-may-clock.json", "sherritt-may-sessions.json", "sherritt-may-benchmark.json", "sherritt-may-shorts.json"],
      (data, container) => renderSherrittMay(data, through, container)],
    ["ce-sherritt-october-trading", "Sherritt trading around the October license", trading,
      ["sherritt-october-sessions.json", "sherritt-october-benchmark.json", "sherritt-october-clock.json"],
      (data, container) => renderOctoberTrading(data, through, container)],
    ["ce-sherritt-october-shorts", "Short selling around the October license", trading, ["sherritt-october-shorts.json"],
      ([data], container) => renderShortExposure(data, through, container, true)],
    ["ce-washburne-energy", "Washburne’s energy holdings and market prices", companies,
      ["washburne-et-holdings-mark.json", "washburne-sun-holdings-mark.json", "washburne-public-market-sessions.json", "washburne-sunoco-filing-screen.json"],
      (data, container) => renderWashburneEnergy(data, through, container)],
    ["ce-moa-financing", "Moa’s federal and lender nickel purchase rights", companies, ["moa-nickel-financing.json"],
      ([data], container) => renderMoaFinancing(data, through, ledger, container)],
    ["ce-moa-source-crosswalk", "Original Moa bibliography", disclosures,
      through >= "2027-01-01" ? ["moa-source-crosswalk.json"] : [],
      ([data], container) => renderMoaCrosswalk(data, through, ledger, container)],
    ["ce-fcsc-register", "Certified property claims", publicServices, ...one("fcsc-decision-audit.json", renderClaimRegister)],
    ["ce-washburne-fec", "Washburne’s political contributions", disclosures, ...one("washburne-fec-audit.json", renderDonorReceipts)],
    ["ce-toronto-benchmark", "Sherritt and the Toronto benchmarks", trading, ...one(marketFile, renderMarketBenchmark)],
    ["ce-licensing-clock", "U.S. agency licenses", publicServices, ...one("licensing-clock.json", renderLicensingClock)],
    ["ce-rival-capital", "Funding for the rival Sherritt bid", companies, ...one("rival-capital-audit.json", renderRivalCapital)],
    ["ce-sherritt-bridge", "Sherritt’s bridge financing and creditor claims", companies,
      ...(through >= "2026-12-28" ? one("sherritt-bridge.json", renderSherrittBridge) : [[], (_, container) => renderSherrittBridge(null, through, container)])],
    ["ce-sherritt-governance", "Sherritt’s board contest", companies, ...one("sherritt-governance-audit.json", renderSherrittGovernance)],
    ["ce-sherritt-owners", "Sherritt shareholders and disclosed positions", companies, ...one("sherritt-owner-audit.json", renderSherrittOwners)],
    ["ce-kyma-exposure", "Kyma’s Sherritt stake and sale proceeds", companies,
      through >= "2026-12-31" ? ["kyma-exposure.json", "kyma-poststrike-audit.json"] : ["kyma-exposure.json"],
      ([audit, update], container) => renderKymaExposure(audit, through, container, update)],
    ["ce-asx-reopening", "Australian market reopening", trading, ...one("asx-reopening-audit.json", renderAsxReopening)],
    ["ce-short-exposure", "Sherritt short positions and marked trades", trading, ...one("short-exposure-audit.json", renderShortExposure)],
    ["ce-sherritt-german", "Sherritt trading in Germany", trading, ...one("sherritt-german-audit.json", renderSherrittGerman)],
    ["ce-venue-timing", "Trading before, during and after the strike", trading, ...one("venue-timing.json", renderVenueTiming)],
    ["ce-melbana-block9", "Melbana’s Block 9 exposure", companies, ...one("melbana-audit.json", renderMelbanaAudit)],
    ["ce-antilles-ownership", "Antilles shareholdings", companies, ...one("antilles-holdings.json", renderAntillesHoldings)],
    ["ce-cuban-electric-assets", "Cuban Electric assets and claims", publicServices, ...one("cuban-electric-assets.json", renderCubanElectricAssets)],
    ["ce-atlas-exposure", "Atlas fund exposure", companies, ...one("atlas-exposure.json", renderAtlasExposure)],
    ["ce-polymarket-wave", "Early Polymarket buyer activity", trading, ...one("polymarket-early-wave.json", renderPolymarketWave)],
    ["ce-order-sides", "Polymarket buying around the strike", trading, ...one("order-sides-audit.json", renderOrderSides)],
    ["ce-fresh-settlement", "What did the new wallets receive?", trading,
      through >= "2027-01-01" ? ["cuba-fresh-settlement-audit.json"] : [],
      ([data], container) => renderFreshSettlement(data, through, container)],
    ["ce-fresh-cohort", "New Polymarket profiles and Cuba strike positions", trading, ...one("fresh-cohort-audit.json", renderFreshCohort)],
    ["ce-profile-panel", "New buyers across five Cuba contracts", trading, ...one("profile-panel.json", renderProfilePanel)],
    ["ce-cuba-announcement", "Trades around Trump’s strike announcement", trading,
      through >= "2027-01-01" ? ["cuba-announcement-audit.json", "cuba-settlement-audit.json"] : ["cuba-announcement-audit.json"],
      ([audit, settlement], container) => renderCubaAnnouncement(audit, through, container, settlement)],
    ["ce-market-fees", "Polymarket settlement fees", trading, ...one("polymarket-fee-audit.json", renderFeeReceipts)],
    ["ce-platform-capital", "Ownership of prediction-market platforms", companies, ...one("prediction-platform-capital-audit.json", renderPlatformCapital)],
    ["ce-adviser-register", "1789 Capital adviser disclosures", disclosures, ...one("adviser-register.json", renderAdviserRegister)],
    ["ce-moa-market-milestones", "Moa and Sherritt prediction markets", trading, ...one("moa-market-milestones.json", renderMoaMarketMilestones)],
    ["ce-polymarket-followup", "Polymarket contracts before and after the strike", trading, ...one("polymarket-followup-audit.json", renderPolymarketFollowup)],
    ["ce-cuba-office", "Díaz-Canel departure trades", trading, ...one("cuba-office-audit.json", renderCubaOfficeMarkets)],
    ["ce-venue-activity-title", "Trading around the Cuba strike", trading,
      through >= "2027-01-01" ? ["venue-activity.json", "cuba-strike-history.json"] : ["venue-activity.json"],
      ([audit, history], container) => renderVenueActivity(audit, through, container, history)],
    ["ce-matched-contract-panels", "How unusual was the strike night?", trading, ["matched-contract-panels.json", "venue-activity.json"],
      ([audit, activity], container) => renderMatchedContractPanels(audit, activity, through, container)],
    ["ce-cuba-jan1-tape", "How did Cuba strike bets move on January 1?", trading,
      through >= "2027-01-01" ? ["cuba-congress-late-tape-audit.json"] : [],
      ([data], container) => renderCubaNewsTape(data, through, container)],
    ["ce-cuba-followup-strikes", "What did traders price after the strike?", trading, through >= "2027-01-01" ? ["cuba-followup-strikes.json"] : [],
      ([data], container) => renderCubaFollowup(data, ledger, container)],
    ["ce-cuba-memo-trading", "Trading around the December 31 Cuba memo", trading,
      ["cuba-memo-thresholds.json", "cuba-memo-venue-10.json", "cuba-memo-venue-60.json", "cuba-memo-publications.json", "cuba-memo-archived-thresholds.json"],
      (data, container) => renderMemoTrading(data, through, container)],
    ["ce-trump-office-markets", "Trump’s tenure contracts", trading,
      through >= "2026-12-28" ? ["trump-office-markets-audit.json"] : [],
      ([data], container) => renderTrumpOffice(data, through, container)],
    ["ce-yearend-trades", "Year-end prediction-market trades", trading,
      ["prediction-yearend-audit.json", "cuba-pmus-open-interest.json", "cuba-kalshi-yearend-late.json"],
      (data, container) => renderPredictionYearend(data, through, container)],
    ["ce-early-buyer-cash", "Cash flows for the 32 early buyers", trading, ...one("polymarket-cohort.json", renderEarlyBuyerCash)],
    ["ce-us-equities-title", "U.S. shares around the strike", trading, [equityFile],
      ([data], container) => renderSecuritiesScreen(data, through, ledger, container)],
    ["ce-mariel-freight", "Mariel cargo and carriers", publicServices, ...one("mariel-freight-audit.json", renderMarielFreight)],
    ["ce-carrier-political", "Carrier political disclosures", disclosures, ...one("carrier-political-audit.json", renderCarrierPolitical)],
    ["ce-herz-holdings", "Herzfeld holdings and filings", companies, ["herz-holdings-audit.json"],
      ([data], container) => renderHerzHoldings(data, through, ledger, container)],
    ["ce-ceiba-capital", "CEIBA ownership and capital structure", companies, ...one("ceiba-capital-audit.json", renderCeibaCapital)],
    ["ce-dominari-capital", "Dominari shares, warrants and cash", companies, ...one("dominari-capital-audit.json", renderDominariCapital)],
    ["ce-sec-filings", "December SEC ownership transactions", disclosures, ...one("sec-december-form4.json", renderSecTransactions)],
    ["ce-abtc-filings", "American Bitcoin ownership reconciliation", disclosures, ...one("mateen-abtc-ownership.json", renderOwnershipReconciliation)],
    ["ce-senate-trades", "Senate trade disclosures", disclosures, ...one("senate-ptr-audit.json", renderSenateTrades)],
    ["ce-house-trades", "House trade disclosures", disclosures, ["house-ptr-audit.json"],
      ([data], container) => renderHouseTrades(data, through, container, "spacex")],
    ["ce-executive-trades", "Executive trade disclosures", disclosures, ["oge-ptr-audit.json", "spacex-award-market.json"],
      ([audit, market], container) => renderExecutiveTrades(audit, market, through, "cuba", ledger, container)],
    ["ce-ice-disclosures", "ICE trades and divestiture records", disclosures, ["oge-ptr-audit.json", "spacex-award-market.json"],
      ([audit, market], container) => renderExecutiveTrades(audit, market, through, "cuba", ledger, container, true)],
    ["ce-cayo-resort", "What became of the Cayo Santa María proposal?", companies,
      through >= "2026-06-01" ? ["cayo-resort-audit.json"] : [],
      ([data], container) => renderResort(data, through, container)],
    ["ce-starlink-access", "Could Starlink sell service in Cuba?", companies,
      through >= "2015-01-16" ? ["starlink-access-audit.json"] : [],
      ([data], container) => renderConnectivity(data, through, container)],
    ["ce-spacex-strike", "SpaceX shares around the strike", trading, ...one("spcx-strike-market.json", renderSpacexMarket)],
  ];
}

function venezuelaAnalyses(through, ledger) {
  const custodyFiles = through < "2026-11-12" ? [] : ["venezuela-custody-input.json", "venezuela-custody-audit.json"];
  if (through >= "2027-01-01") custodyFiles.push("kpmg-award-funding.json");
  return [
    dfcPipelineAnalysis(through),
    ...(through >= "2025-12-29" ? [
      ["ce-liberty-numisma", "Liberty Numisma’s filing and the bank’s sponsor", "", ["liberty-numisma-filing-audit.json"],
        ([data], container) => renderLibertyFiling(data, through, container)],
    ] : []),
    ["ce-oversight-production", "Oversight requests and responses", "", ["oversight-production.json"],
      ([data], container) => renderLicensingClock(data, through, container, "venezuela")],
    ["ce-nabep-suppliers", "Who could receive money from NABEP?", "",
      through >= "2022-03-11" ? ["nabep-supplier-audit.json"] : [],
      ([data], container) => renderNabepSuppliers(data, through, container)],
    ["ce-venezuela-custody", "Venezuela custody account", "", custodyFiles,
      (data, container) => renderVenezuelaCustody(data, through, container)],
    ...(through >= "2027-01-01" ? [
      ["ce-banknote-providers", "Compare the banknote vendors", "", ["banknote-provider-comparison.json"],
        ([data], container) => renderBanknoteProviders(data, through, container)],
    ] : []),
    ...(through >= "2025-05-19" ? [
      ["ce-gold-reserve-finance", "Gold Reserve financing", "", ["gold-reserve-finance.json"],
        ([data], container) => renderGoldReserveFinance(data, through, container)],
    ] : []),
    ...(through >= "2026-05-06" ? [
      ["ce-siembra-spinout", "Siembra Minera", "",
        through >= "2026-05-14" ? ["siembra-spinout-audit.json"] : [],
        ([data], container) => renderSiembraSpinout(data, through, container), "Follow Gold Reserve’s proposed U.S. spin-out."],
    ] : []),
    ...(through >= "2026-06-11" ? [
      ["ce-venezuela-legal-vendor", "Venezuela’s legal payments and contracts", "", ["venezuela-legal-vendor-audit.json"],
        ([data], container) => renderLegalVendor(data, through, ledger, container)],
    ] : []),
    ...(through >= "2026-08-13" ? [
      ["ce-numisma-contacts", "Numisma’s banknote work and U.S. contacts", "", ["numisma-contact-audit.json"],
        ([data], container) => renderNumismaContacts(data, through, container)],
    ] : []),
    ...(through >= "2026-12-18" ? [
      ["ce-numisma-access", "Numisma’s banknote debits and Fed access", "", ["numisma-access-audit.json"],
        ([data], container) => renderNumismaAccess(data, through, container)],
    ] : []),
    ...(through >= "2019-04-04" ? [
      ["ce-crystallex-lobbying", "Crystallex lobbying and sale dates", "", ["crystallex-lobbying-audit.json"],
        ([data], container) => renderCrystallexLobbying(data, through, container)],
    ] : []),
    ...(through >= "2026-06-01" ? [
      ["ce-crystallex-recovery", "Crystallex’s recoveries and lender rights", "", ["crystallex-recovery-audit.json"],
        ([data], container) => renderCrystallexRecovery(data, through, ledger, container)],
    ] : []),
    ["ce-citgo-economics", "CITGO bids and funding", "", ["citgo-economics.json"],
      ([data], container) => renderCitgoEconomics(data, through, container)],
    ...(through >= "2027-01-01" ? [
      ["ce-gold-reserve-market", "Gold Reserve trading around the rival CITGO bid", "",
        ["gold-reserve-market.json", "gold-reserve-market-receipts.json"],
        ([data, receipts], container) => renderGoldReserveMarket(data, receipts, through, container)],
    ] : []),
    ["ce-bare-block", "GeoPark’s Bare Block acquisition", "", ["bare-block-audit.json"],
      ([data], container) => renderBareBlock(data, through, container)],
    ["ce-pacific-coast", "Pacific Coast fields and contracts", "", ["pacific-coast-audit.json"],
      ([data], container) => renderPacificCoast(data, through, container)],
    ["ce-chevron-timing", "Chevron licenses and trading", "", ["chevron-timing.json"],
      ([data], container) => renderChevronTiming(data, through, container)],
    ["ce-executive-trades", "Executive trade disclosures", "", ["oge-ptr-audit.json"],
      ([data], container) => renderExecutiveTrades(data, null, through, "venezuela", ledger, container)],
    ["ce-house-trades", "House trade disclosures", "", ["house-ptr-audit.json"],
      ([data], container) => renderHouseTrades(data, through, container, "cvx")],
  ];
}

export function casePickerDirectory(through) {
  return [
    ["cuba", cubaAnalyses(through)],
    ["venezuela", venezuelaAnalyses(through)],
  ].flatMap(([caseId, analyses]) => analyses.map(([anchor, title, group, , , description]) => ({
    caseId, anchor, title, detail: description || group,
  })));
}

async function drawAnalysis([id, title, , files, draw], target) {
  const status = el("p", "Loading figures…");
  status.setAttribute("role", "status");
  target.replaceChildren(status);
  try {
    const data = await Promise.all(files.map((file) => {
      const optional = file === "mesa-mortgage-benchmark.json" || file === "spacex-award-market.json" ||
        file === "cuba-settlement-audit.json" || file === "cuba-strike-history.json";
      return optional ? load(file).catch(() => null) : load(file);
    }));
    if (!target.isConnected) return;
    status.remove();
    draw(data, target);
    if (files.includes("cuba-strike-history.json") && !data[files.indexOf("cuba-strike-history.json")]) {
      const notice = el("p", "The January extension could not load. The original Polymarket comparison covers 218 earlier nights.");
      notice.setAttribute("role", "status");
      const retry = el("button", "Retry January history");
      retry.type = "button";
      retry.addEventListener("click", () => drawAnalysis([id, title, null, files, draw], target));
      target.append(notice, retry);
    }
    if (target.childElementCount) return;
    const heading = el("h3", title);
    heading.id = id;
    target.append(heading, el("p", "This analysis was unavailable by the selected date."));
  } catch {
    if (!target.isConnected) return;
    const heading = el("h3", title);
    heading.id = id;
    status.textContent = "The figures could not load.";
    const retry = el("button", "Retry");
    retry.type = "button";
    retry.addEventListener("click", () => drawAnalysis([id, title, null, files, draw], target));
    target.replaceChildren(heading, status, retry);
    sourceLinks(target, files.map((file) => ["Download " + file, resource + file]));
  }
}

async function renderAnalysisPicker(analyses, labelText, initial, container, requested, onSelect) {
  const panels = new Map(analyses.map((entry) => [entry[0], entry]));
  const all = "ce-all-analyses";
  const label = el("label", labelText);
  const select = el("select");
  select.setAttribute("aria-label", label.textContent);
  select.add(new Option("All analyses", all));
  const groups = new Map();
  for (const [id, title, group] of analyses) {
    if (!group) {
      select.append(new Option(title, id));
      continue;
    }
    if (!groups.has(group)) {
      const section = el("optgroup");
      section.label = group;
      groups.set(group, section);
      select.append(section);
    }
    groups.get(group).append(new Option(title, id));
  }
  select.value = panels.has(requested) || requested === all ? requested : initial;
  label.append(select);
  const controls = el("div", null, "ce-auto-controls ce-analysis-picker");
  controls.append(label);
  const results = el("div");
  const drawn = new Map();
  container.replaceChildren(controls, results);

  async function show(id) {
    if (drawn.has(id)) {
      results.replaceChildren(drawn.get(id));
      return;
    }
    const view = el("div");
    results.replaceChildren(view);
    if (panels.has(id)) {
      await drawAnalysis(panels.get(id), view);
      if (view.isConnected) drawn.set(id, view);
      return;
    }
    view.id = all;
    const entries = analyses.filter(([id]) => id !== "ce-ice-disclosures").map((entry) => [entry, el("div")]);
    view.append(...entries.map(([, slot]) => slot));
    let next = 0;
    async function loadNext() {
      while (view.isConnected && next < entries.length) {
        const [entry, slot] = entries[next++];
        await drawAnalysis(entry, slot);
      }
    }
    await Promise.all([loadNext(), loadNext(), loadNext()]);
    if (view.isConnected) drawn.set(id, view);
  }

  select.addEventListener("change", () => {
    onSelect(select.value);
    void show(select.value);
  });
  await show(select.value);
}

function renderTechMetFinance(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-techmet-finance");
  const heading = el("h3", "Trace TechMet’s financing and ownership");
  heading.id = "ce-techmet-finance";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  if (!data) {
    section.append(el("p", "The earliest filing used by this audit was published in October 2025."));
    container.append(section);
    return;
  }

  const { input, market_points: points } = data;
  const eligible = [
    ...(through >= input.as_of ? [["awards", "Federal awards"]] : []),
    ["ownership", "Brazilian Nickel shares"],
    ...(through >= input.events[0].date ? [["market", "Rainbow trading"]] : []),
  ];
  const [viewField, view] = autoSelect("TechMet research view", eligible);
  const controls = el("div", null, "ce-auto-controls");
  const output = el("div");
  controls.append(viewField);
  section.append(controls, output);

  const money = (cents) => new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
  const decimal = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
  const signed = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

  function drawAwards() {
    const [awardField, awardPicker] = autoSelect("Federal award", input.awards.map((award) => [award.id, award.label]));
    awardPicker.value = "9000115916";
    const comparison = el("dl", null, "ce-auto-trade-windows");
    const selected = el("div");
    autoMeasure(comparison, "Phalaborwa original obligation", money(data.original_obligation));
    autoMeasure(comparison, "Original award reduction", money(data.split_reversal));
    autoMeasure(comparison, "Original and successor equity obligations", money(data.net_phalaborwa_obligation));
    output.append(comparison, el("p", `The DFC register says it split the original Phalaborwa commitment. Its two UK register rows show ${money(input.active_split_equity)} in equity and a ${money(input.active_split_face)} convertible note. Those figures sum to ${money(input.active_split_equity + input.active_split_face)}, or ${money(data.active_register_difference)} below the original award’s reduction. The register describes the note as TechMet working capital and lists the original project in Brazil. DFC’s project summary identifies Phalaborwa in South Africa.`), awardField, selected);
    function selectAward() {
      const award = input.awards.find((row) => row.id === awardPicker.value);
      const measures = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(measures, "Net award obligation", money(award.obligation));
      autoMeasure(measures, "Loan face value", award.face ? money(award.face) : "No loan face recorded");
      autoMeasure(measures, "Loan subsidy cost", award.face ? money(award.subsidy) : "No loan subsidy recorded");
      autoMeasure(measures, "Federal outlay field", award.outlay == null ? "Unreported in award record" : money(award.outlay));
      const actions = el("ul");
      for (const action of award.actions) {
        actions.append(el("li", `${filingDate(action.date)} · ${money(action.obligation)} change in obligation${action.face ? ` and ${money(action.face)} in loan face value` : ""}`));
      }
      selected.replaceChildren(measures, el("p", `USAspending lists the recipient as ${award.recipient}. Its award description reads “${award.purpose}”`), actions);
      if (award.id === "9000115916") selected.append(el("p", "The recipient label names Phalaborwa. The award description and DFC’s project summary both identify the use of funds as Brazil nickel. The outlay is a federal reporting field. The reviewed records leave transfers to the operating company and its customer unresolved."));
      if (award.id === "9100000516") selected.append(el("p", "The reported federal outlay equals the loan’s reported subsidy cost. The reviewed record leaves any principal paid to the borrower unresolved."));
      if (award.id === "9000104280") selected.append(el("p", "The award and active-project register classify this as finance. DFC’s original project summary proposed an ordinary-share investment. The executed instrument would resolve that difference."));
      const summaries = {
        "9000104280": "https://www.dfc.gov/sites/default/files/media/documents/9000104280.pdf",
        "9000115916": "https://www.dfc.gov/sites/default/files/media/documents/9000115916.pdf",
        "9000116135": "https://www.dfc.gov/sites/default/files/media/documents/9000116135.pdf",
      };
      sourceLinks(selected, [["USAspending award and transactions", award.source],
        ["DFC active-project register", "https://www.dfc.gov/what-we-do/active-projects"],
        ...(summaries[award.id] ? [["DFC project summary", summaries[award.id]]] : [])]);
    }
    awardPicker.addEventListener("change", selectAward);
    selectAward();
  }

  function drawOwnership() {
    const { ownership, filings } = input;
    const release = "https://sherritt.com/sherritt-announces-interim-financing-with-ad-hoc-group-of-sherritt-noteholders/";
    if (through >= "2026-12-04") {
      output.append(el("p", "Sherritt named Robert Morris as the noteholders’ nominee on December 4 and described him as a former co-managing director of TechMet–Mercuria. His prior role gives us a documented connection to follow. His current ownership and financial exposure remain unresolved."));
      sourceLinks(output, [["Sherritt’s financing announcement", release]]);
    }
    const snapshots = [
      ["2025-05-02", "May 2025, corrected register", ownership.may25_techmet, ownership.may25_total, data.may25_share_pct, "replacement-confirmation-2025", 9],
      ["2025-12-31", "December 2025, audited reconciliation", data.dec25_techmet, ownership.dec25_total, data.dec25_share_pct, "accounts-2025", 62],
      ["2026-05-02", "May 2026, original register", ownership.may26_techmet, ownership.original_may26_total, 100 * ownership.may26_techmet / ownership.original_may26_total, "original-confirmation-2026", 9],
      ["2026-05-02", "May 2026, corrected register", ownership.may26_techmet, ownership.may26_total, data.may26_share_pct, "replacement-confirmation-2026", 9],
    ].filter((row) => filings[row[5]].published <= through);
    if (snapshots.length) {
      const [dateField, date] = autoSelect("Share register or account date", snapshots.map((row) => [row[5], row[1]]));
      date.value = snapshots.at(-1)[5];
      const selected = el("div");
      const selectSnapshot = () => {
        const [day, , shares, total, percent, filing, page] = snapshots.find((row) => row[5] === date.value);
        const measures = el("dl", null, "ce-auto-trade-windows");
        autoMeasure(measures, "TechMet ordinary shares", number.format(shares));
        autoMeasure(measures, "Ordinary shares outstanding", number.format(total));
        autoMeasure(measures, "TechMet share of ordinary stock", `${decimal.format(percent)}%`);
        selected.replaceChildren(el("p", `Position at ${filingDate(day)}. The selected filing was published ${filingDate(filings[filing].published)}.`),
          measures, shareBar(shares, total));
        sourceLinks(selected, [["Read the selected Companies House filing", `${filings[filing].url}#page=${page}`]]);
      };
      date.addEventListener("change", selectSnapshot);
      selectSnapshot();
      output.append(dateField, selected);
    }
    if (filings["accounts-2024"].published <= through) {
      output.append(el("p", `The 2024 accounts report about ${money(ownership.sales_rounded)} in nickel sales from Brazilian Nickel’s Piauí subsidiary to TechMet–Mercuria and a ${money(ownership.receivable)} receivable. The reported price used 65% of final nickel content and a London Metal Exchange benchmark. The filing leaves cash collection and the customer’s resale margin open.`));
      sourceLinks(output, [["2024 accounts, note 27", `${filings["accounts-2024"].url}#page=70`]]);
    }
    if (filings["accounts-2025"].published <= through) {
      output.append(el("p", `The 2025 accounts report a ${money(ownership.closing_loan)} TechMet convertible loan balance and no finished-product sales. The loan reconciles from ${money(ownership.opening_loan)} at opening, plus ${money(ownership.new_financing)} in new financing and ${money(ownership.accrued_interest)} in accrued accounting interest, less ${money(ownership.converted)} converted to shares. The January warrants produced ${number.format(ownership.warrant_shares)} shares for approximately ${money(Math.round(data.warrant_cash_cents / 100) * 100)}.`),
        el("p", `The November 2025 allotment form records ${number.format(ownership.nov25_sh01_total)} total shares. The audited December schedule records ${number.format(ownership.dec25_total)}. The December percentage uses the audited year-end base.`));
      sourceLinks(output, [["2025 accounts, related-party notes", `${filings["accounts-2025"].url}#page=62`],
        ["January allotment", filings["allotment-2026-01-30"].url]]);
    }
  }

  function drawMarket() {
    const events = input.events.filter((event) => event.date <= through);
    const [eventField, eventPicker] = autoSelect("London trading event", events.map((event) => [event.date, event.label]));
    const [baseField, baseline] = autoSelect("Compare earlier full sessions", [
      ["0", "20 sessions"], ["1", "40 sessions"], ["2", "All available sessions since August 17"],
    ]);
    const selected = el("div");
    output.append(eventField, baseField, selected);
    function selectEvent() {
      const index = points.findIndex((row) => row.date === eventPicker.value);
      const point = points[index];
      const range = points.slice(Math.max(0, index - 3), index + 4).filter((row) => row.date <= through);
      const largest = Math.max(...range.map((row) => row.volume));
      const rank = point.ranks[Number(baseline.value)];
      const measures = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(measures, "Rainbow close and daily return", `${decimal.format(point.close / 10000)}p · ${signed.format(point.raw_pct)}%`);
      autoMeasure(measures, "Return less FTSE 100", `${signed.format(point.relative_pp)} percentage points`);
      autoMeasure(measures, "Shares and volume rank", `${number.format(point.volume)} · rank ${rank.higher + 1} of ${rank.observations + 1}${rank.tied ? ` (${rank.tied} ties)` : ""}`);
      const bars = el("div", null, "ce-glencore-spark");
      bars.style.gridTemplateColumns = `repeat(${range.length}, minmax(0, 1fr))`;
      bars.setAttribute("aria-hidden", "true");
      for (const row of range) {
        const bar = el("span");
        bar.style.blockSize = `${100 * row.volume / largest}%`;
        if (row.date === point.date) bar.dataset.selected = "true";
        bars.append(bar);
      }
      const labels = el("div", null, "ce-glencore-spark-labels");
      labels.append(el("span", formatDay(range[0].date)), el("strong", formatDay(point.date)), el("span", formatDay(range.at(-1).date)));
      const details = el("details", null, "ce-chart-table");
      const sessions = el("ul");
      for (const row of range) sessions.append(el("li", `${filingDate(row.date)} · ${decimal.format(row.close / 10000)}p · ${number.format(row.volume)} shares${row.shortened ? " · shortened session" : ""}`));
      details.append(el("summary", "Read each plotted session"), sessions);
      selected.replaceChildren(measures, bars, labels, details, el("p", "The volume rank compares earlier full sessions. The market comparison subtracts the same-day FTSE 100 return from Rainbow’s close-to-close return. Public daily bars leave order timing and trader identity unresolved."));
      if (point.date === "2026-12-29") selected.append(el("p", "London was closed December 28. The prior close came from the shortened December 24 session. This calendar comparison leaves any connection between the strike and Rainbow’s trading open."));
      sourceLinks(selected, [["Rainbow price history", "https://finance.yahoo.com/quote/RBW.L/history/"],
        ["FTSE 100 history", "https://finance.yahoo.com/quote/%5EFTSE/history/"],
        ["London trading calendar", "https://www.londonstockexchange.com/en/resources/markets-products/business-days?pId=MjQ3"],
        ["Issuer study release, dated on the RNS feed", "https://www.investegate.co.uk/company/RBW?page=1"],
        ["Issuer study, investment option on page 14", "https://www.rainbowrareearths.com/wp-content/uploads/2026/12/2026.12-Rainbow-PFS-Presentation-FINAL.pdf#page=14"]]);
    }
    eventPicker.addEventListener("change", selectEvent);
    baseline.addEventListener("change", selectEvent);
    selectEvent();
  }
  function draw() {
    output.replaceChildren();
    if (view.value === "awards") drawAwards();
    else if (view.value === "ownership") drawOwnership();
    else drawMarket();
  }
  view.addEventListener("change", draw);
  draw();
  if (through >= "2026-12-04") {
    const links = el("div", null, "ce-audit-sources");
    const path = el("a", "Trace Sherritt’s connection to the Piauí nickel sale");
    path.href = "?" + new URLSearchParams({ case: "all", entity: "sherritt", to: "piaui-nickel-metais", through });
    links.append(path);
    section.append(links);
  }
  if (through >= input.as_of) sourceLinks(section, [["Download the Blood audit and inputs", resource + "techmet-finance.json"]]);
  container.append(section);
}

function renderVaultCredit(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vault-credit");
  const heading = el("h3", "Project Vault’s loan, suppliers and safeguards");
  heading.id = "ce-vault-credit";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  if (!data) {
    section.append(el("p", "EXIM posted the first board agenda in this audit on January 23, 2026."));
    container.append(section);
    return;
  }
  const { input } = data;
  const anchor = (key, page) => vaultSources[key] + (page ? `#page=${page}` : "");
  const vaultSources = {
    board: "https://www.exim.gov/news/minutes/board-meeting-minutes-2026-02-02",
    loan: "https://www.exim.gov/news/project-vault",
    register: "https://catalog.data.gov/dataset/authorizations-from-10-01-2006-thru-06-30-2025",
    annual: "https://img.exim.gov/s3fs-public/reports/annual/exim-fy-2026-amr-final_signed.pdf",
    counsel: "https://www.davispolk.com/experience/exim-11-7-billion-u-s-strategic-minerals-and-metals-vault-program",
    officer: "https://www.exim.gov/leadership-governance/leadership/officers/john-jovanovic",
    house: "https://www.govinfo.gov/content/pkg/CHRG-119hhrg64107/pdf/CHRG-119hhrg64107.pdf",
    senate: "https://www.banking.senate.gov/imo/media/doc/jovanovic_resptowarrenqfrs1.pdf",
    warren: "https://www.banking.senate.gov/imo/media/doc/20260612lettertoeximpresidentjovanovicreqfrs.pdf",
    law: "https://www.govinfo.gov/content/pkg/BILLS-119s5985enr/html/BILLS-119s5985enr.htm",
    signature: "https://www.govinfo.gov/bulkdata/BILLSTATUS/119/s/BILLSTATUS-119s5985.xml",
  };
  const options = [["loan", "Federal loan and first borrowing"]];
  if (through >= "2026-02-02") options.push(["oversight", "Supplier selection and oversight"]);
  if (through >= input.market_event) options.push(["market", "Glencore trading"]);
  if (through >= input.enacted) options.push(["law", "New EXIM ownership rule"]);
  const [viewField, view] = autoSelect("Project Vault research view", options);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(viewField);
  const output = el("div");
  section.append(controls, output);
  const money = (cents) => disclosureMoney.format(cents / 100);
  const per = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

  function drawLoan() {
    if (through < "2026-02-02") {
      output.append(el("p", "The January 23 agenda lists AP300117 for final approval as a direct loan to a legally independent Delaware entity."));
      sourceLinks(output, [["January 23 agenda", anchor("board")]]);
      return;
    }
    const measures = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(measures, "EXIM’s announced principal ceiling", money(input.reported_principal));
    if (through >= input.counsel_publication) {
      autoMeasure(measures, "First borrowing, per transaction counsel", money(input.initial_borrowing_approx));
      autoMeasure(measures, "Share of announced principal", `${data.first_borrowing_pct_of_principal}%`);
      output.append(el("p", `Davis Polk says VaultCo borrowed the money at closing to make term loans to Glencore Ltd. and Mercuria Metals America, LLC. The adviser describes about ${money(input.private_structure_approx)} in planned private financing. Glencore and Mercuria separately announced commitments of ${money(input.provider_commitments)} each. The amount wired to each trader remains open.`));
      sourceLinks(output, [["Davis Polk’s closing account", anchor("counsel")],
        ["Glencore’s commitment", "https://www.glencore.com/media-and-insights/news/glencore-partners-with-us-exim-bank-to-build-strategic-minerals-reserve-fund"],
        ["Mercuria’s commitment", "https://mercuria.com/mercuria-commits-500-million-to-vaultco-u-s-critical-mineral-stockpile-in-partnership-with-the-u-s-export-import-bank/"]]);
    }
    output.prepend(measures);
    if (through >= input.dataset_updated) {
      const [rowField, picker] = autoSelect("Agency authorization record", input.register.map((row) => [row.id, row.id]));
      const line = el("div");
      const showRow = () => {
        const row = input.register.find(({ id }) => id === picker.value);
        const stats = el("dl", null, "ce-auto-trade-windows");
        autoMeasure(stats, "Approved amount field", money(row.approved));
        autoMeasure(stats, "Disbursed amount field", money(row.disbursed));
        autoMeasure(stats, "Undisbursed exposure field", money(row.undisbursed));
        line.replaceChildren(stats, el("p", `Both entries use deal ${input.deal}. The operative date field is ${filingDate(row.effective)}. The catalog describes decisions through ${filingDate(input.decision_coverage_ends)} and dates the edition ${filingDate(input.dataset_updated)}. The dataset leaves the balance after the initial closing unresolved.`));
      };
      picker.addEventListener("change", showRow);
      showRow();
      output.append(rowField, line);
      sourceLinks(output, [["EXIM transaction dataset and field definitions", anchor("register")]]);
    }
    if (through >= input.as_of) {
      output.append(el("p", `The two rows total ${money(data.paired_approval_fields)}. EXIM’s annual report gives the same potential total including interest and fees, yet prints an addition of ${money(input.printed_annual_addition)}. The addition implied by its own totals is ${money(data.annual_total_excess_over_principal)}. The executed agreement and credit ledger would resolve the terms and actual draw balance.`));
      sourceLinks(output, [["FY2026 EXIM report, page 13 and footnote 7", anchor("annual", 15)]]);
    }
    sourceLinks(output, [["EXIM’s first approval announcement", anchor("loan")], ["Board agenda, item 5", anchor("board")]]);
  }

  function drawOversight() {
    output.append(el("p", "EXIM named Hartree, Mercuria and Traxys as suppliers on February 2. Its own biography identifies EXIM President John Jovanovic as a former investment director at Mercuria."));
    sourceLinks(output, [["Initial supplier announcement", anchor("loan")], ["Jovanovic’s EXIM biography", anchor("officer")]]);
    if (through >= "2026-06-12") {
      output.append(el("p", "Senate questions asked for the loan terms and whether EXIM could withdraw financing if Vault violated binding anti-corruption rules. Jovanovic invited specific document requests and described general compliance procedures. The written response does not identify a withdrawal clause."));
      sourceLinks(output, [["Senate written responses, pages 7–9", anchor("senate", 7)], ["Warren’s June follow-up, page 4", anchor("warren", 4)]]);
    }
    if (through >= input.as_of) {
      output.append(el("p", "House questions asked whether the suppliers competed for the work, whether Jovanovic took part in selecting Mercuria, and whether he formally recused. His answer says he followed applicable ethics and recusal obligations. It leaves the selection procedure, personal role and existence of a formal recusal unresolved."));
      sourceLinks(output, [["House questions and response, printed pages 71–72", anchor("house", 75)]]);
      const washington = el("a", "Trace Washburne’s connection to the former Mercuria executive");
      washington.href = "?" + new URLSearchParams({ case: "all", entity: "ray-washburne", to: "mercuria", through });
      output.append(el("p", "At the House hearing Jovanovic also described Ray Washburne, the founder of Gillon Capital, as a friend. The public records leave any VaultCo role or financial interest for Washburne unresolved."), washington);
    }
  }

  function drawMarket() {
    const [baseField, baseline] = autoSelect("Earlier London sessions", [
      ["0", "20 sessions"], ["1", "40 sessions"], ["2", "All available sessions since June 1"],
    ]);
    const index = data.market_points.findIndex((row) => row.date === input.market_event);
    const visible = data.market_points.slice(index - 3, index + 4).filter((row) => row.date <= through);
    const largest = Math.max(...visible.map((row) => row.volume));
    const [sessionField, session] = autoSelect("Glencore trading session", visible.map((row) => [row.date, filingDate(row.date)]));
    session.value = input.market_event;
    const measures = el("dl", null, "ce-auto-trade-windows");
    measures.setAttribute("aria-live", "polite");
    const bars = el("div", null, "ce-glencore-spark");
    bars.style.gridTemplateColumns = `repeat(${visible.length}, minmax(0, 1fr))`;
    bars.setAttribute("aria-hidden", "true");
    const labels = el("div", null, "ce-glencore-spark-labels");
    const selectedLabel = el("strong");
    labels.append(el("span", formatDay(visible[0].date)), selectedLabel, el("span", formatDay(visible.at(-1).date)));
    const details = el("details", null, "ce-chart-table");
    const sessions = el("ul");
    for (const row of visible) {
      const bar = el("span");
      bar.style.blockSize = `${100 * row.volume / largest}%`;
      bar.dataset.session = row.date;
      bars.append(bar);
      sessions.append(el("li", `${filingDate(row.date)} · ${(row.close / 10000).toFixed(2)}p · ${number.format(row.volume)} shares`));
    }
    details.append(el("summary", "Glencore prices and volume by session"), sessions);
    function draw() {
      const point = visible.find((row) => row.date === session.value);
      const rank = point.ranks[Number(baseline.value)];
      measures.replaceChildren();
      selectedLabel.textContent = formatDay(point.date);
      for (const mark of bars.children) {
        if (mark.dataset.session === point.date) mark.dataset.selected = "true";
        else delete mark.dataset.selected;
      }
      autoMeasure(measures, "Glencore close and daily return", `${(point.close / 10000).toFixed(2)}p · ${per.format(point.raw_pct)}%`);
      autoMeasure(measures, "Return less FTSE 100", `${per.format(point.relative_pp)} percentage points`);
      autoMeasure(measures, "Shares and volume rank", `${number.format(point.volume)} · rank ${rank.higher + 1} of ${rank.observations + 1}`);
    }
    baseline.addEventListener("change", draw);
    session.addEventListener("change", draw);
    draw();
    const selectors = el("div", null, "ce-auto-controls");
    selectors.append(sessionField, baseField);
    output.append(selectors, measures, bars, labels, details, el("p", "Glencore reported the VaultCo deal on September 23. After London closed the previous day, Nth Cycle announced a separate Glencore term sheet with projected offtake over $1 billion. Kensington filed it with the SEC that evening. Daily bars leave the price effect of each disclosure and the identities of traders unresolved."));
    sourceLinks(output, [["Glencore release", "https://www.glencore.com/media-and-insights/news/glencore-partners-with-us-exim-bank-to-build-strategic-minerals-reserve-fund"],
      ["September 22 Form 425", "https://www.sec.gov/Archives/edgar/data/2102713/000119312526397915/d159150d425.htm"],
      ["London price and volume", "https://finance.yahoo.com/quote/GLEN.L/history/"], ["FTSE 100 history", "https://finance.yahoo.com/quote/%5EFTSE/history/"]]);
  }

  function drawLaw() {
    const [dateField, date] = autoSelect("Hypothetical authorization date", [
      ["2026-02-02", "February 2, 2026 · original Vault authorization"],
      ["2027-03-29", "March 29, 2027"], [input.first_covered_date, "March 30, 2027"],
    ]);
    const [interestField, interest] = autoSelect("Hypothetical covered individual’s stake", [
      ["dollars", "$350,000, below 20% of the class"],
      ["votes", "20% of the class, below $350,000"],
      ["below", "Below both thresholds"], ["listed", "$350,000 in an S&P 500 company, below 20%"],
      ["fund", "Interest held through an excepted investment fund"],
    ]);
    const result = el("p");
    result.setAttribute("aria-live", "polite");
    function draw() {
      if (date.value < input.first_covered_date) {
        result.textContent = `Section 317’s new prohibition excludes authorizations before ${filingDate(input.first_covered_date)}.`;
      } else if (interest.value === "dollars" || interest.value === "votes") {
        result.textContent = "The scenario meets the significant-interest test. Under these assumptions, §317 prohibits EXIM assistance.";
      } else if (interest.value === "listed") {
        result.textContent = "The S&P 500 exception applies to the dollar test. The separate 20% test still applies to the class.";
      } else {
        result.textContent = "This scenario does not meet the significant-interest test in §317.";
      }
    }
    date.addEventListener("change", draw);
    interest.addEventListener("change", draw);
    draw();
    const choices = el("div", null, "ce-auto-controls");
    choices.append(dateField, interestField);
    output.append(el("p", "This screen assumes a transaction requiring Board approval and a covered individual’s interest in the applicant or relevant exporter or importer. The screen applies the stated thresholds and holding exceptions. The law also has a specific recusal exception for relatives of certain Cabinet-level officials."),
      choices, result, el("p", `The signed bill starts this rule ${input.law_delay_days} days after enactment. A later amendment, new loan or new authorization requires its own record and date.`));
    sourceLinks(output, [["Enrolled text, §317", anchor("law")], ["Official date of signature", anchor("signature")]]);
  }

  function draw() {
    output.replaceChildren();
    if (view.value === "loan") drawLoan();
    else if (view.value === "oversight") drawOversight();
    else if (view.value === "market") drawMarket();
    else drawLaw();
  }
  view.addEventListener("change", draw);
  draw();
  if (through >= input.counsel_publication) {
    const graphLinks = el("div", null, "ce-audit-sources");
    const graph = el("a", "Trace EXIM financing to Mercuria Metals America");
    graph.href = "?" + new URLSearchParams({ case: "drc", entity: "us-export-import-bank", to: "mercuria-metals-america", through });
    graphLinks.append(graph);
    section.append(graphLinks);
  }
  if (through >= input.as_of) sourceLinks(section, [["Download the Blood audit", resource + "vault-credit.json"]]);
  container.append(section);
}

function renderXwellAwards(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-xwell-awards");
  const heading = el("h3", "Who received money at XpresTest?");
  heading.id = "ce-xwell-awards";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);

  if (!data) {
    section.append(el("p", "This analysis was unavailable by the selected date."));
    return;
  }

  const cents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const usd = (value) => cents.format(value / 100);
  const signed = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: "exceptZero" });
  const point = (value) => signed.format(value);
  const { company, awards, markets, as_of: asOf } = data;
  const visibleMarkets = markets.filter(({ event }) => event.first_session <= through);
  const choices = [
    ...(through >= asOf ? [["awards", "Federal obligations and outlays"]] : []),
    ...(through >= "2026-02-25" ? [["payments", "Equity and company payments"]] : []),
    ...(visibleMarkets.length ? [["market", "Trading around public disclosures"]] : []),
  ];
  const [field, selected] = autoSelect("XpresTest research view", choices);
  const viewControl = el("div", null, "ce-auto-controls");
  viewControl.append(field);
  const body = el("div");
  section.append(viewControl, body);

  function graphLink(parent, label, entity, item) {
    const link = el("a", label);
    const params = new URLSearchParams({ case: "xwell", entity, item, through });
    link.href = "?" + params + "#ce-explorer";
    const line = el("p");
    line.append(link);
    parent.append(line);
  }

  function showAwards() {
    const [awardField, awardSelect] = autoSelect("Federal instrument", awards.map(({ id, label }) => [id, label]));
    const awardControl = el("div", null, "ce-auto-controls");
    awardControl.append(awardField);
    const details = el("div");
    body.append(el("p", `USAspending recorded ${usd(data.total_obligation_cents)} in obligations across these two awards as of ${filingDate(asOf)}.`), awardControl, details);
    function showInstrument() {
      const award = awards.find(({ id }) => id === awardSelect.value);
      const cdc = award === awards[0];
      const figures = el("dl", null, "ce-audit-figures");
      autoMeasure(figures, "Federal obligations", usd(award.obligation_cents));
      autoMeasure(figures, "Reported award outlays", award.outlay_cents == null ? "Unreported in this snapshot" : usd(award.outlay_cents));
      if (cdc) autoMeasure(figures, "Obligated before the November option", usd(data.cdc_preoption_cents));
      const history = el("dl", null, "ce-audit-figures");
      for (const action of award.actions) {
        autoMeasure(history, `${filingDate(action.date)} · ${action.label.toLowerCase()}`, usd(action.cents));
      }
      details.replaceChildren(figures, el("h4", "Dated award actions"), history);
      details.append(el("p", cdc
        ? "CDC used a sole-source urgency justification and recorded one offer. The November 6 action exercised an option and added $16.72 million."
        : "The State Department told ProPublica it selected XpresTest through competition. The award snapshot records no outlay amount."));
      sourceLinks(details, [[cdc ? "CDC contract record" : "State Department assistance record", award.url]]);
      if (cdc) sourceLinks(details, [["Sole-source justification", "https://sam.gov/opp/a78529b71ad5492da7ff65f053b4daed/view"]]);
      graphLink(details, "View this award in the 3D evidence graph", "xprestest", cdc ? "xwell-cdc-payments" : "xwell-state-funding");
    }
    awardSelect.addEventListener("change", showInstrument);
    showInstrument();
  }

  function showPayments() {
    const figures = el("dl", null, "ce-audit-figures");
    if (through >= "2026-11-23") {
      autoMeasure(figures, "XWELL placement gross", usd(company.placement_gross_cents));
      autoMeasure(figures, "Dominari base fee at the disclosed rate", usd(data.placement_fee_cents));
      autoMeasure(figures, "Expense allowance at the disclosed rate", usd(data.placement_allowance_cents));
      autoMeasure(figures, "Commission cash paid through September", usd(company.commission_paid_cents));
      autoMeasure(figures, "Commission expense through September", usd(company.commission_expense_cents));
    }
    if (through >= "2026-10-08") {
      for (const row of company.named_repurchases) autoMeasure(figures, row.name + " · gross repurchase consideration", usd(row.gross_cents));
      autoMeasure(figures, "Named gross repurchase consideration", usd(data.named_repurchase_gross_cents));
    }
    if (through >= "2026-12-21") {
      autoMeasure(figures, "Combined sale base price", usd(company.base_sale_cents));
      autoMeasure(figures, "Held in escrow", usd(company.escrow_cents));
    }
    body.append(el("p", "Dominari’s placement agreement called for an 8% cash fee, a 1% expense allowance and warrants. The published terms describe compensation to the placement agent."));
    if (figures.childElementCount) body.append(figures);
    if (through >= "2026-10-08") {
      body.append(el("p", "The October 8 filing describes about $2.7 million in aggregate cash and dates the repurchase October 8. The proxy gives October 5. The October disclosures leave cash by holder unspecified."));
    }
    if (through >= "2026-11-23") {
      body.append(el("p", "October amendments made certain prior commissions repayable. Individual net commission receipts remain undisclosed."));
    }
    if (through >= "2026-11-09") {
      body.append(el("p", "The Trump brothers’ spokesperson acknowledged passive investments in a fund that invested in XWELL and denied involvement in the award process. Individual allocations and distributions remain undisclosed."));
    }
    const sec = "https://www.sec.gov/Archives/edgar/data/1410428/";
    sourceLinks(body, [["Placement terms", sec + "000110465926019431/tm267239d1_ex10-3.htm"],
      ...(through >= "2026-10-08" ? [["October 8-K", sec + "000110465926114456/tm2621012d3_8k.htm"],
        ["October proxy", sec + "000110465926114457/tm2621012d2_def14a.htm"]] : []),
      ...(through >= "2026-11-23" ? [["September 10-Q", sec + "000110465926131163/xwel-20260930x10q.htm"]] : []),
      ...(through >= "2026-12-21" ? [["Sale closing", sec + "000110465926139730/tm2632453d1_8k.htm"]] : [])]);
    graphLink(body, "Trace Dominari’s placement role in 3D", "dominari-securities", "xwell-placement-edge");

    const settlement = company.repurchase_settlement;
    if (through >= settlement.published) {
      const repurchase = el("dl", null, "ce-audit-figures");
      autoMeasure(repurchase, "Reported gross repurchase consideration", usd(settlement.reported_gross_cents));
      autoMeasure(repurchase, "Cash used for repurchases", usd(settlement.cash_cents));
      autoMeasure(repurchase, "Commission offset", usd(settlement.commission_offset_cents));
      autoMeasure(repurchase, "Rounding difference", usd(data.repurchase_rounding_difference_cents));
      const sale = el("dl", null, "ce-audit-figures");
      autoMeasure(sale, "Estimated sale cash proceeds", usd(company.estimated_cash_proceeds_cents));
      autoMeasure(sale, "Closing cash transferred to buyer", usd(settlement.closing_cash_transfer_cents));
      autoMeasure(sale, "Pro forma net increase in cash", usd(settlement.net_pro_forma_cash_increase_cents));
      body.append(el("h4", "How XWELL settled the share repurchase"), repurchase,
        el("p", `The December exhibit dates the repurchase ${filingDate(settlement.repurchase_date)} and reports amounts rounded to thousands. The commission offset settled commissions due back to XWELL. Cash and offsets by holder remain undisclosed.`),
        el("h4", "How XWELL estimated the sale’s effect on cash"), sale,
        el("p", "The estimate deducts both the closing cash transferred to the buyer and the cash used for repurchases from estimated sale cash proceeds."));
      sourceLinks(body, [["December SEC exhibit, Note 1(A), (b), (d) and (f)", settlement.url]]);
      graphLink(body, "View the settlement disclosure in the 3D evidence graph", "xprestest", "xwell-rsa-settlement-edge");
    }
  }

  function showMarket() {
    const [eventField, eventSelect] = autoSelect("Public disclosure", visibleMarkets.map(({ event }) => [event.id, event.label]));
    const [horizonField, horizonSelect] = autoSelect("Trading sessions", []);
    const details = el("div");
    details.setAttribute("aria-live", "polite");
    const form = el("div", null, "ce-auto-controls");
    form.append(eventField, horizonField);
    body.append(form, details);
    eventSelect.value = visibleMarkets.at(-1).event.id;
    function marketChart(windows, chosen) {
      const values = windows.flatMap(({ actual_pct, expected_pct }) => [actual_pct, expected_pct]);
      const low = Math.min(0, ...values);
      const high = Math.max(0, ...values);
      const padding = Math.max(1, (high - low) * 0.12);
      const y = (value) => 112 - (value - low + padding) * 90 / (high - low + 2 * padding);
      const x = (step) => 54 + 300 * step / windows.length;
      const graphic = svg("svg", { viewBox: "0 0 374 151", role: "img",
        "aria-label": `Cumulative XWEL and benchmark returns through ${chosen.horizon} trading ${chosen.horizon === 1 ? "session" : "sessions"}. Selected values are listed above.` });
      graphic.append(svg("line", { x1: x(0), y1: y(0), x2: x(windows.length), y2: y(0), class: "ce-axis-rule" }),
        svg("text", { x: 10, y: y(0) + 4 }, "0%"),
        svg("line", { x1: x(chosen.horizon), y1: 19, x2: x(chosen.horizon), y2: 116, class: "ce-axis-rule" }),
        svg("text", { x: x(0), y: 137, "text-anchor": "middle" }, "Prior close"));
      for (const window of windows) {
        graphic.append(svg("text", { x: x(window.horizon), y: 137, "text-anchor": "middle" }, `Day ${window.horizon}`));
      }
      for (const [key, style] of [["actual_pct", "ce-chart-observed"], ["expected_pct", "ce-chart-forecast"]]) {
        const coords = [`${x(0)},${y(0)}`, ...windows.map((window) => `${x(window.horizon)},${y(window[key])}`)];
        graphic.append(svg("polyline", { points: coords.join(" "), class: style }),
          svg("circle", { cx: x(chosen.horizon), cy: y(chosen[key]), r: 4, class: style }));
      }
      const frame = el("figure", null, "ce-chart ce-xwell-event-chart");
      frame.append(graphic, el("figcaption", "Solid line shows XWEL. Dashed line shows the IWM and SPY model."));
      return frame;
    }
    function drawMarket() {
      const row = visibleMarkets.find(({ event }) => event.id === eventSelect.value);
      const windows = row.windows.filter(({ end_date }) => end_date <= through);
      const result = windows.find(({ horizon }) => String(horizon) === horizonSelect.value);
      const figures = el("dl", null, "ce-audit-figures");
      autoMeasure(figures, "XWEL return", point(result.actual_pct) + "%");
      autoMeasure(figures, "IWM and SPY model", point(result.expected_pct) + "%");
      autoMeasure(figures, "Difference", point(result.difference_pp) + " percentage points");
      autoMeasure(figures, "Earlier absolute gaps at least this large", `${result.earlier_at_least} of ${result.earlier_count}`);
      autoMeasure(figures, "First session volume vs prior 20-session median", row.first_volume_multiple.toFixed(2) + "×");
      details.replaceChildren(el("p", row.event.published + ". " + row.event.detail), figures, marketChart(windows, result),
        el("p", `The window ends ${filingDate(result.end_date)}. The 60-session model was fitted through ${filingDate(row.last_fit)} and conditioned on the observed ETF returns. Earlier windows can overlap. Daily bars give neither trade attribution nor causal effects.`));
      sourceLinks(details, [["Disclosure source", row.event.url]]);
    }
    function chooseEvent() {
      const row = visibleMarkets.find(({ event }) => event.id === eventSelect.value);
      horizonSelect.replaceChildren(...row.windows.filter(({ end_date }) => end_date <= through)
        .map(({ horizon }) => new Option(horizon === 1 ? "1 session" : `${horizon} sessions`, horizon)));
      drawMarket();
    }
    eventSelect.addEventListener("change", chooseEvent);
    horizonSelect.addEventListener("change", drawMarket);
    chooseEvent();
    if (through >= asOf) {
      body.append(el("p", "The Polymarket searches and Kalshi series snapshot found broader Ebola questions. The returned titles included no contract naming XWELL or XpresTest."));
    }
  }

  function show() {
    body.replaceChildren();
    if (selected.value === "awards") showAwards();
    else if (selected.value === "payments") showPayments();
    else showMarket();
  }
  selected.addEventListener("change", show);
  show();
  if (through >= asOf) sourceLinks(section, [["Download the Blood results", resource + "xwell-award-audit.json"],
    ["Download the Blood reproduction package", resource + "xwell-award-reproduction.zip"]]);
}

function renderHadrianFinancing(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-hadrian-financing");
  const heading = el("h3", "What did Hadrian receive?");
  heading.id = "ce-hadrian-financing";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (!data) {
    section.append(el("p", "This analysis was unavailable by the selected date."));
    return;
  }
  const { input } = data;
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const quote = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const holdings = input.holdings.filter((row) => row.published <= through);
  const events = input.events.filter((row) => row.date <= through && row.session <= through);
  const choices = [
    ["funding", "Public financing"],
    ["offerings", "Private offerings and filings"],
    ...(holdings.length ? [["holdings", "Reported portfolio holdings"]] : []),
    ...(events.length ? [["market", "Trade around an announcement"]] : []),
    ...(through >= input.as_of ? [["catalogs", "Prediction-market coverage"]] : []),
  ];
  const [field, view] = autoSelect("Hadrian research view", choices);
  const output = el("div");
  section.append(field, output);

  function graphLink(label, entity) {
    const p = el("p");
    const link = el("a", label);
    link.href = "?" + new URLSearchParams({ case: "hadrian", entity, to: "hadrian-automation", through });
    p.append(link);
    return p;
  }

  function showFunding() {
    if (through < input.award.signed) {
      output.append(el("p", "The first public award in this review was announced March 17, 2026."));
      return;
    }
    const { award, navy } = input;
    const [publicField, instrument] = autoSelect("Public financing record", [
      ["army", "Army contract"],
      ...(through >= navy.announced ? [["navy", "Navy program"]] : []),
      ...(through >= "2026-11-24" ? [["loan", "Reported Pentagon loan"]] : []),
    ]);
    const body = el("div");
    function showInstrument() {
      body.replaceChildren();
      if (instrument.value === "army") {
        if (through < input.as_of) {
          body.append(el("p", "The Army announced a $39.2 million initial obligation at $80 million cumulative face value on March 17. The transaction-by-transaction comparison uses the January 1 USAspending snapshot."));
          sourceLinks(body, [["Army contract announcement", award.release]]);
          return;
        }
        const [actionField, action] = autoSelect("Army contract action", award.actions.map((item, index) => [
          String(index), `${filingDate(item.date)} · ${item.label}`,
        ]));
        action.value = String(award.actions.length - 1);
        const amounts = el("dl", null, "ce-auto-trade-windows");
        amounts.setAttribute("aria-live", "polite");
        function balance() {
          const index = Number(action.value);
          const change = award.actions[index];
          amounts.replaceChildren();
          autoMeasure(amounts, "Change in obligation", usd.format(change.cents / 100));
          autoMeasure(amounts, "Cumulative obligation", usd.format(data.balance_path_cents[index] / 100));
        }
        action.addEventListener("change", balance);
        balance();
        body.append(actionField, amounts, el("p",
          `Four transactions reconcile to ${usd.format(award.committed / 100)} in obligations. The March notice gave ${usd.format(award.initial_face)} as cumulative face value. September’s ${usd.format(data.gross_reductions_cents / 100)} reduction and matching addition cancel in the final balance. USAspending records one offer and no linked outlay accounts. Actual payments remain unverified.`));
        sourceLinks(body, [["Federal award and action history", award.url], ["March 17 contract notice", award.release]]);
      } else if (instrument.value === "navy") {
        const amounts = el("dl", null, "ce-auto-trade-windows");
        autoMeasure(amounts, "Announced Navy program", usd.format(navy.public));
        autoMeasure(amounts, "Announced private capital", usd.format(navy.private));
        autoMeasure(amounts, "Navy share of announced amounts", `${data.navy_public_percent}%`);
        body.append(amounts);
        if (through >= navy.company_discussion) {
          body.append(el("p", "Hadrian says it signed the agreement in June and tied government payments to deliverables. The January 1 recipient search did not identify the Navy instrument or a payment record."));
          sourceLinks(body, [["Hadrian’s December update", navy.company_url]]);
        }
        sourceLinks(body, [["Navy announcement", navy.url]]);
      } else {
        const item = input.financing.find((row) => row.date === "2026-11-24");
        body.append(el("p", `ProPublica reported talks about a ${usd.format(item.amount)} loan. The Pentagon disputed the amount and described early discussions. No signed lending commitment or draw appeared in the records reviewed.`));
        sourceLinks(body, [["ProPublica’s report and the Pentagon response", item.url]]);
      }
    }
    instrument.addEventListener("change", showInstrument);
    showInstrument();
    output.append(publicField, body);
  }

  function showOfferings() {
    const rows = input.financing.filter((row) => row.date <= through && row.date !== "2026-11-24");
    for (const row of rows) {
      const value = row.amount ? usd.format(row.amount) : `${usd.format(row.valuation)} valuation`;
      output.append(el("h4", `${row.label} · ${value}`), el("p", row.detail));
      sourceLinks(output, [["Issuer announcement", row.url]]);
    }
    const offers = input.offers.filter((row) => row.filed <= through);
    if (offers.length) {
      const [offerField, offer] = autoSelect("SEC offering notice", offers.map((row) => [
        row.accession, `${row.entity} · ${filingDate(row.filed)}`,
      ]));
      const detail = el("dl", null, "ce-auto-trade-windows");
      const notice = el("div");
      function showOffer() {
        const row = offers.find((item) => item.accession === offer.value);
        detail.replaceChildren();
        notice.replaceChildren();
        autoMeasure(detail, "Securities sold at filing", `${usd.format(row.sold)} · ${row.investors} investors`);
        autoMeasure(detail, "First sale", filingDate(row.first_sale));
        autoMeasure(detail, "Offering size", row.offered ? usd.format(row.offered) : "Indefinite");
        notice.append(el("p", row.entity === "Hadrian Automation"
          ? "The notice reports securities sold by the issuer as of its filing. The press announcement has its own scope and date."
          : "WCM filed as the issuer of its fund interests. Its sales amount does not identify the fund’s cash paid to Hadrian or 1789 Capital’s allocation."));
        sourceLinks(notice, [["SEC Form D", row.url]]);
      }
      offer.addEventListener("change", showOffer);
      showOffer();
      output.append(offerField, detail, notice);
    }
    if (through >= "2026-01-09") output.append(graphLink("Trace 1789 Capital’s reported participation", "1789-capital"));
  }

  function showHoldings() {
    const [holderField, holder] = autoSelect("Portfolio holder", [...new Set(holdings.map((row) => row.holder))].map((name) => [name, name]));
    const [dateField, date] = autoSelect("Portfolio date", []);
    const details = el("div");
    const controls = el("div", null, "ce-auto-controls");
    controls.append(holderField, dateField);
    function draw() {
      const row = holdings.find((item) => item.holder === holder.value && item.date === date.value);
      const marks = data.marks.find((item) => item.holder === row.holder && item.date === row.date);
      const measures = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(measures, "Carrying value and disclosed cost", `${usd.format(marks.total_mark)} at ${usd.format(marks.total_cost)} cost`);
      autoMeasure(measures, "Carrying value above cost", usd.format(marks.above_cost));
      for (const item of row.positions) {
        autoMeasure(measures, item.label, `${number.format(item.shares)} units · ${usd.format(item.fair_value)} reported value`);
      }
      details.replaceChildren(measures, el("p", `The portfolio date is ${filingDate(row.date)}. The filing became public ${filingDate(row.published)}. These are reported portfolio marks.`));
      if (row.holder === "Trinity Capital" && row.date === "2026-09-30") {
        details.append(el("p", `The mark increased ${usd.format(data.trin_mark_change_qoq)} from June with the same units and cost. September’s holding was about ${data.trin_nav_share_pct.toFixed(2)}% of Trinity’s net assets. EDGAR accepted the filing at ${input.filing_clocks.trinity.slice(11)}.`));
      }
      if (row.holder.startsWith("T. Rowe")) {
        details.append(el("p", `These positions belong to the Science & Technology Fund. The rights line is a separate security from the preferred shares. EDGAR accepted the filing at ${input.filing_clocks.science_technology.slice(11)}.`));
      }
      sourceLinks(details, [["Portfolio filing and schedule", row.url]]);
    }
    function changeHolder() {
      const visible = holdings.filter((row) => row.holder === holder.value);
      date.replaceChildren(...visible.map((row) => new Option(filingDate(row.date), row.date)));
      date.value = visible.at(-1).date;
      draw();
    }
    holder.addEventListener("change", changeHolder);
    date.addEventListener("change", draw);
    changeHolder();
    output.append(controls, details, graphLink("Inspect disclosed ownership links", "trinity-capital"));
  }

  function showMarket() {
    const [stockField, stock] = autoSelect("Public security", [["trin", "TRIN · Trinity Capital"], ["lmt", "LMT · Lockheed Martin"]]);
    const [eventField, event] = autoSelect("Public event", events.map((row) => [row.session, `${formatDay(row.date)} · ${row.label}`]));
    event.value = events.some((row) => row.session === "2026-11-25") ? "2026-11-25" : events.at(-1).session;
    const [rankField, rank] = autoSelect("Previous full sessions", [["0", "20 sessions"], ["1", "60 sessions"], ["2", "All observed sessions"]]);
    rank.value = "1";
    const [dateField, date] = autoSelect("Trading session", []);
    const controls = el("div", null, "ce-auto-controls");
    controls.append(stockField, rankField, dateField);
    const chart = el("div", null, "ce-glencore-spark ce-vulcan-volume");
    chart.setAttribute("role", "group");
    chart.setAttribute("aria-label", "Daily share volume around the selected event");
    const measures = el("dl", null, "ce-auto-trade-windows ce-vulcan-market-measures");
    measures.setAttribute("aria-live", "polite");
    const context = el("div");
    let visible;
    function draw() {
      const row = visible.find((item) => item.date === date.value);
      const selected = row.ranks[Number(rank.value)];
      measures.replaceChildren();
      autoMeasure(measures, "Close and daily return", `${quote.format(row.close / 10000)} · ${signed.format(row.adjusted_pct)}%`);
      autoMeasure(measures, "Daily return less ITA", `${signed.format(row.relative_pp)} percentage points`);
      autoMeasure(measures, "Share volume and rank", `${number.format(row.volume)} shares · rank ${selected.higher + 1} of ${selected.observations + 1}`);
      autoMeasure(measures, "Open versus prior close", `${signed.format(row.gap_pct)}%`);
      for (const bar of chart.children) bar.setAttribute("aria-pressed", String(bar.value === row.date));
    }
    function selectEvent() {
      const tape = data[`${stock.value}_market`];
      const index = tape.findIndex((row) => row.date === event.value);
      visible = tape.slice(Math.max(0, index - 3), index + 4).filter((row) => row.date <= through);
      date.replaceChildren(...visible.map((row) => new Option(filingDate(row.date), row.date)));
      date.value = event.value;
      const max = Math.max(...visible.map((row) => row.volume));
      chart.style.gridTemplateColumns = `repeat(${visible.length}, minmax(0, 1fr))`;
      chart.replaceChildren(...visible.map((row) => {
        const button = el("button");
        button.type = "button";
        button.value = row.date;
        button.setAttribute("aria-label", `${filingDate(row.date)}, ${number.format(row.volume)} shares`);
        const mark = el("span");
        mark.style.blockSize = `${Math.max(4, 100 * row.volume / max)}%`;
        button.append(mark, el("small", row.date.slice(8)));
        button.addEventListener("click", () => { date.value = row.date; draw(); });
        return button;
      }));
      context.replaceChildren();
      const selected = events.find((row) => row.session === event.value);
      const links = [[selected.label, selected.url]];
      if (event.value === "2026-11-24" || event.value === "2026-11-25") {
        context.append(el("p", `On November 24, EDGAR accepted the portfolio filing at ${input.filing_clocks.science_technology.slice(11)}. ProPublica published the loan story at ${input.filing_clocks.loan_report.slice(11)}, after the regular close. November 25 was the first regular session after the story.`));
      }
      if (event.value === "2026-11-04") {
        links.push(["Reuters on the defense-sector selloff after the election", "https://www.investing.com/news/stock-market-news/defense-firms-fall-as-democratic-victory-stokes-fears-of-tighter-pentagon-budget-5000702"]);
      }
      sourceLinks(context, links);
      draw();
    }
    rank.addEventListener("change", draw);
    date.addEventListener("change", draw);
    stock.addEventListener("change", selectEvent);
    event.addEventListener("change", selectEvent);
    selectEvent();
    output.append(eventField, chart, measures, controls, context, el("p",
      "The screen adds reported cash distributions to the daily price returns. Volume ranks use earlier full sessions. Trinity held Hadrian preferred securities. Lockheed separately disclosed a commercial relationship. Daily stock prints leave trader identity, order timing and the cause of each move unresolved."));
    sourceLinks(output, Object.entries(input.charts).map(([key, url]) => [key === "calendar" ? "Equity exchange calendar" : `${key} price history`, url]));
  }

  function showCatalogs() {
    const [venueField, venue] = autoSelect("Prediction-market catalog", [["gamma", "International Polymarket"], ["us", "Polymarket U.S."], ["kalshi", "Kalshi series"]]);
    const rows = el("dl", null, "ce-auto-trade-windows");
    const sources = el("div");
    function draw() {
      rows.replaceChildren();
      sources.replaceChildren();
      if (venue.value !== "kalshi") {
        const catalog = input.coverage[venue.value];
        const eventCount = venue.value === "gamma" ? data.gamma_events_scanned : data.us_events_scanned;
        const marketCount = venue.value === "gamma" ? data.gamma_market_rows_scanned : data.us_markets_scanned;
        autoMeasure(rows, "Event and market rows returned", `${number.format(eventCount)} event rows · ${number.format(marketCount)} market rows`);
        for (const query of new Set(catalog.map((row) => row.query))) {
          const pages = catalog.filter((row) => row.query === query);
          autoMeasure(rows, query, `${pages.length} ${pages.length === 1 ? "page" : "pages"} · ${pages.reduce((sum, row) => sum + row.matches.length, 0)} named matches`);
        }
        sourceLinks(sources, [["Polymarket public search", catalog[0].url]]);
      } else {
        autoMeasure(rows, "Named series matches", `${input.coverage.kalshi.matches.length} of ${number.format(input.coverage.kalshi.series)} series`);
        sourceLinks(sources, [["Kalshi series catalog", input.coverage.kalshi.url]]);
      }
    }
    venue.addEventListener("change", draw);
    draw();
    output.append(venueField, rows, sources, el("p",
      "The January 1 screen checked returned event and market names on both Polymarket exchanges and Kalshi series titles for Hadrian or 1789 Capital. Rows can repeat across queries. Differently named markets and listings outside the results remain untested."));
  }

  const views = { funding: showFunding, offerings: showOfferings, holdings: showHoldings, market: showMarket, catalogs: showCatalogs };
  function show() {
    output.replaceChildren();
    views[view.value]();
  }
  view.addEventListener("change", show);
  show();
  if (through >= input.as_of) sourceLinks(section, [["Download Blood audit JSON", resource + "hadrian-financing.json"]]);
}

function renderVulcanFinancing(data, through, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-vulcan-financing");
  const heading = el("h3", "What did Vulcan and ReElement receive?");
  heading.id = "ce-vulcan-financing";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (!data) {
    section.append(el("p", "This analysis was unavailable by the selected date."));
    return;
  }
  const { input } = data;
  const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const exact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const short = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
  const funding = input.funding.filter((row) => row.known <= through);
  const accounts = input.accounts.map((row, index) => ({ ...row, difference: data.accounts_due_difference[index] }))
    .filter((row) => row.known <= through);
  const forms = input.forms.map((row, index) => ({ ...row, ...data.golden[index] }))
    .filter((row) => row.accepted_et.slice(0, 10) <= through);
  const events = input.events.filter((row) => row.known <= through);
  const options = [
    ...(through >= "2025-11-03" ? [["funding", "Federal and private financing"]] : []),
    ...(input.gao.published <= through ? [["comparison", "How other CHIPS awards changed"]] : []),
    ...(accounts.length ? [["accounts", "AREC’s stake and related balances"]] : []),
    ["market", "AREC trading around public events"],
    ...(input.notice.date <= through ? [["sales", "Golden Properties’ reported sales"]] : []),
  ];
  const [viewField, view] = autoSelect("Vulcan research view", options);
  const output = el("div");
  section.append(viewField, output);
  const graph = el("a", "Trace ReElement’s offtake with Vulcan");
  graph.href = "?" + new URLSearchParams({ case: "vulcan", entity: "reelement-technologies", to: "vulcan-elements", through });
  if (through >= "2025-08-19") {
    const path = el("p");
    path.append(graph);
    section.append(path);
  }
  if (through >= input.as_of) sourceLinks(section, [["Download Blood audit JSON", resource + "vulcan-financing.json"]]);

  function showFunding() {
    const [recipientField, recipient] = autoSelect("Financing recipient", [
      ["all", "Both companies"], ...[...new Set(funding.map((row) => row.recipient))].map((name) => [name, name]),
    ]);
    const list = el("dl", null, "ce-auto-trade-windows");
    const context = el("div");
    function draw() {
      list.replaceChildren();
      context.replaceChildren();
      if (through < "2025-11-21") {
        context.append(el("p", "On November 3 the issuers announced a US$1.4 billion package including proposed OSC loans of US$620 million for Vulcan and US$80 million for ReElement."));
        sourceLinks(context, [["AREC’s November 3 Form 8-K", events.find((row) => row.date === "2025-11-03").url]]);
      }
      for (const row of funding.filter((row) => recipient.value === "all" || row.recipient === recipient.value)) {
        const item = el("div");
        const dd = el("dd");
        dd.append(el("strong", `${short.format(row.dollars)} · ${row.stage}`), el("p", row.detail));
        sourceLinks(dd, [[`Record dated ${filingDate(row.known)}`, row.url]]);
        item.append(el("dt", `${row.recipient} · ${row.label}`), dd);
        list.append(item);
      }
      if (through >= "2026-07-10" && recipient.value !== "Vulcan") {
        context.append(el("p", "Reuters reported on July 10 that ReElement had dropped its $80 million loan request. Its CEO had said the company was relying on private capital. The $25 million Industrial Base Fund investment was announced three days later."));
        sourceLinks(context, [["Reuters on ReElement’s financing decision", input.sources.loan_exit]]);
      }
      if (through >= "2026-12-04" && recipient.value !== "ReElement") {
        context.append(el("p", `ProPublica reported about ${short.format(input.equipment_reported)} of equipment spending against a ${short.format(input.equipment_condition)} condition, a ${short.format(data.equipment_shortfall)} gap. Its reported payment represents ${data.chips_paid_percent}% of the listed award. Trump Jr. and 1789 Capital denied involvement through counsel.`));
        if (through >= "2026-12-15") sourceLinks(context, [["Rep. Gabe Amo’s request for the waiver records", input.sources.letter]]);
      }
      if (through >= input.as_of && recipient.value !== "ReElement") {
        context.append(el("p", `A January 1 prime-recipient search returned ${input.contracts.length} Vulcan contracts totaling ${exact.format(data.contract_cents / 100)} at their listed award amounts. The separate grant and loan searches submitted those company names and returned no rows. The agency’s award announcement and reported Commerce payment come from their own records.`));
        sourceLinks(context, [["USAspending award search endpoint", input.sources.narrow_recipient_search]]);
      }
    }
    recipient.addEventListener("change", draw);
    draw();
    output.append(recipientField, list, context);
  }

  function showComparison() {
    const gao = input.gao;
    const [topicField, topic] = autoSelect("CHIPS comparison", [
      ["payments", "Milestone payments"], ["amendments", "Award amendments"], ["intel", "Intel’s amended terms"],
    ]);
    const detail = el("div");
    function draw() {
      detail.replaceChildren();
      if (topic.value === "payments") {
        const measures = el("dl", null, "ce-auto-trade-windows");
        autoMeasure(measures, "Matched the agreement", `${gao.matches} of ${gao.milestones_paid} payments`);
        autoMeasure(measures, "Below the agreement", `${gao.lower} payments · ${short.format(gao.average_lower_dollars)} lower on average`);
        autoMeasure(measures, "Above the agreement", `${gao.higher} payment · ${short.format(gao.higher_dollars)} higher`);
        detail.append(measures, el("p", `${data.chips_adjusted_pct}% of the milestone payments differed from the amounts in the agreements. GAO reviewed payments to ${gao.awardees_paid_for_milestones} companies through April 2026, before the reported September Vulcan payment. The report describes adjustments that agreements allowed when costs changed.`));
      } else if (topic.value === "amendments") {
        detail.append(el("p", `Commerce negotiated award amendments with ${gao.awardees_with_amendments} recipients from January 2025 through April 2026. Changes covered activities, milestones, equity and profit sharing. Two recipients changed milestone schedules across three projects.`));
      } else {
        detail.append(el("p", `Commerce amended ${gao.intel_projects} Intel projects in August 2025 in exchange for equity. It removed unfinished milestones and deemed the projects complete after verifying that Intel had already incurred ${usd.format(gao.intel_eligible_cost)} in eligible costs. GAO excluded these terms from its milestone-payment comparison.`));
      }
      if (through >= "2026-12-04") {
        detail.append(el("p", "The reported Vulcan waiver concerns a payment after an equipment-spending shortfall. The signed award, waiver and voucher would show whether Commerce used the same authority in a comparable case."));
      }
    }
    topic.addEventListener("change", draw);
    draw();
    output.append(topicField, detail);
    sourceLinks(output, [["GAO’s CHIPS award and disbursement audit", gao.url]]);
  }

  function showAccounts() {
    const [dateField, date] = autoSelect("Accounts through", accounts.map((row) => [row.date, filingDate(row.date)]));
    date.value = accounts.at(-1).date;
    const measures = el("dl", null, "ce-auto-trade-windows");
    measures.setAttribute("aria-live", "polite");
    function draw() {
      const row = accounts.find((entry) => entry.date === date.value);
      measures.replaceChildren();
      autoMeasure(measures, "ReElement equity position", `About ${row.percent}% · ${usd.format(row.carrying)} carrying value`);
      autoMeasure(measures, "AREC amounts due from and to ReElement",
        `${usd.format(row.due_from)} due from · ${usd.format(row.due_to)} due to`);
      autoMeasure(measures, "Difference between the two balances", usd.format(row.difference));
    }
    date.addEventListener("change", draw);
    draw();
    output.append(dateField, measures,
      el("p", "AREC applied the equity method with a one-quarter lag. The carrying value comes from its accounts. The difference between the two balances makes no assumption about legal setoff."));
    sourceLinks(output, [["AREC’s September 10-Q, Notes 6 and 7", accounts[0].url]]);
  }

  function showMarket() {
    const [eventField, event] = autoSelect("Public event", events.map((row) => [row.date, `${filingDate(row.date)} · ${row.label}`]));
    if (events.some((row) => row.date === "2025-11-03")) event.value = "2025-11-03";
    const [sessionField, session] = autoSelect("Trading session", []);
    const [baselineField, baseline] = autoSelect("Earlier full sessions", [["0", "20 sessions"], ["1", "60 sessions"], ["2", "All observed sessions"]]);
    baseline.value = "1";
    const [benchmarkField, benchmark] = autoSelect("Return comparison", [
      ["small_cap_pp", "IWM · U.S. small caps"], ["rare_earth_pp", "REMX · rare earth and strategic metals"],
    ]);
    const controls = el("div", null, "ce-auto-controls");
    controls.append(sessionField, baselineField, benchmarkField);
    const measures = el("dl", null, "ce-auto-trade-windows ce-vulcan-market-measures");
    measures.setAttribute("aria-live", "polite");
    const bars = el("div", null, "ce-glencore-spark ce-vulcan-volume");
    bars.setAttribute("role", "group");
    bars.setAttribute("aria-label", "AREC daily share volume");
    const eventSource = el("div");
    let visible;
    function draw() {
      const row = visible.find((point) => point.date === session.value);
      const rank = row.ranks[Number(baseline.value)];
      measures.replaceChildren();
      autoMeasure(measures, "Open and close", `${exact.format(row.open / 10000)} → ${exact.format(row.close / 10000)}`);
      autoMeasure(measures, "Opening gap and close-to-close return", `${signed.format(row.gap_at_open)}% at open · ${signed.format(row.close_return)}% at close`);
      autoMeasure(measures, "Close-to-close return less ETF", `${signed.format(row[benchmark.value])} percentage points`);
      autoMeasure(measures, "Volume and rank",
        `${number.format(row.volume)} shares · rank ${rank.higher + 1} of ${rank.observations + 1}${rank.tied ? ` · ${rank.tied} earlier ties` : ""}`);
      for (const mark of bars.children) {
        mark.setAttribute("aria-pressed", String(mark.value === row.date));
      }
    }
    function selectEvent() {
      const center = data.market.findIndex((row) => row.date === event.value);
      visible = data.market.slice(Math.max(0, center - 3), center + 4).filter((row) => row.date <= through);
      const max = Math.max(...visible.map((row) => row.volume));
      session.replaceChildren(...visible.map((row) => new Option(filingDate(row.date), row.date)));
      session.value = event.value;
      bars.style.gridTemplateColumns = `repeat(${visible.length}, minmax(0, 1fr))`;
      bars.replaceChildren(...visible.map((row) => {
        const bar = el("button");
        bar.type = "button";
        bar.value = row.date;
        bar.setAttribute("aria-label", `${filingDate(row.date)}, ${number.format(row.volume)} shares`);
        const mark = el("span");
        mark.style.blockSize = `${Math.max(4, 100 * row.volume / max)}%`;
        const day = el("small", row.date.slice(8));
        bar.append(mark, day);
        bar.addEventListener("click", () => { session.value = row.date; draw(); });
        return bar;
      }));
      eventSource.replaceChildren();
      const chosen = events.find((row) => row.date === event.value);
      sourceLinks(eventSource, [[chosen.label, chosen.url]]);
      if (chosen.date === "2026-12-28") {
        eventSource.append(el("p", "The previous U.S. session on December 24 was shortened. The known ReElement offtake has no verified Cuban source."));
        const next = events.find((row) => row.date === "2026-12-29");
        if (next) sourceLinks(eventSource, [["AREC’s December 29 Nasdaq compliance release", next.url]]);
      }
      draw();
    }
    event.addEventListener("change", selectEvent);
    for (const picker of [session, baseline, benchmark]) picker.addEventListener("change", draw);
    selectEvent();
    output.append(eventField, bars, measures, controls, eventSource,
      el("p", "Each rank compares share volume with earlier full sessions on the shared AREC, IWM and REMX calendar. Price returns use unadjusted closes. The window can include other issuer disclosures, and daily turnover leaves individual order times and identities unresolved."));
    sourceLinks(output, [["AREC daily tape", input.sources.arec], ["IWM closes", input.sources.iwm], ["REMX closes", input.sources.remx]]);
  }

  function showSales() {
    const notice = input.notice;
    const prior = el("p", `The November 4 Form 144 lists ${number.format(data.prior_shares)} shares sold on October 17 and 20 for ${exact.format(data.prior_gross_cents / 100)}. It gives notice of a proposed ${number.format(notice.planned_shares)}-share sale.`);
    output.append(prior);
    sourceLinks(output, [["November 4 Form 144", notice.url]]);
    if (!forms.length) {
      output.append(el("p", "The reviewed Form 4s had yet to appear by the selected date."));
      return;
    }
    const dates = [...new Set(forms.map((row) => row.date))];
    const [dateField, date] = autoSelect("Form 4 transaction date", [["all", "All reviewed dates"],
      ...dates.map((day) => [day, filingDate(day)])]);
    const details = el("div");
    function draw() {
      const visible = forms.filter((form) => date.value === "all" || form.date === date.value);
      const total = (key) => visible.reduce((sum, row) => sum + row[key], 0);
      const measures = el("dl", null, "ce-auto-trade-windows");
      measures.setAttribute("aria-live", "polite");
      autoMeasure(measures, "Sale codes supported by running balances",
        `${number.format(total("coded_sales"))} shares · ${exact.format(total("coded_cents") / 100)} gross`);
      autoMeasure(measures, "Rows explicitly marked as disposals",
        `${number.format(total("literal_shares"))} shares · ${exact.format(total("literal_cents") / 100)} gross`);
      autoMeasure(measures, "Conflicting acquisition flags", number.format(total("conflicting_flags")));
      const filings = el("details", null, "ce-chart-table");
      const rows = el("ul");
      for (const form of visible) {
        const link = el("a", `${filingDate(form.date)} trades · ${form.accession}`);
        link.href = form.url;
        const item = el("li");
        item.append(link, el("p", `Accepted ${form.accepted_et.replace("T", " ")} ET. Balance ${number.format(form.opening_balance)} → ${number.format(form.ending_balance)} shares.`));
        if (form.conflicting_flags) {
          const conflicts = form.rows.filter((row) => row.flag === "A");
          item.append(el("p", conflicts.map((row) => `${number.format(row.shares)} shares at ${exact.format(row.price_cents / 100)} marked A while the balance fell`).join(". ") + "."));
        }
        rows.append(item);
      }
      filings.append(el("summary", "Inspect filing balances and conflicting fields"), rows);
      details.replaceChildren(measures, filings,
        el("p", "The filings identify Golden Properties as a 10% owner of AREC. Where the filing prints both a sale code and an acquisition flag, the running balance falls by the number of shares listed. The October sales predate the financing announcement."));
    }
    date.addEventListener("change", draw);
    draw();
    output.append(dateField, details);
  }

  const views = { funding: showFunding, comparison: showComparison, accounts: showAccounts, market: showMarket, sales: showSales };
  function show() {
    output.replaceChildren();
    views[view.value]();
  }
  view.addEventListener("change", show);
  show();
}

function renderKazakhstanTungsten(data, through, ledger, container) {
  const section = el("section", null, "ce-market-benchmark ce-field-audit ce-kazakhstan-tungsten");
  const heading = el("h3", "Who financed Kazakhstan’s tungsten deal?");
  heading.id = "ce-kazakhstan-tungsten";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  container.append(section);
  if (!data) {
    section.append(el("p", "Skyline filed the first subscription agreement in this audit on September 2, 2025."));
    return;
  }

  const { input } = data;
  const c = input.capital;
  const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
  const price = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const money = (cents) => autoMoney.format(cents / 100);
  const source = (id) => ledger.sources.find((row) => row.id === id)?.url;
  const citations = (pairs) => sourceLinks(output, pairs.map(([name, id]) => [name, source(id)]));
  const events = input.events.filter((row) => row.known <= through);
  const options = [["capital", "Private capital and federal letters"], ["filings", "SEC ownership"]];
  if (through >= c.term_sheet_publication) options.push(["scenario", "Proposed share exchange"]);
  if (events.length) options.push(["market", "Share prices and trading volume"]);
  if (through >= input.as_of) options.push(["kalshi", "Kalshi tungsten price trades"]);
  const [viewField, view] = autoSelect("Kazakhstan research view", options);
  const controls = el("div", null, "ce-auto-controls");
  const output = el("div");
  controls.append(viewField);
  section.append(controls, output);

  function drawCapital() {
    const measures = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(measures, "August 2025 Skyline placement", money(c.placement_total));
    autoMeasure(measures, "American Ventures series subscription", `${money(c.av_subscription)} · ${data.av_subscription_pct_of_first_raise.toFixed(1)}% of the round`);
    if (through >= "2026-02-04") autoMeasure(measures, "DFC letter of interest", `Up to ${money(c.dfc_interest_ceiling)} · non-binding`);
    if (through >= c.accounts_publication) {
      autoMeasure(measures, "Skyline advances to Cove Kaz", `${money(c.loan_ceiling)} in two draws · ${c.loan_interest_bps / 100}% annual simple interest`);
      autoMeasure(measures, "Skyline equity purchase and loan principal", money(data.private_deployed_principal));
      autoMeasure(measures, "EXIM letter of interest", `Up to ${money(c.exim_interest_ceiling)} · non-binding`);
    }
    output.append(measures, el("p", "The August subscription bought an equity-and-warrant package in Skyline. The filing names the American Ventures series and three placement agents, including Dominari Securities."));
    citations([["August purchase agreement", "kaz-skyline-placement"]]);
    if (through >= "2026-02-04") citations([["State Department financing release", "kaz-state-dept-loi"]]);
    if (through >= "2026-04-30") {
      output.append(el("p", "In April, Cove Kaz announced it had closed the purchase of 70% of Severniy Katpar LLP, which holds the two tungsten licences. Kazakhstan’s Tau-Ken Samruk retained 30%."));
      citations([["Mine acquisition announcement", "kaz-mine-closing"]]);
    }
    if (through >= c.accounts_publication) {
      const bridge = el("details", null, "ce-chart-table");
      const rows = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(rows, "October cost for about 20% of Kaz Resources LLC", money(c.kaz_resources_cost));
      autoMeasure(rows, "Unrealized fair-value gain", money(c.fair_value_gain));
      autoMeasure(rows, "Exchange difference", money(c.fx_difference));
      autoMeasure(rows, "March 31 carrying amount", money(c.carrying_value));
      bridge.append(el("summary", "Reconcile the Kaz Resources carrying amount"), rows);
      output.append(bridge, el("p", "The two private advances were US$23.1 million in April and US$21.9 million in June. The US$1.6 billion of combined federal letters described possible financing."));
      citations([["Amended annual report, Note 6 and subsequent events", "kaz-skyline-accounts"]]);
    }
    if (through >= "2026-11-10") {
      output.append(el("p", "On November 10, Reuters reported that EXIM and DFC did not plan to approve financing for the project. The report cites a U.S. official."));
      citations([["Reuters report", "kaz-reuters-financing"]]);
    }
  }

  function drawFilings() {
    const entries = [
      ["kaz-placement-subscription", "August purchase agreement"],
      ["kaz-qle-control-closed", "Quantum Leap Energy’s voting control"],
      ["kaz-qle-trump-notes", "Quantum Leap Energy’s note offering"],
      ["kaz-qle-class-b-transfer", "March supervoting share exchange"],
      ["kaz-nyt-family-exposure", "Reported family interests"],
      ["kaz-anson-position", "Anson group"],
      ["kaz-av-beneficial-block", "American Ventures series"],
      ["kaz-philadelphia-position", "Philadelphia Financial group"],
      ["kaz-mckenzie-position", "McKenzie group"],
    ];
    const filings = entries.flatMap(([id, name]) => {
      const entry = ledger.evidence.find((row) => row.id === id);
      const publication = ledger.sources.find((row) => row.id === entry?.source);
      return publication?.published <= through ? [{ name, entry, publication }] : [];
    });
    const [pickerField, picker] = autoSelect("Ownership filing or report", filings.map(({ entry, name }) => [entry.id, name]));
    const area = el("div");
    area.setAttribute("aria-live", "polite");
    function draw() {
      const { entry, publication } = filings.find(({ entry }) => entry.id === picker.value);
      const dates = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(dates, "Reporting event or agreement", filingDate(entry.date));
      autoMeasure(dates, "Public filing or publication", filingDate(publication.published));
      area.replaceChildren(dates, el("p", entry.observation), el("p", entry.qualification));
      sourceLinks(area, [["Read the original", publication.url]]);
    }
    picker.value = filings.some(({ entry }) => entry.id === "kaz-av-beneficial-block") ? "kaz-av-beneficial-block" : filings[0].entry.id;
    picker.addEventListener("change", draw);
    draw();
    output.append(pickerField, area);
  }

  function drawScenario() {
    const [quoteField, quote] = autoSelect("Assumed Cove Kaz price per share", [
      ["200", "$2"], ["400", "$4"], ["600", "$6"], [String(c.subscription_price), "$8 · announced subscription"],
      ["1000", "$10"], ["1200", "$12"],
    ]);
    quote.value = String(c.subscription_price);
    const measures = el("dl", null, "ce-auto-trade-windows");
    measures.setAttribute("aria-live", "polite");
    function draw() {
      const mark = Number(quote.value) * c.proposed_distribution_shares;
      const perShare = mark / c.skyline_as_converted_shares_approx;
      measures.replaceChildren();
      autoMeasure(measures, "Gross mark on proposed Cove Kaz block", money(mark));
      autoMeasure(measures, "Gross mark per as-converted Skyline share", price.format(perShare / 100));
      autoMeasure(measures, "Skyline’s stated stake before and after a full option pool", `About ${c.reported_cove_stake_pct}% → ${data.announced_cove_stake_after_full_option_pool_pct.toFixed(1)}%`);
    }
    quote.addEventListener("change", draw);
    draw();
    output.append(el("p", `After ending the April merger, the parties proposed exchanging Skyline’s Kaz Resources stake and Cove Kaz loan for ${number.format(c.proposed_distribution_shares)} restricted shares in Cove Kaz.`),
      quoteField, measures, el("p", `At the announced $8 price, the arithmetic is ${price.format(data.calculated_skyline_share_mark_cents / 100)} per as-converted Skyline share using approximately 147 million shares. Skyline printed ${price.format(c.issuer_printed_per_share / 100)}. Cove Kaz separately announced ${money(c.new_investment)} in proposed new funding.`),
      el("p", "The marks assume the exchange occurs. A listing and any distribution to Skyline holders require additional steps. The scenario uses a fully diluted 10% employee pool."));
    citations([["Signed termination and term sheet", "kaz-termination-sec"], ["Skyline valuation announcement", "kaz-skyline-replacement"], ["Cove Kaz subscription announcement", "kaz-cove-commitment"]]);
  }

  function drawMarket() {
    const [companyField, company] = autoSelect("Security", [["skyline", "Skyline · SKBL, KAZR, CRMN"], ["dominari", "Dominari · DOMH"]]);
    const [eventField, event] = autoSelect("Event date", events.map(({ date, label }) => [date, `${formatDay(date)} ${date.slice(0, 4)} · ${label}`]));
    event.value = events.some(({ date }) => date === "2026-11-12") ? "2026-11-12" : events.at(-1).date;
    const [baselineField, baseline] = autoSelect("Earlier full sessions", [["0", "20 sessions"], ["1", "60 sessions"], ["2", "All observed sessions since August 2025"]]);
    baseline.value = "1";
    const [etfField, etf] = autoSelect("Return comparison", [["small_cap_pp", "IWM · U.S. small caps"], ["rare_earth_pp", "REMX · rare earth and strategic metals"]]);
    const [dateField, date] = autoSelect("Trading session", []);
    const controls = el("div", null, "ce-auto-controls");
    controls.append(companyField, eventField, dateField, baselineField, etfField);
    const measures = el("dl", null, "ce-auto-trade-windows");
    measures.setAttribute("aria-live", "polite");
    const bars = el("div", null, "ce-glencore-spark");
    bars.setAttribute("aria-hidden", "true");
    const labels = el("div", null, "ce-glencore-spark-labels");
    const details = el("details", null, "ce-chart-table");
    const rows = el("ul");
    details.append(el("summary", "Read the daily prices and volumes"), rows);
    let visible;
    function draw() {
      const point = visible.find((row) => row.date === date.value);
      const rank = point.ranks[Number(baseline.value)];
      measures.replaceChildren();
      labels.replaceChildren(el("span", formatDay(visible[0].date)), el("strong", formatDay(point.date)), el("span", formatDay(visible.at(-1).date)));
      for (const mark of bars.children) {
        if (mark.dataset.session === point.date) mark.dataset.selected = "true";
        else delete mark.dataset.selected;
      }
      autoMeasure(measures, "Close and daily return", `${price.format(point.close / 10000)} · ${signed.format(point.raw_pct)}%`);
      autoMeasure(measures, "Return less benchmark", `${signed.format(point[etf.value])} percentage points`);
      const ties = rank.tied ? ` · ${rank.tied} earlier ties` : "";
      autoMeasure(measures, "Share volume and rank", `${number.format(point.volume)} · rank ${rank.higher + 1} of ${rank.observations + 1}${ties}`);
    }
    function selectEvent() {
      const series = data[`${company.value}_market`];
      const center = series.findIndex((row) => row.date === event.value);
      visible = series.slice(Math.max(0, center - 3), center + 4).filter((row) => row.date <= through);
      const largest = Math.max(...visible.map((row) => row.volume));
      date.replaceChildren(...visible.map((row) => new Option(filingDate(row.date), row.date)));
      date.value = event.value;
      bars.style.gridTemplateColumns = `repeat(${visible.length}, minmax(0, 1fr))`;
      bars.replaceChildren(...visible.map((row) => {
        const bar = el("span");
        bar.style.blockSize = `${100 * row.volume / largest}%`;
        bar.dataset.session = row.date;
        return bar;
      }));
      rows.replaceChildren(...visible.map((row) => el("li", `${filingDate(row.date)} · ${price.format(row.close / 10000)} · ${number.format(row.volume)} shares`)));
      draw();
    }
    for (const picker of [date, baseline, etf]) picker.addEventListener("change", draw);
    for (const picker of [company, event]) picker.addEventListener("change", selectEvent);
    selectEvent();
    output.append(controls, measures, bars, labels, details,
      el("p", "Ranks count higher-volume prior full sessions in the shared Yahoo Finance series. Returns use unadjusted closes and subtract the selected ETF’s return. Daily bars leave order times and trader identities unresolved."));
    const context = el("div");
    function drawContext() {
      context.replaceChildren();
      if (event.value === "2025-09-22") {
        context.append(el("p", "EDGAR accepted ASP Isotopes’ disclosure of its subsidiary’s Skyline voting control at 8:38:08 a.m. Eastern, before regular trading."));
        sourceLinks(context, [["SEC filing timestamp", source("kaz-qle-clock")]]);
        if (through >= "2026-04-30") {
          context.append(el("p", "The Financial Times later reported a Tokayev–Trump conversation that day."));
          sourceLinks(context, [["Financial Times account", source("kaz-financial-times")]]);
        }
        if (through >= "2026-06-28") {
          context.append(el("p", "The New York Times reported a September 23 conversation."));
          sourceLinks(context, [["New York Times account", source("kaz-nyt")]]);
        }
      }
      if (event.value === "2026-11-12") {
        context.append(el("p", "On November 12 Skyline changed its ticker and announced a separate uranium and critical metals term sheet."));
        sourceLinks(context, [["November ticker notice", source("kaz-skyline-ticker")], ["SuperCritical Materials term sheet", source("kaz-skyline-uranium")]]);
      }
    }
    event.addEventListener("change", drawContext);
    drawContext();
    output.append(context);
    sourceLinks(output, [["Skyline prices", source("kaz-skyline-market")], ["Dominari prices", "https://finance.yahoo.com/quote/DOMH/history/"], ["IWM history", "https://finance.yahoo.com/quote/IWM/history/"], ["REMX history", "https://finance.yahoo.com/quote/REMX/history/"]]);
  }

  function drawKalshi() {
    const [filterField, filter] = autoSelect("Kalshi trades", [["all", "All trades"], ["block", "Block trades"], ["other", "Trades outside blocks"]]);
    const measures = el("dl", null, "ce-auto-trade-windows");
    measures.setAttribute("aria-live", "polite");
    const rows = el("ul");
    function draw() {
      measures.replaceChildren();
      const fills = input.kalshi_trades.filter((row) => filter.value === "all" || row.block === (filter.value === "block"));
      const selected = fills.reduce((total, row) => total + row.count_hundredths, 0);
      autoMeasure(measures, "Selected contracts and fills", `${number.format(selected / 100)} contracts in ${fills.length} fills`);
      autoMeasure(measures, "Block share of all screened volume", `${(100 * data.kalshi_block_hundredths / data.kalshi_total_hundredths).toFixed(2)}%`);
      rows.replaceChildren(...fills.map((row) => {
        const threshold = row.ticker.split("-T").at(-1);
        const expiry = row.ticker.includes("26FEB27") ? "Feb. 26" : "Jan. 29";
        const time = row.timestamp.slice(0, 19).replace("T", " ");
        return el("li", `${time} UTC · ${expiry} at or above ${autoMoney.format(Number(threshold))} per MTU · ${number.format(row.count_hundredths / 100)} contracts · Yes price ${price.format(row.yes_price_units / 10000)}`);
      }));
    }
    filter.addEventListener("change", draw);
    draw();
    const details = el("details", null, "ce-chart-table");
    details.append(el("summary", "Read the time, threshold and price for each fill"), rows);
    output.append(el("p", "Four 25,000-contract blocks traded in about 75 seconds on December 10. These contracts settle on the Fastmarkets tungsten APT price. The tape leaves open who traded and whether they held exposure to Cove Kaz."),
      filterField, measures, shareBar(data.kalshi_block_hundredths, data.kalshi_total_hundredths), details,
      el("p", "The five year-end tungsten thresholds showed zero volume. The dated tungsten price series opened in December. Five Polymarket International title and question searches found no matching contract tied to the project."));
    citations([["Kalshi tungsten price markets", "kaz-kalshi-apt-tape"], ["Polymarket catalog query", "kaz-poly-catalog"]]);
  }

  const views = { capital: drawCapital, filings: drawFilings, scenario: drawScenario, market: drawMarket, kalshi: drawKalshi };
  function draw() {
    output.replaceChildren();
    views[view.value]();
  }
  view.addEventListener("change", draw);
  draw();
  if (through >= c.av_position_publication) {
    const graph = el("a", "Trace Dominari’s reported voting power to the mine");
    graph.href = "?" + new URLSearchParams({ case: "kazakhstan", entity: "dominari-holdings", to: "severniy-katpar", through });
    const links = el("div", null, "ce-audit-sources");
    links.append(graph);
    section.append(links);
  }
  if (through >= input.as_of) sourceLinks(section, [["Download the Blood audit", resource + "kazakhstan-tungsten.json"]]);
}

function renderUkraineFinance(data, through, ledger, container, requested, onSelect) {
  const section = el("section", null, "ce-quantitative ce-ukraine-finance");
  section.id = "ce-ukraine-finance";
  section.setAttribute("aria-labelledby", "ce-ukraine-finance-title");
  const heading = el("h3", "Ukraine’s reconstruction money and the Dobra tender");
  heading.id = "ce-ukraine-finance-title";
  const [viewField, view] = autoSelect("Ukraine analysis", [
    ["fund", "Fund and projects"], ["tender", "Dobra tender"], ["trading", "Equity trading and filings"],
    ["prediction", "Minerals-deal bets"],
    ["velta", "Velta’s titanium deal"], ["february", "February 28 market comparison"],
  ]);
  const output = el("div");
  function source(id) {
    const record = ledger.sourceById.get(id);
    return record?.published <= through ? record.url : undefined;
  }
  function citations(pairs) {
    const known = pairs.map(([label, id]) => [label, source(id)]).filter(([, url]) => url);
    if (known.length) sourceLinks(output, known);
  }
  const millions = (value, currency = "US$") => `${currency}${number.format(value / 1_000_000)} million`;
  const percent = (value) => `${value.toFixed(2)}%`;
  const labelDate = (date) => new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "short", day: "numeric", timeZone: "UTC",
  }).format(new Date(date + "T00:00:00Z"));
  section.append(heading, viewField, output);
  container.append(section);

  function fundView() {
    const fund = data.fund;
    output.append(el("p", "Follow U.S. money into the joint fund and the separate decisions to finance individual projects. The records use different reporting dates and currencies."));
    const accounts = el("dl", null, "ce-auto-trade-windows");
    if (through >= fund.accounting_known_by) {
      autoMeasure(accounts, "U.S. seed capital committed", millions(fund.committed_usd));
      autoMeasure(accounts, "DFC cash disbursed to the fund", millions(fund.disbursed_usd));
      autoMeasure(accounts, "DFC carrying value at September 30", millions(fund.carrying_usd));
      output.append(el("h4", "Audited federal accounts"), accounts, shareBar(fund.disbursed_usd, fund.committed_usd),
        el("p", `${percent(data.dfc_commitment_disbursed_pct)} of the U.S. seed commitment was disbursed in FY2026. The audited note describes the U.S. partnership interests and a ten-year period before distributions.`));
      citations([["DFC financial statements, page 67", "ukraine-urif-dfc-amr"]]);
    } else {
      output.append(el("p", "The audited figures are outside the selected public-record cutoff."));
    }
    const project = el("dl", null, "ce-auto-trade-windows");
    if (through >= fund.dfc_ceiling_known_by) autoMeasure(project, "DFC board financing ceiling for DTEK", millions(fund.dfc_board_ceiling_usd));
    if (through >= fund.dtek_structure_known_by) autoMeasure(project, "DTEK’s project financing structure", millions(fund.dtek_structure_eur, "€"));
    if (through >= fund.reported_approvals_known_by) autoMeasure(project, "December reported total fund approvals", millions(fund.fund_approved_usd_reported));
    if (project.childElementCount) {
      output.append(el("h4", "Project financing and later approvals"), project,
        el("p", "Treasury named DTEK’s operating storage project and a proposed BGV minerals platform in October. Project draw records would establish how much money each received."));
      citations([["Treasury’s October approvals", "ukraine-urif-treasury-october"],
        ["DFC resolution", "ukraine-dfc-dtek-ceiling"], ["DTEK disclosure", "ukraine-dtek-october-structure"],
        ["Reported approvals as of December", "ukraine-urif-reported-77m"]]);
    }
    const trace = el("a", "Trace the fund’s governance in the network");
    trace.href = "?" + new URLSearchParams({ case: "ukraine", entity: "us-ukraine-reconstruction-fund", through });
    output.append(trace);
  }

  function tenderView() {
    const tender = data.tender;
    if (through < tender.decision) {
      output.append(el("p", "The Cabinet had yet to announce a tender winner by this date."));
      return;
    }
    output.append(el("p", "Ukraine selected Dobra Lithium Holdings JV. The Cabinet named TechMet and The Rock Holdings and put the tender minimum at US$179 million, including US$167 million conditional on commercial reserves."));
    citations([["Cabinet award and required investment", "ukraine-dobra-cabinet-selection"]]);
    if (source("ukraine-dobra-adviser-ownership")) {
      output.append(el("p", "The bidder’s lawyers identified Ronald Lauder as the owner of RSL Group, which formed the joint venture with TechMet. An inaugural committee filing records his US$1 million donation in December 2024. What role, if any, that support played in the tender remains open."));
      citations([["Ownership described by the bidder’s advisers", "ukraine-dobra-adviser-ownership"], ["Inaugural committee filing", "ukraine-lauder-inaugural-fec"]]);
    }
    if (through >= tender.scores_known_by) {
      const score = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(score, "Dobra Lithium Holdings", `${data.dobra_half_points / 2} of ${data.maximum_half_points / 2} points`);
      autoMeasure(score, "European Lithium Ukraine", `${data.european_half_points / 2} of ${data.maximum_half_points / 2} points`);
      const method = el("details", null, "ce-chart-table");
      method.append(el("summary", "Read all nine scores"));
      const table = el("ul");
      for (const row of tender.scores) table.append(el("li", `${row.name} · Dobra ${row.dobra_half_points / 2}, European Lithium ${row.european_half_points / 2}, maximum ${row.maximum_half_points / 2}`));
      method.append(table);
      appendLink(method, "Inspect the scanned scorecard", "https://nadra.info/wp-content/uploads/2026/07/PSA-Dobra-Protocol-10-_-19-nadra.info-_lithium.jpeg");
      const controls = el("div", null, "ce-auto-controls");
      const [costField, cost] = autoSelect("Costs claimed, share of gross output",
        [...new Set(data.fiscal.map((row) => row.claimed_cost_pct))].map((value) => [String(value), `${value}%`]));
      const [recoveryField, recovery] = autoSelect("Dobra ratio of cumulative receipts to costs",
        [...new Set(data.fiscal.map((row) => row.recovery_tenths))].map((value) => [String(value), (value / 10).toFixed(1)]));
      const [priceField, price] = autoSelect("European Lithium price per tonne",
        [...new Set(data.fiscal.map((row) => row.usd_per_tonne))].map((value) => [String(value), `US$${number.format(value)}`]));
      recovery.value = "20";
      price.value = "2500";
      controls.append(costField, recoveryField, priceField);
      const returns = el("dl", null, "ce-auto-trade-windows");
      returns.setAttribute("aria-live", "polite");
      function drawShares() {
        const row = data.fiscal.find((r) => r.claimed_cost_pct === Number(cost.value) &&
          r.recovery_tenths === Number(recovery.value) && r.usd_per_tonne === Number(price.value));
        returns.replaceChildren();
        autoMeasure(returns, "Dobra bid · state share of gross output", percent(row.dobra_state_gross_bps / 100));
        autoMeasure(returns, "European Lithium bid · state share of gross output", percent(row.european_state_gross_bps / 100));
        const stateShares = [row.dobra_state_gross_bps, row.european_state_gross_bps];
        for (const [index, share] of stateShares.entries()) {
          returns.children[index].lastElementChild.append(shareBar(share, 3500));
        }
        autoMeasure(returns, "Dobra bid · costs recovered in this scenario", `${row.dobra_cost_pct}% of output`);
        autoMeasure(returns, "European Lithium bid · costs recovered in this scenario", `${row.european_cost_pct}% of output`);
      }
      for (const control of [cost, recovery, price]) control.addEventListener("change", drawShares);
      drawShares();
      output.append(el("h4", "The commission’s scoring"), score, method,
        el("p", "TechMet and Lauder’s side each held 50% at the tender, according to the commission. It also recorded TechMet’s parent-company guarantee of Dobra’s proposed obligations. Later ownership and any payouts would require separate records."),
        el("h4", "Compare the proposed production shares"), controls, returns,
        el("p", "The two bars use the same scale, from 0% to 35% of gross output.", "ce-note"),
        el("p", "The bid summaries use different cost caps and thresholds for the state’s share of profit production. Here both bids start with the same claimed costs. The ratio and price drive different schedules. The calculation excludes deferred costs, tax and bonuses. Actual production and the signed fiscal terms remain open.", "ce-note"));
      citations([["Full protocol and fiscal terms", "ukraine-dobra-protocol-10"]]);
    }
    if (through >= tender.fee_known_by) {
      const fee = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(fee, "State’s permit position reported by NADRA.info", millions(tender.relayed_state_fee_uah, "UAH "));
      autoMeasure(fee, "Investor position reported by NADRA.info", millions(tender.relayed_bidder_fee_uah, "UAH "));
      autoMeasure(fee, "Hypothetical 50% fund share of state position", millions(data.indicative_state_fee_fund_uah, "UAH "));
      autoMeasure(fee, "Hypothetical 50% fund share of investor position", millions(data.indicative_bidder_fee_fund_uah, "UAH "));
      output.append(el("h4", "The unresolved permit fee"), fee,
        el("p", "The December ministry response and reproduced minutes leave the fee clause open. The amounts come from separately reported sources. The fund figures apply a 50% contribution to each amount if the license qualifies and the fee is paid."));
      citations([["Ministry response and minutes", "ukraine-dobra-ministry-late-december"], ["Reported fee positions", "ukraine-dobra-reported-fees"],
        ["Ukrainian agency’s description of the 50% rule", "ukraine-urif-royalty-rule"], ["Reported court proceedings", "ukraine-dobra-hearing-procedure"]]);
    }
  }

  function tradeView() {
    const events = data.events.filter((row) => row.benchmark.first_event_session <= through);
    if (!events.length) {
      output.append(el("p", "No screened trading window had opened by the selected date."));
      return;
    }
    const controls = el("div", null, "ce-auto-controls");
    const [eventField, event] = autoSelect("Trading event", events.map((row) => [row.id, row.title]));
    const [windowField, window] = autoSelect("Sessions from the event", []);
    if (events.some((row) => row.id === "urif-additions")) event.value = "urif-additions";
    controls.append(eventField, windowField);
    const comparison = el("div");
    comparison.setAttribute("aria-live", "polite");
    output.append(controls, comparison);
    const selected = () => events.find((row) => row.id === event.value);
    function draw() {
      const row = selected();
      const horizon = Number(window.value);
      const rolling = row.benchmark.rolling.find((entry) => entry.horizon_sessions === horizon);
      const outcome = rolling.event;
      const measures = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(measures, "Adjusted close return", `${signedReturn.format(outcome.actual_pct)}%`);
      autoMeasure(measures, "Sector and broad market forecast", `${signedReturn.format(outcome.expected_pct)}%`);
      autoMeasure(measures, "Gap against the forecast", `${signedReturn.format(outcome.gap_pp)} percentage points`);
      autoMeasure(measures, "Event-day share volume", `${number.format(row.session_shares)} · ${row.earlier_volume_at_least} of ${row.earlier_sessions} earlier sessions reached it`);
      comparison.replaceChildren(el("h4", `${row.symbol} · ${labelDate(outcome.start_session)} to ${labelDate(outcome.end_session)}`),
        el("p", row.release), el("p", row.context), measures, rollingGap(rolling, "selected-window"),
        el("p", `The 60-session model uses ${row.benchmark.sources[1].symbol} and SPY. Forecasts condition on contemporaneous ETF returns. Earlier windows overlap. Daily bars give session prices and volume.`, "ce-note"));
      sourceLinks(comparison, [["Dated event record", row.source],
        ...row.benchmark.sources.map(({ symbol, url }) => [`${symbol} historical closes`, url])]);
      if (row.id === "dtek-board")
        sourceLinks(comparison, [["Fluence’s after-close guidance cut", source("ukraine-fluence-guidance-8k")]]);
      if (row.id === "dobra-selection" && source("ukraine-eur-crml-closed-scheme")) {
        comparison.append(el("p", "CRML later acquired European Lithium in November 2026. The January comparison follows a stock then held by the losing bidder’s parent."));
        sourceLinks(comparison, [["November change of ownership", source("ukraine-eur-crml-closed-scheme")]]);
      }
    }
    function selectEvent() {
      const available = selected().benchmark.rolling.filter((r) => r.event.end_session <= through);
      window.replaceChildren(...available.map((r) => new Option(String(r.horizon_sessions), String(r.horizon_sessions))));
      window.value = "1";
      draw();
    }
    event.addEventListener("change", selectEvent);
    window.addEventListener("change", draw);
    selectEvent();
    if (through >= data.sale.shares_known_by) {
      const sale = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(sale, "Shares sold by European Lithium", number.format(data.sale.shares));
      autoMeasure(sale, "Reported gross proceeds", millions(data.sale.gross_usd));
      if (through >= data.sale.net_known_by) autoMeasure(sale, "Reported net proceeds", millions(data.sale.net_usd));
      autoMeasure(sale, "CRML stake after the sale", percent(data.sale_remaining_pct));
      output.append(el("h4", "The losing bidder’s parent sold CRML shares"), sale,
        el("p", "The January 21 Rule 144 sale paid European Lithium. The filing does not connect the sale to the tender decision."));
      citations([["Schedule 13D amendment", "ukraine-eur-crml-rule144"], ["Interim statements with the net amount", "ukraine-eur-crml-net-sale"]]);
    }
  }

  function drawPredictionWindows(comparison, tape, file) {
    const amount = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const cents = (value) => value === null ? "No reported trades" : amount.format(value * 100) + "¢";
    const windows = tape.windows.slice(-3);
    const windowChart = el("div", null, "ce-auto-bars");
    windowChart.setAttribute("role", "group");
    windowChart.setAttribute("aria-label", "Direct Yes purchases by window");
    const maxNotional = Math.max(1, ...windows.map((row) => row.yes_buy_notional));
    const windowButtons = windows.map((row) => {
      const button = el("button");
      button.type = "button";
      button.append(el("span", row.label), el("strong", amount.format(row.yes_buy_notional) + " " + tape.currency));
      button.style.setProperty("--ce-auto-share", percent(100 * row.yes_buy_notional / maxNotional));
      windowChart.append(button);
      return button;
    });
    const stats = el("dl", null, "ce-auto-trade-windows");
    const detail = el("details", null, "ce-chart-table");
    const prior = tape.windows.slice(0, -3);
    const priorLabel = prior.length === 1 ? "window" : "windows";
    detail.append(el("summary", `See ${prior.length} previous ${priorLabel} at the same clock time`));
    const history = el("ul");
    for (const row of [...prior].reverse()) {
      history.append(el("li", `${row.label} · ${amount.format(row.yes_buy_notional)} ${tape.currency} in ${row.yes_buy_fills} Yes purchases`));
    }
    detail.append(history);
    comparison.replaceChildren(windowChart, stats, el("p", prior.length
      ? `${tape.baseline_days_at_least_as_high} of ${prior.length} earlier same-clock ${priorLabel} reached the first window’s Yes buy notional.`
      : "The contract opened too recently to construct an earlier same-clock comparison."));
    if (prior.length) comparison.append(detail);
    sourceLinks(comparison, [["Contract rules", tape.url], ["Read the venue’s trade feed", tape.source],
      ["Download the Blood analysis", resource + file]]);
    comparison.append(el("p", "Yes buy notional is the sum of price times size for direct taker Yes purchases. The displayed prices convert No executions to their Yes equivalents. The tapes leave beneficial ownership and access to information unresolved.", "ce-note"));
    function drawWindow(index) {
      const row = windows[index];
      windowButtons.forEach((button, position) => button.setAttribute("aria-pressed", String(position === index)));
      stats.replaceChildren();
      autoMeasure(stats, "Taker trade records", number.format(row.fills));
      autoMeasure(stats, "Direct Yes purchases", number.format(row.yes_buy_fills));
      autoMeasure(stats, "Direct Yes purchase notional", `${amount.format(row.yes_buy_notional)} ${tape.currency}`);
      autoMeasure(stats, "First and last Yes-equivalent trade prices", `${cents(row.first_yes_price)} to ${cents(row.last_yes_price)}`);
      if (row.wallets) autoMeasure(stats, "Proxy addresses buying Yes", number.format(row.wallets.yes_buying_proxies));
      if (row.wallets?.top_five_share != null) {
        autoMeasure(stats, "Share of Yes purchase notional at the five largest addresses", percent(100 * row.wallets.top_five_share));
      }
    }
    windowButtons.forEach((button, index) => button.addEventListener("click", () => drawWindow(index)));
    drawWindow(0);
  }

  async function predictionView() {
    const panel = el("div");
    output.append(panel);
    if (through < data.as_of) {
      panel.append(el("p", "The historical trade tapes were verified after the selected cutoff."));
      return;
    }

    const [clockField, clock] = autoSelect("Announcement comparison", [
      ["quarter", "15-minute signing windows"], ["draft", "Reuters draft report to Treasury bulletin"],
    ]);
    const [contractField, contract] = autoSelect("Signing deadline", [
      ["before-may", "Before May 1, 2025"], ["before-june", "Before June 1, 2025"],
    ]);
    const controls = el("div", null, "ce-auto-controls");
    const comparison = el("div");
    controls.append(clockField, contractField);
    comparison.setAttribute("aria-live", "polite");
    panel.append(el("h4", "Trading around the April 30 agreement"), controls, comparison,
      el("p", "Treasury confirmed the signing at 5:35 p.m. Eastern. Reuters had reported a draft at 10:06 a.m. Earlier reporting and any announcement outside these sources can change the interpretation of trades before the bulletin."));
    sourceLinks(panel, [["Treasury bulletin", source("ukraine-urif-signing-bulletin")],
      ["Reuters draft report", source("ukraine-urif-reuters-draft")]]);
    panel.append(el("h4", "The disputed March settlement"),
      el("p", "The separate March rare-earth agreement contract settled Yes before its deadline, after Polymarket clarified that the parties had yet to reach a qualifying agreement at the time of its clarification. That settlement produced a payout distinct from the contracts tied to an April or May signing."));
    sourceLinks(panel, [["March contract and clarification", source("ukraine-minerals-march-contract")],
      ["Reporting on the dispute", source("ukraine-minerals-march-dispute")]]);

    const files = { quarter: "ukraine-minerals-quarter-hours.json", draft: "ukraine-minerals-draft-to-bulletin.json" };
    async function drawMarket() {
      const chosenClock = clock.value;
      const chosenContract = contract.value;
      const file = files[chosenClock];
      comparison.replaceChildren(el("p", "Loading the archived tape…"));
      let study;
      try {
        study = await load(file);
      } catch {
        if (!panel.isConnected || chosenClock !== clock.value || chosenContract !== contract.value) return;
        const retry = el("button", "Retry the archived tape");
        retry.type = "button";
        retry.addEventListener("click", drawMarket);
        comparison.replaceChildren(el("p", "The archived tape could not be loaded."), retry);
        return;
      }
      if (!panel.isConnected || chosenClock !== clock.value || chosenContract !== contract.value) return;
      const tape = study.markets.find((market) => market.id === chosenContract);
      drawPredictionWindows(comparison, tape, file);
    }
    clock.addEventListener("change", drawMarket);
    contract.addEventListener("change", drawMarket);
    await drawMarket();
  }


  async function veltaView() {
    const panel = el("div");
    const loading = el("p", "Loading the Velta records…");
    output.append(panel);
    panel.append(el("h4", "Velta’s debt auction and proposed sale"), loading);
    let study;
    let benchmark;
    try {
      [study, benchmark] = await Promise.all([
        load("ukraine-velta-consideration.json"), load("ukraine-velta-crml-benchmark.json"),
      ]);
    } catch {
      loading.textContent = "The Velta analysis could not load. The source records are available in the evidence view.";
      return;
    }
    if (!panel.isConnected) return;
    loading.remove();
    const terms = study.financing;
    const amount = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const hryvnia = (kopiykas) => "UAH " + amount.format(kopiykas / 100);
    const record = (label, id) => {
      const url = source(id);
      if (url) sourceLinks(panel, [[label, url]]);
    };
    const graphLink = (label, entity, item) => {
      const link = el("a", label);
      link.href = "?" + new URLSearchParams({case: "ukraine", entity, item, through});
      panel.append(link);
    };
    if (through >= "2024-11-26") {
      panel.append(el("p", "In November 2024 Velta reported a nonbinding US$60 million EXIM letter of interest for a U.S. plant."));
      record("Velta’s November 2024 announcement", "ukraine-velta-exim-interest");
      if (source("vault-exim-register")) {
        panel.append(el("p", "A name and asset search of the public register through June 2026 returned no matching authorization."));
        record("EXIM public authorization register", "vault-exim-register");
      }
    }
    if (through < terms.auction_date) return;
    const debt = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(debt, "Opening price for the loan claims", hryvnia(terms.opening_price_kopiykas));
    autoMeasure(debt, through >= terms.auction_contract_date ? "Signed debt purchase price" : "Winning bid",
      hryvnia(terms.sale_price_kopiykas));
    autoMeasure(debt, "Price as a share of the opening amount", percent(study.auction_price_pct_of_opening));
    if (through >= terms.annual_accounts_known_by) {
      autoMeasure(debt, "Approximate purchase cost in issuer accounts", millions(terms.debt_cost_usd_approx));
      autoMeasure(debt, "Approximate debt face amount, with interest and penalties", millions(terms.debt_face_usd_approx));
    }
    panel.append(el("h4", "What European Lithium bought in March"), debt);
    record("Official auction protocol", "ukraine-velta-debt-auction");
    if (through >= terms.auction_contract_date) {
      panel.append(el("p", "The official listing records European Lithium Ukraine’s March 11 signed contract for the loan claims."));
      if (through >= terms.annual_accounts_known_by) {
        panel.append(el("p", "The annual accounts record the assignment of the secured loan claims to the parent on August 21."));
      }
      record("Signed auction entry", "ukraine-velta-debt-contract");
      record("European Lithium annual accounts, Note 9", "ukraine-velta-eur-annual");
      graphLink("Trace the auction purchase in the network", "european-lithium-ukraine", "velta-debt-auction-winner");
    }
    if (through < terms.agreement_known_by) return;

    const capital = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(capital, "Earlier Velta group advance reported by Critical Metals", millions(terms.advanced_usd));
    autoMeasure(capital, "New financing required before closing", millions(terms.required_financing_usd));
    autoMeasure(capital, "Proposed resale gross cash", millions(terms.proposed_resale_cash_usd));
    autoMeasure(capital, "Proposed interest in the resale buyer", "About " + terms.proposed_buyer_equity_pct + "%");
    panel.append(el("h4", "What the December agreements would transfer"), capital,
      el("p", "The share purchase agreement requires a transfer of Velta PCC out of the holding company before closing. The agreement calls for a later transfer of pledged mine property. The resale letter is nonbinding. Critical Metals describes the unnamed buyer as an affiliate of a consultant and two members of its advisory board."),
      el("p", "Critical Metals proposes using net resale proceeds for the Tanbreez project in Greenland. That cash depends on completing both transactions."));
    record("Form 6-K and terms of the resale letter", "ukraine-velta-crml-acquisition");
    record("Share agreement clauses 3, 4 and 8", "ukraine-velta-crml-exhibit");
    graphLink("Trace the proposed use of cash in Greenland", "critical-metals-corp", "velta-resale-to-greenland");
    const tanbreez = el("a", "Explore ownership and funding at Tanbreez");
    tanbreez.href = "?" + new URLSearchParams({case: "greenland", view: "data", through}) + "#ce-tanbreez";
    panel.append(tanbreez);

    const priceLabel = (cents) => "US$" + amount.format(cents / 100);
    const controls = el("div", null, "ce-auto-controls");
    const [field, price] = autoSelect("Contractual 20-session VWAP", study.scenarios.map((row) =>
      [String(row.measurement_price_cents), priceLabel(row.measurement_price_cents)]));
    price.value = "400";
    controls.append(field);
    const outcome = el("div");
    outcome.setAttribute("aria-live", "polite");
    function drawShares() {
      const scenario = study.scenarios.find((row) => String(row.measurement_price_cents) === price.value);
      const shares = el("dl", null, "ce-auto-trade-windows");
      outcome.replaceChildren(el("p", number.format(scenario.total_shares_if_all_issued) +
        " shares in total if both tranches and the price adjustment are issued.", "ce-note"), shares);
      for (const holder of scenario.holders) {
        autoMeasure(shares, holder.name, [
          number.format(holder.closing_shares) + " at closing",
          number.format(holder.conditional_shares) + " conditional later",
          number.format(holder.make_whole_shares) + " price-adjustment shares",
        ].join(" · "));
      }
    }
    price.addEventListener("change", drawShares);
    panel.append(el("h4", "How share consideration changes below US$5"), controls, outcome,
      el("p", "The exercise holds the original share terms fixed, rounds at the recipient level and excludes any claim withholding. The actual shares depend on closing and the later conditions in the agreement.", "ce-note"));
    drawShares();
    sourceLinks(panel, [["Download the debt and share calculations", resource + "ukraine-velta-consideration.json"]]);

    const eventWindows = benchmark.rolling.filter((row) => row.event.end_session <= through);
    if (!eventWindows.length) return;
    const market = el("div");
    const [windowField, count] = autoSelect("Trading sessions from the announcement", eventWindows.map((row) =>
      [String(row.horizon_sessions), String(row.horizon_sessions)]));
    const marketControls = el("div", null, "ce-auto-controls");
    marketControls.append(windowField);
    panel.append(el("h4", "Critical Metals after the joint announcement"), marketControls, market,
      el("p", "The company announced the acquisition and the possible resale together at 8:30 a.m. Eastern. The daily benchmark uses LIT and SPY. The two proposals share the same event clock.", "ce-note"));
    function drawReturns() {
      const row = eventWindows.find((entry) => String(entry.horizon_sessions) === count.value);
      const stats = el("dl", null, "ce-auto-trade-windows");
      autoMeasure(stats, "Critical Metals adjusted return", signedReturn.format(row.event.actual_pct) + "%");
      autoMeasure(stats, "Gap against the forecast", signedReturn.format(row.event.gap_pp) + " percentage points");
      market.replaceChildren(stats, rollingGap(row, "selected-window"));
    }
    count.addEventListener("change", drawReturns);
    drawReturns();
    record("The 8:30 a.m. issuer release", "ukraine-velta-public-clock");
    sourceLinks(panel, [["Download the return benchmark", resource + "ukraine-velta-crml-benchmark.json"]]);
  }

  function februaryView() {
    const panel = el("div");
    output.append(panel);
    panel.append(el("h4", "Trading as the February 28 White House meeting broke down"));
    if (through < data.as_of) {
      panel.append(el("p", "The historical trade tapes were verified after the selected cutoff."));
      return;
    }
    const [venueField, venue] = autoSelect("Contract and venue", [
      ["kalshi-mineral-mention", "Kalshi · Mineral at the scheduled press conference"],
      ["polymarket-march-agreement", "Polymarket · minerals deal before April"],
    ]);
    const [clockField, clock] = autoSelect("No-signature reporting time", [
      ["town", "1:49 p.m. Eastern · in-town pool"],
      ["foreign", "1:27 p.m. Eastern · foreign pool listing"],
    ]);
    const controls = el("div", null, "ce-auto-controls");
    controls.append(venueField, clockField);
    const results = el("div");
    results.setAttribute("aria-live", "polite");
    panel.append(controls, results,
      el("p", "The pool reported leaving the Oval Office at 12:23 p.m. Eastern. The in-town pool confirmed no signing at 1:49. The foreign pool page lists 1:27, but nearby entries share that time despite describing later events. The alternate cutoff tests how the results depend on that record."),
      el("p", "Kalshi priced a word at the scheduled press conference. Polymarket priced an agreement by the end of March. Each chart tracks the price of its own outcome."));
    sourceLinks(panel, [["February 28 press pool reports", source("ukraine-february-pool")]]);
    const files = {town: "ukraine-minerals-february-pool.json", foreign: "ukraine-minerals-february-foreign.json"};
    async function loadWindows() {
      const file = files[clock.value];
      const chosen = venue.value;
      results.replaceChildren(el("p", "Loading the archived tape…"));
      try {
        const study = await load(file);
        if (!panel.isConnected || files[clock.value] !== file || venue.value !== chosen) return;
        const tape = study.markets.find((row) => row.id === chosen);
        drawPredictionWindows(results, tape, file);
      } catch {
        if (!panel.isConnected || files[clock.value] !== file || venue.value !== chosen) return;
        const retry = el("button", "Retry the archived tape");
        retry.type = "button";
        retry.addEventListener("click", loadWindows);
        results.replaceChildren(el("p", "The archived tape could not be loaded."), retry);
      }
    }
    clock.addEventListener("change", loadWindows);
    venue.addEventListener("change", loadWindows);
    loadWindows();
  }

  const views = { fund: fundView, tender: tenderView, trading: tradeView, prediction: predictionView,
    velta: veltaView, february: februaryView };
  const subviews = { velta: "ce-velta-financing", february: "ce-minerals-february" };
  view.value = Object.keys(subviews).find((key) => subviews[key] === requested) ?? "fund";
  function draw() {
    output.replaceChildren();
    output.id = subviews[view.value] ?? "";
    views[view.value]();
  }
  view.addEventListener("change", () => {
    draw();
    onSelect(subviews[view.value] ?? section.id);
  });
  draw();
  const download = el("a", "Download the Blood audit");
  download.href = resource + "ukraine-finance.json";
  download.download = "";
  section.append(download);
}

function renderTanbreez(data, audit, through, ledger, container, requested, onSelect) {
  const section = el("section", null, "ce-quantitative");
  section.id = "ce-tanbreez";
  section.setAttribute("aria-labelledby", "ce-tanbreez-title");
  const heading = el("h3", "Who controls Greenland’s Tanbreez project?");
  heading.id = "ce-tanbreez-title";
  const [viewField, view] = autoSelect("Tanbreez analysis", [
    ["control", "Project control and federal finance"],
    ["seller", "Rimbal’s share sales and transfers"],
    ["funding", "Alyeska placements and European Lithium sales"],
    ["cantor", "Cantor’s reported shareholdings"],
    ["market", "Critical Metals market comparisons"],
    ["territory", "Greenland sovereignty bets"],
  ]);
  const content = el("div");
  section.append(heading, viewField, content);
  container.append(section);

  const day = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
  const labelDate = (date) => day.format(new Date(date + "T00:00:00Z"));
  const dollars = new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: 0,
  });
  const dollarsPrecise = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const pct = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const original = (id) => ledger.sourceById.get(id)?.published <= through;
  function cite(target, pairs) {
    const visible = pairs.filter(([, id]) => original(id))
      .map(([label, id]) => [label, ledger.sourceById.get(id).url]);
    if (visible.length) sourceLinks(target, visible);
  }
  function graphLink(target, label, entity, edge) {
    const link = el("a", label);
    link.href = "?" + new URLSearchParams({ case: "greenland", entity, item: edge, through });
    const links = el("div", null, "ce-audit-sources");
    links.append(link);
    target.append(links);
  }

  function control() {
    const records = [
      { id: "tanbreez-first-stake", title: "July 2024 share exchange", share: 42, edge: "tanbreez-pre-control",
        detail: "Critical Metals increased its interest to approximately 42%. It issued about 8.4 million shares to Rimbal in this stage." },
      { id: "tanbreez-control-release", title: "April 2026 control acquisition", share: 92.5, edge: "tanbreez-control",
        detail: "Rimbal transferred 50.5 percentage points of the project. Critical Metals issued 14,500,000 ordinary shares at closing on April 29." },
      { id: "tanbreez-merger", title: "November 2026 European Lithium merger", share: 100, edge: "tanbreez-closed",
        detail: "Critical Metals obtained the remaining 7.5% through European Lithium. The 90,539,994 shares issued in the schemes and associated rights covered the whole company." },
    ].filter((entry) => original(entry.id));
    content.append(el("h4", "Project ownership"));
    if (records.length) {
      const [field, stage] = autoSelect("Ownership milestone", records.map((entry) => [entry.id, entry.title]));
      const detail = el("div");
      function drawStage() {
        const entry = records.find((record) => record.id === stage.value);
        const values = el("dl", null, "ce-auto-trade-windows");
        autoMeasure(values, "Critical Metals’ reported project interest", pct.format(entry.share) + "%");
        detail.replaceChildren(values, shareBar(entry.share, 100), el("p", entry.detail));
        cite(detail, [["Ownership announcement or filing", entry.id], ["Stage 2 Form 6-K", "tanbreez-control-filing"]]
          .filter(([label]) => label !== "Stage 2 Form 6-K" || entry.share === 92.5));
        if (entry.share !== 92.5 || original("tanbreez-control-filing")) {
          graphLink(detail, "Trace this stake in the network", "critical-metals-corp", entry.edge);
        }
      }
      stage.value = records.at(-1).id;
      stage.addEventListener("change", drawStage);
      content.append(field, detail);
      drawStage();
    } else {
      content.append(el("p", "No ownership milestone in this review was public by the selected date."));
    }

    if (original("tanbreez-exim-letter")) {
      content.append(el("h4", "U.S. financing and reported equity talks"),
        el("p", "The company disclosed a nonbinding U.S. EXIM letter for up to $120 million with a proposed 15-year term, subject to review and definitive financing documents."));
      cite(content, [["June 16 letter announcement", "tanbreez-exim-letter"]]);
      if (original("tanbreez-exim-expiry")) {
        content.append(el("p", "European Lithium reported that the letter expired June 14, 2026. The September report said an application to renew it was in progress."));
        cite(content, [["European Lithium’s September report", "tanbreez-exim-expiry"]]);
      }
      if (original("tanbreez-post-merger")) {
        content.append(el("p", "In November the issuer was still seeking renewal and possible expansion. It reported $264.5 million in company-wide cash immediately after the November 5 merger."));
        cite(content, [["November issuer update", "tanbreez-post-merger"]]);
      }
      if (original("tanbreez-exim-register")) {
        content.append(el("p", "The public EXIM extract through June 2026 had no match for Tanbreez, Critical Metals, Rimbal or European Lithium across 53,068 records. The screen covers those names and that reporting period."));
        cite(content, [["EXIM authorization data", "tanbreez-exim-register"]]);
      }
    }
    if (original("tanbreez-reuters-equity")) {
      content.append(el("p", "Reuters reported talks about a U.S. stake in October 2025. An executed purchase or federal disbursement remains undocumented in the records reviewed here."));
      cite(content, [["October 3 Reuters report", "tanbreez-reuters-equity"]]);
    }
    if (original("ukraine-velta-crml-acquisition")) {
      const link = el("a", "Follow the proposed Velta resale in Ukraine");
      link.href = "?" + new URLSearchParams({case: "ukraine", view: "data", through}) + "#ce-velta-financing";
      content.append(el("h4", "The proposed Velta cash"),
        el("p", "Critical Metals said it would apply net proceeds from a proposed titanium asset resale to Tanbreez if both Velta transactions close."), link);
    }
  }

  function seller() {
    content.append(el("h4", "Shares issued to Rimbal and later dispositions"));
    if (through < audit.initial_filing) {
      content.append(el("p", "Rimbal’s initial ownership filing was unavailable by the selected date."));
      return;
    }
    const measures = el("dl", null, "ce-auto-trade-windows");
    autoMeasure(measures, "Shares issued to Rimbal at closing", number.format(audit.issued_at_closing));
    autoMeasure(measures, "Beneficial shares in May filing", number.format(audit.initial_balance));
    if (original("tanbreez-annual-value")) {
      autoMeasure(measures, "Audited issue fair value", dollars.format(audit.issue_fair_value_usd));
      autoMeasure(measures, "Accounting fair value per share issued", dollarsPrecise.format(audit.issue_fair_value_per_share));
    }
    content.append(measures,
      el("p", "Gregory Bennett Barnes is Rimbal’s sole owner. The percentage in the initial filing used the issuer’s pre-issuance March share count."));
    cite(content, [["Rimbal’s May Schedule 13D", "tanbreez-rimbal-initial"], ["Acquisition accounting, Note 30", "tanbreez-annual-value"]]);
    if (through < audit.amended_filing) return;
    const [field, filter] = autoSelect("Reported share movements", [
      ["all", "All movements"], ["open-market sale", "Open-market sales"], ["consultant compensation", "Consultant compensation"],
    ]);
    const detail = el("div");
    function drawTransactions() {
      const sale = el("dl", null, "ce-auto-trade-windows");
      if (filter.value !== "consultant compensation") {
        autoMeasure(sale, "Shares sold", number.format(audit.sold_shares));
        autoMeasure(sale, "Disclosed gross proceeds", dollars.format(audit.disclosed_proceeds_usd));
      }
      if (filter.value !== "open-market sale") {
        autoMeasure(sale, "Shares transferred as compensation", number.format(audit.compensation_shares));
      }
      const list = el("ul", null, "ce-record-list");
      for (const { movement, balance } of audit.movements) {
        if (filter.value !== "all" && filter.value !== movement.kind) continue;
        const line = el("li");
        const cash = movement.disclosed_proceeds_usd == null ? "" : " · " + dollars.format(movement.disclosed_proceeds_usd);
        line.append(el("strong", labelDate(movement.date)), el("p", `${number.format(movement.shares)} shares · ${movement.kind}${cash}`));
        if (filter.value === "all") line.append(el("p", `${number.format(balance)} shares after movement`));
        list.append(line);
      }
      detail.replaceChildren(sale, list);
    }
    filter.addEventListener("change", drawTransactions);
    content.append(field, detail, el("p", `Rimbal retained ${number.format(audit.reported_balance)} shares, or ${pct.format(audit.retained_pct)}% of the November share count. The denominator excludes subsidiary-held shares whose voting and dividend rights are suspended.`),
      el("p", "The filings leave the consultants unnamed and do not connect them to the proposed Velta buyer."));
    drawTransactions();
    cite(content, [["December Schedule 13D amendment", "tanbreez-rimbal-amendment"], ["Issuer’s outstanding share count", "tanbreez-post-merger"]]);
    graphLink(content, "Trace Rimbal’s December position", "rimbal-pty-ltd", "tanbreez-rimbal-retained");
  }

  function cantor() {
    content.append(el("h4", "Cantor’s reported Critical Metals position"));
    if (original("tanbreez-cantor-origination")) {
      content.append(el("p", "The prospectus records 1.2 million shares issued to Cantor Fitzgerald & Co. for deferred underwriting fees and 47,250 shares exchanged from the private Sizzle placement."));
      cite(content, [["Issuer prospectus", "tanbreez-cantor-origination"]]);
    }
    const filed = data.cantor.filter((row) => row.filed <= through);
    if (filed.length) {
      const options = filed.map((row) => [row.source, `${labelDate(row.period)} · filed ${labelDate(row.filed)} (${row.form})`]);
      const [field, quarter] = autoSelect("Cantor holdings filing", options);
      const result = el("div");
      quarter.value = filed.at(-1).source;
      function drawQuarter() {
        const row = filed.find((entry) => entry.source === quarter.value);
        const stats = el("dl", null, "ce-auto-trade-windows");
        if (row.shares === null) {
          result.replaceChildren(el("p", "The reviewed table has no row for either the Critical Metals ordinary-share or warrant CUSIP."));
        } else {
          autoMeasure(stats, "Reported ordinary shares", number.format(row.shares));
          autoMeasure(stats, "Reported quarter-end value", dollars.format(row.reported_value_usd));
          result.replaceChildren(stats);
        }
        cite(result, [["Read the original SEC information table", row.source]]);
      }
      quarter.addEventListener("change", drawQuarter);
      content.append(field, result);
      drawQuarter();
      content.append(el("p", "Form 13F reports an institutional holding on a quarter-end date. It supplies no transaction dates, realized gains or personal allocation."));
    } else {
      content.append(el("p", "No Cantor quarter in this screen was public by the selected date."));
    }
    if (original("tanbreez-cantor-004287")) {
      content.append(el("p", "The September 2025 quarter closed three days before Reuters reported the equity talks. Cantor reported 190,405 shares in November, under its CF Secured manager number."));
    }
    if (original("grf-lutnick-waiver")) {
      content.append(el("p", "The White House waiver says gains and losses on the interests covered by the May 16 fixed-price agreements went to the buyers from signing."));
    }
    if (original("grf-lutnick-october-oge")) {
      content.append(el("p", "Lutnick’s November ethics filing dates his reported Cantor and CF Group Management sales to October 6 and gives May 16 as the contract date."));
    }
    cite(content, [["White House waiver", "grf-lutnick-waiver"], ["Lutnick’s transaction disclosure", "grf-lutnick-october-oge"]]);
  }

  function funding() {
    content.append(el("h4", "Which funds and shareholders received the placement cash?"));
    if (original("tanbreez-october-pipe")) {
      const split = el("dl", null, "ce-tanbreez-metrics");
      autoMeasure(split, "Agreed to Critical Metals", "$35 million");
      autoMeasure(split, "Agreed to European Lithium", "$21 million");
      autoMeasure(split, "Agreed to Rimbal", "$14 million");
      content.append(el("p", "The October 5 agreement identifies Alyeska Master Fund as the buyer in all three legs. It reached EDGAR at 9:22 a.m. Eastern on October 6, before the first regular session after the Reuters report."), split,
        el("p", "The primary issuer leg comprised five million new ordinary shares and warrants for ten million more. European Lithium and Rimbal sold shares they already held."));
      cite(content, [["Purchase agreement and allocation schedules", "tanbreez-october-pipe"]]);
      graphLink(content, "Trace Alyeska’s purchases in the network", "alyeska-master-fund", "tanbreez-aly-pipe");
    }
    if (original("tanbreez-second-pipe")) {
      content.append(el("p", "Alyeska separately agreed to a $50 million primary subscription on October 15 for 1,470,000 new shares and a pre-funded warrant covering 1,560,303 shares."));
      cite(content, [["Alyeska’s second primary agreement", "tanbreez-second-pipe"], ["Alyeska’s resale prospectus", "tanbreez-aly-resale"]]);
    }
    if (original("tanbreez-eur-october-16")) {
      content.append(el("p", "European Lithium separately reported about $50 million from an October 16 block sale of existing shares."));
    }
    const sales = data.secondary_sales.filter((row) => row.public <= through);
    if (!sales.length) {
      content.append(el("p", "No European Lithium sale in this review was public by the selected date."));
      return;
    }
    content.append(el("h4", "European Lithium’s disclosed block sales"));
    const october = sales.filter((row) => row.public >= "2025-10-01");
    if (october.length === 3 && october.every((row) => row.net_public <= through)) {
      const amounts = el("dl", null, "ce-tanbreez-metrics");
      autoMeasure(amounts, "Shares sold across three October blocks", number.format(october.reduce((sum, row) => sum + row.shares, 0)));
      autoMeasure(amounts, "October proceeds reported by European Lithium", "About " + dollars.format(october.reduce((sum, row) => sum + row.net, 0)));
      content.append(amounts);
    }
    const [field, selector] = autoSelect("Share sale", sales.map((row) => [row.id, row.label]));
    const controls = el("div", null, "ce-auto-controls ce-auto-market-controls");
    controls.append(field);
    const receipt = el("div");
    async function showSale() {
      const row = sales.find((entry) => entry.id === selector.value);
      const stats = el("dl", null, "ce-tanbreez-metrics");
      autoMeasure(stats, "Block shares", number.format(row.shares));
      autoMeasure(stats, "Price per share", dollarsPrecise.format(row.price_minor / 100));
      if (row.net_public <= through) autoMeasure(stats, "Reported proceeds to European Lithium", dollars.format(row.net));
      if (row.filing_date <= through) autoMeasure(stats, "Shares retained in the SEC filing", number.format(row.remaining));
      receipt.replaceChildren(stats, el("p", row.note));
      sourceLinks(receipt, [["Block sale announcement or agreement", row.source],
        ...(row.filing_date <= through ? [["Schedule 13D amendment", row.sec]] : [])]);
      try {
        const replay = await load(row.id + ".json");
        if (!receipt.isConnected || selector.value !== row.id) return;
        const gross = el("p", `Block value calculated from price and quantity: ${dollarsPrecise.format(replay.agreed_gross_minor / 100)}.`, "ce-note");
        receipt.append(gross);
        if (row.filing_date <= through) sourceLinks(receipt, [["Download the block calculation", resource + row.id + ".json"]]);
      } catch {
        if (receipt.isConnected && selector.value === row.id) {
          receipt.append(el("p", "The archived block calculation is temporarily unavailable.", "ce-note"));
        }
      }
    }
    selector.value = sales.at(-1).id;
    selector.addEventListener("change", showSale);
    content.append(controls, receipt,
      el("p", "Gross block price, issuer financing and net proceeds to a selling shareholder measure different cash flows. The records leave attribution to the federal equity talks open.", "ce-note"));
    showSale();
  }

  function market() {
    content.append(el("h4", "Critical Metals around the announcement dates"));
    const events = data.events.filter((entry) => entry.first_event_session <= through);
    if (!events.length) {
      content.append(el("p", "The first market window in this comparison is later than the selected date."));
      return;
    }
    const [eventField, eventSelect] = autoSelect("Market event", events.map((entry) => [entry.id, entry.title]));
    const [factorField, factor] = autoSelect("Sector benchmark", [["lit", "Lithium and battery technology ETF (LIT)"],
      ["remx", "Rare earth and strategic metals ETF (REMX)"]]);
    const controls = el("div", null, "ce-auto-controls ce-auto-market-controls");
    controls.append(eventField, factorField);
    const details = el("div");
    async function loadEvent() {
      const event = events.find((entry) => entry.id === eventSelect.value);
      const model = factor.value;
      const file = event.files[model];
      const isCurrent = () => details.isConnected && event.id === eventSelect.value && model === factor.value;
      details.replaceChildren(el("p", "Loading daily returns…"));
      try {
        const benchmark = await load(file);
        if (!isCurrent()) return;
        const eligible = benchmark.rolling.filter((entry) => entry.event.end_session <= through &&
          (!event.max_horizon || entry.horizon_sessions <= event.max_horizon));
        const [horizonField, horizon] = autoSelect("Trading sessions from the announcement",
          eligible.map((entry) => [String(entry.horizon_sessions), String(entry.horizon_sessions)]));
        const result = el("div");
        const volume = data.adjacent.find((entry) => entry.id === event.id)?.rows;
        const rank = audit.volume_ranks.find((entry) => entry.id === event.id);
        const first = volume?.find((row) => row.relative_session === 0);
        function drawWindow() {
          const row = eligible.find((entry) => String(entry.horizon_sessions) === horizon.value);
          const stats = el("dl", null, "ce-tanbreez-metrics");
          autoMeasure(stats, "CRML adjusted return", signedReturn.format(row.event.actual_pct) + "%");
          autoMeasure(stats, `Gap against the ${model.toUpperCase()}/SPY forecast`, signedReturn.format(row.event.gap_pp) + " pp");
          result.replaceChildren(stats, rollingGap(row, "selected-window"));
          if (rank || first) {
            const shares = rank ? rank.event_shares : first.share_volume;
            const earlierCount = rank ? rank.earlier_sessions : first.comparison_sessions;
            const earlierAtLeast = rank ? rank.earlier_at_least : first.rolling_volume_at_least;
            const term = el("strong", number.format(shares) + " shares");
            const item = el("p");
            item.append(term, ` traded in the first session. ${earlierAtLeast} of ${earlierCount} prior sessions matched or exceeded that volume.`);
            result.append(item);
          }
        }
        horizon.addEventListener("change", drawWindow);
        const horizonControls = el("div", null, "ce-auto-controls ce-auto-market-controls");
        if (!event.max_horizon) horizonControls.append(horizonField);
        details.replaceChildren(horizonControls, result, el("p", event.release));
        if (!event.context_after || through >= event.context_after) details.append(el("p", event.context));
        drawWindow();
        if (volume) {
          const observed = volume.filter((row) => row.session <= through &&
            (!event.max_horizon || row.relative_session <= 0));
          const table = el("details", null, "ce-chart-table");
          table.append(el("summary", "See adjacent sessions and volume ranks"));
          const list = el("ul", null, "ce-record-list");
          for (const row of observed) {
            const item = el("li");
            item.append(el("strong", labelDate(row.session)),
              el("p", `${signedReturn.format(row.adjusted_return_pct)}% · ${number.format(row.share_volume)} shares`),
              el("p", `${row.rolling_volume_at_least} of ${row.comparison_sessions} previous sessions matched or exceeded that volume.`, "ce-note"));
            list.append(item);
          }
          table.append(list);
          details.append(table);
        }
        sourceLinks(details, [[event.source_label || "Announcement or filing", event.source],
          ["Download the return benchmark", resource + file]]);
        if (event.id === "tanbreez-federal-equity-talks") {
          cite(details, [["October 6 placement filing", "tanbreez-october-pipe"],
            ["Bloomberg’s midday White House report", "tanbreez-october-counterreport"]]);
        }
        if (event.id.startsWith("tanbreez-prior-")) {
          cite(details, [["Reuters on the June 12 letter", "tanbreez-june-reuters"],
            ["June 12 rare-earth licensing news", "tanbreez-june-china"],
            ["ASX trading halt in European Lithium", "tanbreez-june-eur-halt"]]);
        }
      } catch {
        if (!isCurrent()) return;
        const retry = el("button", "Retry daily returns");
        retry.type = "button";
        retry.addEventListener("click", loadEvent);
        details.replaceChildren(el("p", "The return benchmark could not be loaded."), retry);
      }
    }
    content.append(controls, details,
      el("p", "Daily prices can combine reactions to several announcements. The rolling comparisons measure unusual returns under the selected model. Trader identity and information access require separate records.", "ce-note"));
    eventSelect.addEventListener("change", loadEvent);
    factor.addEventListener("change", loadEvent);
    loadEvent();
  }

  function territory() {
    const h = el("h4", "What did Greenland sovereignty markets trade?");
    content.append(h);
    const cases = data.territory.events.filter((entry) => entry.date <= through);
    if (!cases.length) {
      content.append(el("p", "Neither event in this comparison had occurred by the selected date."));
      return;
    }
    const [eventField, eventSelect] = autoSelect("Territory event", cases.map((entry) => [entry.id, entry.title]));
    const [venueField, venue] = autoSelect("Contract venue", [["polymarket", "Polymarket International"], ["kalshi", "Kalshi"]]);
    const [clockField, clock] = autoSelect("Time window", [["compact", "Around the press reports"], ["daily", "Full Eastern calendar days"]]);
    const controls = el("div", null, "ce-auto-controls ce-auto-market-controls");
    controls.append(eventField, venueField, clockField);
    const target = el("div");
    const etDay = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
    const etTime = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
    const cash = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const price = (value) => cash.format(value * 100) + "¢";
    const untilDay = (timestamp) => {
      const fields = Object.fromEntries(etDay.formatToParts(new Date(timestamp * 1000 - 1)).map(({type, value}) => [type, value]));
      return `${fields.year}-${fields.month}-${fields.day}`;
    };
    eventSelect.value = cases.at(-1).id;
    content.append(controls, target);
    function resultText(row) {
      return row.fills ? `${number.format(row.fills)} ${row.fills === 1 ? "trade" : "trades"}` : "No executions";
    }
    async function loadWindows() {
      const key = eventSelect.value;
      const marketId = venue.value;
      const period = clock.value;
      const event = cases.find((row) => row.id === key);
      const contract = data.territory.contracts.find((row) => row.venue === marketId);
      const file = event.id + "-" + period + ".json";
      const isCurrent = () => target.isConnected && eventSelect.value === key &&
        venue.value === marketId && clock.value === period;
      target.replaceChildren(el("p", "Loading exchange records…"));
      try {
        const result = await load(file);
        if (!isCurrent()) return;
        const tape = result.markets.find((row) => row.id === marketId);
        const windows = tape.windows.slice(-3).filter((row) => untilDay(row.end) <= through);
        const largest = Math.max(1, ...windows.map((row) => row.fills));
        const bars = el("div", null, "ce-auto-bars ce-territory-windows");
        bars.setAttribute("role", "group");
        bars.setAttribute("aria-label", "Executed trades by window");
        const buttons = windows.map((row) => {
          const button = el("button");
          button.type = "button";
          button.append(el("span", row.label), el("strong", resultText(row)));
          button.style.setProperty("--ce-auto-share", (100 * row.fills / largest) + "%");
          bars.append(button);
          return button;
        });
        const stats = el("dl", null, "ce-tanbreez-metrics");
        const focus = el("p", null, "ce-note");
        function drawWindow(index) {
          const row = windows[index];
          buttons.forEach((button, position) => button.setAttribute("aria-pressed", String(position === index)));
          stats.replaceChildren();
          autoMeasure(stats, "Direct Yes purchase notional", cash.format(row.yes_buy_notional) + " " + tape.currency);
          autoMeasure(stats, "First and last Yes-equivalent trade prices",
            row.first_yes_price === null ? "No trade price" : `${price(row.first_yes_price)} → ${price(row.last_yes_price)}`);
          autoMeasure(stats, "Direct Yes purchases", number.format(row.yes_buy_fills) + " of " + number.format(row.fills) + " trades");
          if (period === "compact") {
            focus.textContent = `${etTime.format(new Date(row.start * 1000))} to ${etTime.format(new Date(row.end * 1000))} Eastern · ${number.format(row.contracts)} contracts traded`;
          } else {
            focus.textContent = `${row.label} (Eastern) · ${number.format(row.contracts)} contracts traded`;
          }
        }
        buttons.forEach((button, index) => button.addEventListener("click", () => drawWindow(index)));
        target.replaceChildren(el("p", contract.rule), bars, stats, focus);
        drawWindow(Math.min(windows.length - 1, 1));
        const earlier = tape.windows.slice(0, -3);
        const history = el("details", null, "ce-chart-table");
        history.append(el("summary", period === "compact" ? "See seven earlier windows at the same clock time" : "See seven earlier calendar days"));
        const rows = el("ul");
        for (const row of earlier) {
          rows.append(el("li", `${row.label} · ${resultText(row)} · ${cash.format(row.yes_buy_notional)} ${tape.currency} in direct Yes purchases`));
        }
        history.append(rows);
        target.append(history, el("p", event.clock_note));
        if (event.id === "greenland-december-24" && marketId === "polymarket" && period === "daily") {
          target.append(el("p", "The one December 24 direct Yes purchase in this feed was 10,000 contracts at 0.30¢ at 9:37:32 p.m. Eastern."));
        }
        if (through >= data.as_of) target.append(el("p", "The platform recorded a No resolution for this contract."));
        cite(target, event.sources.map(([label, id]) => [label, id]));
        sourceLinks(target, [["Contract rules and outcome", tape.url],
          ["Download the Blood analysis", resource + file],
          ["Download contract and clock metadata", resource + "tanbreez-records.json"]]);
      } catch {
        if (!isCurrent()) return;
        const retry = el("button", "Retry exchange records");
        retry.type = "button";
        retry.addEventListener("click", loadWindows);
        target.replaceChildren(el("p", "The exchange records could not be loaded."), retry);
      }
    }
    for (const select of [eventSelect, venue, clock]) select.addEventListener("change", loadWindows);
    loadWindows();
  }

  const draw = { control, seller, funding, cantor, market, territory };
  const subviews = { market: "ce-tanbreez-trading", territory: "ce-greenland-territory", funding: "ce-greenland-funding" };
  view.value = Object.keys(subviews).find((key) => subviews[key] === requested) ?? "control";
  function select() {
    content.replaceChildren();
    content.id = subviews[view.value] ?? "";
    draw[view.value]();
  }
  view.addEventListener("change", () => {
    select();
    onSelect(subviews[view.value] ?? section.id);
  });
  select();
  if (through >= data.as_of) sourceLinks(section, [
    ["Download the share reconciliation and volume ranks", resource + "tanbreez-audit.json"],
    ["Download the filing and publication clocks", resource + "tanbreez-records.json"],
  ]);
}

function iranExecutionCurve(market, seriesEnd, clock) {
  const start = seriesEnd - 7200;
  const x = (time) => 39 + 258 * (time - start) / 7200;
  const y = (price) => 114 - 99 * price / 1_000_000;
  const format = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
  const graphic = svg("svg", { role: "img", viewBox: "0 0 320 139",
    "aria-label": `Recent ${market.price_label} execution prices for ${market.title}, with ${clock.label} marked` });
  for (const level of [0, 500_000, 1_000_000]) {
    graphic.append(svg("line", { x1: 36, x2: 298, y1: y(level), y2: y(level), class: "ce-axis-rule" }),
      svg("text", { x: 32, y: y(level) + 4, "text-anchor": "end" }, `${level / 10_000}¢`));
  }
  graphic.append(svg("line", { x1: x(clock.time), x2: x(clock.time), y1: 9, y2: 118, class: "ce-strike-rule" }));
  let previous = null;
  for (const price of market.curve) {
    const center = (price.low + price.high) / 2;
    if (previous && price.time - previous.time <= 300) {
      graphic.append(svg("line", { x1: x(previous.time), x2: x(price.time), y1: y(previous.center), y2: y(center),
        class: "ce-iran-price-line" }));
    }
    graphic.append(svg("line", { x1: x(price.time), x2: x(price.time), y1: y(price.low), y2: y(price.high),
      class: "ce-iran-price-line" }), svg("circle", { cx: x(price.time), cy: y(center), r: 2.2, class: "ce-iran-price-dot" }));
    previous = { time: price.time, center };
  }
  for (const [time, align] of [[start, "start"], [seriesEnd, "end"]]) {
    graphic.append(svg("text", { x: x(time), y: 133, "text-anchor": align }, format.format(new Date(time * 1000))));
  }
  return graphic;
}

function renderIranNewYear(data, through, container) {
  const section = el("section", null, "ce-field-audit ce-iran-new-year");
  const title = el("h3", "When did Iran strike contracts move?");
  title.id = "ce-iran-new-year-trading";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);
  if (!data) {
    section.append(el("p", "This comparison was unavailable by the selected date."));
    return;
  }
  const contracts = data.markets.map((market) => market.venue === "Kalshi"
    ? { ...market, title: market.title.replace(" by February 1", " before February 1") } : market);
  const [contractField, contract] = autoSelect("Iran market", contracts.map(({ id, venue, title }) => [id, `${venue} · ${title}`]));
  const [clockField, clock] = autoSelect("Public report", data.clocks.map(({ id, label }) => [id, label]));
  const [spanField, span] = autoSelect("Minutes either side of the report", [["15", "15 minutes"], ["5", "5 minutes"], ["30", "30 minutes"]]);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(contractField, clockField, spanField);
  const headline = el("p", null, "ce-note");
  const chart = el("figure", null, "ce-iran-curve");
  const periods = el("div", null, "ce-iran-windows");
  periods.setAttribute("aria-live", "polite");
  const baseline = el("p");
  const citations = el("div");
  const dollars = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const amount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const east = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit",
    second: "2-digit", timeZoneName: "short" });
  const timing = el("p", null, "ce-note");
  timing.setAttribute("aria-live", "polite");
  section.append(controls, headline, chart, periods, timing, baseline, citations);
  const graph = el("a", "Trace the presidential statement in 3D");
  graph.href = `?${new URLSearchParams({ case: "iran", through, entity: "donald-trump", item: "trump-iran-newyear-strike" })}`;
  const claim = el("a", "Review the evidence on trading and prior knowledge");
  claim.href = `?${new URLSearchParams({ case: "iran", through, view: "questions", item: "iran-newyear-trade-attribution" })}#ce-explorer`;
  const archive = el("a", "Download the Blood audit");
  archive.href = resource + "iran-new-year-reproduction.zip";
  archive.download = "";
  const related = el("div", null, "ce-audit-sources");
  related.append(graph, claim, archive);
  section.append(related);

  function period(label, values, poly) {
    const group = el("div", null, "ce-iran-window");
    const metrics = el("dl", null, "ce-audit-figures");
    const cents = (price) => `${(price / 10_000).toFixed(2)}¢`;
    const last = values.last;
    const price = !last ? "No execution in window" : last.low === last.high
      ? cents(last.low) : `${cents(last.low)} to ${cents(last.high)}`;
    autoMeasure(metrics, "Price in last execution second", price);
    autoMeasure(metrics, "Fills", number.format(values.fills));
    autoMeasure(metrics, "Contracts traded", amount.format(values.shares_micros / 1_000_000));
    if (poly) {
      autoMeasure(metrics, "Direct No purchases", `${dollars.format(values.direct_amount_micros / 1_000_000)} USDC`);
      autoMeasure(metrics, "No-buying wallets", number.format(values.direct_buyers));
      if (values.direct_amount_micros > 0) {
        autoMeasure(metrics, "Largest wallet’s share", `${(100 * values.top_direct_buyer_micros / values.direct_amount_micros).toFixed(1)}%`);
      }
    }
    group.append(el("h4", label), metrics);
    return group;
  }

  function draw() {
    const market = contracts.find(({ id }) => id === contract.value);
    const reference = data.clocks.find(({ id }) => id === clock.value);
    const observation = market.comparisons.find((row) => row.clock === clock.value && row.minutes === Number(span.value));
    const poly = market.venue === "Polymarket";
    const minuteOnly = reference.id === "reuters-attribution";
    const instant = new Date(reference.time * 1000);
    const displayTime = minuteOnly
      ? instant.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", timeZoneName: "short" })
      : east.format(instant);
    headline.textContent = `${reference.publisher} · ${displayTime}. ${reference.note}`;
    const boundary = data.boundaries?.[market.id]?.[`${reference.id}-${observation.minutes}`];
    const money = (micros) => dollars.format(micros / 1_000_000);
    timing.textContent = "";
    if (minuteOnly) {
      timing.textContent = "The comparison uses the start of the published minute. The exact second is unknown.";
      if (boundary) {
        const range = ([a, b]) => a === b ? money(a) : `${money(a)} to ${money(b)}`;
        timing.textContent += ` Across all 60 possible seconds, direct No purchases were ${range(boundary.before)} USDC before the cutoff and ${range(boundary.after)} USDC from the cutoff onward.`;
      }
    } else if (boundary?.same_second) {
      timing.textContent = `One purchase of ${money(boundary.same_second)} USDC shares the post’s timestamp to the second. The records cannot tell which came first. Excluding that second and keeping the end time fixed gives ${money(boundary.later)} USDC. Of ${observation.history.windows} earlier windows, ${boundary.at_least_later} matched or exceeded that amount.`;
    }
    timing.hidden = !timing.textContent;
    chart.replaceChildren(iranExecutionCurve(market, data.through, reference),
      el("figcaption", "Each five-minute interval shows its last execution second. A line through a point spans the observed prices in that second. Times are Eastern. The dashed line marks the comparison cutoff."));
    periods.replaceChildren(period(`Before · ${market.price_label}`, observation.before, poly),
      period(`From cutoff · ${market.price_label}`, observation.after, poly));
    const { history } = observation;
    baseline.textContent = poly
      ? `Of ${history.windows} earlier windows of the same length, ${history.at_least_pre_direct} matched or exceeded the direct No purchases immediately before this report and ${history.at_least_post_direct} matched or exceeded the total from the cutoff. Fills in the cutoff second enter the second window.`
      : `These contracts concern diplomacy or shipping. Of ${history.windows} earlier windows, ${history.nonempty_windows} contained a trade. The January 1 NYSE holiday closed the U.S. cash session.`;
    citations.replaceChildren();
    sourceLinks(citations, [["Public report", reference.url], ["Contract", market.url], ["Venue record", market.source_url]]);
    citations.append(el("p", poly
      ? "No pays if a qualifying U.S. strike occurs inside the contract’s Tehran-time window. Direct No purchases sum the price times the quantity of each taker fill, before fees. Later fee settings cannot establish what traders paid on earlier fills. The feed leaves beneficial ownership, net exposure, gains and order-entry times unresolved."
      : "Kalshi’s public trade feed supplies execution prices and quantities. It leaves trader identity and exposure unresolved.", "ce-note"));
  }
  for (const control of [contract, clock, span]) control.addEventListener("change", draw);
  draw();
}

function renderIranFeeDistribution(data) {
  const details = el("details", null, "ce-iran-distribution");
  const title = el("summary", "Where did the fee wallet send its funds?");
  const fmt = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cash = (micros) => `${fmt.format(micros / 1_000_000)} pUSD`;
  const labelByAddress = new Map(data.transfers.map(({ to, label }) => [to, label]));
  const days = data.daily_windows;
  const [dayField, day] = autoSelect("Midnight distribution (UTC)",
    days.map(({ midnight_utc }) => [midnight_utc, midnight_utc.slice(0, 10)]));
  const control = el("div", null, "ce-auto-controls");
  control.append(dayField);
  const metrics = el("dl", null, "ce-audit-figures");
  metrics.setAttribute("aria-live", "polite");
  const transactions = el("div", null, "ce-audit-sources");
  const notes = el("div");
  sourceLinks(notes, [["DefiLlama’s address labels", data.labels_url]]);
  details.append(title,
    el("p", `The fee address sent ${cash(data.total)} in four transfers around 7 p.m. Eastern on January 1. The same four addresses received transfers in the same order shortly after midnight UTC on each of the preceding seven days. Six of those rounds moved more money.`),
    control, metrics, transactions,
    el("p", "The address labels describe the apparent payment roles. The pooled transfers leave the source of individual funds, ultimate recipients and any payment to an investor or official unresolved.", "ce-note"), notes);
  function draw() {
    const record = days.find(({ midnight_utc }) => midnight_utc === day.value);
    metrics.replaceChildren();
    transactions.replaceChildren();
    for (const row of record.transfers) {
      const label = labelByAddress.get(row.to);
      autoMeasure(metrics, label, cash(row.micros));
      appendLink(transactions, `${label} transaction`, `https://polygonscan.com/tx/${row.tx}`);
    }
    autoMeasure(metrics, "Total sent", cash(record.total));
  }
  day.addEventListener("change", draw);
  draw();
  return details;
}

function renderIranWalletCash(data, distribution, through, container) {
  const section = el("section", null, "ce-field-audit ce-iran-wallet-cash");
  const title = el("h3", "Where did the pre-report wallets’ cash go?");
  title.id = "ce-iran-wallet-cash";
  section.setAttribute("aria-labelledby", title.id);
  const [contractField, contract] = autoSelect("Ceasefire deadline", [
    ["all", "All three deadlines"], ...[2, 3, 4].map((day) => [String(day), `January ${day}`]),
  ]);
  const [periodField, period] = autoSelect("Cash-flow period", [
    ["2", "After the first verified blast post"], ["1", "15 minutes before the blast post"],
    ["0", "Earlier contract activity"], ["all", "All observed contract activity"],
  ]);
  const [proxyField, proxy] = autoSelect("Proxy wallet", [
    ["all", "All 20 wallets"], ...Array.from({ length: data.proxies }, (_, i) => [String(i + 1), `Wallet ${i + 1}`]),
  ]);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(contractField, periodField, proxyField);
  const output = el("div");
  output.setAttribute("aria-live", "polite");
  const dollars = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const usd = (value) => `${dollars.format(value / 1_000_000)} USDC`;
  const labels = [
    ["No purchases", "buy_no", "debit"], ["Yes purchases", "buy_yes", "debit"], ["Collateral committed by splits", "split", "debit"],
    ["No sale proceeds", "sell_no", "credit"], ["Yes sale proceeds", "sell_yes", "credit"],
    ["Collateral returned by merges", "merge", "credit"], ["Settlement redemptions", "redeem", "credit"],
  ];
  const sources = el("div");
  sourceLinks(sources, [
    ["Wallet activity reference", "https://docs.polymarket.com/trading/wallet-activity"],
    ["How splits, merges and redemptions work", "https://docs.polymarket.com/trading/positions/manage"],
    ["Example Polygon fee receipt", `https://polygonscan.com/tx/${data.fee_example}`],
    ["Address that received the fees", `https://polygonscan.com/address/${data.fee_recipient}`],
    ["Evidence on payouts and attribution", `?${new URLSearchParams({ case: "iran", through, view: "questions", item: "iran-newyear-trade-attribution" })}#ce-explorer`],
  ]);
  const archive = el("a", "Download the Blood cash-flow audit");
  archive.href = resource + "iran-wallet-cash-reproduction.zip";
  archive.download = "";
  sources.querySelector(".ce-audit-sources").append(archive);
  section.append(title, el("p", `The cohort includes every proxy wallet that bought No as a taker in the January 2 contract in the 15 minutes before the 5:07:59 p.m. Eastern blast post. The account feed and Polygon receipts match all ${data.match_rows} fills. Four carried fees totaling ${(data.fee_paid / 1_000_000).toFixed(6)} pUSD, which accounts for the difference between ${usd(data.tape_spend)} in trade value and ${usd(data.account_spend)} in account debits.`),
    el("p", "Two maker-side No buys added 15.21 USDC in the account feed. The January 2 account view includes all 25 purchases.", "ce-note"),
    controls, output, el("p", `Earlier activity is verified for ${data.earlier_proxies} of the ${data.proxies} proxies. The accounting stops at 7:32 p.m. Eastern on January 1. Gamma showed all three contracts open and fees disabled at 7:34 p.m. Eastern. The earlier fee transfers went to one address whose beneficial owner remains unverified.`),
    el("p", "A merge returns collateral for paired Yes and No tokens. The feed labels cash amounts in USDC. Opening balances, transfers and unsold positions are needed to calculate realized profit.", "ce-note"), sources);
  if (distribution) section.append(renderIranFeeDistribution(distribution));
  container.append(section);

  function draw() {
    const rows = data.flows.filter((row) => (contract.value === "all" || Number(contract.value) === row.day)
      && (period.value === "all" || Number(period.value) === row.period)
      && (proxy.value === "all" || Number(proxy.value) === row.proxy));
    if (!rows.length) {
      output.replaceChildren(el("p", "No activity was recorded for this selection."));
      return;
    }
    const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
    const amounts = labels.map(([label, key, direction]) => ({ label, amount: sum(key), direction }));
    const scale = Math.max(1, ...amounts.map(({ amount }) => amount));
    const bars = el("dl", null, "ce-cash-bars");
    for (const { label, amount, direction } of amounts) {
      const pair = el("div", null, "ce-cash-bar");
      const track = el("dd", null, "ce-cash-track");
      const fill = el("span", null, `ce-cash-fill ce-cash-${direction}`);
      track.setAttribute("aria-hidden", "true");
      fill.style.inlineSize = `${100 * amount / scale}%`;
      track.append(fill);
      pair.append(el("dt", label), el("dd", usd(amount)), track);
      bars.append(pair);
    }
    const net = sum("sell_no") + sum("sell_yes") + sum("merge") + sum("redeem")
      - sum("buy_no") - sum("buy_yes") - sum("split");
    const metrics = el("dl", null, "ce-audit-figures");
    autoMeasure(metrics, "Activity rows", number.format(sum("rows")));
    autoMeasure(metrics, "Collateral merges", number.format(sum("merges")));
    autoMeasure(metrics, "Redemption rows", number.format(sum("redemptions")));
    autoMeasure(metrics, "Net of recorded cash flows", usd(net));
    output.replaceChildren(bars, metrics);
  }
  for (const control of [contract, period, proxy]) control.addEventListener("change", draw);
  draw();
}

function holidayPriceCurve(markets, first, end, clock) {
  const points = markets.flatMap((market) => market.curve);
  const values = points.map(({ price }) => price / 1_000_000);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = Math.max(0.01, (high - low) * 0.08);
  const x = (time) => 54 + 249 * (time - first) / (end - first);
  const y = (price) => 117 - 104 * (price - low + pad) / (high - low + 2 * pad);
  const graphic = svg("svg", { role: "img", viewBox: "0 0 320 144",
    "aria-label": `Five-minute trade closes for ${markets[0].name} around ${clock.label}` });
  const dollars = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const axis = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
  for (const price of [low, (low + high) / 2, high]) {
    graphic.append(svg("line", { x1: 48, x2: 303, y1: y(price), y2: y(price), class: "ce-axis-rule" }),
      svg("text", { x: 46, y: y(price) + 4, "text-anchor": "end" }, dollars.format(price)));
  }
  graphic.append(svg("line", { x1: x(clock.time), x2: x(clock.time), y1: 6, y2: 121, class: "ce-strike-rule" }));
  for (const market of markets) {
    const className = market.venue === "Hyperliquid" ? "ce-holiday-hx" : "ce-holiday-lt";
    let previous;
    for (const point of market.curve) {
      if (previous && point.time - previous.time === 300) {
        graphic.append(svg("line", { x1: x(previous.time), y1: y(previous.price / 1_000_000),
          x2: x(point.time), y2: y(point.price / 1_000_000), class: className }));
      }
      graphic.append(svg("circle", { cx: x(point.time), cy: y(point.price / 1_000_000), r: 1.2, class: className }));
      previous = point;
    }
  }
  for (const [time, align] of [[first, "start"], [end, "end"]]) {
    graphic.append(svg("text", { x: x(time), y: 139, "text-anchor": align }, axis.format(new Date(time * 1000))));
  }
  return graphic;
}

function drawHolidayOil(data, through, panel) {
  const [assetField, asset] = autoSelect("Reference asset", [
    ["wti", "WTI crude oil"], ["brent", "Brent crude oil"], ["gold", "Gold"], ["nasdaq", "XYZ100"], ["btc", "Bitcoin"],
  ]);
  const [clockField, clock] = autoSelect("News clock", data.clocks.map((item) => [item.id, item.label]));
  const [spanField, span] = autoSelect("Window on each side", [["15", "15 minutes"], ["5", "5 minutes"], ["30", "30 minutes"]]);
  const [sampleField, sample] = autoSelect("Historical comparison", [
    ["all", "All 13 previous dates"], ["closed", "Three prior full-closure dates"],
  ]);
  const controls = el("div", null, "ce-auto-controls");
  controls.append(assetField, clockField, spanField, sampleField);
  const news = el("p", null, "ce-note");
  const chart = el("figure", null, "ce-iran-curve ce-holiday-curve");
  const grid = el("div", null, "ce-iran-windows");
  grid.setAttribute("aria-live", "polite");
  const citations = el("div");
  const sources = el("div");
  sourceLinks(sources, [
    ["How the trade.xyz oracle works", "https://docs.trade.xyz/protocol/mechanics/oracle-price/"],
    ["ICE holiday schedule", "https://www.ice.com/publicdocs/Trading_Schedule.pdf#page=4"],
    ["CME holiday settlement notice", "https://www.cmegroup.com/tools-information/holiday-calendar/files/2026/new-years-eve-holiday-settlement-times-2027.pdf"],
    ["Trace the presidential statement in 3D", `?${new URLSearchParams({ case: "iran", through, entity: "donald-trump", item: "trump-iran-newyear-strike" })}`],
  ]);
  const archive = el("a", "Download the Blood market audit");
  archive.href = resource + "iran-holiday-oil-reproduction.zip";
  archive.download = "";
  sources.querySelector(".ce-audit-sources").append(archive);
  panel.replaceChildren(controls, news, chart, grid, el("p",
    "The event estimates use complete one-minute candles and omit the report minute. Historical comparisons use five-minute candles and omit the report’s whole five-minute interval. The return comparison uses absolute moves in windows with trades. The volume comparison includes quiet windows.", "ce-note"),
    citations, sources);
  const size = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
  const precise = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const pct = (row) => !row ? "No executed trades" : `${row.abs_centi_bp ? (row.up ? "+" : "−") : ""}${(row.abs_centi_bp / 10_000).toFixed(2)}%`;

  function venueCard(market, comparison) {
    const card = el("article", null, "ce-iran-window ce-holiday-venue");
    card.append(el("h4", market.venue));
    for (const side of ["before", "after"]) {
      const measured = comparison.exact[side];
      const summary = comparison[sample.value + "_" + side];
      const metrics = el("dl", null, "ce-audit-figures");
      autoMeasure(metrics, side === "before" ? "Before the report" : "After the report", pct(measured));
      if (measured) {
        autoMeasure(metrics, "First and last trade prices", `${precise.format(measured.open / 1_000_000)} → ${precise.format(measured.close / 1_000_000)}`);
        autoMeasure(metrics, "Volume in venue units", size.format(measured.volume / 1_000_000));
        if (market.has_counts) autoMeasure(metrics, "Executions", number.format(measured.trades));
      }
      autoMeasure(metrics, "Five-minute-grid return", pct(comparison.grid[side]));
      if (summary.available && comparison.grid[side]) {
        autoMeasure(metrics, "Earlier windows with a move as large", `${summary.at_least_abs_return} of ${summary.available}`);
      }
      autoMeasure(metrics, "Earlier windows with volume as high", `${summary.at_least_volume} of ${summary.volume_available}`);
      card.append(metrics);
    }
    const dates = el("details", null, "ce-iran-distribution");
    const list = el("dl", null, "ce-audit-figures");
    dates.append(el("summary", "Inspect the prior dates"), list);
    for (const row of comparison.dates) {
      if (sample.value === "closed" && !row.closed) continue;
      autoMeasure(list, formatDay(row.date), `${pct(row.windows.before)} before · ${pct(row.windows.after)} after`);
    }
    card.append(dates);
    return card;
  }

  function draw() {
    const selected = data.clocks.find((item) => item.id === clock.value);
    const markets = data.markets.filter((market) => market.asset === asset.value);
    news.textContent = selected.note;
    chart.replaceChildren(holidayPriceCurve(markets, data.focus + 72_000, data.through, selected),
      el("figcaption", `Last trade in each active five-minute bar, Eastern time. ${markets.length === 2
        ? "Hyperliquid is solid and Lighter is dashed. The vertical line marks the report."
        : "The vertical line marks the report."}`));
    grid.replaceChildren(...markets.map((market) => venueCard(market, market.windows.find(
      (row) => row.clock === selected.id && row.minutes === Number(span.value)))));
    citations.replaceChildren();
    sourceLinks(citations, [["Public report", selected.url], ...markets.map((market) => [market.venue + " market data", market.url])]);
  }
  for (const control of [asset, clock, span, sample]) control.addEventListener("change", draw);
  draw();
}

async function renderHolidayOil(through, container, requested, onSelect) {
  const section = el("section", null, "ce-field-audit ce-iran-holiday-oil");
  const title = el("h3", "How did oil trade while futures were closed?");
  title.id = "ce-iran-holiday-oil";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);
  if (through < "2027-01-01") {
    section.append(el("p", "This comparison was unavailable by the selected date."));
    return;
  }
  section.append(el("p", "Oil-linked perpetuals on Hyperliquid and Lighter executed trades during the January 1 futures holiday. Compare contract prices and turnover around the public reports."));
  const content = el("div");
  const start = el("button", "Compare holiday trading", "ce-action");
  start.type = "button";
  section.append(start, content);
  async function show() {
    start.disabled = true;
    content.replaceChildren(el("p", "Loading holiday trades…"));
    try {
      const data = await load("iran-holiday-oil.json");
      if (!section.isConnected) return;
      start.remove();
      drawHolidayOil(data, through, content);
    } catch {
      content.replaceChildren(el("p", "The market records could not load."));
      start.disabled = false;
    }
  }
  start.addEventListener("click", () => { onSelect(title.id); void show(); });
  if (requested === title.id) await show();
}

export async function renderQuantitative(caseId, through, ledger, container, requested = "", onSelect = () => {}) {
  if (caseId === "iran") {
    const [result, wallet, distribution] = through >= "2027-01-01"
      ? await Promise.all([load("iran-new-year-market.json"), load("iran-wallet-cash.json").catch(() => null),
        load("iran-wallet-distribution.json").catch(() => null)])
      : [null, null, null];
    if (!container.isConnected) return;
    container.replaceChildren();
    renderIranNewYear(result, through, container);
    if (wallet) renderIranWalletCash(wallet, distribution, through, container);
    await renderHolidayOil(through, container, requested, onSelect);
    return;
  }
  if (caseId === "greenland") {
    const [records, audit] = await Promise.all([load("tanbreez-records.json"), load("tanbreez-audit.json")]);
    if (!container.isConnected) return;
    container.replaceChildren();
    renderTanbreez(records, audit, through, ledger, container, requested, onSelect);
    return;
  }
  if (caseId === "uae") {
    const [result, collateral, tape] = await Promise.all([
      load("world-liberty-audit.json"),
      through >= "2026-12-01" ? load("dolomite-collateral-audit.json").catch(() => null) : null,
      through >= "2026-12-05" ? load("usd1-liquidity-audit.json").catch(() => null) : null,
    ]);
    const records = [...ledger.evidenceById.values()].filter((record) => record.id.startsWith("wl-liq-oversight-"));
    if (container.isConnected) renderWorldLiberty(result, through, container, collateral, { tape, records });
    return;
  }
  if (caseId === "ukraine") {
    const result = await load("ukraine-finance.json");
    if (!container.isConnected) return;
    container.replaceChildren();
    renderUkraineFinance(result, through, ledger, container, requested, onSelect);
    return;
  }
  if (caseId === "cuba") return renderAnalysisPicker(cubaAnalyses(through, ledger), "Cuba analysis", "ce-electricity-grid",
    container, requested === "tsx-benchmark-title" ? "ce-toronto-benchmark" : requested, onSelect);
  if (caseId === "canada-auto") {
    const [exposure, markets, disclosures, capacity, lobbying] = await Promise.all([
      load("canada-auto-exposure.json"), load("canada-auto-market-windows.json"), load("canada-auto-disclosures.json"),
      through >= "2026-12-31" ? load("canada-auto-capacity.json").catch(() => null) : null,
      load("canada-auto-lobbying-filings.json").catch(() => null),
    ]);
    if (container.isConnected) {
      container.replaceChildren();
      renderCanadaAuto(exposure, markets, disclosures, capacity, lobbying, through, container);
    }
    return;
  }
  if (caseId === "copper-tariff") {
    const [copper, positions, venues] = await Promise.all([
      load("copper-tariff-audit.json"),
      load("copper-positions-audit.json").catch(() => null),
      load("copper-venues-audit.json").catch(() => null),
    ]);
    if (container.isConnected) {
      container.replaceChildren();
      renderCopperTariff(copper, through, container);
      if (positions) renderCopperPositions(positions, through, container);
      if (venues) renderCopperVenues(venues, through, container);
    }
    return;
  }
  if (caseId === "venezuela") return renderAnalysisPicker(venezuelaAnalyses(through, ledger), "Venezuela analysis", "ce-all-analyses",
    container, requested, onSelect);
  if (caseId === "vietnam") {
    const result = await load("vietnam-project-trade-audit.json");
    if (!container.isConnected) return;
    container.replaceChildren();
    renderVietnam(result, through, container);
    return;
  }
  if (caseId === "xwell") {
    const result = through >= "2026-02-25" ? await load("xwell-award-audit.json") : null;
    if (!container.isConnected) return;
    container.replaceChildren();
    renderXwellAwards(result, through, container);
    return;
  }
  if (caseId === "hadrian") {
    const result = through >= "2025-07-17" ? await load("hadrian-financing.json") : null;
    if (!container.isConnected) return;
    container.replaceChildren();
    renderHadrianFinancing(result, through, container);
    return;
  }
  if (caseId === "vulcan") {
    const result = through >= "2025-08-19" ? await load("vulcan-financing.json") : null;
    if (!container.isConnected) return;
    container.replaceChildren();
    renderVulcanFinancing(result, through, container);
    return;
  }
  if (caseId === "kazakhstan") {
    const result = through >= "2025-09-02" ? await load("kazakhstan-tungsten.json") : null;
    if (!container.isConnected) return;
    container.replaceChildren();
    renderKazakhstanTungsten(result, through, ledger, container);
    return;
  }
  if (caseId === "techmet") {
    const result = through >= "2025-10-06" ? await load("techmet-finance.json") : null;
    if (!container.isConnected) return;
    container.replaceChildren();
    renderTechMetFinance(result, through, container);
    return;
  }
  if (caseId === "drc") {
    const reviews = [
      ["ce-vault-credit", "Project Vault’s loan and safeguards", "", through >= "2026-01-23" ? ["vault-credit.json"] : [],
        ([data], target) => renderVaultCredit(data, through, target)],
      ["ce-dfc-mine-review", "Kamoto and Mutanda financing review", "", through >= "2027-01-01" ? ["dfc-mine-review.json"] : [],
        ([data], target) => renderDfcMineReview(data, through, target)],
      ["ce-glencore-review-market", "Glencore trading around the Congo review", "", through >= "2027-01-01" ? ["glencore-review-market.json"] : [],
        ([data], target) => renderGlencoreReviewMarket(data, through, target)],
    ];
    return renderAnalysisPicker(reviews, "Congo analysis", "ce-dfc-mine-review", container, requested, onSelect);
  }
  const result = await load("korea-aluminium-review.json");
  if (!container.isConnected) return;
  container.replaceChildren();
  renderTariffs(result, through, ledger, container);
}
