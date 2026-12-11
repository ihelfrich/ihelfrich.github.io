import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {STAGGERED_COHORTS,STAGGERED_DEFAULTS,STAGGERED_YEARS,generateStaggeredDidData,csvForStaggeredDid,summarizeStaggeredDid,staggeredDidDoFile} from '../../src/lib/causal-practice/staggered-did.mjs';

const rows=generateStaggeredDidData(),csv=csvForStaggeredDid(rows),summary=summarizeStaggeredDid(rows),sha256=createHash('sha256').update(csv).digest('hex');
const manifest={
  id:'staggered-did-known-truth-v1',title:'Staggered adoption with heterogeneous treatment effects',class:'Original synthetic teaching data',license:'CC0-1.0',
  citation:'Helfrich, Ian. Staggered adoption with heterogeneous treatment effects, v1.0 (2026).',generator:'src/lib/causal-practice/staggered-did.mjs',parameters:STAGGERED_DEFAULTS,
  observations:rows.length,clusters:36,units:432,years:STAGGERED_YEARS,
  cohortDesign:STAGGERED_COHORTS.map(c=>({cohort:c.id,adoptionYear:c.adoption,clusters:c.clusters,units:c.clusters*STAGGERED_DEFAULTS.unitsPerCluster,effects:c.effects})),
  variables:[
    {name:'unit',type:'integer',description:'Stable synthetic panel-unit identifier.'},
    {name:'cluster',type:'integer',description:'Treatment adoption is assigned at this cluster level; cluster robust inference must use this identifier.'},
    {name:'cohort_code',type:'integer',description:'1 early, 2 middle, 3 late, 4 never-treated adoption cohort.'},
    {name:'adoption_year',type:'integer',description:'First treatment year; 99 denotes never-treated.'},
    {name:'year',type:'integer',description:'Calendar-period index from 0 through 6.'},
    {name:'treated',type:'binary',description:'Absorbing treatment indicator, one from adoption year onward.'},
    {name:'event_time',type:'integer',description:'Year relative to adoption; 99 denotes never-treated.'},
    {name:'outcome',type:'continuous',description:'Observed outcome; potential outcomes and true effects are omitted.'},
  ],
  omittedFromCsv:['unit_potential_outcomes','cohort_time_treatment_effects','twfe_residualized_treatment','twfe_weights'],
  identification:{estimand:'Average treatment effect over treated unit-periods (ATT)',assumptions:['No anticipation','Cohort-level parallel untreated trends','No spillovers across clusters','Stable sample composition','Treatment is absorbing'],assignment:'Adoption cohort is assigned at cluster level; the synthetic untreated cohort means share the same linear time trend by construction.'},
  truth:{averageAtt:summary.trueAtt,notYetTreatedGroupTimeAtt:summary.trueAtt,twfeCoefficient:summary.twfeTruth,twfeTreatmentWeightSum:summary.twfeWeightSum,minimumTwfeTreatmentWeight:summary.minTreatmentWeight,absoluteNegativeTwfeWeightShare:summary.negativeWeightShare,heterogeneity:STAGGERED_DEFAULTS.heterogeneity},
  baselineSummary:{observations:rows.length,clusters:36,treatedClusters:32,neverTreatedClusters:4,twfeSample:summary.twfe,notYetTreatedGroupTimeEstimate:summary.notYetTreatedAtt,groupTimeCells:summary.groupTime.length},
  methods:{twfe:'A single two-way fixed-effects treated coefficient can weight cohort-time treatment effects unequally, with negative weights under staggered adoption and heterogeneous effects.',groupTime:'The browser exercise computes cohort-by-year two-period contrasts using only never-treated or not-yet-treated clusters at that date, then aggregates by treated unit-period counts. This is a transparent synthetic estimator, not a general-purpose implementation of Callaway–Sant\'Anna.',eventStudy:'Conventional TWFE lead and lag coefficients can mix effects from other cohorts and relative periods. A lead test is not a proof of parallel trends.'},
  stataDoFile:staggeredDidDoFile(),
  paperReading:[
    {citation:'Goodman-Bacon (2021), Difference-in-Differences with Variation in Treatment Timing, Journal of Econometrics 225(2), 254–277.',doi:'10.1016/j.jeconom.2021.03.014',note:'Explains the two-by-two DiD comparisons underlying TWFE under variation in timing.'},
    {citation:'Sun and Abraham (2021), Estimating Dynamic Treatment Effects in Event Studies with Heterogeneous Treatment Effects, Journal of Econometrics 225(2), 175–199.',doi:'10.1016/j.jeconom.2020.09.006',note:'Shows how heterogeneous effects can contaminate conventional TWFE event-study coefficients.'},
    {citation:'Dube, Lester, and Reich (2010), Minimum Wage Effects Across State Borders: Estimates Using Contiguous Counties, Review of Economics and Statistics 92(4), 945–964.',doi:'10.1162/REST_a_00039',dataDoi:'10.7910/DVN/L4DUZ7',note:'Applied research and replication-data reading. The licensed archive is linked, not mirrored; this synthetic exercise does not reproduce its data or estimates.'},
  ],sha256,csv:'/data/causal-practice/staggered-did-known-truth-v1.csv',retrievalDate:'2026-12-10',version:'1.0.0',
};
await fs.writeFile(new URL('../../public/data/causal-practice/staggered-did-known-truth-v1.csv',import.meta.url),csv);
await fs.writeFile(new URL('../../public/data/causal-practice/staggered-did-known-truth-v1.json',import.meta.url),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({observations:rows.length,clusters:manifest.clusters,units:manifest.units,twfe:summary.twfe,att:summary.trueAtt,groupTime:summary.notYetTreatedAtt,negativeWeightMass:summary.negativeWeightShare,sha256}));
