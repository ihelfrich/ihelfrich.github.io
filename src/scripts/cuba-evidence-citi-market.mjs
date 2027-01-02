const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const units = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const date = (value) => dayFormat.format(new Date(value + "T00:00:00Z"));
const signed = (value, unit = "%") => `${value < 0 ? "−" : value > 0 ? "+" : ""}${Math.abs(value).toFixed(2)}${unit}`;

function node(tag, value, className) {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (className) element.className = className;
  return element;
}

function link(value, href) {
  const result = node("a", value);
  result.href = href;
  return result;
}

function labeledSelect(text, options, initial) {
  const label = node("label", text);
  const input = node("select");
  for (const [id, text] of options) {
    const item = node("option", text);
    item.value = id;
    input.append(item);
  }
  input.value = initial;
  label.append(input);
  return [label, input];
}

function pair(label, text) {
  const cell = node("div");
  cell.append(node("dt", label), node("dd", text));
  return cell;
}

function tradingOffset(offset) {
  return offset < 0 ? `−${-offset}` : offset > 0 ? `+${offset}` : "0";
}

function reportDay(output, row, model) {
  const title = node("h5", `${date(row.date)} · Session ${tradingOffset(row.offset)}`);
  const details = node("dl", null, "ce-citi-market-daily");
  details.append(pair("Citi close", dollars.format(row.close)),
    pair("Adjusted return", signed(row.adjusted_return)),
    pair("Gap from forecast", signed(model.daily[row.date], " pp")),
    pair("Prior close to open", signed(row.since_prior_close)),
    pair("Open to close", signed(row.session_price_change)),
    pair("Share volume", units.format(row.volume)));
  output.replaceChildren(title, details);
  const comments = [];
  if (row.ex_dividend) comments.push("Citigroup traded ex-dividend. The opening and session price moves use raw quotes.");
  if (row.short_session) comments.push("This shortened session appears in price comparisons and is excluded from the full-session volume baseline.");
  if (comments.length) output.append(node("p", comments.join(" ")));
  if (row.finra) {
    const statement = node("p", `FINRA facilities reported ${units.format(Number(row.finra.total))} shares in regular hours. ${row.finra.short_share_pct.toFixed(1)}% were marked short, including short exempt.`);
    statement.append(" ", link("Read the daily file", row.finra.source));
    output.append(statement);
  }
}

function drawChart(chart, output, rows, model, selectedDay, onSelect) {
  chart.replaceChildren();
  const limit = Math.max(1, ...rows.map((row) => Math.abs(model.daily[row.date])));
  for (const row of rows) {
    const amount = model.daily[row.date];
    const button = node("button", null, "ce-citi-market-bar");
    button.type = "button";
    button.dataset.marketDate = row.date;
    button.dataset.marketEvent = String(row.offset === 0);
    button.setAttribute("aria-pressed", String(row.date === selectedDay));
    const when = node("span", `${date(row.date)} (${tradingOffset(row.offset)})`);
    const track = node("span", null, "ce-citi-market-track");
    const bar = node("span", null, "ce-citi-market-fill");
    bar.dataset.sign = amount < 0 ? "below" : "above";
    bar.style.setProperty("--bar-length", `${50 * Math.abs(amount) / limit}%`);
    track.append(bar);
    track.setAttribute("aria-hidden", "true");
    button.append(when, track, node("span", signed(amount, " pp")));
    button.addEventListener("click", () => {
      const current = chart.querySelector('[aria-pressed="true"]');
      current?.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-pressed", "true");
      onSelect(row.date);
      reportDay(output, row, model);
    });
    chart.append(button);
  }
  reportDay(output, rows.find((row) => row.date === selectedDay) ?? rows[0], model);
}

