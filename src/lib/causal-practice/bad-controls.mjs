export const DEFAULT_BAD_CONTROLS = Object.freeze({ n: 600, tau: 2, intensity: 0.6, seed: 611287 });
const uniform = seed => { let state=seed>>>0; return () => { state=(1664525*state+1013904223)>>>0; return (state+.5)/4294967296; }; };
function normal(seed){const u=uniform(seed);let spare=null;return()=>{if(spare!==null){const x=spare;spare=null;return x;}const r=Math.sqrt(-2*Math.log(u())),a=2*Math.PI*u();spare=r*Math.sin(a);return r*Math.cos(a);};}
export const BAD_CONTROL_MODES = Object.freeze(['confounder','mediator','collider']);
export function generateBadControlsData(mode='confounder',p={}){
  const {n=DEFAULT_BAD_CONTROLS.n,tau=DEFAULT_BAD_CONTROLS.tau,intensity=DEFAULT_BAD_CONTROLS.intensity,seed=DEFAULT_BAD_CONTROLS.seed}=p;
  if(!BAD_CONTROL_MODES.includes(mode))throw new RangeError('Unknown bad-control design.');
  if(!Number.isInteger(n)||n<100)throw new RangeError('Use at least 100 observations.');
  if(!Number.isFinite(tau)||!Number.isFinite(intensity))throw new RangeError('Model parameters must be finite.');
  const draw=normal(seed),rows=[];
  for(let i=0;i<n;i++){
    const u=draw(),eps=draw(),v=draw();
    if(mode==='confounder'){
      const rho=Math.max(0,Math.min(.9,intensity));
      const treatment=rho*u+Math.sqrt(1-rho*rho)*v;
      rows.push({id:i+1,treatment,baseline:u,outcome:tau*treatment+1.5*u+eps});
    }else if(mode==='mediator'){
      const treatment=v,baseline=u,alpha=Math.max(0,Math.min(1.5,intensity)),mediator=alpha*treatment+.6*baseline+draw();
      rows.push({id:i+1,treatment,baseline,mediator,outcome:tau*treatment+2*mediator+1.2*baseline+eps});
    }else{
      const treatment=v,severity=u,hospitalized=Number(-intensity*treatment+1.1*severity+draw()>.2);
      rows.push({id:i+1,treatment,hospitalized,severity,outcome:tau*treatment+1.8*severity+eps});
    }
  }
  return rows;
}
export function csvForBadControls(rows,mode='confounder'){
  const columns=mode==='confounder'?['id','treatment','baseline','outcome']:mode==='mediator'?['id','treatment','baseline','mediator','outcome']:['id','treatment','hospitalized','outcome'];
  return [columns.join(','),...rows.map(r=>columns.map(k=>Number.isInteger(r[k])?r[k]:Number(r[k]).toFixed(8)).join(','))].join('\n')+'\n';
}
function invert(matrix){const n=matrix.length,a=matrix.map((r,i)=>[...r,...Array.from({length:n},(_,j)=>Number(i===j))]);for(let j=0;j<n;j++){let p=j;for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[p][j]))p=i;if(Math.abs(a[p][j])<1e-10)throw new RangeError('Regressors are collinear in this sample.');[a[j],a[p]]=[a[p],a[j]];const d=a[j][j];for(let k=0;k<2*n;k++)a[j][k]/=d;for(let i=0;i<n;i++)if(i!==j){const q=a[i][j];for(let k=0;k<2*n;k++)a[i][k]-=q*a[j][k];}}return a.map(r=>r.slice(n));}
export function fitTreatmentSlope(rows,controls=[]){const names=['treatment',...controls],p=names.length+1,n=rows.length,x=rows.map(r=>[1,...names.map(k=>r[k])]),y=rows.map(r=>r.outcome),xtx=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>x.reduce((s,r)=>s+r[i]*r[j],0))),xty=Array.from({length:p},(_,i)=>x.reduce((s,r,k)=>s+r[i]*y[k],0)),inv=invert(xtx),b=inv.map(row=>row.reduce((s,v,j)=>s+v*xty[j],0)),rss=x.reduce((s,r,i)=>s+(y[i]-r.reduce((q,v,j)=>q+v*b[j],0))**2,0),variance=rss/(n-p),se=Math.sqrt(variance*inv[1][1]);return{estimate:b[1],se,lower:b[1]-1.96*se,upper:b[1]+1.96*se};}
export function summarizeBadControls(rows,mode,p={}){
  const tau=p.tau??DEFAULT_BAD_CONTROLS.tau,intensity=p.intensity??DEFAULT_BAD_CONTROLS.intensity;
  if(mode==='confounder')return{mode,n:rows.length,truth:tau,targetNames:['Naive: omit baseline','Adjust for baseline'],fits:[fitTreatmentSlope(rows),fitTreatmentSlope(rows,['baseline'])],targets:[tau+1.5*intensity,tau],truthLabel:'causal effect τ'};
  if(mode==='mediator')return{mode,n:rows.length,truth:tau,total:tau+2*intensity,targetNames:['Adjust baseline only','Also adjust mediator'],fits:[fitTreatmentSlope(rows,['baseline']),fitTreatmentSlope(rows,['baseline','mediator'])],targets:[tau+2*intensity,tau],truthLabel:'total effect vs direct effect'};
  const k=intensity,sigma=Math.sqrt(k*k+2.21),c=.2/sigma,phi=Math.exp(-c*c/2)/Math.sqrt(2*Math.PI);
  const cdf=x=>{const z=Math.abs(x),t=1/(1+.2316419*z),d=.3989422804014327*Math.exp(-z*z/2),q=1-d*t*(.319381530+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return x>=0?q:1-q;};
  const p0=cdf(c),p1=1-p0,l0=phi/p0,l1=phi/p1,d0=l0*(l0+c),d1=l1*(l1-c),q=p0*d0+p1*d1,covDS=-k/sigma,covYS=(-tau*k+1.98)/sigma;
  const conditionedProjection=(tau-q*covDS*covYS)/(1-q*covDS*covDS);
  return{mode,n:rows.length,truth:tau,targetNames:['Do not condition on collider','Adjust for hospitalization'],fits:[fitTreatmentSlope(rows),fitTreatmentSlope(rows,['hospitalized'])],targets:[tau,conditionedProjection],truthLabel:'causal effect τ',projectionLabel:'population projection after conditioning (not causal)'};
}
export function stataDoFile(mode,p=DEFAULT_BAD_CONTROLS){
  const head=mode==='confounder'?'* Common cause: baseline predicts treatment and outcome\nregress outcome treatment\nregress outcome treatment baseline':mode==='mediator'?'* Randomized treatment; mediator carries part of its effect\nregress outcome treatment baseline\nregress outcome treatment baseline mediator':'* Randomized treatment; hospitalization is a collider of treatment and latent severity\nregress outcome treatment\nregress outcome treatment hospitalized';
  return `* Bad controls: ${mode}\n* Known causal treatment effect tau = ${Number(p.tau).toFixed(2)}\n* Intensity = ${Number(p.intensity).toFixed(2)}; synthetic sample with ${p.n??DEFAULT_BAD_CONTROLS.n} observations\n${head}\n`;
}
export function dagForBadControls(mode){
  const specs={confounder:{nodes:[['U','Baseline cause',100,48],['D','Treatment',270,48],['Y','Outcome',440,48]],edges:[[100,48,270,48],[100,48,440,48],[270,48,440,48]]},mediator:{nodes:[['D','Treatment',70,75],['M','Mediator',260,75],['Y','Outcome',450,75],['U','Baseline cause',260,155]],edges:[[70,75,260,75],[260,75,450,75],[70,75,450,75],[260,155,260,75],[260,155,450,75]]},collider:{nodes:[['D','Treatment',90,55],['H','Hospitalization',260,55],['Y','Outcome',430,55],['U','Latent severity',260,155]],edges:[[90,55,260,55],[260,155,260,55],[90,55,430,55],[260,155,430,55]]}}[mode];
  const arrows=specs.edges.map(([x1,y1,x2,y2])=>{const ax=x1+36,ay=y1+17,bx=x2+36,by=y2+17,dx=bx-ax,dy=by-ay,scale=1/Math.max(Math.abs(dx)/36,Math.abs(dy)/17);return `<line x1="${ax+dx*scale}" y1="${ay+dy*scale}" x2="${bx-dx*scale}" y2="${by-dy*scale}" marker-end="url(#bc-arrow)"/>`;}).join('');
  const nodes=specs.nodes.map(([id,label,x,y])=>`<g><rect x="${x}" y="${y}" width="72" height="34" rx="8"/><text x="${x+36}" y="${y+14}" text-anchor="middle">${id}</text><text class="label" x="${x+36}" y="${y+50}" text-anchor="middle">${label}</text></g>`).join('');
  return `<svg viewBox="0 0 540 220" role="img" aria-label="Causal graph for ${mode}"><title>Causal graph: ${mode}</title><defs><marker id="bc-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z"/></marker></defs><g class="edges">${arrows}</g><g class="nodes">${nodes}</g></svg>`;
}
export function plotBadControls(summary){
  const W=680,H=250,L=190,R=35,T=25,B=38,vals=[...summary.fits.flatMap(f=>[f.lower,f.upper]),...summary.targets],lo=Math.min(-1,...vals)-.3,hi=Math.max(5,...vals)+.3,x=v=>L+(v-lo)/(hi-lo)*(W-L-R),labels=summary.targetNames;
  const ticks=Array.from({length:6},(_,i)=>lo+(hi-lo)*i/5).map(v=>`<g><line x1="${x(v)}" y1="${T}" x2="${x(v)}" y2="${H-B}"/><text x="${x(v)}" y="${H-12}" text-anchor="middle">${v.toFixed(1)}</text></g>`).join('');
  const rows=summary.fits.map((f,i)=>{const y=T+45+i*75,truth=summary.targets[i];return `<text x="${L-12}" y="${y+4}" text-anchor="end">${labels[i]}</text><line class="interval" x1="${x(f.lower)}" y1="${y}" x2="${x(f.upper)}" y2="${y}"/><line class="target" x1="${x(truth)}" y1="${y-16}" x2="${x(truth)}" y2="${y+16}"/><circle class="estimate" cx="${x(f.estimate)}" cy="${y}" r="6"><title>Estimate ${f.estimate.toFixed(3)}; standard error ${f.se.toFixed(3)}; target ${truth.toFixed(2)}</title></circle><text x="${W-R}" y="${y+4}" text-anchor="end">${f.estimate.toFixed(2)} (SE ${f.se.toFixed(2)})</text>`;}).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Treatment coefficient estimates with 95 percent intervals"><title>Compare treatment coefficients and causal targets</title><desc>Dots are sample estimates, horizontal lines are conventional 95 percent intervals, vertical marks show the target for each specification.</desc>${ticks}${rows}<text x="${(W+L-R)/2}" y="${H-1}" text-anchor="middle">Estimated treatment slope</text></svg>`;
}
