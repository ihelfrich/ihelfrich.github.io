import { createHash } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { DEFAULT_ATTRITION, generateAttritionData, summarizeAttrition, csvForAttrition, stataDoFile } from '../../src/lib/causal-practice/attrition.mjs';
const root = new URL('../../', import.meta.url), rows = generateAttritionData(), summary = summarizeAttrition(rows);
const csv = csvForAttrition(rows, summary), hash = createHash('sha256').update(csv).digest('hex');
const dir = new URL('public/data/causal-practice/', root); await mkdir(dir, { recursive: true });
await writeFile(new URL('attrition-lee-known-truth-v1.csv', dir), csv);
const manifest = { id:'attrition-lee-known-truth-v1', title:'Randomized assignment with outcome attrition', class:'Original synthetic teaching data', license:'CC0-1.0', generatedBy:'scripts/causal-practice/build-attrition-data.mjs', parameters:DEFAULT_ATTRITION, observations:rows.length, variables:[
  {name:'id',type:'integer',description:'Synthetic randomized-unit identifier.'},
  {name:'assigned',type:'binary',description:'Random assignment; 1 means treatment assignment.'},
  {name:'responded',type:'binary',description:'Outcome response indicator.'},
  {name:'baseline_x',type:'continuous',description:'Observed pre-assignment covariate.'},
  {name:'outcome',type:'continuous or missing',description:'Observed outcome; blank for nonresponders.'},
  {name:'lee_lower_weight',type:'fractional',description:'Analysis weight for the lower Lee bound; design-specific exact fractional trimming weight.'},
  {name:'lee_upper_weight',type:'fractional',description:'Analysis weight for the upper Lee bound; design-specific exact fractional trimming weight.'}],
  omittedFromCsv:['potential_outcomes','potential_response_indicators','response_propensities','random_number'],
  equations:{outcome0:'Y(0)=0.5X+epsilon',outcome1:'Y(1)=Y(0)+tau+0.35X',response0:'S(0)=1[U<logit^-1(0.3+lambda*Y(0))]',response1:'S(1)=1[U<logit^-1(0.3+delta+lambda*Y(0))]',assignment:'Z randomized independently of X, epsilon, and U'} ,
  sensitivityModes:{balancedTurnover:'The browser sensitivity mode draws S(0) and S(1) independently with the same response probability conditional on Y(0). Aggregate response probabilities match, but individual-level monotonicity fails; Lee bounds are withheld.'},
  estimand:'Lee (2009) trimming bounds on the treatment effect for the always-observed principal stratum, under random assignment and monotone treatment effects on response. This is not the population ATE.',
  assumptions:['Random assignment','Outcome is observed only when responded=1','Monotonicity: assignment changes response in the same direction for every unit','The direction of monotonicity must be justified; a sample response-rate difference does not prove it'],
  baselineSample:{responseControl:summary.responseControl,responseTreatment:summary.responseTreatment,completerDifference:summary.completerDifference,leeLower:summary.leeLower,leeUpper:summary.leeUpper,knownSampleEffectAmongAlwaysObserved:summary.truth,stataDoFile:stataDoFile()},
  paperReading:{citation:'Lee (2009), Training, Wages, and Sample Selection: Estimating Sharp Bounds on Treatment Effects, Review of Economic Studies 76(3), 1071–1102',doi:'10.1111/j.1467-937x.2009.00536.x',note:'Design-reading exercise; the synthetic dataset does not reproduce the Job Corps analysis or its estimates.'},sha256:hash,csv:'/data/causal-practice/attrition-lee-known-truth-v1.csv'};
await writeFile(new URL('attrition-lee-known-truth-v1.json',dir),JSON.stringify(manifest,null,2)+'\n');
const saved=await readFile(new URL('attrition-lee-known-truth-v1.csv',dir)); if(createHash('sha256').update(saved).digest('hex')!==hash) throw Error('Checksum mismatch');
console.log(JSON.stringify({id:manifest.id,observations:rows.length,sha256:hash,summary:{responseControl:summary.responseControl,responseTreatment:summary.responseTreatment,leeLower:summary.leeLower,leeUpper:summary.leeUpper}}));
