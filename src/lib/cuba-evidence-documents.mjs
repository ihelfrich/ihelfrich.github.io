const words = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu;
const fold = (word) => word.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const tokens = (text) => [...text.matchAll(words)].map((match) => ({
  word: fold(match[0]), start: match.index, end: match.index + match[0].length,
}));
const searchText = (text) => tokens(text).map(({ word }) => word).join(" ");
const padded = (text) => " " + text + " ";

export function documentTerms(query) {
  const terms = [...query.matchAll(/"([^"]*)"|([^\s"]+)/gu)].flatMap(([, phrase, unquoted]) => {
    const normalized = searchText(phrase ?? unquoted);
    return phrase === undefined ? normalized.split(" ") : [normalized];
  });
  return [...new Set(terms.filter(Boolean))];
}

export function prepareDocuments(snapshot) {
  if (snapshot.schema_version !== 1 || !Array.isArray(snapshot.documents)) {
    throw new Error("Unsupported document index");
  }
  return snapshot.documents.map((document) => {
    const passages = document.passages.map((passage, index) => ({
      ...passage, index, search: padded(searchText(passage.text)),
    }));
    const title = padded(searchText(document.title));
    const body = passages.map(({ search }) => search.trim()).join(" ");
    return { ...document, passages, titleSearch: title, bodySearch: padded(body) };
  });
}

export function searchDocuments(documents, eligible, through, terms) {
  return documents.flatMap((document) => {
    if (!eligible.has(document.source) || document.edition_date > through) return [];
    const wanted = terms.map(padded);
    const titleHits = wanted.filter((term) => document.titleSearch.includes(term)).length;
    const bodyHits = wanted.filter((term) => document.bodySearch.includes(term)).length;
    if (!wanted.every((term) => document.titleSearch.includes(term) || document.bodySearch.includes(term))) return [];

    const matches = document.passages.map((passage) => ({
      passage,
      hits: wanted.filter((term) => passage.search.includes(term)).length,
    })).filter(({ hits }) => hits > 0)
      .sort((left, right) => right.hits - left.hits || left.passage.index - right.passage.index);
    return [{ document, passage: matches[0]?.passage, score: bodyHits * 2 + titleHits + (matches[0]?.hits ?? 0) }];
  }).sort((left, right) => right.score - left.score ||
    right.document.published.localeCompare(left.document.published) ||
    left.document.title.localeCompare(right.document.title));
}

export function documentHighlights(text, terms) {
  if (!terms.length) return [];
  const lexemes = tokens(text);
  const termParts = terms.map((term) => term.split(" "));
  const matches = [];
  for (let index = 0; index < lexemes.length; index += 1) {
    for (const part of termParts) {
      if (part.every((word, offset) => lexemes[index + offset]?.word === word)) {
        matches.push([lexemes[index].start, lexemes[index + part.length - 1].end]);
      }
    }
  }
  const ranges = [];
  for (const [start, end] of matches) {
    const previous = ranges.at(-1);
    if (previous && start < previous[1]) previous[1] = Math.max(end, previous[1]);
    else ranges.push([start, end]);
  }
  return ranges;
}

export function documentExcerpt(text, terms) {
  const first = documentHighlights(text, terms)[0];
  const lower = Math.max(0, (first?.[0] ?? 0) - 84);
  const upper = Math.min(text.length, Math.max(lower + 245, (first?.[1] ?? 0) + 30));
  const start = lower === 0 ? 0 : text.lastIndexOf(" ", lower) + 1;
  const nextSpace = text.indexOf(" ", upper);
  const end = nextSpace === -1 ? text.length : nextSpace;
  return (start ? "…" : "") + text.slice(start, end).replace(/\s+/gu, " ") + (end < text.length ? "…" : "");
}
