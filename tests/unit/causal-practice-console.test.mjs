import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { integrateHtml } from '../../scripts/prepare-econometrics-kit.mjs';

test('the browser Console receives the locally stored causal-practice handoff bridge', () => {
  const html = integrateHtml('<html><head></head><body><main>Console</main></body></html>', 'Console/index.html');
  assert.match(html, /assets\/js\/flubber-import\.js/);
  assert.match(html, /src="\/causal-practice-import\.js"/);
  assert.match(html, /canonical" href="https:\/\/ihelfrich\.github\.io\/learn\/econometrics-kit\/Console\//);
});

test('the console bridge validates the exercise and delivers a CSV and do-file through the existing file drop', async () => {
  const source = await fs.readFile('public/causal-practice-import.js', 'utf8');
  assert.match(source, /transfer\?\.id === id/);
  assert.match(source, /new File\(\[csv\], transfer\.csvName/);
  assert.match(source, /new File\(\[transfer\.doFile\], transfer\.doName/);
  assert.match(source, /dispatchEvent\(new DragEvent\('drop'/);
  assert.match(source, /sessionStorage\.removeItem\('causal-practice\.console\.transfer'\)/);
  assert.match(source, /return to omitted-variable bias/i);
});

test('every literal practice handoff has a receiving route and a real return page', async () => {
  const source = await fs.readFile('public/causal-practice-import.js', 'utf8');
  const routes = new Map([...source.matchAll(/^\s*'?([\w-]+)'?: '(\/econometrics\/practice\/[^']+)'/gm)]
    .map(([, id, route]) => [id, route]));
  const folders = ['src/scripts/causal-practice', 'src/lib/causal-practice'];
  let checked = 0;
  for (const folder of folders) {
    for (const filename of await fs.readdir(folder)) {
      if (!filename.endsWith('.mjs')) continue;
      const producer = await fs.readFile(`${folder}/${filename}`, 'utf8');
      if (!producer.includes('causal-practice.console.transfer')) continue;
      for (const [, id] of producer.matchAll(/\bid\s*:\s*['"]([\w-]+)['"]/g)) {
        const route = routes.get(id);
        assert.ok(route, `${filename} sends ${id}, but Console has no receiving route`);
        const page = `src/pages${route.slice(0, -1)}.astro`;
        await fs.access(page);
        checked++;
      }
    }
  }
  assert.ok(checked >= 20, `expected the practice handoff registry, found only ${checked}`);
});
test('the Console handoff routes reverse-causality practice to its live exercise',async()=>{const source=await fs.readFile('public/causal-practice-import.js','utf8');assert.match(source,/reverse: '\/econometrics\/practice\/reverse\//);assert.match(source,/Return to reverse causality practice/i)});
test('the Console handoff accepts only hosted causal-practice CSV paths for large samples',async()=>{const source=await fs.readFile('public/causal-practice-import.js','utf8');assert.match(source,/transfer\?\.csvUrl === 'string'/);assert.ok(source.includes('^\\/data\\/causal-practice\\/[a-z0-9-]+\\.csv$'));assert.match(source,/fetch\(transfer\.csvUrl, \{ credentials: 'same-origin' \}\)/);assert.ok(source.includes("'dlr-minwage': '/econometrics/practice/dlr-minwage/'"))});
test('the BDM inference handoff returns to its practice set',async()=>{const source=await fs.readFile('public/causal-practice-import.js','utf8');assert.ok(source.includes("'bdm-inference': '/econometrics/practice/bdm-inference/'"));assert.match(source,/Return to DiD inference practice/i)});
test('the Lee close-election handoff returns to its real-data RDD practice set',async()=>{const source=await fs.readFile('public/causal-practice-import.js','utf8');assert.ok(source.includes("'lee08-rdd': '/econometrics/practice/lee08-close-elections/'"));assert.match(source,/Return to Lee close-election RDD practice/i)});
test('the Prop 99 handoff returns to its synthetic-control practice set',async()=>{const source=await fs.readFile('public/causal-practice-import.js','utf8');assert.ok(source.includes("'prop99-synthetic': '/econometrics/practice/prop99-synthetic-control/'"));assert.match(source,/Return to the California synthetic-control practice set/i)});
