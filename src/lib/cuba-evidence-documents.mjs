const words = /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*/gu;
const fold = (word) => word.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const tokens = (text) => [...text.matchAll(words)].map((match) => ({
  word: fold(match[0]), start: match.index, end: match.index + match[0].length,
}));
const searchText = (text) => tokens(text).map(({ word }) => word).join(" ");
const padded = (text) => " " + text + " ";
const encoder = new TextEncoder();

export function documentTerms(query) {
  const terms = [...query.matchAll(/"([^"]*)"|([^\s"]+)/gu)].flatMap(([, phrase, unquoted]) => {
    const normalized = searchText(phrase ?? unquoted);
    return phrase === undefined ? normalized.split(" ") : [normalized];
  });
  return [...new Set(terms.filter(Boolean))];
}

async function passageCitation(document, passage) {
  if (!globalThis.crypto?.subtle) return "";
  const identity = JSON.stringify([
    document.source, document.text_sha256, passage.extraction_lines,
    passage.pdf_page ?? null, passage.section ?? null, passage.image_url ?? null, passage.text,
  ]);
  const hash = await globalThis.crypto.subtle.digest("SHA-256", encoder.encode(identity));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function prepareDocuments(snapshot) {
  if (snapshot.schema_version !== 1 || !Array.isArray(snapshot.documents)) {
    throw new Error("Unsupported document index");
  }
  return Promise.all(snapshot.documents.map(async (document) => {
    const passages = await Promise.all(document.passages.map(async (passage, index) => ({
      ...passage, index, search: padded(searchText(passage.text)),
      citation: await passageCitation(document, passage),
    })));
    const title = padded(searchText([document.title, document.edition?.doi_url].filter(Boolean).join(" ")));
    return { ...document, passages, titleSearch: title };
  }));
}

export function resolveDocumentPassage(passages, { passageCitation, passageLines, passage, pdfPage }) {
  const atLines = (entry) => entry.extraction_lines.join("-") === passageLines;
  if (passageCitation) {
    const matches = passages.filter((entry) => entry.citation === passageCitation && (!passageLines || atLines(entry)));
    return matches.length === 1 ? { selected: matches[0] } : { missing: true };
  }
  if (passageLines) {
    const matches = passages.filter(atLines);
    if (matches.length > 1) return { alternatives: matches };
    return matches.length ? { selected: matches[0] } : { missing: true };
  }
  if (passage) {
    const selected = passages[Number(passage)];
    return selected ? { selected } : { missing: true };
  }
  if (pdfPage) {
    const selected = passages.find((entry) => entry.pdf_page === Number(pdfPage));
    return selected ? { selected } : { missing: true };
  }
  return {};
}

function findPassageMatches(document, wanted) {
  if (!wanted.length) return [];
  return document.passages.flatMap((passage) => {
    const found = wanted.filter((term) => passage.search.includes(term));
    return found.length ? [{ passage, found }] : [];
  });
}

export function documentPassageMatches(document, terms) {
  return findPassageMatches(document, terms.map(padded));
}

export function searchDocuments(documents, eligible, through, terms) {
  const wanted = terms.map(padded);
  return documents.flatMap((document) => {
    if (!eligible.has(document.source) || document.edition_date > through) return [];
    const matchingTitle = wanted.filter((term) => document.titleSearch.includes(term));
    const matches = findPassageMatches(document, wanted);
    const matchingText = new Set(matches.flatMap(({ found }) => found));
    if (new Set([...matchingTitle, ...matchingText]).size < wanted.length) return [];

    const best = matches.reduce((best, current) => current.found.length > (best?.found.length ?? 0) ? current : best, null);
    return [{ document, passage: best?.passage, matchCount: matches.length,
      score: matchingText.size * 2 + matchingTitle.length + (best?.found.length ?? 0) }];
  }).sort((left, right) => right.score - left.score ||
    right.document.published.localeCompare(left.document.published) ||
    left.document.title.localeCompare(right.document.title));
}

export function searchSourceCatalog(sources, observationCounts, { caseId, kind, through }, terms, editions) {
  const wanted = terms.map(padded);
  return sources.filter((source) => {
    if (source.published > through || (kind !== "all" && source.kind !== kind) ||
        (caseId !== "all" && !observationCounts.has(source.id))) return false;
    if (!wanted.length) return true;
    const edition = editions?.get(source.id);
    const doi = edition && edition.edition_date <= through ? edition.edition?.doi_url : "";
    const searchable = padded(searchText([source.title, source.publisher, source.url, source.id, doi].filter(Boolean).join(" ")));
    return wanted.every((term) => searchable.includes(term));
  })
    .sort((left, right) => right.published.localeCompare(left.published) || left.title.localeCompare(right.title));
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
