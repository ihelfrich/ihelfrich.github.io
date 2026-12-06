import {courses} from '../../lib/econ-practice/curriculum.mjs';
const $=id=>document.getElementById(id),api=$('class-app').dataset.api,profile=()=>JSON.parse(localStorage.getItem('econ-profile-v1')||'null');
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
let selected=null,report=null,busy=false;
const status=text=>{$('class-status').textContent=text;};
async function req(path,data){
 const r=await fetch(api+path,{method:data?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+profile()?.token,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
 const result=await r.json();if(!r.ok)throw Error(result.error??'Unable to load class.');return result;
}
async function operate(fn){if(busy)return;busy=true;try{await fn();}catch(e){status(e.message);}finally{busy=false;}}
function action(text,fn){const b=el('button',text);b.type='button';b.addEventListener('click',()=>operate(fn));return b;}
function onForm(id,fn){$(id).addEventListener('submit',e=>{e.preventDefault();operate(fn);});}
function invite(code){
 const target=new URL('/economics-practice/classes/',location.origin);target.hash='join='+code;
 const a=el('a','Class invite link');a.href=target.href;$('class-invite').replaceChildren(document.createTextNode('Invite code '+code+' · '),a);
}
async function load(){
 if(profile()?.identityKind!=='account'){status('Sign in with Google to join a class or open your roster.');return;}
 const data=await req('/classes');$('class-student').hidden=false;$('class-teacher').hidden=!data.canTeach;
 const box=$('class-memberships');box.replaceChildren();
 for(const g of data.joined){const row=el('p',g.title+' · '+courses[g.course].name+' ');row.append(action('Leave class',async()=>{await req('/classes/'+g.id+'/leave',{});await load();status('You left '+g.title+'.');}));box.append(row);}
 const exams=$('class-exams');exams.replaceChildren();
 if(data.exams.length){exams.append(el('h3','Assigned full exams'));for(const task of data.exams){
  const item=el('p',task.classTitle+' · due '+new Date(task.closes_at).toLocaleString()+' · '+task.attempts+'/'+task.max_attempts+' attempts. ');
  const a=el('a',task.title);a.href='/economics-practice/exams/?assignment='+encodeURIComponent(task.id);item.append(a);exams.append(item);
 }}
 if(!data.joined.length)box.append(el('p','No classes joined.'));
 $('class-list').replaceChildren(...data.owned.map(g=>action(g.title,()=>open(g.id))));
}
function table(caption,headers){
 const out=el('table'),cap=el('caption',caption),head=el('thead'),row=el('tr'),body=el('tbody');
 headers.forEach(h=>{const cell=el('th',h);cell.scope='col';row.append(cell);});head.append(row);out.append(cap,head,body);return {out,body};
}
function row(body,cells){const tr=el('tr');cells.forEach((c,i)=>{const td=el(i?'td':'th',String(c));if(!i)td.scope='row';tr.append(td);});body.append(tr);return tr;}
const skillName=key=>key.split(':').slice(1).join(':').replaceAll('-',' ');
function ranked(cells){return Object.entries(cells).sort((a,b)=>a[1].credit/a[1].attempts-b[1].credit/b[1].attempts||b[1].attempts-a[1].attempts);}
function showReport(){
 const root=$('class-report');root.replaceChildren(el('p',report.scope));
 root.append(el('h3','Assignments'));
 if(!report.tasks.length&&!report.exams.length)root.append(el('p','No assignments yet.'));
 for(const task of report.tasks){const missing=report.students.filter(s=>!s.started.includes(task.id)).map(s=>s.email);root.append(el('p',task.title+' · due '+new Date(task.closes_at).toLocaleString()+'. '+(missing.length?'Not started: '+missing.join(', '):report.students.length?'Everyone has started.':'No students enrolled.')));}
 for(const exam of report.exams){
  root.append(el('h4',exam.title+' · full practice exam'));
  const roster=table('Exam attempts',['Student','Attempt','Status','Multiple choice','Written self-score']);
  for(const student of report.students){
   const attempts=report.examAttempts.filter(a=>a.class_exam_id===exam.id&&a.participant_id===student.id);
   if(!attempts.length)row(roster.body,[student.email,'—','Not started','—','—']);
   for(const [i,a] of attempts.entries()){
    const stage=a.stage==='complete'?'Complete':Date.parse(a.due_at)<=Date.now()?'Time expired':a.stage==='mc'?'Multiple choice':a.stage==='frq'?'Writing':'Between sections';
    row(roster.body,[student.email,i+1,stage,a.mcCorrect==null?'—':a.mcCorrect+' / '+a.mcPossible,
      a.rubricPointsReviewed?a.rubricPointsEarned+' / '+a.rubricPointsReviewed+' reviewed points':'Awaiting rubric review']);
   }
  }root.append(roster.out);
 }
 const skillKeys=ranked(report.skills).map(([id])=>id);
 const heat=table('Class skill results, ordered by lowest mean credit',['Student','First answers','Active minutes','With hints',...skillKeys.map(skillName)]);
 for(const student of report.students){
  const tr=row(heat.body,[student.email,student.answered,(student.activeMs/60000).toFixed(1),student.assisted,...skillKeys.map(k=>{
   const v=student.skills[k];return v?Math.round(100*v.credit/v.attempts)+'% ('+v.attempts+')':'No evidence';})]);
  skillKeys.forEach((k,i)=>{const v=student.skills[k];if(v)tr.children[i+4].className=v.credit/v.attempts<.5?'low-credit':'high-credit';});
 }
 if(report.students.length)root.append(heat.out);else root.append(el('p','The roster is empty. Share the class invite to enroll learners.'));
 const errors=Object.entries(report.misconceptions).sort((a,b)=>b[1]-a[1]);
 if(errors.length){root.append(el('h3','Misconceptions identified from selected distractors'));const list=el('ul');errors.forEach(([key,n])=>list.append(el('li',key.replaceAll('-',' ')+': '+n)));root.append(list);}
 for(const student of report.students){
  const d=el('details');d.append(el('summary',student.email+' · notebook and tutoring agenda'));
  const first=ranked(student.skills).find(([,v])=>v.credit<v.attempts);
  d.append(el('p',first?'Start with '+skillName(first[0])+'. Ask the student to work a new example and explain the first step.':'No missed skill on scored class work yet.'));
  for(const [confidence,v] of Object.entries(student.confidence))d.append(el('p',confidence+': '+v.correct+' of '+v.count+' fully correct.'));
  for(const m of student.mistakes)d.append(el('h4',m.title),el('p',m.prompt),el('p',m.explanation));
  root.append(d);
 }
}
async function open(id){
 const data=await req('/classes/'+id);if(selected!==id){
  $('class-invite').replaceChildren();$('task-unit').replaceChildren(new Option('All units','0'),...courses[data.group.course].units.map((u,i)=>new Option((i+1)+'. '+u,String(i+1))));
  $('task-format').value='quiz';$('task-format-label').hidden=data.group.course!=='ap-macro';setTaskControls();
  $('task-skills').hidden=data.group.course!=='ap-macro';for(const input of $('task-skills').querySelectorAll('input'))input.checked=false;
 }
 selected=id;report=data;$('class-dashboard').hidden=false;$('class-title').textContent=data.group.title;showReport();
}
const incoming=new URLSearchParams(location.hash.slice(1)).get('join');if(incoming)$('class-code').value=incoming;
onForm('class-join',async()=>{const r=await req('/classes/join',{code:$('class-code').value,shareAssigned:$('share-assigned').checked});await load();status('Joined '+r.title+'.');});
onForm('class-create',async()=>{const r=await req('/classes',{title:$('class-name').value,course:$('class-course').value});await load();await open(r.id);invite(r.code);status('Created '+r.title+'.');});
$('class-rotate').addEventListener('click',()=>operate(async()=>{invite((await req('/classes/'+selected+'/rotate',{})).code);status('Replaced the invite. Existing members keep access.');}));
function setTaskControls(){
 const exam=$('task-format').value!=='quiz';
 for(const id of ['task-unit','task-feedback','task-time','task-count']){
  $(id).closest('label').hidden=exam;$(id).disabled=exam;
 }
 $('task-skills').hidden=exam||$('task-format-label').hidden;
}
$('task-format').addEventListener('change',setTaskControls);
onForm('class-task',async()=>{
 const get=id=>$(id).value;
 const data={title:get('task-title'),unit:Number(get('task-unit')),itemCount:Number(get('task-count')),maxAttempts:Number(get('task-attempts')),feedbackMode:get('task-feedback'),
  skills:$('task-skills').hidden?[]:[...$('task-skills').querySelectorAll('input:checked')].map(x=>x.value),durationMinutes:get('task-time')?Number(get('task-time')):null,
  opensAt:new Date(get('task-opens')).toISOString(),closesAt:new Date(get('task-closes')).toISOString()};
 const template=get('task-format');if(template==='quiz')await req('/classes/'+selected+'/assignments',data);else await req('/classes/'+selected+'/exams',{...data,template});await open(selected);status('Assignment saved for this class.');
});
function csvCell(value){let s=String(value);if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
$('class-csv').addEventListener('click',()=>{
 if(!report)return;
 const rows=[['Student','Skill','First answers','Earned fractional credit','Fully correct','Student active minutes','Student assisted answers']];
 for(const s of report.students){
  const each=Object.entries(s.skills);if(!each.length)rows.push([s.email,'',0,0,0,0,0]);
  for(const [k,v] of each)rows.push([s.email,skillName(k),v.attempts,v.credit,v.correct,(s.activeMs/60000).toFixed(1),s.assisted]);
 }
 const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=el('a');a.href=url;a.download='economics-class.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
window.addEventListener('storage',e=>{if(e.key==='econ-profile-v1')location.reload();});
operate(load);
