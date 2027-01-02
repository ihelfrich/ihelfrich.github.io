import { casePickerDirectory } from "./cuba-evidence-data.mjs";

const pageSize = 12;
const toolKey = (caseId, anchor) => `${caseId}/${anchor}`;
const searchText = (value) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").replaceAll("’", "'").toLowerCase();

export function mountToolDirectory(section, { latest, dateLabel, changeDate }) {
  const search = section.querySelector("[data-ce-find-tool]");
  const scope = section.querySelector("[data-ce-tool-case]");
  const knownBy = section.querySelector("[data-ce-tool-date]");
  const count = section.querySelector("[data-ce-tool-count]");
  const clear = section.querySelector("[data-ce-reset-tools]");
  const more = section.querySelector("[data-ce-more-tools]");
  const documents = section.querySelector("[data-ce-tool-documents]");
  const rows = Array.from(section.querySelectorAll("[data-ce-tool]"), (link) => {
    const row = link.closest("li");
    const url = new URL(link.href);
    const caseId = row.dataset.case;
    return { link, row, url, caseId, key: toolKey(caseId, url.hash.slice(1)),
      text: searchText(Array.from(link.children, (part) => part.textContent).join(" ")),
      picker: row.hasAttribute("data-picker-analysis") };
  });
  let through = latest;
  let available = new Set();
  let visible = pageSize;

  function setToolParams(params) {
    const entries = [
      ["toolq", search.value.trim()],
      ["toolcase", scope.value === "all" ? "" : scope.value],
      ["toolshown", visible === pageSize ? "" : String(visible)],
    ];
    for (const [key, value] of entries) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
  }

  function display() {
    const query = search.value.trim();
    const terms = query ? searchText(query).split(/\s+/) : [];
    let matches = 0;
    for (const { row, link, url, caseId, key, text, picker } of rows) {
      const match = (!picker || available.has(key)) && (scope.value === "all" || scope.value === caseId) &&
        terms.every((term) => text.includes(term));
      if (match) matches++;
      row.hidden = !match || matches > visible;
      if (row.hidden) continue;
      if (through === latest) url.searchParams.delete("through");
      else url.searchParams.set("through", through);
      setToolParams(url.searchParams);
      link.href = url.pathname + url.search + url.hash;
    }
    const summary = matches === 0 ? "No matching analyses" : matches > visible
      ? `Showing ${visible} of ${matches} analyses`
      : `${matches} ${matches === 1 ? "analysis" : "analyses"}`;
    if (count.textContent !== summary) count.textContent = summary;
    more.hidden = matches <= visible;
    clear.hidden = !query && scope.value === "all";
    documents.hidden = !query;
    if (query) {
      const params = new URLSearchParams({ case: scope.value, view: "documents", q: query, through });
      setToolParams(params);
      documents.href = "?" + params + "#ce-records";
    }
  }

  function save() {
    const address = new URL(location.href);
    setToolParams(address.searchParams);
    history.replaceState(history.state, "", address);
    display();
  }

  function applyFilters() {
    visible = pageSize;
    save();
  }

  search.addEventListener("input", applyFilters);
  scope.addEventListener("change", applyFilters);
  clear.addEventListener("click", () => {
    search.value = "";
    scope.value = "all";
    applyFilters();
    search.focus();
  });
  knownBy.addEventListener("click", changeDate);
  more.addEventListener("click", () => {
    const previous = visible;
    visible += pageSize;
    save();
    const next = rows.filter(({ row }) => !row.hidden)[previous];
    if (next) next.link.focus();
  });
  return {
    readAddress() {
      const params = new URLSearchParams(location.search);
      search.value = (params.get("toolq") ?? "").slice(0, search.maxLength);
      scope.value = params.get("toolcase") ?? "all";
      if (!scope.value) scope.value = "all";
      const requested = Number(params.get("toolshown"));
      visible = Number.isInteger(requested) ? Math.max(pageSize, Math.min(requested, rows.length)) : pageSize;
    },
    sync(cutoff) {
      if (!available.size || through !== cutoff) {
        through = cutoff;
        available = new Set(casePickerDirectory(through).map(({ caseId, anchor }) => toolKey(caseId, anchor)));
        const date = dateLabel(through);
        knownBy.textContent = "Known by " + date;
        knownBy.setAttribute("aria-label", "Change the tool directory date, known by " + date);
      }
      display();
    },
  };
}
