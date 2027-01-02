const count = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const label = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const date = (day) => label.format(new Date(day + "T00:00:00Z"));
const showUnits = (micro) => count.format(micro / 1000000);

function node(tag, text, className) {
  const out = document.createElement(tag);
  if (text) out.textContent = text;
  if (className) out.className = className;
  return out;
}

function link(label, url) {
  const out = node("a", label);
  out.href = url;
  return out;
}

function figures(items) {
  const dl = node("dl", null, "ce-audit-figures ce-connectivity-figures");
  for (const [label, value] of items) {
    const group = node("div");
    group.append(node("dt", label), node("dd", value));
    dl.append(group);
  }
  return dl;
}

export function renderDolomiteCollateral(data, cutoff, params) {
  const section = node("section", null, "ce-connectivity-calendar");
  section.append(node("h4", "What changed in the Dolomite accounts?"));
  if (!data) {
    const detail = cutoff < "2026-12-01"
      ? "The receipt comparison is available from December 1, when both accounts were linked to the arrangement in published reporting."
      : "The Dolomite records could not load. Reload this view to retry.";
    section.append(node("p", detail));
    return section;
  }
  const snapshots = data.snapshots.filter((row) => row.date <= cutoff);
  const label = node("label", "Blockchain snapshot");
  const select = document.createElement("select");
  for (const row of [...snapshots].reverse()) select.add(new Option(date(row.date) + " UTC", row.date));
  const selected = params.get("wl-balance-day");
  if (snapshots.some((row) => row.date === selected)) select.value = selected;
  label.append(select);
  const output = node("div");
  output.setAttribute("aria-live", "polite");
  function draw() {
    const row = snapshots.find((item) => item.date === select.value);
    output.replaceChildren(figures([
      ["USD1 debt", showUnits(Math.max(0, -row.usd1_e6))],
      ["USDC debt", showUnits(Math.max(0, -row.usdc_e6))],
      ["WLFIcx in the USD1 account", showUnits(row.usd1_position_wlficx_e6)],
      ["WLFIcx in the USDC account", showUnits(row.usdc_position_wlficx_e6)],
    ]), node("p", "Ethereum block " + count.format(row.block) + " at " + row.utc.slice(11, 19) + " UTC.", "ce-connectivity-date"),
    link("Open block record", "https://etherscan.io/block/" + row.block));
    if (row.usdc_e6 > 0) {
      output.append(node("p", "The USDC account also had a " + showUnits(row.usdc_e6) + " USDC credit.", "ce-connectivity-date"));
    }
  }
  select.addEventListener("change", () => {
    const url = new URL(location.href);
    url.searchParams.set("wl-balance-day", select.value);
    history.replaceState(null, "", url);
    draw();
  });
  draw();
  section.append(node("p", "The protocol returns balances for two accounts identified in reporting about AI Financial. USD1 and USDC are separate obligations. WLFIcx represents custodied WLFI."),
    label, output, node("h4", "How did collateral and repayments move?"),
    figures([
      ["WLFIcx credited as a token deposit", count.format(data.deposit_whole)],
      ["WLFIcx reallocated inside Dolomite", count.format(data.internal_whole)],
      ["Underlying WLFI reported moved by AI Financial", count.format(data.reported_wlfi)],
    ]),
    node("p", "The two Dolomite credits include a small fraction beyond the whole tokens shown. The internal credit changed where Dolomite counted the collateral. The underlying custody transfer is reported in the SEC filing."));
  const list = node("ol", null, "ce-citation-rows ce-connectivity-records");
  for (const op of data.operations.filter((row) => row.date <= cutoff)) {
    const row = node("li");
    const verb = op.kind === "internal" ? "Internal transfer" : op.asset === "WLFIcx" ? "Collateral deposit" : "Stablecoin deposit";
    row.append(node("h4", verb + " of " + count.format(op.whole) + " " + op.asset),
      node("p", date(op.date) + " at " + op.utc.slice(11, 19) + " UTC · block " + count.format(op.block), "ce-connectivity-date"),
      link("View transaction receipt and log " + op.ledger_log, "https://routescan.io/tx/" + op.tx + "?chainid=1"));
    list.append(row);
  }
  const sources = node("div", null, "ce-connectivity-actions");
  sources.append(link("Dolomite event definitions", "https://docs.dolomite.io/developer-documentation/dolomite-margin-events"),
    link("Account attribution in reporting", "https://www.citationneeded.news/ai-financial-dolomite-concrete/"));
  if (cutoff >= data.as_of) sources.append(link("Download the Dolomite Blood replay", "/data/cuba-evidence/dolomite-collateral-reproduction.zip"));
  section.append(list, sources);
  return section;
}
