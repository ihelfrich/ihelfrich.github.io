import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Window} from 'happy-dom';
import {mountHomepage} from '../../src/scripts/homepage-studio.mjs';
test('built homepage retains no-JS content and enhances keyboard and motion controls',async()=>{
 const w=new Window({url:'https://example.test'});w.document.write(await readFile('dist/index.html','utf8'));
 const doc=w.document,frames=new Map();let id=0;const observers=[];
 const media=Object.assign(new w.EventTarget(),{matches:false});w.matchMedia=()=>media;
 w.requestAnimationFrame=fn=>{frames.set(++id,fn);return id};w.cancelAnimationFrame=id=>frames.delete(id);
 w.HTMLCanvasElement.prototype.getContext=()=>new Proxy({},{get:()=>()=>{}});
 w.ResizeObserver=class{observe(){}disconnect(){}};
 w.IntersectionObserver=class{constructor(fn){this.fn=fn;observers.push(this)}observe(){this.fn([{isIntersecting:true}])}disconnect(){}};
 assert.equal([...doc.querySelectorAll('.st-project')].filter(p=>!p.hidden).length,3);
 assert.ok(doc.querySelector('[role=tablist]').hidden);
 const dispose=mountHomepage(doc);
 const tabs=[...doc.querySelectorAll('[role=tab]')];
 assert.equal(doc.querySelectorAll('[role=tabpanel]:not([hidden])').length,1);
 tabs[1].click();assert.equal(tabs[1].getAttribute('aria-selected'),'true');assert.equal(doc.querySelector('[role=tabpanel]:not([hidden])').id,'project-panel-1');
 tabs[1].dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));assert.equal(doc.activeElement,tabs[2]);
 tabs[2].dispatchEvent(new w.KeyboardEvent('keydown',{key:'Home',bubbles:true}));assert.equal(doc.activeElement,tabs[0]);
 assert.ok(frames.size);doc.querySelector('.st-motion').click();assert.equal(frames.size,0);doc.querySelector('.st-motion').click();assert.ok(frames.size);
 observers[0].fn([{isIntersecting:false}]);assert.equal(frames.size,0);observers[0].fn([{isIntersecting:true}]);assert.ok(frames.size);
 media.matches=true;media.dispatchEvent(new w.Event('change'));assert.equal(frames.size,0);assert.ok(doc.querySelector('.st-motion').disabled);
 for(const a of doc.querySelectorAll('a[href^="#"]')){const href=a.getAttribute('href');if(href!=='#')assert.ok(doc.querySelector(href),href);}
 dispose();assert.equal(frames.size,0);await w.happyDOM.abort();
});

test('home leads with the candidacy, the paper and the CV, then selected work before the site network',async()=>{
 const w=new Window({url:'https://example.test/'});w.document.write(await readFile('dist/index.html','utf8'));const d=w.document;
 assert.equal(d.querySelector('.st-hero-copy h2').textContent.trim(),'Applied economist on the 2026–27 economics job market');
 assert.equal(d.querySelector('.st-position').textContent.trim(),'Independent economist since 2024 · PhD in Economics, Georgia Tech, 2024');
 assert.deepEqual([...d.querySelectorAll('.st-hero-actions a')].map(a=>[a.textContent.trim(),a.getAttribute('href')]),[['Job market paper (PDF)','/research/ian-helfrich-nmtc-working-paper.pdf'],['CV (PDF)','/cv/ian-helfrich-cv.pdf'],['Candidate page','/job-market']]);
 assert.ok(d.querySelector('.st-intro .st-portrait picture img'),'portrait stays in the hero');
 assert.equal(d.querySelector('[data-home-graph] img'),null,'network diagram carries no portrait');
 const order=['selected-work','graph','practice','technical-projects','explore','inquiry'].map(id=>d.getElementById(id));
 for(let i=1;i<order.length;i++)assert.ok(order[i-1].compareDocumentPosition(order[i])&w.Node.DOCUMENT_POSITION_FOLLOWING,`${order[i-1].id} precedes ${order[i].id}`);
 assert.ok(d.querySelector('.st-intro').compareDocumentPosition(order[0])&w.Node.DOCUMENT_POSITION_FOLLOWING);
 const targets=[...d.querySelectorAll('.st-experience-nav a')].map(a=>d.getElementById(a.hash.slice(1)));
 for(let i=1;i<targets.length;i++)assert.ok(targets[i-1].compareDocumentPosition(targets[i])&w.Node.DOCUMENT_POSITION_FOLLOWING,'section navigation follows page order');
 await w.happyDOM.abort();
});

