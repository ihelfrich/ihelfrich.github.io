import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { buildBank, BANK_VERSION } from '../../src/lib/econ-practice/index.mjs';
import { migrateLegacyItem, loadEdition, type Edition } from '../../src/lib/practice/content.ts';
import { canonicalJSON } from '../../src/lib/econ-practice/canonical-json.mjs';

// A compiler for authoring and offline packaging. Answer-bearing archives stay outside public/.
const root = resolve('.local/practice-editions', BANK_VERSION);
const groups = new Map<string, Edition[]>();
for (const item of buildBank()) {
  const edition = await migrateLegacyItem(item);
  const decoded = await loadEdition(edition);
  if (canonicalJSON(decoded.original) !== canonicalJSON(item)) throw new Error('Lossy migration ' + item.id);
  const key = item.course + '/unit-' + item.unit;
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key)!.push(edition);
}
async function persist(file: string, bytes: string) {
  try { await writeFile(file, bytes, { flag: 'wx' }); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    if (await readFile(file, 'utf8') !== bytes) throw new Error('Existing edition differs at ' + file);
  }
}
const shards = [];
for (const [key, editions] of groups) {
  const bytes = JSON.stringify(editions) + '\n';
  const hash = createHash('sha256').update(bytes).digest('hex');
  const file = key + '-' + hash + '.json';
  await mkdir(join(root, key.split('/')[0]), { recursive: true });
  await persist(join(root, file), bytes);
  shards.push({ file, hash, count: editions.length });
}
await persist(join(root, 'manifest.json'), JSON.stringify({ version: BANK_VERSION, shards }, null, 2) + '\n');
console.log('Verified ' + shards.reduce((sum, s) => sum + s.count, 0) + ' original item snapshots in ' + shards.length + ' shards.');
