import { DEFAULT_BAD_CONTROLS, BAD_CONTROL_MODES, generateBadControlsData, csvForBadControls, summarizeBadControls, stataDoFile, dagForBadControls, plotBadControls } from '../../lib/causal-practice/bad-controls.mjs';
const lab=document.querySelector('[data-bad-controls-lab]');
if(lab){
 const get=s=>document.querySelector(s),modeEl=get('[data-bc-mode]'),tauEl=get('[data-bc-tau]'),intensityEl=get('[data-bc-intensity]');let seed=DEFAULT_BAD_CONTROLS.seed,currentMode='confounder',rows;
 const descriptions={
  confounder:{title:'A pre-treatment common cause',equation:'Treatment = ρ × baseline + independent assignment noise; outcome = τ × treatment + 1.5 × baseline + ε.',meaning:'The baseline cause precedes treatment and affects the outcome. Its association with treatment creates confounding. Adjusting for this measured pre-treatment cause recovers τ in this model.',a:'Naive regression: omit baseline',b:'Adjust for baseline',aNote:'Population projection τ + 1.5ρ',bNote:'Causal effect τ'},
  mediator:{title:'A post-treatment mediator',equation:'Mediator = α × treatment + 0.6 × baseline + ν; outcome = τ × treatment + 2 × mediator + 1.2 × baseline + ε.',meaning:'Treatment is randomized. Adjusting for baseline but not mediator estimates the total effect. Adding the mediator blocks the indirect path and changes the target to the direct effect τ.',a:'Adjust baseline only',b:'Also adjust for mediator',aNote:'Total effect τ + 2α',bNote:'Direct effect τ'},
  collider:{title:'A post-treatment collider',equation:'Hospitalization = 1[−κ × treatment + 1.1 × latent severity + η > 0.2]; outcome = τ × treatment + 1.8 × severity + ε.',meaning:'Treatment is randomized and severity is latent. Hospitalization is caused by both. Conditioning on hospitalization creates an association between treatment and severity; the adjusted slope is a projection, not a causal effect.',a:'Do not condition on collider',b:'Adjust for hospitalization',aNote:'Causal effect τ',bNote:'Conditional projection; not causal'}
 };
 const fmt=x=>Number(x).toFixed(2), modeDescription=get('[data-bc-meaning]'),equation=get('[data-bc-equation]');
 function update(){
  currentMode=modeEl.value;if(!BAD_CONTROL_MODES.includes(currentMode))return;
  const spec=descriptions[currentMode],p={n:DEFAULT_BAD_CONTROLS.n,tau:Number(tauEl.value),intensity:Number(intensityEl.value),seed};rows=generateBadControlsData(currentMode,p);const summary=summarizeBadControls(rows,currentMode,p);
  get('[data-bc-tau-value]').value=fmt(p.tau);get('[data-bc-intensity-value]').value=fmt(p.intensity);
  get('[data-bc-title]').textContent=spec.title;equation.textContent=spec.equation;modeDescription.textContent=spec.meaning;
  get('[data-bc-label-a]').textContent=spec.a;get('[data-bc-label-b]').textContent=spec.b;
  get('[data-bc-fit-a]').textContent=`${fmt(summary.fits[0].estimate)} (SE ${fmt(summary.fits[0].se)})`;
  get('[data-bc-fit-b]').textContent=`${fmt(summary.fits[1].estimate)} (SE ${fmt(summary.fits[1].se)})`;
  get('[data-bc-target-a]').textContent=`${spec.aNote}; target ${fmt(summary.targets[0])}`;get('[data-bc-target-b]').textContent=`${spec.bNote}; target ${fmt(summary.targets[1])}`;
  get('[data-bc-truth]').textContent=fmt(summary.truth);get('[data-bc-n]').textContent=String(summary.n);
  get('[data-bc-plot]').innerHTML=plotBadControls(summary);get('[data-bc-dag]').innerHTML=dagForBadControls(currentMode);
  const labels={confounder:'Treatment–baseline correlation, ρ',mediator:'Treatment effect on mediator, α',collider:'Treatment effect on hospitalization index, κ'};
  get('[data-bc-intensity-label]').textContent=labels[currentMode];
  if(currentMode==='confounder'){intensityEl.min='0';intensityEl.max='.9';intensityEl.step='.05';intensityEl.value=String(Math.min(.9,p.intensity));}
  if(currentMode==='mediator'){intensityEl.min='0';intensityEl.max='1.5';intensityEl.step='.1';intensityEl.value=String(Math.min(1.5,p.intensity));}
  if(currentMode==='collider'){intensityEl.min='.1';intensityEl.max='1.5';intensityEl.step='.1';intensityEl.value=String(Math.max(.1,Math.min(1.5,p.intensity)));}
  const params={...p},csv=csvForBadControls(rows,currentMode),doFile=stataDoFile(currentMode,params);
  get('[data-bc-download]').onclick=()=>download(csv,`bad-controls-${currentMode}.csv`,'text/csv');
  get('[data-bc-download-do]').onclick=()=>download(doFile,`bad-controls-${currentMode}.do`,'text/plain');
  get('[data-bc-console]').onclick=()=>{const transfer={id:'bad-controls',csvName:`bad-controls-${currentMode}.csv`,csv,doName:`bad-controls-${currentMode}.do`,doFile,parameters:{mode:currentMode,...params}};sessionStorage.setItem('causal-practice.console.transfer',JSON.stringify(transfer));location.href=`/learn/econometrics-kit/Console/?practice=bad-controls`;};
 }
 function download(data,name,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
 modeEl.addEventListener('change',()=>{intensityEl.value=String(DEFAULT_BAD_CONTROLS.intensity);update();});tauEl.addEventListener('input',update);intensityEl.addEventListener('input',update);get('[data-bc-resample]').addEventListener('click',()=>{seed=(seed+104729)>>>0;update();});
 update();
}
