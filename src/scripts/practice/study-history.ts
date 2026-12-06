import { readAllPages } from '../econ-pages.mjs';
import { courses,microTopics } from '../../lib/econ-practice/curriculum.mjs';
import { macroSkills,macroSkillById } from '../../lib/practice/macro-skills.ts';
import { classifyItem, summarizeLearning, skillStatus, recommendReview, type Confidence, type Observation } from '../../lib/practice/mastery.ts';
import { formatResponse } from '../econ-answer-form.mjs';

interface HistoryRow {
  eventId:string; presentationId:string; course:string; mode:string; attemptNumber:number;
  item:{id:string; course:string; family:string; topic:string; prompt:string; format:string; options?:string[]};
  countsTowardResult:boolean; correct?:boolean; score?:number; hintsUsed:number; receipt:string;
  selectedMisconceptions?:string[];commonPitfalls?:string[];
  parts?:{id:string;label?:string;correct:boolean;answer:string;explanation:string}[];
  confidence?:Confidence; response:unknown; explanation?:string; selectedRationale?:string; answer?:string; note?:string;
}
const el = <T extends keyof HTMLElementTagNameMap>(type:T, value='') => {
  const node=document.createElement(type);node.textContent=value;return node;
};
const link = (label:string,url:string) => {const a=el('a',label);a.href=url;return a;};
function title(skill:string) {const [course,id]=skill.split(':');return course==='ap-macro'?macroSkillById.get(id)?.label??id:id.replaceAll('-',' ');}
function practiceLink(skill:string) {
  const params=new URLSearchParams({course:skill.split(':')[0],skill});
  return link('Practice this skill','/economics-practice/?'+params+'#setup');
}
function observation(row:HistoryRow):Observation {
  return {eventId:row.eventId,presentationId:row.presentationId,itemId:row.item.id,...classifyItem(row.item),
    received:Date.parse(row.receipt),score:row.score??Number(row.correct),hints:row.hintsUsed,confidence:row.confidence};
}
async function start(root:HTMLElement) {
  const status=root.querySelector<HTMLElement>('#history-status')!;
  const output=root.querySelector<HTMLElement>('#history-content')!;
  const select=root.querySelector<HTMLSelectElement>('#history-course')!;
  const view=root.dataset.view;
  const profile=JSON.parse(localStorage.getItem('econ-profile-v1')??'null');
  if (!profile?.token) {status.textContent='Start a practice session to begin your history on this browser.';return;}
  if (!root.dataset.api) {status.textContent='The response service is unavailable.';return;}
  async function request(path:string,body?:unknown) {
    const r=await fetch(root.dataset.api+path,{cache:'no-store',headers:{Authorization:'Bearer '+profile.token,...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{method:'POST',body:JSON.stringify(body)}:{})});
    if (!r.ok) throw new Error(r.status===401?'Reopen practice and sign in to recover this history.':'The response service could not load or save your work.');
    return r.json();
  }
  // An ongoing diagnostic omits correctness on the server. Its answers may never enter
  // a mistake list, mastery estimate, or review suggestion before completion.
  const all:HistoryRow[]=await readAllPages(request,'/profile/responses','rows');
  const rows=all.filter(r=>r.countsTowardResult&&r.attemptNumber===1&&typeof r.correct==='boolean');
  const courseNames:Record<string,{name:string}>=courses;
  const courseIds=new Set(['ap-macro',...rows.map(r=>r.course)]);
  for(const id of courseIds)select.add(new Option(courseNames[id]?.name??id,id));
  root.querySelector<HTMLElement>('#history-controls')!.hidden=false;
  root.querySelector('#print-notebook')?.addEventListener('click',()=>window.print());
  function render() {
    const selected=rows.filter(r=>r.course===select.value);
    const states=summarizeLearning(selected.map(observation));
    const micro=select.value==='ap-micro';
    const topics=micro?summarizeLearning(selected.map(r=>({...observation(r),skill:r.item.topic,context:r.item.family}))):summarizeLearning([]);
    function topicLink(id:string){return link('Practice this topic','/economics-practice/?'+new URLSearchParams({course:'ap-micro',unit:id.split('.')[0],topic:id})+'#setup');}
    output.replaceChildren();status.textContent=selected.length+' eligible first answers';
    if(view==='progress'&&micro){
      output.append(el('h2','Microeconomics across contexts'),el('p','A topic reaches mastery when you succeed unaided on different items and in more than one task family. Changing only the numbers in a family counts as one context.'));
      const table=el('table');table.createCaption().textContent='AP Micro topics and evidence';
      const tr=table.createTHead().insertRow();for(const name of ['Topic','Status','Successful contexts','Practice']){const th=el('th',name);th.scope='col';tr.append(th);}
      const body=table.createTBody();for(const [id,name] of Object.entries(microTopics)){
       const row=body.insertRow(),st=topics.get(id),th=el('th',id+' '+name);th.scope='row';row.append(th);
       row.insertCell().textContent=skillStatus(st);row.insertCell().textContent=String(st?.contexts.size??0);row.insertCell().append(topicLink(id));
      }output.append(table);
    }
    if(view==='progress'){
      output.append(el('h2','AP score readiness'),el('p','Not enough data for an AP score estimate. Practice evidence below describes performance on these skills.'));
      const ids=select.value==='ap-macro'?macroSkills.map(s=>'ap-macro:'+s.id):[...states.keys()];
      if(ids.length){
        const mastered=ids.filter(id=>skillStatus(states.get(id))==='Mastered').length;
        const summary=el('label',mastered+' of '+ids.length+(select.value==='ap-macro'?' course skills mastered':' practiced skills mastered'));
        const meter=el('progress');meter.max=ids.length;meter.value=mastered;summary.append(meter);output.append(summary);
      }
      const table=el('table'),head=el('thead'),tr=el('tr');
      table.append(el('caption','Evidence by skill'));
      for(const label of ['Skill','Status','Unassisted correct','Distinct contexts']){const th=el('th',label);th.scope='col';tr.append(th);}
      head.append(tr);table.append(head);const body=el('tbody');table.append(body);
      for(const skill of ids){const s=states.get(skill),row=el('tr'),th=el('th',title(skill));th.scope='row';row.append(th,el('td',skillStatus(s)),el('td',String(s?.correctUnassisted??0)),el('td',String(s?.contexts.size??0)));body.append(row);}
      output.append(table,el('h2','Confidence before answering'));
      for(const level of ['guess','unsure','sure'] as const){const n=selected.filter(r=>r.confidence===level);if(n.length)output.append(el('p',level+' — '+n.filter(r=>r.correct).length+' fully correct out of '+n.length+'.'));}
      if(!selected.some(r=>r.confidence))output.append(el('p','No confidence ratings recorded.'));
    }else if(view==='review'){
      const due=recommendReview((micro?topics:states).values(),Date.now());
      if(!due.length)output.append(el('p',states.size?'No skills are due for review today.':'Review dates appear after your first saved answers.'));
      const list=el('ol');for(const s of due){const li=el('li');li.append(el('h3',micro?microTopics[s.skill as keyof typeof microTopics]:title(s.skill)),el('p','Due '+new Date(s.due).toLocaleDateString()),micro?topicLink(s.skill):practiceLink(s.skill));list.append(li);}output.append(list);
    }else{
      const misses=selected.filter(r=>!r.correct||r.confidence==='guess'||r.confidence==='unsure').reverse();
      if(!misses.length)output.append(el('p','Missed answers and answers marked Guess or Unsure will appear here.'));
      for(const row of misses){
        const article=el('article');article.className='data-edition';
        article.append(el('h2',row.item.prompt),el('p','Your answer: '+formatResponse(row.item,row.response)),
          el('p','Answer: '+row.answer),el('p',row.explanation??'A worked explanation is missing.'));
        const selected=row.selectedMisconceptions??[],topics=selected.length?selected:row.commonPitfalls??[];
        if(topics.length){
          article.append(el('h3',selected.length?'What your choice suggests':'Common pitfalls for this question'));
          const list=el('ul');
          const skill=classifyItem(row.item).skill;
          const macro=skill.startsWith('ap-macro:')?macroSkillById.get(skill.slice(9)):undefined;
          for(const tag of topics)list.append(el('li',tag===macro?.misconception?macro.misconceptionLabel:tag.replaceAll('-',' ')));
          article.append(list);
        }
        if(row.selectedRationale)article.append(el('p',row.selectedRationale));
        for(const part of row.parts??[]){
          if(!part.correct)article.append(el('p',(part.label??part.id)+' — '+part.explanation));
        }
        const label=el('label','Note to self'),input=el('textarea');input.maxLength=500;input.value=row.note??'';label.append(input);
        const save=el('button','Save note'),receipt=el('p');receipt.setAttribute('role','status');
        save.addEventListener('click',async()=>{const note=input.value;save.disabled=true;
          try{await request('/profile/learning-note',{eventId:row.eventId,note});row.note=note;receipt.textContent='Note saved.';}
          catch(e){receipt.textContent=e instanceof Error?e.message:'Could not save note.';}finally{save.disabled=false;}});
        article.append(practiceLink(classifyItem(row.item).skill),label,save,receipt);output.append(article);
      }
    }
  }
  select.addEventListener('change',render);render();
}
const root=document.getElementById('study-history');
if(root)start(root).catch(e=>{document.getElementById('history-status')!.textContent=e instanceof Error?e.message:'Could not load history.';});
