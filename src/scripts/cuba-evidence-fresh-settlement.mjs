const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const counts = new Intl.NumberFormat("en-US");
const precise = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
const timestamp = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric",
  minute: "2-digit", second: "2-digit", timeZoneName: "short",
});
const horizonNames = { three: "3 a.m. on Dec 28", strike_day: "End of Dec 28", end: "Jan 1 cutoff" };
const amount = (micro) => money.format(micro / 1e6) + " pUSD";
const units = (micro) => money.format(micro / 1e6) + " collateral units";
const shares = (micro) => precise.format(micro / 1e6);

const scopes = [
  ["strict", "Opened in the last week"],
  ["dated", "Include older profiles"],
  ["earlier", "Include earlier buyers"],
  ["tape", "Select by trade tape"],
];

function element(tag, label, className) {
  const item = document.createElement(tag);
  if (label) item.textContent = label;
  if (className) item.className = className;
  return item;
}

function link(label, href) {
  const item = element("a", label);
  item.href = href;
  return item;
}

function picker(label, rows, initial) {
  const wrapper = element("label", label);
  const select = element("select");
  for (const [value, name] of rows) select.add(new Option(name, value));
  select.value = initial;
  wrapper.append(select);
  return [wrapper, select];
}

function figures(rows) {
  const list = element("dl", null, "ce-audit-figures ce-fresh-settlement-figures");
  for (const [key, value] of rows) {
    const figure = element("div");
    figure.append(element("dt", key), element("dd", value));
    list.append(figure);
  }
  return list;
}

function cashBar(cash) {
  const total = cash.checked_sale_cash + cash.checked_redeem_cash;
  if (!total) return document.createDocumentFragment();
  const outer = element("div", null, "ce-fresh-settlement-cashbar");
  const bar = element("div");
  bar.className = "ce-fresh-settlement-bar";
  bar.setAttribute("aria-hidden", "true");
  const sale = element("span", null, "ce-fresh-settlement-sale");
  const redemption = element("span", null, "ce-fresh-settlement-redemption");
  sale.style.flexBasis = `${cash.checked_sale_cash / total * 100}%`;
  redemption.style.flexBasis = `${cash.checked_redeem_cash / total * 100}%`;
  bar.append(sale, redemption);
  outer.append(bar, figures([
    ["Sales verified on Polygon", amount(cash.checked_sale_cash)],
    ["Redemptions verified on Polygon", amount(cash.checked_redeem_cash)],
  ]));
  return outer;
}

function details(data, row, horizon) {
  const extra = element("details", null, "ce-moa-vote-review ce-fresh-settlement-methods");
  extra.append(element("summary", "Cash accounting and original records"));
  const after = row.cash_from_clock;
  const all = row.whole_market_history;
  extra.append(figures([
    ["Sales over the full contract history to date", units(all.sales)],
    ["Redemptions and merges over the same period", units(all.redeems + all.merges)],
    ["Purchases and splits over the same period", units(all.purchases + all.splits)],
    ["Gross Yes purchases before the selected clock", units(row.gross_pre_yes_purchases)],
    ["Largest balance before the clock", shares(row.largest_yes_before) + " Yes shares"],
    ["Collateral returned by merges after the clock", units(after.merges)],
    ["Purchases and splits paid after the clock", units(after.purchases + after.splits)],
    ["Wallets below 100 Yes shares at the checkpoint", counts.format(row.ninety_nine_or_less)],
    ["Wallets with positive full-contract cash to date", counts.format(row.net_positive_wallets)],
  ]));
  const change = figures([
    ["Yes shares added by purchases or splits", shares(after.yes_bought + after.pairs_split)],
    ["Yes shares sold", shares(after.yes_sold)],
    ["Yes shares redeemed", shares(after.yes_redeemed)],
    ["Yes shares released by merges", shares(after.pairs_merged)],
  ]);
  extra.append(element("h4", "Reconcile the winning shares"), change,
    element("p", row.yes_balance_difference === 0
      ? "The balance reconciles to the Polygon checkpoint."
      : `${shares(row.yes_balance_difference)} Yes shares separate the computed balance from the Polygon checkpoint.`));
  if (all.repeated) {
    extra.append(element("p", `The account feed contains ${all.repeated} repeated trade rows in this view. Counting each identical record once gives ${units(all.deduplicated_net)} in net observed cash.`));
  }
  const block = data.blocks.find((candidate) => candidate.id === horizon);
  const links = element("p", null, "ce-fresh-settlement-actions");
  links.append(link("Polymarket contract", data.market),
    link(`Polygon checkpoint block ${block.block}`, `https://polygonscan.com/block/${block.block}`),
    link("Polymarket wallet activity documentation", "https://docs.polymarket.com/trading/wallet-activity"),
    link("Download the Blood reproduction", "/data/cuba-evidence/cuba-fresh-settlement-reproduction.zip"));
  extra.append(element("p", "Each profile first bought on this contract within seven days of opening. At the selected time it had to hold at least 100 Yes shares and have spent at least 25 collateral units on Yes purchases. That spending includes shares later sold."),
    element("p", "The first two groups require a Yes purchase since December 16. Only the first requires a profile opened in the week before the selected time. The third adds earlier buyers who meet both thresholds in the account history and the trade tape. The fourth uses the tape alone to test the thresholds."),
    element("p", "Net cash adds sales, redemptions and merge releases, then subtracts purchases and collateral put into splits. It covers this contract alone. Before the written statement the accounting uses venue activity. The Polygon checks cover token balances, positive redemptions and sale credits after the statement. The full-history cash totals use the venue’s reported collateral units."), links);
  return extra;
}

