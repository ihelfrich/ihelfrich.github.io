export const STAGGERED_DEFAULTS=Object.freeze({heterogeneity:1,unitsPerCluster:12});
export const STAGGERED_COHORTS=Object.freeze([
  Object.freeze({id:'early',label:'Early adopters',adoption:1,clusters:8,effects:Object.freeze([2,2,2,6,8,10])}),
  Object.freeze({id:'middle',label:'Middle adopters',adoption:3,clusters:8,effects:Object.freeze([2.5,3,3.5,4])}),
  Object.freeze({id:'late',label:'Late adopters',adoption:5,clusters:16,effects:Object.freeze([3,4])}),
  Object.freeze({id:'never',label:'Never treated',adoption:99,clusters:4,effects:Object.freeze([])}),
]);
export const STAGGERED_YEARS=Object.freeze([0,1,2,3,4,5,6]);
const centered=[-0.15,-0.05,0.05,0.15],clusterSlope=[-0.06,-0.02,0.02,0.06];

export function staggeredEffect(cohort,year,heterogeneity=STAGGERED_DEFAULTS.heterogeneity){
  if(!Number.isFinite(heterogeneity)||heterogeneity<0||heterogeneity>2)throw new RangeError('Heterogeneity must be between 0 and 2.');
  const event=year-cohort.adoption;if(event<0||cohort.adoption===99)return 0;
  const raw=cohort.effects[Math.min(event,cohort.effects.length-1)];
  return 3+heterogeneity*(raw-3);
}

export function generateStaggeredDidData({heterogeneity=STAGGERED_DEFAULTS.heterogeneity,unitsPerCluster=STAGGERED_DEFAULTS.unitsPerCluster}={}){
  if(!Number.isInteger(unitsPerCluster)||unitsPerCluster<8||unitsPerCluster%4!==0)throw new RangeError('Use a multiple of four units per cluster, at least eight.');
  // Four repeated cluster-slope values and four repeated unit-year shocks keep
  // every cohort-year cell centered while retaining panel and cluster variation.
  const rows=[];let cluster=0,unit=0;
  for(const cohort of STAGGERED_COHORTS){
    for(let c=0;c<cohort.clusters;c++){
      cluster++;const slope=clusterSlope[c%4];
      for(let j=0;j<unitsPerCluster;j++){
        unit++;const unitEffect=(j%6-2.5)*0.35;
        for(const year of STAGGERED_YEARS){
          const event=cohort.adoption===99?99:year-cohort.adoption;
          const treated=+(year>=cohort.adoption);
          const effect=staggeredEffect(cohort,year,heterogeneity);
          const outcome=10+0.5*year+slope*year+unitEffect+centered[(j+year)%4]+effect;
          rows.push({unit,cluster,cohort:cohort.id,cohort_code:STAGGERED_COHORTS.indexOf(cohort)+1,adoption_year:cohort.adoption,year,treated,event_time:event,outcome});
        }
      }
    }
  }
  return rows;
}

export function csvForStaggeredDid(rows){
  const columns=['unit','cluster','cohort_code','adoption_year','year','treated','event_time','outcome'];
  return[columns.join(','),...rows.map(r=>columns.map(k=>k==='outcome'?r[k].toFixed(8):r[k]).join(','))].join('\n')+'\n';
}

function cellMeans(rows){
  const cells=new Map();
  for(const r of rows){const key=`${r.cohort}:${r.year}`;let c=cells.get(key);if(!c)cells.set(key,c={cohort:r.cohort,year:r.year,n:0,outcome:0,treated:0});c.n++;c.outcome+=r.outcome;c.treated+=r.treated;}
  for(const c of cells.values()){c.outcome/=c.n;c.treated/=c.n;}
  return cells;
}