test('home network leads with Job market, CV and Contact, labels the NMTC paper as a working paper, and calls tools Tools',async()=>{
 const w=new Window({url:'https://example.test/'});w.document.write(await readFile('dist/index.html','utf8'));const d=w.document;
 const graph=d.querySelector('section.hg[data-home-graph]#graph');assert.ok(graph);assert.equal(graph.getAttribute('aria-labelledby'),'hg-title');
 const sections=[...graph.querySelectorAll('.hg-links a')].map(a=>[a.textContent.trim(),a.getAttribute('href')]);
 assert.deepEqual(sections.slice(0,3),[['Job market','/job-market/'],['CV','/cv/'],['Contact','/contact/']]);
 assert.deepEqual(sections.slice(3).map(([label])=>label),['Research','Teaching','Lab','Work','Projects','Datasets','Writing','Full site map']);
 assert.equal(graph.querySelector('.hg-all a[href="/research/helfrich-2026-nmtc-rural-gap/"]').textContent.trim(),'Job market paper: NMTC rural gap');
 assert.ok(graph.querySelector('.hg-all a[href="/contact/"]'),'the page list includes Contact');
 assert.ok([...graph.querySelectorAll('.hg-legend li')].some(li=>li.textContent.trim()==='Tool'));
 // "Instrument" was the name of the Tool page type and must not return as one. The word survives only in the
 // titles of pages on the econometric method ("Ch. 7: Instruments", Econometrics Kit's "Instrumental variables"), and
 // the page list prints every page's title. Its links are set aside; the legend of page types, the list's own
 // headings and the rest of the page are still checked.
 const text=d.body.cloneNode(true);text.querySelectorAll('.hg-all a').forEach(a=>a.remove());
 assert.doesNotMatch(text.textContent,/Instrument/);
 assert.equal(graph.querySelector('[data-hg-shock]'),null,'the shock button is gone');
 assert.equal(graph.querySelector('img'),null);
 // One DOM order for both layouts: heading, sections, map, card, page list.
 const parts=['.hg-head','.hg-nav','.hg-wrap','.hg-card','.hg-all'].map(sel=>graph.querySelector(sel));
 for(let i=1;i<parts.length;i++)assert.ok(parts[i-1].compareDocumentPosition(parts[i])&w.Node.DOCUMENT_POSITION_FOLLOWING);
 assert.equal(graph.querySelector('[data-hg-stage]').getAttribute('role'),null,'the stage is a listbox only once the script gives it options');
 await w.happyDOM.abort();
});

test('fluid portrait and section navigation reset correctly on preference changes and disposal',async()=>{
 const {mountFluidSurface}=await import('../../src/scripts/homepage-fluid.mjs');
 const w=new Window({url:'https://example.test/'});w.document.write(await readFile('dist/index.html','utf8'));const d=w.document;
 const media=Object.assign(new w.EventTarget(),{matches:false});w.matchMedia=()=>media;let notify,disconnected=false;
 w.IntersectionObserver=class{constructor(fn){notify=fn;}observe(){}disconnect(){disconnected=true;}};
 const portrait=d.querySelector('.st-portrait'),stage=d.querySelector('.st-portrait-stage');stage.getBoundingClientRect=()=>({left:0,top:0,width:500,height:500});
 const dispose=mountFluidSurface(d);
 stage.dispatchEvent(new w.PointerEvent('pointermove',{clientX:500,clientY:0,pointerType:'mouse'}));assert.equal(portrait.style.getPropertyValue('--portrait-x'),'3deg');
 media.matches=true;media.dispatchEvent(new w.Event('change'));assert.equal(portrait.style.getPropertyValue('--portrait-x'),'');
 stage.dispatchEvent(new w.PointerEvent('pointermove',{clientX:500,clientY:0,pointerType:'mouse'}));assert.equal(portrait.style.getPropertyValue('--portrait-x'),'');
 const section=d.getElementById('instruments');notify([{target:section,isIntersecting:true,boundingClientRect:{top:80}}]);assert.equal(d.querySelector('.st-experience-nav [aria-current]').hash,'#instruments');
 dispose();assert.ok(disconnected);assert.equal(d.querySelector('.st-experience-nav [aria-current]'),null);await w.happyDOM.abort();
});

