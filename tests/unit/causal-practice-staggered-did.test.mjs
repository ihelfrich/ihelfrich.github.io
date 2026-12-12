import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import{STAGGERED_DEFAULTS,STAGGERED_COHORTS,STAGGERED_YEARS,generateStaggeredDidData,csvForStaggeredDid,summarizeStaggeredDid,staggeredDidDoFile}from'../../src/lib/causal-practice/staggered-did.mjs';

test('staggered panel has stable units, assigned adoption cohorts, and absorbing treatment',()=>{
  const rows=generateStaggeredDidData(),units=new Map();
  assert.equal(rows.length,3024);
  for(const row of rows){const previous=units.get(row.unit)||[];previous.push(row);units.set(row.unit,previous);assert.equal(row.treated,+(row.year>=row.adoption_year));}
  assert.equal(units.size,432);
  for(const observations of units.values()){assert.equal(observations.length,7);assert.deepEqual(observations.map(x=>x.year),[...STAGGERED_YEARS]);assert.equal(new Set(observations.map(x=>x.cluster)).size,1);}
});

test('equal cohort-time effects make the TWFE coefficient equal the ATT despite negative weights',()=>{
  const summary=summarizeStaggeredDid(generateStaggeredDidData({heterogeneity:0}),0);
  assert.ok(Math.abs(summary.twfe-3)<1e-9);
  assert.ok(Math.abs(summary.trueAtt-3)<1e-9);
  assert.ok(summary.minTreatmentWeight<0);
  assert.ok(Math.abs(summary.twfeWeightSum-1)<1e-10);
});

test('heterogeneous effects produce negative TWFE weight and a coefficient outside the ATT range',()=>{
  const summary=summarizeStaggeredDid(generateStaggeredDidData(),STAGGERED_DEFAULTS.heterogeneity);
  assert.ok(Math.abs(summary.twfe-1.376712328767)<1e-9);
  assert.ok(Math.abs(summary.trueAtt-4.071428571429)<1e-9);
  assert.ok(Math.abs(summary.notYetTreatedAtt-summary.trueAtt)<1e-9);
  assert.ok(summary.minTreatmentWeight<-.13);
  assert.ok(Math.abs(summary.negativeWeightShare-.273972602740)<1e-9);
  assert.ok(Math.abs(summary.treatmentWeights.reduce((s,x)=>s+x.weight,0)-1)<1e-10);
});

test('all cohort-time effects stay positive even when the TWFE coefficient turns negative',()=>{
  const summary=summarizeStaggeredDid(generateStaggeredDidData({heterogeneity:2}),2);
  assert.ok(summary.groupTime.every(x=>x.truth>0));
  assert.ok(summary.trueAtt>0);
  assert.ok(summary.twfe<0);
});

test('group-time contrasts use only controls untreated in each post period',()=>{
  const summary=summarizeStaggeredDid(generateStaggeredDidData());
  for(const cell of summary.groupTime){
    assert.ok(cell.controlCohorts.length>0);
    for(const cohortId of cell.controlCohorts){
      const cohort=STAGGERED_COHORTS.find(x=>x.id===cohortId);
      assert.ok(cohort.adoption>cell.year);
    }
    assert.ok(Math.abs(cell.estimate-cell.truth)<1e-9);
  }
});

test('CSV keeps potential effects and residualized TWFE weights out of the observed data',()=>{
  const csv=csvForStaggeredDid(generateStaggeredDidData());
  assert.match(csv,/^unit,cluster,cohort_code,adoption_year,year,treated,event_time,outcome/m);
  assert.doesNotMatch(csv,/twfe_weight|true_effect|potential_outcome/i);
  assert.equal(csv.trim().split('\n').length,3025);
});

test('hosted CSV and manifest agree on bytes, cohort design, ATT, and weights',async()=>{
  const csv=await fs.readFile('public/data/causal-practice/staggered-did-known-truth-v1.csv','utf8');
  const manifest=JSON.parse(await fs.readFile('public/data/causal-practice/staggered-did-known-truth-v1.json','utf8'));
  assert.equal(createHash('sha256').update(csv).digest('hex'),manifest.sha256);
  assert.equal(manifest.observations,3024);
  assert.equal(manifest.truth.averageAtt,summarizeStaggeredDid(generateStaggeredDidData()).trueAtt);
  assert.ok(manifest.truth.minimumTwfeTreatmentWeight<0);
  assert.deepEqual(manifest.cohortDesign.map(x=>x.adoptionYear),[1,3,5,99]);
});

test('invalid heterogeneity and panel sizes fail loudly',()=>{
  assert.throws(()=>generateStaggeredDidData({heterogeneity:2.1}),RangeError);
  assert.throws(()=>generateStaggeredDidData({unitsPerCluster:9}),RangeError);
});

test('statistical package handoff uses cluster-aware TWFE and documents omitted event time',()=>{
  const doFile=staggeredDidDoFile();
  assert.doesNotMatch(doFile,/didregress/);
  assert.equal((doFile.match(/areg outcome treated/g)||[]).length,1);
  assert.match(doFile,/areg outcome treated i\.year, absorb\(unit\) vce\(cluster cluster\)/);
  assert.match(doFile,/areg outcome lead4 lead3 lead2 event0 event1 event2 event3 event4 event5 i\.year, absorb\(unit\) vce\(cluster cluster\)/);
});

test('the Console bridge returns to the staggered-DiD practice page',async()=>{
  const source=await fs.readFile('public/causal-practice-import.js','utf8');
  assert.match(source,/'staggered-did': '\/econometrics\/practice\/staggered-did\/'/);
  assert.match(source,/Return to staggered difference-in-differences/);
});