export function summarizeStaggeredDid(rows,heterogeneity=STAGGERED_DEFAULTS.heterogeneity){
  const cells=cellMeans(rows),cohortN=Object.fromEntries(STAGGERED_COHORTS.map(c=>[c.id,rows.filter(r=>r.cohort===c.id).length/STAGGERED_YEARS.length]));
  const totalN=Object.values(cohortN).reduce((a,b)=>a+b,0),grandD=STAGGERED_YEARS.reduce((s,t)=>s+STAGGERED_COHORTS.reduce((q,c)=>q+cohortN[c.id]*cells.get(`${c.id}:${t}`).treated,0),0)/(totalN*STAGGERED_YEARS.length);
  const cohortD=Object.fromEntries(STAGGERED_COHORTS.map(c=>[c.id,STAGGERED_YEARS.reduce((s,t)=>s+cells.get(`${c.id}:${t}`).treated,0)/STAGGERED_YEARS.length]));
  const yearD=Object.fromEntries(STAGGERED_YEARS.map(t=>[t,STAGGERED_COHORTS.reduce((s,c)=>s+cohortN[c.id]*cells.get(`${c.id}:${t}`).treated,0)/totalN]));
  for(const c of STAGGERED_COHORTS)for(const t of STAGGERED_YEARS){const x=cells.get(`${c.id}:${t}`);x.residualD=x.treated-cohortD[c.id]-yearD[t]+grandD;}
  const denom=STAGGERED_COHORTS.reduce((s,c)=>s+STAGGERED_YEARS.reduce((q,t)=>{const x=cells.get(`${c.id}:${t}`);return q+cohortN[c.id]*x.residualD*x.treated;},0),0);
  let twfe=0,weightedTruth=0,weightSum=0,minWeight=Infinity,negativeWeightShare=0;
  const treatmentWeights=[];
  for(const c of STAGGERED_COHORTS)for(const t of STAGGERED_YEARS){const x=cells.get(`${c.id}:${t}`),w=cohortN[c.id]*x.residualD/denom;x.twfeWeight=w;twfe+=w*x.outcome;if(x.treated){const truth=staggeredEffect(c,t,heterogeneity);weightedTruth+=w*truth;weightSum+=w;minWeight=Math.min(minWeight,w);if(w<0)negativeWeightShare-=w;treatmentWeights.push({cohort:c.id,year:t,event:t-c.adoption,weight:w,effect:truth,contribution:w*truth});}}
  const groupTime=[];
  for(const treated of STAGGERED_COHORTS.filter(c=>c.adoption<99)){
    const base=treated.adoption-1,baseCell=cells.get(`${treated.id}:${base}`);
    for(const year of STAGGERED_YEARS.filter(t=>t>=treated.adoption)){
      const controls=STAGGERED_COHORTS.filter(c=>c.adoption>year);
      const ctrlN=controls.reduce((s,c)=>s+cohortN[c.id],0);
      const c0=controls.reduce((s,c)=>s+cohortN[c.id]*cells.get(`${c.id}:${base}`).outcome,0)/ctrlN;
      const ct=controls.reduce((s,c)=>s+cohortN[c.id]*cells.get(`${c.id}:${year}`).outcome,0)/ctrlN;
      const estimate=(cells.get(`${treated.id}:${year}`).outcome-baseCell.outcome)-(ct-c0);
      groupTime.push({cohort:treated.id,year,event:year-treated.adoption,estimate,truth:staggeredEffect(treated,year,heterogeneity),controlCohorts:controls.map(c=>c.id)});
    }
  }
  const treatedObs=groupTime.reduce((s,x)=>s+cohortN[x.cohort],0);
  const notYetTreatedAtt=groupTime.reduce((s,x)=>s+cohortN[x.cohort]*x.estimate,0)/treatedObs;
  const trueAtt=groupTime.reduce((s,x)=>s+cohortN[x.cohort]*x.truth,0)/treatedObs;
  const profile=STAGGERED_COHORTS.filter(c=>c.adoption<99).map(c=>({cohort:c.id,label:c.label,adoption:c.adoption,points:STAGGERED_YEARS.filter(t=>t>=c.adoption-2).map(t=>({event:t-c.adoption,year:t,estimate:cells.get(`${c.id}:${t}`).outcome,truth:staggeredEffect(c,t,heterogeneity)}))}));
  return{cells:[...cells.values()],profile,groupTime,treatmentWeights,twfe,twfeTruth:weightedTruth,twfeWeightSum:weightSum,minTreatmentWeight:minWeight,notYetTreatedAtt,trueAtt,negativeWeightShare,treatedClusters:32,neverClusters:4,observations:rows.length};
}