test('scroll enhancement wakes only on demand, reveals tools, and releases its listeners',async()=>{
 const {mountSiteScroll}=await import('../../src/scripts/site-scroll.mjs');
 const w=new Window({url:'https://example.test/#tool-regression'}),d=w.document;
 d.body.innerHTML='<header class="site-header"></header><nav class="st-experience-nav"></nav><a href="#tool-spatial">Spatial</a><details id="tool-regression"></details><details id="tool-spatial"></details><textarea></textarea>';
 d.querySelector('.site-header').getBoundingClientRect=()=>({height:72});
 d.querySelector('.st-experience-nav').getBoundingClientRect=()=>({height:60});
 const frames=new Map();let next=0,engine,disconnected=false;
 w.requestAnimationFrame=fn=>{frames.set(++next,fn);return next;};w.cancelAnimationFrame=id=>frames.delete(id);
 w.ResizeObserver=class{observe(){}disconnect(){disconnected=true;}};
 class Engine{constructor(options){this.options=options;this.events={};this.isScrolling=false;engine=this;}on(name,fn){this.events[name]=fn;}resize(){}scrollTo(){}raf(){this.ticks=(this.ticks||0)+1;}destroy(){this.destroyed=true;}}
 const dispose=mountSiteScroll(d,Engine);
 assert.equal(frames.size,0);assert.equal(d.getElementById('tool-regression').open,true);
 assert.equal(d.documentElement.style.getPropertyValue('--site-anchor-offset'),'150px');
 assert.equal(engine.options.anchors,true);assert.equal(engine.options.syncTouch,false);assert.equal(engine.options.autoRaf,false);
 assert.equal(engine.options.prevent(d.querySelector('textarea')),true);
 d.body.classList.add('nav-open');assert.equal(engine.options.prevent(d.body),true);d.body.classList.remove('nav-open');
 d.querySelector('a').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));assert.equal(d.getElementById('tool-spatial').open,true);
 const step=()=>{const [id,fn]=frames.entries().next().value;frames.delete(id);fn(16);};
 engine.isScrolling='smooth';step();assert.equal(frames.size,1);
 engine.isScrolling=false;step();assert.equal(frames.size,0);
 engine.events['virtual-scroll']();assert.equal(frames.size,1);
 dispose();assert.equal(frames.size,0);assert.ok(disconnected&&engine.destroyed);assert.equal(d.documentElement.dataset.scrollEngine,undefined);
 assert.equal(d.documentElement.style.getPropertyValue('--site-anchor-offset'),'');
 engine.events.scroll();assert.equal(frames.size,0);await w.happyDOM.abort();
});


test('direct links reveal every containing disclosure and keep unrelated detail closed',async()=>{
 const {revealAnchorTarget}=await import('../../src/scripts/site-scroll.mjs');
 const w=new Window(),d=w.document;
 d.body.innerHTML='<details id="outer"><summary>Methods</summary><details id="inner"><summary>Example</summary><p id="target">Evidence</p></details></details><details id="unrelated"><summary>Other</summary></details>';
 assert.equal(revealAnchorTarget(d,'#target'),d.getElementById('target'));
 assert.ok(d.getElementById('outer').open&&d.getElementById('inner').open);
 assert.equal(d.getElementById('unrelated').open,false);
 assert.equal(revealAnchorTarget(d,'#missing'),null);assert.equal(revealAnchorTarget(d,'#%invalid'),null);
 await w.happyDOM.abort();
});

test('overview pages preserve detail and functional routes without opening everything at once',async()=>{
 for(const route of ['index.html','teaching/index.html','research/index.html']){
  const w=new Window(),d=w.document;d.write(await readFile(`dist/${route}`,'utf8'));
  assert.ok(d.querySelectorAll('details.content-disclosure').length,route);
  assert.equal(d.querySelectorAll('details.content-disclosure[open]').length,0,route);
  for(const link of d.querySelectorAll('.page-guide a,.st-experience-nav a'))assert.ok(d.getElementById(link.hash.slice(1)),link.hash);
  if(route==='index.html')assert.equal(d.querySelectorAll('.st-tool[open]').length,0);
  await w.happyDOM.abort();
 }
});