export function renderFreshSettlement(data, through, target) {
  if (!data || (through && through < data.public_by)) return;
  const panel = element("section", null, "ce-market-benchmark ce-fresh-settlement");
  panel.setAttribute("aria-labelledby", "ce-fresh-settlement");
  const heading = element("h3", "What did the new wallets receive?");
  heading.id = "ce-fresh-settlement";
  const [selectionLabel, selection] = picker("Wallet selection", scopes, "strict");
  const [clockLabel, clock] = picker("Position measured before",
    data.clocks.map((row) => [row.id, row.label]), "statement");
  const [horizonLabel, horizon] = picker("Observe cash through",
    data.horizons.map((row) => [row.id, horizonNames[row.id]]), "end");
  const controls = element("div", null, "ce-fresh-settlement-controls");
  controls.append(selectionLabel, clockLabel, horizonLabel);
  const results = element("div", null, "ce-fresh-settlement-results");
  results.setAttribute("aria-live", "polite");
  const related = element("div", null, "ce-fresh-settlement-actions");
  const filters = { case: "cuba", through: through || data.public_by };
  related.append(link("Review the original position screen",
    `?${new URLSearchParams({...filters, view: "data"})}#ce-fresh-cohort`),
  link("Follow Polymarket’s relationships in 3D",
    `?${new URLSearchParams({...filters, entity: "polymarket"})}#ce-map-title`));
  const comparison = element("p", "BETINT projected a gross payout of about $143,000 for 61 wallets. ");
  comparison.append(link("Al Jazeera called it earnings", "https://www.aljazeera.com/news/2027/1/1/betting-on-the-cuba-strike-what-we-know"),
    ". The ", link("original report", "https://www.betint.net/p/61-brand-new-polymarket-wallets-bet"),
    " omits the wallet list. The independent groups below cannot verify that figure.");
  panel.append(heading, comparison, controls, results, related);

  function update() {
    const row = data.groups.find((item) => item.scope === selection.value &&
      item.clock === clock.value && item.horizon === horizon.value);
    if (!row) return;
    const caption = element("p", `${counts.format(row.population)} screened wallets · ${counts.format(row.sold_wallets)} sold after the selected clock · ${counts.format(row.redeemed_wallets)} redeemed`, "ce-fresh-settlement-caption");
    const expiry = data.horizons.find((item) => item.id === horizon.value);
    const before = data.clocks.find((item) => item.id === clock.value);
    const time = element("p", `Positions before ${timestamp.format(new Date(before.at * 1000))}. Cash through ${timestamp.format(new Date((expiry.before - 1) * 1000))}.`, "ce-fresh-settlement-time");
    results.replaceChildren(caption, time, figures([
      ["Gross payout if all starting Yes shares paid at par", amount(row.yes_before)],
      ["Yes shares still held at checkpoint", shares(row.remaining_yes)],
      ["Net observed cash on this contract", units(row.whole_market_history.net)],
    ]), cashBar(row.cash_from_clock), details(data, row, horizon.value));
  }

  for (const control of [selection, clock, horizon]) control.addEventListener("change", update);
  update();
  target.append(panel);
}
