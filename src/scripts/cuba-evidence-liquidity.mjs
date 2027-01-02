const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const instant = (seconds) => new Date(seconds * 1000).toISOString().replace("T", " ").replace(".000Z", " UTC");
const count = ({ whole, fraction }) => whole + fraction / 1e18;
const amount = (value) => number.format(count(value));
const title = "How did USD1 move through Dolomite?";
const names = {
  pool: "Dolomite USD1 pool",
  "borrower-usd1": "USD1 repayment wallet",
  "borrower-usdc": "USDC repayment wallet",
  vault: "Concrete RWA vault",
  settlement: "Qiro payout and settlement wallet",
};
const messages = {
  pool: "These amounts are the USD1 tokens held by Dolomite’s lending contract.",
  "borrower-usd1": "The borrowing wallet opened the window with zero USD1. The Concrete vault payout funded the repayment.",
  "borrower-usdc": "The payment uses both the 3,061,000 USDC incoming transfer and some of the wallet’s opening balance.",
  vault: "Three transfers from the settlement wallet reached this vault through a single adapter.",
  settlement: "The Qiro payout was the only incoming USD1 in this settlement wallet’s checked interval.",
};

function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}
function link(text, url) {
  const a = el("a", text);
  a.href = url;
  return a;
}
function withUnit(value, type) {
  return amount(value) + " " + type;
}
function save(choice) {
  const url = new URL(location.href);
  url.searchParams.set("wl-flow", choice);
  history.replaceState(null, "", url);
}
function describe(row) {
  if (!row.entry) return "Opening balance";
  return row.entry.label;
}
function relativeWidth(value, peak) {
  return Math.max(0, Math.min(100, 100 * count(value) / peak));
}

function flowView(row, data, cutoff) {
  const region = el("div");
  const figure = el("div", null, "ce-liquidity-rows");
  const screen = el("div", null, "ce-liquidity-reading");
  const points = [{ balance: row.opening.amount }, ...row.points];
  const peak = Math.max(1, ...points.map((point) => count(point.balance)));
  const items = points.map((point) => {
    const cell = el("button", null, "ce-liquidity-point");
    cell.type = "button";
    const label = el("span", describe(point), "ce-liquidity-label");
    const value = el("strong", amount(point.balance), "ce-liquidity-amount");
    const track = el("span", null, "ce-liquidity-track");
    const line = el("span");
    line.style.inlineSize = relativeWidth(point.balance, peak) + "%";
    track.setAttribute("aria-hidden", "true");
    track.append(line);
    cell.append(label, value, track);
    return cell;
  });

  function draw(index) {
    const point = points[index];
    const exact = point.entry;
    const header = exact ? describe(point) : "Opening balance";
    const block = exact?.block ?? row.opening.number;
    const time = exact?.timestamp ?? row.opening.timestamp;
    items.forEach((item, i) => item.setAttribute("aria-pressed", String(i === index)));
    screen.replaceChildren(el("h5", header), el("p", instant(time) + " · Ethereum block " + number.format(block), "ce-connectivity-date"));
    if (exact) {
      screen.append(el("p", "Transfer of " + withUnit(exact.value, row.asset)),
        link("View receipt and log " + exact.log_index, "https://routescan.io/tx/" + exact.tx + "?chainid=1"));
    }
    screen.append(el("p", "Balance " + withUnit(point.balance, row.asset)));
  }
  items.forEach((item, i) => item.addEventListener("click", () => draw(i)));
  draw(points.length - 1);
  figure.append(...items);
  screen.setAttribute("aria-live", "polite");
  region.append(el("p", messages[row.id]), el("h5", row.asset + " balance after each transfer"), figure, screen);

  if (row.id === "pool") {
    region.append(el("p", "The two withdrawals emptied this contract’s token balance " + data.seconds_to_zero + " seconds after the repayment."));
    if (cutoff >= data.as_of) {
      region.append(el("p", "The January 1 UTC snapshot returned " + withUnit(data.year_end.amount, "USD1") + "."));
    }
  }
  if (row.id === "borrower-usdc") {
    const floor = data.usdc_funding_floor;
    const ceiling = data.usdc_funding_ceiling;
    const digits = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
    region.append(el("p", "The incoming transfer accounts for between " + digits.format(count(floor)) + " and " +
      digits.format(count(ceiling)) + " USDC of the payment given the opening balance."));
  }
  return region;
}

function oversight(records, cutoff) {
  const group = el("section", null, "ce-connectivity-calendar");
  group.append(el("h4", "What did regulators and Congress say?"));
  const list = el("ol", null, "ce-citation-rows ce-connectivity-records");
  for (const entry of records.filter((row) => row.date <= cutoff)) {
    const item = el("li");
    item.append(el("p", entry.date, "ce-connectivity-date"), el("p", entry.observation), el("p", entry.qualification, "ce-connectivity-date"),
      link(entry.citation.title, entry.citation.url));
    list.append(item);
  }
  if (!list.children.length) list.append(el("li", "The first hearing in this comparison took place on December 1."));
  group.append(list);
  return group;
}

export function renderDolomiteLiquidity(context, cutoff, params) {
  const section = el("section", null, "ce-connectivity-calendar");
  section.id = "ce-dolomite-liquidity";
  const heading = el("h4", title);
  heading.id = "ce-dolomite-liquidity-title";
  section.setAttribute("aria-labelledby", heading.id);
  section.append(heading);
  const { tape, records } = context;
  if (!tape) {
    section.append(el("p", cutoff < "2026-12-05"
      ? "The reconciled repayment window ends on December 5 UTC."
      : "The balance replay could not load. Reload this view to retry."));
  } else {
    const select = document.createElement("select");
    const field = el("label", "Trace a balance");
    for (const id of Object.keys(names)) select.add(new Option(names[id], id));
    field.append(select);
    const chosen = params.get("wl-flow");
    if (Object.hasOwn(names, chosen)) select.value = chosen;
    const frame = el("div", null, "ce-liquidity-flow");
    const graph = new URLSearchParams({case:"uae",entity:"concrete-rwa-usd1-vault",through:cutoff});
    const sources = el("div", null, "ce-connectivity-actions");
    sources.append(link("Trace the vault in the 3D network", "?" + graph + "#ce-explorer"));
    if (cutoff >= tape.as_of) sources.append(link("Download the funding and liquidity replay", "/data/cuba-evidence/usd1-liquidity-reproduction.zip"));
    function render() {
      const row = tape.ledgers.find((ledger) => ledger.id === select.value);
      frame.replaceChildren(flowView(row, tape, cutoff));
    }
    select.addEventListener("change", () => {
      save(select.value);
      render();
    });
    render();
    section.append(field, frame, sources);
  }
  section.append(oversight(records, cutoff));
  return section;
}