test('visitor choices produce relevant routes and compose an editable email without sending',async()=>{
 const {mountVisitorPath}=await import('../../src/scripts/visitor-path.mjs');
 const {visitorPaths,resolveVisitorPath,visitorDraft}=await import('../../src/data/visitor-paths.mjs');
 assert.equal(resolveVisitorPath('__proto__','x'),null);assert.equal(resolveVisitorPath('constructor','x'),null);
 for(const [route,url] of [['index.html','https://example.test/'],['contact/index.html','https://example.test/contact?intent=research&focus=spatial']]){
  const w=new Window({url}),d=w.document;d.write(await readFile(`dist/${route}`,'utf8'));
  const root=d.querySelector('[data-visitor-path]');assert.ok(root.querySelector('[data-visitor-controls]').hidden);assert.equal(root.querySelector('[data-visitor-fallback]').hidden,false);
  let dispose=mountVisitorPath(root);const select=root.querySelector('[data-visitor-focus]');
  if(route.startsWith('contact')){assert.equal(select.value,'spatial');assert.equal(root.querySelector('[data-visitor-title]').textContent,visitorPaths.research.options[1].title);}
  for(const [id,path] of Object.entries(visitorPaths)){
   const radio=root.querySelector(`[value="${id}"]`);radio.checked=true;radio.dispatchEvent(new w.Event('change'));
   for(const option of path.options){select.value=option.id;select.dispatchEvent(new w.Event('change'));assert.equal(root.querySelector('[data-visitor-resource]').getAttribute('href'),option.href);assert.equal(root.querySelector('[data-visitor-title]').textContent,option.title);}
  }
  if(route.startsWith('contact')){
   const question=root.querySelector('[data-visitor-question]');question.value='<img src=x onerror=alert(1)>\nBcc: unwanted@example.test';question.dispatchEvent(new w.Event('input'));
   assert.equal(root.querySelector('[data-draft-body] img'),null);assert.ok(root.querySelector('[data-draft-body]').textContent.includes(question.value));
   const href=new URL(root.querySelector('[data-visitor-email]').href);assert.equal(href.searchParams.has('bcc'),false);assert.ok(href.searchParams.get('body').includes(question.value));
   dispose();dispose=mountVisitorPath(root);assert.equal(select.value,'teaching');assert.ok(root.querySelector('[data-draft-body]').textContent.includes(question.value));
  }else assert.ok(root.querySelector('[data-visitor-contact]').href.endsWith('/contact?intent=opportunity&focus=teaching'));
  dispose();await w.happyDOM.abort();
 }
 const draft=visitorDraft('learn','ideas','Zoë','How does β change?');assert.ok(decodeURIComponent(draft.href).includes('Zoë'));assert.ok(decodeURIComponent(draft.href).includes('β'));
});
test('the contact draft offers Copy draft only where the Clipboard API exists',async()=>{
 const {mountVisitorPath}=await import('../../src/scripts/visitor-path.mjs');
 for(const available of [true,false]){
  const w=new Window({url:'https://example.test/contact?intent=research&focus=spatial'}),d=w.document;d.write(await readFile('dist/contact/index.html','utf8'));
  let written=null;Object.defineProperty(w.navigator,'clipboard',{configurable:true,value:available?{writeText:async(text)=>{written=text;}}:undefined});
  const root=d.querySelector('[data-visitor-path]'),dispose=mountVisitorPath(root),copy=root.querySelector('[data-visitor-copy]');
  assert.equal(copy.hidden,!available);
  if(available){copy.click();await new Promise(resolve=>setTimeout(resolve,0));assert.equal(written,`Subject: ${root.querySelector('[data-draft-subject]').textContent}\n\n${root.querySelector('[data-draft-body]').textContent}`);assert.match(root.querySelector('[data-visitor-copy-status]').textContent,/copied/i);}
  dispose();await w.happyDOM.abort();
 }
});


test('every suggested visitor resource resolves to a built page and destination',async()=>{
 const {visitorPaths}=await import('../../src/data/visitor-paths.mjs');
 const seen=new Map();
 for(const path of Object.values(visitorPaths))for(const option of path.options){
  const url=new URL(option.href,'https://example.test');const file=`dist${url.pathname.replace(/\/$/,'')}/index.html`;
  if(!seen.has(file))seen.set(file,await readFile(file,'utf8'));
  if(url.hash){const w=new Window();w.document.write(seen.get(file));assert.ok(w.document.getElementById(url.hash.slice(1)),option.href);await w.happyDOM.abort();}
 }
});

