// This check flags passages for an editor. It cannot establish authorship.
export interface EditorialInput {
  stem: string;
  cluster?: boolean;
  alternatives?: string[];
  sourceUrls?: string[];
}
const words = (value: string) => value.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? [];
const indexWidth = 14;
export function sourcePhrases(text: string): Set<string> {
  const tokens = words(text), result = new Set<string>();
  for (let i = 0; i + indexWidth <= tokens.length; i++) result.add(tokens.slice(i, i + indexWidth).join(' '));
  return result;
}
const knownNonPersonNames = new Set(['San Francisco Fed', 'Federal Reserve', 'Danmarks Nationalbank', 'Nite Owl']);
function possiblePerson(text: string): boolean {
  // Remove common sentence openings before checking multiword proper names.
  const prose = text.replace(/\b(?:The|Two|Effective|In|On|At|By|From|Suppose|When) (?=[A-Z])/g, '');
  return [...prose.matchAll(/\b[A-Z][a-z]+(?: [A-Z][a-z]+)+\b/g)].some(([name]) => !knownNonPersonNames.has(name));
}
export function screenLanguage(input: EditorialInput, reference?: Set<string>) {
  const stemWords = words(input.stem);
  const sentences = Math.max(1, input.stem.split(/[!?]|\.(?=\s|$)/).filter(s => s.trim()).length);
  const characters = stemWords.reduce((sum,w) => sum+w.length, 0);
  const grade = stemWords.length ? 4.71*characters/stemWords.length + 0.5*stemWords.length/sentences - 21.43 : 0;
  const advisory: string[] = [], errors: string[] = [];
  if (!input.cluster && stemWords.length > 90) advisory.push('longStem');
  if (stemWords.length >= 20 && grade > 14) advisory.push('readingLevel');
  // Keep field boundaries intact. Separate alternatives cannot form a source match.
  for (const field of [input.stem, ...(input.alternatives ?? [])]) {
    if (/\b(?:all|none) of the above\b/i.test(field)) errors.push('bannedOption');
    if (/\$\{[^}]+\}|\{\{[^}]+\}\}|\b(?:NaN|Infinity)\b|\$undefined\b|^undefined$/.test(field)) errors.push('unresolvedVariable');
    if (/all rights reserved|no part of this (?:publication|work) may be reproduced|permission (?:of|from) the copyright (?:holder|owner)|go on to the next page\b/i.test(field)) errors.push('publicationBoilerplate');
    if (reference && [...sourcePhrases(field)].some(s => reference.has(s))) errors.push('referencePassage');
  }
  if (possiblePerson(input.stem) && !input.sourceUrls?.some(s => /^https:\/\//.test(s))) errors.push('sourceForName');
  return {errors:[...new Set(errors)],advisory};
}
