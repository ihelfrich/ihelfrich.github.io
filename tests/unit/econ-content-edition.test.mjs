import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBank } from '../../src/lib/econ-practice/index.mjs';
import { loadEdition, migrateLegacyItem } from '../../src/lib/practice/content.ts';
import { publicQuestion } from '../../src/lib/econ-practice/scoring.mjs';
import { hintsForPresentation } from '../../src/lib/practice/hint-ladder.ts';

const bank = buildBank();
test('legacy editions preserve IDs and scoring bytes, and revisions follow changes to a question', async () => {
  for (const format of ['choice', 'numeric', 'multipart']) {
    const item = buildBank({originalMacro:true}).find(q => q.format === format && !q.teaching);
    const edition = await migrateLegacyItem(item);
    assert.deepEqual((await loadEdition(edition)).original, item);
    const edited = { ...item, prompt: item.prompt + ' (revised)' };
    const newEdition = await migrateLegacyItem(edited);
    assert.notEqual(newEdition.revision, edition.revision);
    assert.equal((await migrateLegacyItem({ ...item, version: 'new-bank' })).revision, edition.revision);
    await assert.rejects(() => loadEdition({ ...edition, original: edited }), /hash mismatch/);
    await assert.rejects(() => loadEdition({ ...edition, status: 'published' }), /teaching assets/);
  }
});
test('author-only help is separated from the question payload', () => {
  const item = bank.find(q => q.course === 'ap-macro' && q.family === 'gdp');
  const steps = hintsForPresentation(item);
  assert.equal(new Set(steps).size, 3);
  const visible = publicQuestion({ ...item, teaching: { hintLadder: steps }, workedSolution: ['sample key'], distractorRationales: ['key'], hintLadder: steps });
  for (const key of ['teaching', 'workedSolution', 'distractorRationales', 'hintLadder', 'answer', 'explanation']) assert.ok(!(key in visible));
});
