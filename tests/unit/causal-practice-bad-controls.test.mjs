import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {DEFAULT_BAD_CONTROLS,BAD_CONTROL_MODES,generateBadControlsData,csvForBadControls,summarizeBadControls,stataDoFile} from '../../src/lib/causal-practice/bad-controls.mjs';

test('confounder, mediator, and collider samples are reproducible and use distinct observed schemas',()=>{
 for(const mode of BAD_CONTROL_MODES){const a=generateBadControlsData(mode),b=generateBadControlsData(mode);assert.deepEqual(a,b);assert.equal(a.length,DEFAULT_BAD_CONTROLS.n);}
 assert.deepEqual(csvForBadControls(generateBadControlsData('confounder')).split('\n')[0].split(','),['id','treatment','baseline','outcome']);
 assert.deepEqual(csvForBadControls(generateBadControlsData('mediator'),'mediator').split('\n')[0].split(','),['id','treatment','baseline','mediator','outcome']);
 const csv=csvForBadControls(generateBadControlsData('collider'),'collider');assert.deepEqual(csv.split('\n')[0].split(','),['id','treatment','hospitalized','outcome']);assert.doesNotMatch(csv,/severity/);
});

test('baseline adjustment removes known confounding and mediator adjustment changes the target',()=>{
 const p={...DEFAULT_BAD_CONTROLS},conf=summarizeBadControls(generateBadControlsData('confounder',p),'confounder',p),med=summarizeBadControls(generateBadControlsData('mediator',p),'mediator',p);
 assert.deepEqual(conf.targets,[2.9,2]);assert.ok(Math.abs(conf.fits[0].estimate-2.9)<.15);assert.ok(Math.abs(conf.fits[1].estimate-2)<.12);
 assert.deepEqual(med.targets,[3.2,2]);assert.ok(Math.abs(med.fits[0].estimate-3.2)<.2);assert.ok(Math.abs(med.fits[1].estimate-2)<.12);
});

test('collider target is the noncausal conditional projection, not tau',()=>{
 const p={...DEFAULT_BAD_CONTROLS},s=summarizeBadControls(generateBadControlsData('collider',p),'collider',p);
 assert.equal(s.truth,2);assert.ok(Math.abs(s.targets[0]-2)<1e-12);assert.ok(Math.abs(s.targets[1]-2.32)<.02);assert.ok(Math.abs(s.fits[1].estimate-s.targets[1])<.2);assert.ok(s.fits[1].se>0);
});

test('do-files match the selected control structure',()=>{
 assert.match(stataDoFile('confounder'),/regress outcome treatment baseline/);assert.match(stataDoFile('mediator'),/regress outcome treatment baseline mediator/);assert.match(stataDoFile('collider'),/regress outcome treatment hospitalized/);assert.throws(()=>generateBadControlsData('unknown'),/Unknown/);
});

test('hosted baseline manifest documents reproducible synthetic truth and matching CSV bytes',async()=>{
 const csv=await fs.readFile('public/data/causal-practice/bad-controls-known-truth-v1.csv'),m=JSON.parse(await fs.readFile('public/data/causal-practice/bad-controls-known-truth-v1.json','utf8'));
 assert.equal(createHash('sha256').update(csv).digest('hex'),m.sha256);assert.equal(m.license,'CC0-1.0');assert.equal(m.observations,600);assert.equal(m.baselineMode,'confounder');assert.equal(m.modes.collider.latentSeverityOmittedFromCsv,true);
});

test('Console handoff, sitemap, and rendered route contract include the new set',async()=>{
 const bridge=await fs.readFile('public/causal-practice-import.js','utf8');assert.match(bridge,/'bad-controls': '\/econometrics\/practice\/bad-controls\//);assert.match(bridge,/controls and collider practice/i);
 const {sitemapStaticRoutes}=await import('../../src/data/navigation.mjs');assert.ok(sitemapStaticRoutes().includes('/econometrics/practice/bad-controls/'));
 const page=await fs.readFile('src/pages/econometrics/practice/bad-controls.astro','utf8');assert.match(page,/Undergraduate/);assert.match(page,/Graduate/);assert.match(page,/PhD/);assert.match(page,/Hernán and Robins/);
});
