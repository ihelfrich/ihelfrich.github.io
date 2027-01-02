const percentage = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(text, href) {
  const anchor = element("a", text);
  anchor.href = href;
  return anchor;
}

function labelControl(text, control) {
  const label = element("label", text);
  label.append(control);
  return label;
}

export function renderMoaOfftake(audit, through, ledger, container) {
  const section = element("section", null, "ce-market-benchmark ce-moa-offtake");
  const title = element("h3", "Who would control Moa’s metal?");
  title.id = "ce-moa-offtake";
  section.setAttribute("aria-labelledby", title.id);
  section.append(title);
  container.append(section);

  const known = (id) => {
    const record = ledger.evidenceById.get(id);
    const source = record && ledger.sourceById.get(record.source);
    return Boolean(source && (!through || (record.date <= through && source.published <= through)));
  };
  const sourceLink = (id, label) => link(label, ledger.sourceById.get(ledger.evidenceById.get(id).source).url);
  if (!audit || !known("moa-three-company-ownership")) {
    section.append(element("p", "The source for this view falls outside the selected date."));
    return;
  }

  const entityLink = (id, text) => link(text, "?" + new URLSearchParams({
    case: "cuba", entity: id, ...(through ? { through } : {}),
  }) + "#ce-map-title");

  section.append(element("p", "Sherritt and Cuba’s General Nickel Company each hold half of the mine, the refinery and the selling company."));
  const flow = element("ol", null, "ce-moa-contract-flow");
  for (const [place, id, name, role] of [
    ["Moa, Cuba", "moa-nickel-sa", "Moa Nickel", "Mines and processes the ore. Sells mixed sulphides to ICCI."],
    ["Nassau, Bahamas", "international-cobalt-company", "International Cobalt Company", "Buys the feed, owns it through refining and sells the finished metal."],
    ["Fort Saskatchewan, Canada", "cobalt-refinery-company", "The Cobalt Refinery Company", "Refines the metal under contract for ICCI."],
  ]) {
    const row = element("li");
    row.append(element("span", place), entityLink(id, name), element("p", role));
    flow.append(row);
  }
  const chain = element("div", null, "ce-moa-chain");
  chain.append(element("h4", "Follow the metal"), flow,
    element("p", "Sherritt identified Europe and Asia as the principal markets. Both the feed supply and refinery tolling agreements list June 30, 2027 as their expiry, with termination on December 31 if extension talks fail."));
  const contractSource = element("p");
  contractSource.append(sourceLink("moa-supply-tolling-expiry", "Read the contract summary"));
  chain.append(contractSource);

  const controls = element("div", null, "ce-moa-offtake-controls");
  const years = audit.years.filter((item) => !through || item.known_by <= through);
  const year = element("select");
  for (const row of years) {
    const option = element("option", String(row.year));
    option.value = String(row.year);
    year.append(option);
  }
  year.value = String(years.at(-1).year);
  controls.append(labelControl("Refinery feed year", year));
  const mix = element("div", null, "ce-moa-feed");
  const mixSource = element("p");
  function showFeed() {
    const row = years.find((candidate) => candidate.year === Number(year.value));
    mix.replaceChildren();
    for (const [metal, moa, outside] of [
      ["Nickel", row.moa_nickel_bps, row.other_nickel_bps],
      ["Cobalt", row.moa_cobalt_bps, row.other_cobalt_bps],
    ]) {
      const line = element("div");
      const labels = element("div", null, "ce-moa-feed-labels");
      labels.append(element("strong", metal), element("span", `${percentage.format(moa / 100)}% Moa · ${percentage.format(outside / 100)}% other`));
      const meter = element("div", null, "ce-moa-feed-meter");
      meter.setAttribute("aria-hidden", "true");
      meter.style.setProperty("--moa-share", `${moa / 100}%`);
      line.append(labels, meter);
      mix.append(line);
    }
    mixSource.replaceChildren(link(`Read the ${row.year} feed disclosure`, row.source_url));
  }
  year.addEventListener("change", showFeed);
  showFeed();
  chain.append(controls, mix, mixSource);
  if (known("moa-cobalt-swap-distribution-route")) {
    const swap = element("details", null, "ce-moa-vote-review");
    swap.append(element("summary", "Cobalt and cash owed to Sherritt"),
      element("p", "Under the Cobalt Swap, GNC’s qualifying share of cobalt and cash distributions goes to Sherritt against a pre-existing receivable. Sherritt reported no new settlements in 2025."));
    if (known("moa-cobalt-swap-q3-net-valuation")) {
      const valuation = element("p", "Through September 2026 Sherritt reported no new settlements. Principal remained C$277.1 million. Its carrying value fell by C$30.5 million to C$187.9 million.");
      valuation.append(" ", sourceLink("moa-cobalt-swap-q3-net-valuation", "Read the interim accounts"));
      swap.append(valuation);
    }
    const swapSource = element("p");
    swapSource.append(sourceLink("moa-cobalt-swap-distribution-route", "Read the Cobalt Swap note"));
    swap.append(swapSource);
    chain.append(swap);
  }

  const model = element("div", null, "ce-moa-voting");
  model.append(element("h4", "Test a Sherritt voting stake"));
  const slider = element("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = "100";
  slider.step = "1";
  slider.value = String(audit.voting_threshold_bps / 100);
  const stake = element("output");
  stake.setAttribute("role", "status");
  const threshold = audit.voting_threshold_bps / 100;
  const presets = element("div", null, "ce-moa-vote-presets");
  function chooseStake() {
    const result = audit.scenarios[Number(slider.value)];
    slider.setAttribute("aria-valuetext", `${slider.value}% of outstanding voting shares`);
    const comparison = result.above_disclosed_vote_threshold ? "Above" :
      result.assumed_parent_vote_bps === audit.voting_threshold_bps ? "At" : "Below";
    stake.replaceChildren(
      element("strong", `${slider.value}%`),
      element("span", `${comparison} the disclosed ${threshold}% voting-share threshold`),
      element("span", `${percentage.format(result.indirect_jv_percent)}% indirect economic exposure, assuming proportional equity and that Sherritt retains its 50% interest`),
    );
    stake.dataset.aboveThreshold = String(result.above_disclosed_vote_threshold);
  }
  slider.addEventListener("input", chooseStake);
  model.append(labelControl("Assumed share of Sherritt’s outstanding votes", slider), stake);
  const review = element("details", null, "ce-moa-vote-review");
  review.append(element("summary", "Read the bid and agreement terms"));
  if (known("warrant")) {
    const gillon = element("button", "Use Gillon’s 55% proposal");
    gillon.type = "button";
    gillon.addEventListener("click", () => {
      slider.value = "55";
      chooseStake();
    });
    presets.append(gillon);
    model.append(presets);
    const warrant = element("p", "Gillon’s non-binding warrant contemplated 55% of Sherritt’s outstanding common shares after full exercise. The example assumes the same share of votes.");
    warrant.append(" ", sourceLink("warrant", "May 20 proposal"));
    review.append(warrant);
  }
  if (known("kyma-rival-equity-terms")) {
    const rival = element("p", "The rival consortium’s 55% minimum used fully diluted equity. Its proposal gives no actual post-close voting-share count.");
    rival.append(" ", sourceLink("kyma-rival-equity-terms", "Rival proposal"));
    review.append(rival);
  }
  if (known("board-right")) {
    const nominee = element("p", "The emergency-license provision offered a Sherritt board seat without any specified equity transfer.");
    nominee.append(" ", sourceLink("board-right", "Board provision"));
    review.append(nominee);
  }
  model.append(element("p", "Sherritt’s agreement summary also describes power over director selection and a reasonable belief by GNC about anti-Cuba bias. An objection can lead to liquidation in specified circumstances."));
  review.append(element("p", "Each side names three directors to each joint venture board. The issuer reports that specified decisions, including dividends and major capital commitments, require unanimity."));
  const governance = element("p");
  governance.append(sourceLink("moa-sherritt-control-objection", "Read the disclosed change-of-control terms"));
  review.append(governance);
  model.append(review);
  chooseStake();
  const replay = element("p");
  const download = link("Download the Blood model and inputs", "/data/cuba-evidence/moa-offtake-reproduction.zip");
  download.download = "";
  replay.append(download);
  section.append(model, chain);
  if (known("moa-refinery-feed-2025")) section.append(replay);
}
