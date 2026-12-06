import {readFileSync,writeFileSync} from 'node:fs';
import {buildBank} from '../../src/lib/econ-practice/index.mjs';
import {offlineEdition} from '../../services/econ-response/offline.mjs';
import {macroSkills} from '../../src/lib/practice/macro-skills.ts';
import {freeResponse} from '../../content/practice/ap-macro/free-response/index.mjs';
import {screenLanguage,sourcePhrases,type EditorialInput} from './editorial-rules.ts';

const referenceFile = process.env.ECON_PRACTICE_REFERENCE_TEXT;
const reference = referenceFile ? sourcePhrases(readFileSync(referenceFile,'utf8')) : undefined;
const counts:Record<string,number> = {}, examples:Record<string,string[]> = {};
const errors: {id:string; issue:string}[] = [];
let reviewed = 0;
function inspect(id:string, input:EditorialInput) {
  reviewed++;
  const result = screenLanguage(input,reference);
  for(const issue of result.errors) errors.push({id,issue});
  for(const issue of result.advisory) {
    counts[issue] = (counts[issue]??0)+1;
    const list = examples[issue]??=[];
    if(list.length<5)list.push(id);
  }
}
const skillTags = new Set(macroSkills.map(s=>s.misconception));
interface Item {
  id:string;course:string;prompt:string;options?:string[];parts?:{prompt:string}[];
  activity?:{kind:string;fields:{label:string;options?:{label:string}[]}[]};
  teaching:{misconceptions:string[];sources:{url:string}[]};
}
const bank:Item[] = [...buildBank().filter(q=>q.course==='ap-macro'||q.course==='ap-micro'),...offlineEdition(),...offlineEdition('ap-micro')];
for(const q of bank) {
  const alternatives = [...(q.options??[]),...(q.parts??[]).map(p=>p.prompt)];
  for(const f of q.activity?.fields??[])alternatives.push(f.label,...(f.options??[]).map(o=>o.label));
  inspect(q.id,{stem:q.prompt,cluster:q.activity?.kind==='scenario-cluster',alternatives,sourceUrls:q.teaching.sources.map(s=>s.url)});
  if(q.course==='ap-macro' && q.teaching.misconceptions.some(t=>!skillTags.has(t)))errors.push({id:q.id,issue:'unknownMisconception'});
}
for(const task of freeResponse) {
  inspect(task.id,{stem:task.scenario,cluster:true,alternatives:task.parts.map((p:{ask:string})=>p.ask),sourceUrls:task.sources?.map((s:{url:string})=>s.url)});
}
const report = {reviewed,scope:'Online and downloadable AP Macro and Micro plus original Macro FRQs',referenceChecked:!!reference,
  limits:'Reading level is an advisory Automated Readability Index estimate. The name and boilerplate screens are heuristics. A corpus check matches contiguous 14-word sequences only in the supplied text.',
  advisoryCounts:counts,advisoryExamples:examples,errors};
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({reviewed,advisoryCounts:counts,errors:errors.slice(0,12),errorCount:errors.length}));
if(errors.length)process.exitCode=1;
