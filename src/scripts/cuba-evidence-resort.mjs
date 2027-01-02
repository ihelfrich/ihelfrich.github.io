const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const sections = {
  land: ["Land and development", "Look for the investment authorization, the parcel identifier and a signed lease or other rights instrument."],
  branding: ["Brand and licensing", "Look for a signed agreement naming the licensor, the property and any fee or equity terms."],
  authorization: ["U.S. authorization", "Look for the authorization the parties rely on, the counterparties it covers and the activities it allows."],
  payments: ["Financing and payments", "Look for a dated invoice or audited account and a settled transfer naming the payer, recipient and amount."],
};

function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value) node.textContent = value;
  if (className) node.className = className;
  return node;
}

function link(value, href) {
  const node = element("a", value);
  node.href = href;
  return node;
}

function statusList(snapshot) {
  const list = element("dl", null, "ce-audit-figures ce-connectivity-figures ce-resort-status");
  for (const [label, result] of [
    ["Land", snapshot?.land_letter_reported ? "Letter reported" : "General framework"],
    ["Brand", snapshot?.brand_approach_reported ? "Approach reported" : "No project record"],
    ["U.S. approval", "Unverified"],
    ["Payments", "Unverified"],
  ]) {
    const group = element("div");
    group.append(element("dt", label), element("dd", result));
    list.append(group);
  }
  return list;
}

export function renderResort(audit, cutoff, target) {
  if (!audit) return;
  const available = audit.records.filter((row) => row.known_by <= cutoff);
  const replay = audit.snapshots.findLast((row) => row.through <= cutoff);
  const panel = element("section", null, "ce-market-benchmark ce-connectivity");
  const heading = element("h3", "What became of the Cayo Santa María proposal?");
  heading.id = "ce-cayo-resort";
  panel.setAttribute("aria-labelledby", heading.id);

  const label = element("label", "Records to inspect");
  const selector = document.createElement("select");
  const output = element("div");
  output.id = "ce-cayo-resort-records";
  selector.setAttribute("aria-controls", output.id);
  for (const [key, [name]] of Object.entries(sections)) selector.add(new Option(name, key));
  const section = new URLSearchParams(location.search).get("resort");
  if (Object.hasOwn(sections, section)) selector.value = section;
  label.append(selector);

  panel.append(heading,
    element("p", replay?.land_letter_reported
      ? "A Dubai developer proposed a resort on Cuba’s north coast and said his team approached the Trump Organization about naming rights."
      : "Compare the investment rules and diplomatic records available by the selected date."),
    statusList(replay), label, output);

  const actions = element("div", null, "ce-connectivity-actions");
  if (replay?.land_letter_reported) {
    const params = new URLSearchParams({ case: "cuba", entity: "abdulla-ali-bin-haidar-group", through: cutoff });
    actions.append(link("Follow the developer’s reported contacts in 3D", `?${params}#ce-map-title`));
  }
  if (cutoff >= audit.through) {
    actions.append(link("Download the Blood reproduction", "/data/cuba-evidence/cayo-resort-reproduction.zip"));
  }
  if (actions.childElementCount) panel.append(actions);

  function update() {
    const lane = selector.value;
    const records = available.filter((record) => record.lane === lane);
    const list = element("ol", null, "ce-citation-rows ce-connectivity-records");
    for (const row of records.toReversed()) {
      const item = element("li");
      const published = date.format(new Date(row.known_by + "T00:00:00Z"));
      item.append(element("h4", row.label), element("p", `${row.publisher} · ${published}`, "ce-connectivity-date"),
        element("p", row.observation), element("p", row.qualification), link(row.locator, row.url));
      list.append(item);
    }
    output.replaceChildren(records.length ? list : element("p", "No records in this category were available by the selected date."),
      element("p", sections[lane][1]));
  }

  selector.addEventListener("change", () => {
    const url = new URL(location.href);
    url.searchParams.set("resort", selector.value);
    history.replaceState(history.state, "", url);
    update();
  });
  update();
  target.append(panel);
}
