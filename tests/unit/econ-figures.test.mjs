import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleSegment,renderGraph,graphDescription} from '../../src/lib/econ-practice/figures.mjs';
import {buildBank} from '../../src/lib/econ-practice/index.mjs';
test('line clipping retains exact intercepts and handles positive, negative and zero slopes',()=>{
 assert.deepEqual(visibleSegment({intercept:10,slope:-3},8,12),[[0,10],[10/3,0]]);
 assert.deepEqual(visibleSegment({intercept:-4,slope:2},9,10),[[2,0],[7,10]]);
 assert.deepEqual(visibleSegment({intercept:3,slope:0},9,10),[[0,3],[9,3]]);
 assert.equal(visibleSegment({intercept:11,slope:0},9,10),null);
 assert.equal(visibleSegment({intercept:20,slope:1},9,10),null);
});
test('all bank graph segments stay in bounds and obey the stated line equation',()=>{
 for(const q of buildBank().filter(q=>q.graph))for(const line of q.graph.lines){
  const segment=visibleSegment(line,q.graph.xMax,q.graph.yMax);assert.ok(segment,q.id);
  for(const [x,y] of segment){assert.ok(x>=0&&x<=q.graph.xMax&&y>=0&&y<=q.graph.yMax,q.id);assert.ok(Math.abs(y-line.intercept-line.slope*x)<1e-9,q.id);}
 }
});
test('graph descriptions expose equations and safely escape labels',()=>{
 const g={kind:'lines',xLabel:'Q',yLabel:'P',xMax:10,yMax:20,lines:[{label:'<script> & "Demand"',intercept:20,slope:-2}]};
 const rendered=renderGraph(g);assert.ok(rendered.includes('&lt;script&gt;'));assert.ok(!rendered.includes('<script>'));assert.ok(graphDescription(g).includes('P = 20 minus 2 times Q'));assert.ok(rendered.includes('aria-label="P against Q. Horizontal range'));
 assert.equal(renderGraph({...g,xMax:0}),'');
});

test('large monetary ticks receive space between the vertical title and plot',()=>{
 const g={kind:'lines',xMax:11500,yMax:126500,xLabel:'Volume',yLabel:'Total cost ($)',lines:[{label:'Home',intercept:0,slope:11}]};
 const svg=renderGraph(g);
 const left=Number(svg.match(/class="axis" d="M([\d.]+),/)[1]);
 assert(left>=99);
 assert(svg.includes('126500'));
});

test('AD expansion raises real output and prices; a negative SRAS shock raises prices as output falls', async()=>{
 const {models,equilibrium,gradeShifts}=await import('../../packages/practice-graphs/models.ts');
 const model=models.adas;
 for(let i=-3;i<3;i++)for(let s=-3;s<=3;s++){
  const a=equilibrium(model,{ad:i,sras:s}),b=equilibrium(model,{ad:i+1,sras:s});
  assert.ok(b.x>a.x&&b.y>a.y);
 }
 const initial=equilibrium(model,{}),shock=equilibrium(model,{sras:-1});
 assert.ok(shock.x<initial.x&&shock.y>initial.y);
 assert.equal(gradeShifts(model,{sras:-2},{sras:-1}).correct,true);
 assert.equal(gradeShifts(model,{sras:-2,ad:1},{sras:-1}).correct,false);
 assert.equal(equilibrium(models.money,{ms:1}).x,7);
 assert.ok(equilibrium(models.money,{ms:1}).y<equilibrium(models.money,{}).y);
});

test('graph data table exposes both endpoints as text and escapes every label',()=>{
 const out=renderGraph({kind:'lines',xMax:10,yMax:10,xLabel:'x',yLabel:'y',lines:[{label:'A&B',intercept:10,slope:-1}]});
 assert.match(out,/<caption>Endpoints/);
 assert.match(out,/<th scope="row">A&amp;B<\/th><td>0<\/td><td>10<\/td>/);
 assert.match(out,/<th scope="row">A&amp;B<\/th><td>10<\/td><td>0<\/td>/);
});