export function renderCitiMarket(audit, through, container) {
  const section = node("section", null, "ce-market-benchmark ce-citi-market");
  const title = node("h3", "Citigroup trading around Cuba decisions");
  title.id = "ce-citi-market";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);
  const events = audit?.events.filter((event) => !through || (event.known_by <= through && event.session <= through)) ?? [];
  if (!events.length) {
    section.append(node("p", "The earliest date in this comparison is May 1, 2026."));
    return;
  }
  section.append(node("p", "Compare Citigroup’s daily returns with two predictions from earlier trading. The volume baseline excludes shortened sessions. The date filter limits trading sessions. Adjusted returns use a later historical series, so they may differ from quotes available at the time."));
  const filters = new URLSearchParams({ case: "cuba", view: "data", ...(through ? { through } : {}) });
  section.append(link("Open Citigroup’s disclosed positions and trades", `?${filters}#ce-citi-disclosures`));

  const initial = events.some((event) => event.id === "dec28") ? "dec28" : events.at(-1).id;
  const [eventLabel, eventPicker] = labeledSelect("Reference date", events.map((event) => [event.id, date(event.session)]), initial);
  const [modelLabel, modelPicker] = labeledSelect("Return benchmark", [
    ["peer", "Peer banks and SPY"], ["sector", "XLF and SPY"],
  ], "peer");
  const [horizonLabel, horizonPicker] = labeledSelect("Return window", [], "1");
  const controls = node("div", null, "ce-citi-controls");
  controls.append(eventLabel, modelLabel, horizonLabel);
  const reference = node("p");
  const stats = node("dl", null, "ce-citi-market-stats");
  stats.setAttribute("role", "status");
  const sensitivity = node("p", null, "ce-citi-market-sensitivity");
  const rank = node("p", null, "ce-citi-market-rank");
  const finra = node("p");
  const chartTitle = node("h4", "Daily return above or below the forecast");
  chartTitle.id = "ce-citi-market-gap-title";
  const chart = node("div", null, "ce-citi-market-bars");
  chart.setAttribute("role", "group");
  chart.setAttribute("aria-labelledby", chartTitle.id);
  const output = node("div", null, "ce-citi-market-session");
  output.setAttribute("aria-live", "polite");
  let selectedDay = "";

  function draw() {
    const event = events.find((candidate) => candidate.id === eventPicker.value);
    const model = event.models[modelPicker.value];
    const session = event.days.find((row) => row.offset === 0);
    const rows = event.days.filter((row) => !through || row.date <= through);
    const available = model.rank.filter((row) => (!through || row.end <= through));
    const horizon = available.find((row) => String(row.n) === horizonPicker.value) ?? available[0];
    horizonPicker.replaceChildren();
    for (const row of available) {
      const option = node("option", row.n === 1 ? "Reference session only" : `Through session +${row.n - 1}`);
      option.value = String(row.n);
      horizonPicker.append(option);
    }
    const readEvent = link("Read the event source", event.source);
    const title = node("strong", event.label);
    reference.replaceChildren(title, document.createElement("br"), event.note, " ", readEvent);
    if (event.id === "sep3" && (!through || through >= "2026-09-04")) {
      const report = events.find((row) => row.id === "sep4-china");
      if (report) reference.append(" ", link("Reuters on Citi’s China plans, September 4", report.source));
    }
    if (event.id === "sep14") {
      reference.append(" ", link("Bank of America at the conference", "https://www.investing.com/news/stock-market-news/bank-of-america-ceo-sees-at-least-10-drop-in-q3-investment-banking-fees-4900232"));
    }
    if (event.id === "nov19") {
      reference.append(" ", link("The Reuters article was timestamped 10:45 a.m. Eastern.", "https://www.investing.com/news/politics-news/trump-bought-up-to-265000-of-nvidia-stock-in-september-disclosure-shows-5039499"),
        " The exact time OGE posted the filing remains unknown.");
    }
    if (event.context_url) reference.append(" ", link(event.context_title, event.context_url));
    if (horizon) {
      horizonPicker.value = String(horizon.n);
      stats.replaceChildren(pair("Citigroup adjusted return", signed(horizon.actual_pct)),
        pair("Forecast return", signed(horizon.expected_pct)),
        pair("Difference", signed(horizon.gap_pp, " pp")),
        pair("Reference-session volume", `${session.volume_ratio.toFixed(2)}× median`));
      const peer = event.models.peer.rank.find((row) => row.n === horizon.n);
      const sector = event.models.sector.rank.find((row) => row.n === horizon.n);
      sensitivity.textContent = `Through ${date(horizon.end)}, the gap was ${signed(peer.gap_pp, " pp")} against peer banks and SPY and ${signed(sector.gap_pp, " pp")} against XLF and SPY.`;
      if (peer.gap_pp * sector.gap_pp < 0) sensitivity.append(" The benchmark changes the sign of the gap.");
      rank.textContent = `${horizon.earlier_abs_at_least} of ${horizon.earlier_count} earlier ${horizon.n === 1 ? "sessions" : "windows"} had forecast gaps at least as large in absolute value. ${session.volume_at_least} of the prior 20 full sessions had at least as much share volume as the reference session.`;
    }
    finra.replaceChildren();
    finra.hidden = !event.finra?.available;
    if (event.finra?.available) {
      finra.append(`FINRA’s regular-hours short-marked share was ${event.finra.event_share_pct.toFixed(1)}%. ${event.finra.earlier_share_at_least} of ${event.finra.prior_count} prior full sessions in the FINRA files had a share at least that high. This covers trades reported to FINRA facilities. Outstanding short positions and exchange executions require other records. `,
        link("FINRA file definitions", audit.finra_definition));
    }
    const focus = rows.some((row) => row.date === selectedDay) ? selectedDay : event.session;
    drawChart(chart, output, rows, model, focus, (day) => { selectedDay = day; });
  }

  eventPicker.addEventListener("change", () => { selectedDay = ""; draw(); });
  modelPicker.addEventListener("change", draw);
  horizonPicker.addEventListener("change", draw);
  section.append(controls, reference, stats, sensitivity, rank, finra, chartTitle, chart, output);
  draw();
  const methods = node("details", null, "ce-moa-vote-review");
  const sources = node("p", "Quote histories ");
  for (const symbol of ["C", "JPM", "BAC", "WFC", "XLF", "SPY"]) {
    sources.append(link(symbol, audit.providers.yahoo[symbol].url), " ");
  }
  sources.append(link("NYSE 2026 session calendar", audit.calendar));
  const replay = link("Download the Blood reproduction", "/data/cuba-evidence/citi-market-reproduction.zip");
  replay.download = "";
  methods.append(node("summary", "Benchmarks, comparisons and sources"),
    node("p", "The primary benchmark combines SPY with equal daily weights in JPMorgan, Bank of America and Wells Fargo. The second uses XLF and SPY. Both ETFs include Citigroup. Each forecast uses 60 adjusted daily returns through session −6. Earlier windows use the same training length and gap. The ranks are descriptive and the earlier windows overlap."),
    node("p", "The quote histories provide a daily market comparison, with no order identities or evidence tying any trade to a policy decision. The panel ends at the December 31 close. The two China dates were added after the initial estimates to examine other news in the same windows."),
    sources);
  if (!through || through >= "2027-01-01") {
    methods.append(node("p", "ChartExchange matched all 251 unadjusted Citi closes. Stock Analysis matched the 128 overlapping closes for each of the six securities. Adjusted prices and reported volumes can differ by provider."), replay);
  }
  section.append(methods);
}