test('technical work is discoverable with public links and explicit publication boundaries',async()=>{
 for(const route of ['index.html','work/index.html','projects/index.html']){
  const w=new Window(),d=w.document;d.write(await readFile(`dist/${route}`,'utf8'));
  const section=d.getElementById('technical-projects');assert.ok(section,route);
  assert.deepEqual([...section.querySelectorAll('.technical-project')].map(a=>a.getAttribute('href')),['/projects/yellowjacket','/projects/oceanographic-systems','/hidden-rivers/']);
  assert.equal(section.closest('details'),null,'the new capabilities should be visible without opening the lab');
  const search=d.querySelector('[data-site-index]');assert.match(search.textContent,/Yellowjacket/);assert.match(search.textContent,/Oceanographic systems/);
  for(const [term,href] of [['unreal','/projects/oceanographic-systems'],['bellhop','/projects/oceanographic-systems'],['spectrogram','/projects/yellowjacket'],['transcription','/projects/yellowjacket']]){
   // The index renders each record in its trailing-slash form, which GitHub Pages serves without a 301.
   const record=[...search.querySelectorAll('[data-search]')].find(e=>e.getAttribute('href')===`${href}/`);
   assert.ok(record?.getAttribute('data-search').includes(term),`${term} should find its project record`);
  }
  await w.happyDOM.abort();
 }
 for(const slug of ['yellowjacket','oceanographic-systems']){
  const w=new Window(),d=w.document;d.write(await readFile(`dist/projects/${slug}/index.html`,'utf8'));
  const body=d.querySelector('.project-body');assert.doesNotMatch(body.textContent,/\/Users\/|\.gpkg\b|\.parquet\b/i);
  assert.match(d.querySelector('.project-status').textContent,/September 10, 2026/);
  if(slug==='yellowjacket'){
   assert.match(body.textContent,/source-available under BSL 1.1/);
   assert.ok(d.querySelector('a[href="https://ihelfrich.github.io/yellowjacket/"]'));
  }else{
   assert.match(body.textContent,/climatology, not live forecasts/);
   assert.match(body.textContent,/not navigation systems/);
   assert.ok(body.querySelector('a[href="/contact?intent=research&focus=environment"]'));
  }
  await w.happyDOM.abort();
 }
});

test('a direct link re-aligns after the page has loaded, unless the visitor has already scrolled',async()=>{
 const {mountSiteScroll}=await import('../../src/scripts/site-scroll.mjs');
 for(const moved of [false,true]){
  const w=new Window({url:'https://example.test/#graph'}),d=w.document;
  d.body.innerHTML='<header class="site-header"></header><section id="graph"></section>';
  w.requestAnimationFrame=()=>1;w.cancelAnimationFrame=()=>{};w.ResizeObserver=class{observe(){}disconnect(){}};
  const calls=[];class Engine{constructor(){}on(){}resize(){}scrollTo(target){calls.push(target)}raf(){}destroy(){}}
  const dispose=mountSiteScroll(d,Engine);
  assert.equal(calls.length,1,'aligned once when the scroll engine mounts');
  if(moved)w.dispatchEvent(new w.Event('wheel'));
  await new Promise(r=>w.setTimeout(r,30));w.dispatchEvent(new w.Event('load'));await new Promise(r=>w.setTimeout(r,30));
  if(moved)assert.equal(calls.length,1,'no second jump after the visitor has scrolled');
  else{assert.ok(calls.length>=2,'aligned again after load');assert.ok(calls.every(t=>t===d.getElementById('graph')),'always to the linked section');}
  dispose();await w.happyDOM.abort();
 }
});

test('home gives a tutoring visitor a route in the hero and links teaching tools instead of the direct-link policy lab',async()=>{
 const w=new Window({url:'https://example.test/'});w.document.write(await readFile('dist/index.html','utf8'));const d=w.document;
 const line=d.querySelector('.st-hero-copy .st-teaching-line');assert.ok(line,'the hero carries a teaching line');
 assert.match(line.textContent,/tutor/);
 assert.deepEqual([...line.querySelectorAll('a')].map(a=>a.getAttribute('href')),['/teaching/','/book/?for=intro']);
 assert.equal(line.closest('.st-hero-actions'),null,'the line sits outside the three hero actions');
 assert.equal(d.querySelector('a[href^="/learn/policy-statistics"]'),null,'the policy statistics lab is direct-link only');
 for(const href of ['/teaching/distributions/','/time-series/','/econometrics/lab/'])assert.ok(d.querySelector(`a[href="${href}"]`),href);
 await w.happyDOM.abort();
});
