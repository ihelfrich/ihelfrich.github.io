import {createHash} from 'node:crypto';
import {models,number,valueAt,type Model} from '../../packages/practice-graphs/models.ts';
import {formatField,type Criterion,type Field} from '../../src/lib/practice/structured-core.ts';
import {graphDescription} from '../../src/lib/econ-practice/figures.mjs';

interface Rationale {field?:string;option:string;explanation:string;misconception:string}
interface ReviewItem {
  id:string;title:string;course:string;family:string;unit:number;cedTopic:string;format:string;
  prompt:string;options?:string[];answerIndex?:number;answerDisplay?:string;tolerance?:number;
  graph?:Parameters<typeof graphDescription>[0];activity?:{kind:string;fields:Field[]};key?:Record<string,Criterion>;
  explanation:string;teaching:{primarySkill:string;misconceptions:string[];expectedSeconds:number;
    hintLadder:string[];distractorRationales:Rationale[];workedSolution:string[];
    sources:{title:string;url:string;vintage:string}[]};
}
const kind=(q:ReviewItem)=>q.activity?.kind??q.format;
const rank=(q:ReviewItem)=>createHash('sha256').update('December 2026 sample|'+q.id).digest('hex');
const letter=(index:number)=>String.fromCharCode(65+index);
const cell=(value:string)=>value.replaceAll('|','\\|').replaceAll('\n',' ');
const fieldInstructions:Record<Field['kind'],string>={
  select:'Choose one.',multi:'Choose every applicable option.',order:'Arrange the options in order.',
  number:'Enter a number.',graph:'Move the curves.', 'plot-point':'Place and label a point.',
};
function graphTable(model:Model) {
  const lines=[model.title+'. Horizontal axis: '+model.x+'. Vertical axis: '+model.y+'. '+model.note,
    '| Initial curve | Selected coordinates (horizontal, vertical) |','|---|---|'];
  for(const curve of model.curves){
    const points:string[]=[];
    if(curve.kind==='vertical'){
      points.push('('+number(curve.at)+', 0)','('+number(curve.at)+', '+number(model.yMax)+')');
    }else{
      for(let x=0;x<=model.xMax;x+=model.xMax/10){
        const y=valueAt(curve,x);
        if(y!==undefined&&y>=0&&y<=model.yMax)points.push('('+number(x)+', '+number(y)+')');
      }
    }
    lines.push('| '+cell(curve.label)+' | '+cell(points.join(' · '))+' |');
  }
  return lines[0]+'\n\n'+lines.slice(1).join('\n');
}
function responseFields(q:ReviewItem){
  const out:string[]=[];
  if(q.graph)out.push(graphDescription(q.graph));
  if(q.options)out.push(q.options.map((s,i)=>'- '+letter(i)+'. '+s).join('\n'));
  for(const f of q.activity?.fields??[]){
    out.push('**'+f.label+'** '+fieldInstructions[f.kind]+(f.kind==='number'?' Unit: '+f.unit+'.':''));
    if('options' in f)out.push(f.options.map((o,i)=>'- '+letter(i)+'. '+o.label).join('\n'));
    if(f.kind==='graph')out.push(graphTable(models[f.model]));
  }
  return out;
}
function key(q:ReviewItem){
  if(q.format==='numeric')return ['**Key.** '+q.answerDisplay+' (accepted absolute error ≤ '+q.tolerance+').',q.explanation];
  if(q.format==='choice')return ['**Key.** '+letter(q.answerIndex!)+'. '+q.options![q.answerIndex!],q.explanation];
  return (q.activity?.fields??[]).map(f=>{
    const k=q.key![f.id];
    const rule=f.kind==='graph'?'Every curve must have the right direction, including unchanged curves. Any allowed shift of the correct sign counts.':
      f.kind==='number'?'Accepted absolute error ≤ '+k.tolerance+'.':
      f.kind==='multi'?'Each correct selection adds one hit. Each incorrect selection subtracts one. Divide by the number of correct options, with a floor of zero.':
      f.kind==='order'?'Credit is the fraction of options in the correct position.':'';
    return '**'+f.label+'** — '+formatField(f,k.answer)+'. '+k.explanation+' ('+(k.points??1)+' '+((k.points??1)===1?'point':'points')+'.)'+(rule?' '+rule:'');
  });
}
function entry(q:ReviewItem,heading:string){
  const t=q.teaching;
  const out=[heading+' '+q.title,'`'+q.id+'` · CED '+q.cedTopic+' · '+kind(q)+' · '+t.expectedSeconds+' s',q.prompt,...responseFields(q),
    '**Scoring and feedback**',...key(q)];
  if(t.distractorRationales.length){
    out.push('| Field | Alternative | Feedback for this choice |','|---|---|---|');
    for(const r of t.distractorRationales){
      const label=q.activity?.fields.find(f=>f.id===r.field)?.label??'Question';
      out.push('| '+cell(label)+' | '+cell(r.option)+' | '+cell(r.explanation)+' |');
    }
  }
  out.push('**Hint ladder**',t.hintLadder.map((hint,i)=>(i+1)+'. '+hint).join('\n'));
  if(t.workedSolution.length)out.push('**Worked solution**',t.workedSolution.map((s,i)=>(i+1)+'. '+s).join('\n'));
  out.push('Skill: '+t.primarySkill+'. Misconception tags: '+t.misconceptions.join(', ')+'.');
  for(const s of t.sources)out.push(s.vintage+' ['+s.title+']('+s.url+').');
  return out.join('\n\n').replace(/\|\n\n\|/g,'|\n|');
}
export function ownerReview(bank:ReviewItem[],version:string){
  const ranked=bank.map(item=>({item,hash:rank(item)})).sort((a,b)=>a.hash.localeCompare(b.hash)).map(r=>r.item);
  const sample=ranked.slice(0,100);
  const missing=new Set(bank.map(kind));for(const q of sample)missing.delete(kind(q));
  const extras=[...missing].sort().map(type=>ranked.find(q=>kind(q)===type)!);
  const intro=[
    '# AP Macro release-candidate spot check',
    'Edition `'+version+'`. The same salted SHA-256 ordering selects 100 items spanning '+new Set(sample.map(q=>q.family)).size+' families. The review includes the alternatives students see, the values and tolerances the grader accepts, and the feedback a student receives. Graph tasks include coordinates from the initial diagram.',
    '| Unit | Sample items | Online items |','|---|---:|---:|',
    ...[1,2,3,4,5,6].map(u=>'| '+u+' | '+sample.filter(q=>q.unit===u).length+' | '+bank.filter(q=>q.unit===u).length+' |'),
    'Dr. Helfrich’s convention review is open. Record decisions against the item ID and this edition in the [economics conventions](ap-conventions.md). The sample is generated from the question bank.',
  ];
  if(extras.length)intro.push('The random draw omits '+[...missing].sort().join(', ')+'. A supplement after item 100 shows one example of each omitted format. Those examples are outside the random sample.');
  const out=[intro.join('\n\n').replace(/\|\n\n\|/g,'|\n|'),...sample.map((q,i)=>entry(q,'## '+(i+1)+'.'))];
  if(extras.length)out.push('## Supplement for omitted response formats',...extras.map((q,i)=>entry(q,'### S'+(i+1)+'.')));
  return out.join('\n\n')+'\n';
}