export function staggeredDidDoFile(){return`* Staggered adoption: conventional TWFE and event-study regressions
* The interactive exercise separately reports clean cohort-time contrasts.
* This do-file estimates conventional TWFE and a conventional event study.
* Clusters are the assignment unit, so inference clusters at cluster.
areg outcome treated i.year, absorb(unit) vce(cluster cluster)

* Conventional TWFE event study; event_time == -1 is the omitted period.
gen lead4 = event_time == -4
gen lead3 = event_time == -3
gen lead2 = event_time == -2
gen event0 = event_time == 0
gen event1 = event_time == 1
gen event2 = event_time == 2
gen event3 = event_time == 3
gen event4 = event_time == 4
gen event5 = event_time == 5
areg outcome lead4 lead3 lead2 event0 event1 event2 event3 event4 event5 i.year, absorb(unit) vce(cluster cluster)
`}

export function plotStaggeredDid(summary){
  const W=720,H=340,L=62,R=18,T=28,B=54,colors={early:'#b64c31',middle:'#276b8c',late:'#6b5686'},min=-1,max=12;
  const x=e=>L+(e+2)/7*(W-L-R),y=v=>H-B-(v-min)/(max-min)*(H-T-B);
  const grid=[0,2,4,6,8,10,12].map(v=>`<line x1="${L}" y1="${y(v)}" x2="${W-R}" y2="${y(v)}" stroke="#d5dce2"/><text x="${L-9}" y="${y(v)+4}" text-anchor="end">${v}</text>`).join('');
  const lines=summary.profile.map(p=>{const pts=p.points.filter(q=>q.event>=-2);const path=pts.map((q,i)=>`${i?'L':'M'}${x(q.event)},${y(q.truth)}`).join(' ');const points=pts.map(q=>`<circle cx="${x(q.event)}" cy="${y(q.truth)}" r="4" fill="${colors[p.cohort]}"><title>${p.label}, event time ${q.event}: treatment effect ${q.truth.toFixed(2)}</title></circle>`).join('');return`<g><title>${p.label} known treatment effect</title><path d="${path}" fill="none" stroke="${colors[p.cohort]}" stroke-width="3"/>${points}<text x="${W-R-6}" y="${y(pts.at(-1).truth)-7}" text-anchor="end" fill="${colors[p.cohort]}">${p.label}</text></g>`}).join('');
  const zero=`<line x1="${x(-1)}" y1="${T}" x2="${x(-1)}" y2="${H-B}" stroke="#32485a" stroke-dasharray="5 4"/><text x="${x(-1)}" y="${H-20}" text-anchor="middle">Omitted event time −1</text>`;
  const eventTicks=[-2,-1,0,1,2,3,4,5].map(e=>`<text x="${x(e)}" y="${H-B+18}" text-anchor="middle">${e}</text>`).join('');
  return`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Known treatment-effect paths by adoption cohort; vertical line marks event time minus one, and a table reports the conventional TWFE treatment coefficient and average treatment effect"><title>Dynamic treatment effects by cohort</title>${grid}${zero}${lines}${eventTicks}<text x="${(L+W-R)/2}" y="${H-3}" text-anchor="middle">Years since adoption</text><text transform="translate(18 ${H/2}) rotate(-90)" text-anchor="middle">Treatment effect</text></svg>`;
}
