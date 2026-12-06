import { buildBank, families, BANK_VERSION } from '../../src/lib/econ-practice/index.mjs';
import { recomputeLegacyMacro } from '../../src/lib/practice/legacy-numeric.ts';

const bank = buildBank({originalMacro:true}).filter(item => item.course === 'ap-macro' && !item.teaching);
const examples: Record<string, string[]> = {};
const issues: Record<string, number> = {};
let recomputed = 0;
function flag(code: string, id: string) {
  issues[code] = (issues[code] ?? 0) + 1;
  const sample = examples[code] ??= [];
  if (sample.length < 3) sample.push(id);
}
for (const q of bank) {
  if (!q.id || !q.version || !q.prompt || !q.explanation) flag('missingCoreContent', q.id);
  if (!q.primarySkill) flag('missingPrimarySkill', q.id);
  if (!q.cedTopic) flag('unmappedOfficialCedTopic', q.id);
  if (q.hintLadder?.length !== 3) flag('missingHintLadder', q.id);
  if (!q.expectedSeconds) flag('missingExpectedTime', q.id);
  if (!q.misconceptions?.length) flag('missingMisconceptionTags', q.id);
  if (q.review !== 'published') flag('missingPublicationReview', q.id);
  if (q.prompt.split(/\s+/).length > 90) flag('longStem', q.id);
  if (/all of the above|none of the above/i.test([q.prompt, ...(q.options ?? [])].join(' '))) flag('bannedPhrase', q.id);
  if (q.format === 'choice') {
    if (q.distractorRationales?.length !== q.options.length - 1) flag('missingDistractorRationales', q.id);
    if (new Set(q.options.map((text: string) => text.trim().toLowerCase())).size !== q.options.length ||
        !Number.isInteger(q.answerIndex) || q.options[q.answerIndex] === undefined) flag('invalidChoiceKey', q.id);
  }
  if (q.format === 'numeric') {
    try {
      const expected = recomputeLegacyMacro(q.family, q.prompt);
      if (!Number.isFinite(q.answer) || Math.abs(expected - q.answer) > 0.000501) flag('numericKeyMismatch', q.id);
      else recomputed++;
    } catch { flag('unverifiableNumericStem', q.id); }
  }
}
// Probe raw integer parameters as a stress test. Only indices 0–23 ship today.
const stress = { generated: 0, matched: 0, failures: 0, firstFailures: [] as string[] };
for (const family of families.filter(f => f.course === 'ap-macro' && f.count > 1 && !f.make(0).teaching)) {
  for (let seed = 0; seed < 1000; seed++) {
    stress.generated++;
    try {
      const item = family.make(seed);
      const expected = recomputeLegacyMacro(family.id, item.prompt);
      if (!Number.isFinite(item.answer) || Math.abs(expected - item.answer) > 0.000501) throw new Error('key mismatch');
      stress.matched++;
    } catch (error) {
      stress.failures++;
      if (stress.firstFailures.length < 8) stress.firstFailures.push(family.id + '/' + seed + ' ' + String(error));
    }
  }
}
console.log(JSON.stringify({ stress, bankVersion: bank[0].version, scope: 'Existing AP Macro, report only', items: bank.length, numericKeysVerified: recomputed, issues, examples }, null, 2));
