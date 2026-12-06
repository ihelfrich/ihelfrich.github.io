import {mountGraph} from '../../../packages/practice-graphs/widget.ts';
import {models} from '../../../packages/practice-graphs/models.ts';

const root=document.getElementById('paper-app');
if(root){
 const get=id=>root.querySelector('#'+id),work=get('paper-work'),status=get('paper-status'),setup=get('paper-setup');
 const exam=root.dataset.kind==='exam',api=root.dataset.api,assignedId=new URLSearchParams(location.search).get('assignment');
 const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
 const storage=(key)=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
 let profile=storage('econ-profile-v1'),state,index=0,busy=false,interval,pendingExpiry=false,dirty=false;
 const cacheKey=(key)=>'econ-paper:'+profile.participantId+':'+state.id+':'+key;
 const btn=(text,fn)=>{const button=el('button',text);button.type='button';button.addEventListener('click',()=>operate(fn));return button;};
 async function req(path,data){
  const r=await fetch(api+path,{method:data?'POST':'GET',cache:'no-store',headers:{...(data?{'Content-Type':'application/json'}:{}),...(profile?.token?{Authorization:'Bearer '+profile.token}:{})},...(data?{body:JSON.stringify(data)}:{})});
  const result=await r.json();if(!r.ok)throw Error(result.error??'The response service could not finish.');return result;
 }
 async function operate(fn){
  if(busy)return;busy=true;root.setAttribute('aria-busy','true');
  try{await fn();}catch(e){status.textContent=e.message||'The request did not complete. Your local draft is still on this browser.';}
  finally{busy=false;root.removeAttribute('aria-busy');}
 }
 function sources(root,items=[]){
  const group=el('p');for(const s of items){if(!/^https:\/\//i.test(s.url))continue;
   if(group.childNodes.length)group.append(document.createTextNode(' · '));group.append(link(s.title,s.url));}
  if(group.childNodes.length)root.append(group);
 }
 function link(label,href){const a=el('a',label);a.href=href;return a;}
 async function enter(id){
  state=await req('/papers/'+id);index=0;dirty=false;setup.hidden=true;draw();
 }
 function syncStart(){get('paper-start').disabled=!get('paper-consent').checked||!get('paper-template').value;}
 get('paper-consent').addEventListener('change',syncStart);
 get('paper-start').addEventListener('click',()=>operate(async()=>{
  if(!get('paper-consent').checked)return;
  if(profile?.linkPending||profile?.needsReauthentication||profile?.recoveryParticipantId)throw Error('Finish restoring your profile on the practice home before starting a paper.');
  if(!profile){
   const health=await req('/health');
   profile=await req('/profiles',{accepted:true,consentVersion:health.consentVersion});
   localStorage.setItem('econ-profile-v1',JSON.stringify(profile));
  }
  const template=get('paper-template').value,timed=get('paper-timed').checked;
  const creationKey='econ-paper-start:'+profile.participantId+':'+template+':'+timed+':'+(assignedId??'');
  const id=localStorage.getItem(creationKey)??crypto.randomUUID();localStorage.setItem(creationKey,id);
  state=await req('/papers',{id,template,timed,...(assignedId?{assignmentId:assignedId}:{})});localStorage.removeItem(creationKey);
  setup.hidden=true;index=0;dirty=false;draw();
 }));
 async function initialize(){
  if(!api)throw Error('The response service is unavailable on this build.');
  const catalog=await req('/papers/catalog'),items=exam?catalog.exams:catalog.frqs;
  const select=get('paper-template');select.replaceChildren(...items.map(q=>new Option(exam?q.title:'Unit '+q.unit+' · '+q.title+' ('+q.points+' points)',q.id)));
  if(assignedId){
   if(!exam||profile?.identityKind!=='account'){select.replaceChildren();throw Error('Sign in on the practice home, then reopen this class exam.');}
   const task=(await req('/classes')).exams.find(e=>e.id===assignedId);
   if(!task){select.replaceChildren();throw Error('This exam is unavailable to the current profile.');}
   select.value=task.template;select.disabled=true;get('paper-timed').checked=true;get('paper-timed').disabled=true;
   status.textContent=task.classTitle+' · '+task.title+' · due '+new Date(task.closes_at).toLocaleString();
  }
  syncStart();get('paper-resume').replaceChildren();
  if(profile?.token){
   const {attempts}=await req('/papers');
   const relevant=attempts.filter(a=>a.template.startsWith('form-')===exam);
   if(relevant.length){const box=get('paper-resume');box.append(el('h2','Your papers'));
    for(const a of relevant){const title=items.find(i=>i.id===a.template)?.title??a.template;
     box.append(btn(title+' · '+a.stage+' · '+new Date(a.created_at).toLocaleString(),()=>enter(a.id)));}
   }
  }
 }
 function timer(){
  clearInterval(interval);if(!state.deadline)return;
  const deadline=new Date(state.deadline).getTime(),clock=el('p');clock.setAttribute('role','timer');work.prepend(clock);
  const update=()=>{const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));clock.textContent='Time remaining '+Math.floor(seconds/60)+' min '+seconds%60+' sec';
   if(!seconds&&!busy&&!pendingExpiry){pendingExpiry=true;operate(async()=>{try{state=await req('/papers/'+state.id);index=0;draw();}finally{pendingExpiry=false;}});}
  };interval=setInterval(update,1000);update();
 }
 function draw(){
  clearInterval(interval);work.replaceChildren();status.textContent='';dirty=false;
  const heading=el('h2',state.title);heading.tabIndex=-1;work.append(heading);heading.focus();
  if(state.stage==='complete'){renderReview();return;}
  if(state.stage==='break'){
   work.append(el('p','Multiple choice is closed. The writing timer starts when you open that section.'),btn('Begin written section',()=>advance('break')));return;
  }
  const isMC=state.stage==='mc',items=isMC?state.mc:state.frq,item=items[index];
  if(!item)return;
  const stored=state.answers[item.id],key=cacheKey(item.id),draft=storage(key);
  const initial=draft?.base===(stored?.revision??0)?draft.value:stored?.value;
  const selectors=el('label','Question '),nav=el('select');
  items.forEach((x,i)=>nav.add(new Option((i+1)+' of '+items.length+(state.answers[x.id]?' · saved':''),String(i))));
  nav.value=String(index);selectors.append(nav);work.append(selectors);
  let read;
  if(isMC){
   work.append(el('h3',item.prompt));const group=el('fieldset'),legend=el('legend','Choose one answer');group.append(legend);
   const inputs=item.options.map((s,i)=>{const label=el('label'),input=el('input');input.type='radio';input.name='paper-choice';input.checked=initial===i;label.append(input,document.createTextNode(s));group.append(label);return input;});
   work.append(group);read=()=>{const v=inputs.findIndex(i=>i.checked);return v<0?null:v;};
  }else{
   work.append(el('h3',item.title),el('p',item.scenario));const parts=[];
   item.parts.forEach((part,i)=>{const group=el('fieldset');group.append(el('legend',String.fromCharCode(65+i)+'. '+part.ask+' ('+part.points+' pt)'));
    const label=el('label',part.model?'Explain your graph (optional)':'Your response'),input=el('textarea');input.rows=4;input.maxLength=4000;
    input.value=initial?.[part.id]?.text??'';label.append(input);group.append(label);
    let graph;
    if(part.model){const container=el('div');container.className='graph-widget';group.append(container);const zero=Object.fromEntries(models[part.model].curves.map(c=>[c.id,0]));
     graph=mountGraph(container,part.model,initial?.[part.id]?.shifts??zero,()=>remember(),{annotation:initial?.[part.id]?.point,hideEquilibrium:!!part.pointLabel});}
    work.append(group);parts.push([part.id,()=>({text:input.value,...(graph?{shifts:graph.read(),...(graph.readPoint()?{point:graph.readPoint()}:{})}:{})})]);
   });
   read=()=>Object.fromEntries(parts.map(([id,fn])=>[id,fn()]));
  }
  function remember(){
   dirty=true;const entry={base:stored?.revision??0,value:read()};localStorage.setItem(key,JSON.stringify(entry));status.textContent='Draft on this browser.';
  }
  work.oninput=e=>{if(e.target!==nav)remember();};
  async function save(){
   const value=read();if(value===null)throw Error('Choose an answer first.');
   if(!dirty&&stored&&JSON.stringify(value)===JSON.stringify(stored.value))return true;
   const previous=storage(key),revision=(stored?.revision??0)+1;
   const eventId=previous?.eventId&&JSON.stringify(previous.value)===JSON.stringify(value)?previous.eventId:crypto.randomUUID();
   localStorage.setItem(key,JSON.stringify({value,base:revision-1,eventId}));
   const {receipt}=await req('/papers/'+state.id+'/answers',{item:item.id,eventId,revision,value});
   state.answers[item.id]={value,revision,receipt};localStorage.removeItem(key);dirty=false;return true;
  }
  const move=async i=>{if(dirty||storage(key)){await save();}index=i;draw();};
  nav.addEventListener('change',()=>{const dest=Number(nav.value);nav.value=String(index);operate(()=>move(dest));});
  const buttons=el('div');buttons.className='actions';buttons.append(btn('Save answer',async()=>{await save();draw();status.textContent='Answer saved to your profile.';}));
  if(index>0)buttons.append(btn('Previous',()=>move(index-1)));
  if(index+1<items.length)buttons.append(btn('Next',()=>move(index+1)));
  work.append(buttons);
  const finish=el('details');finish.append(el('summary',isMC?'Finish multiple choice':'Submit written section'));
  finish.append(el('p','Submitting closes this section, including any unanswered questions.'),btn('Submit this section',async()=>{if(dirty||storage(key))await save();await advance(state.stage);}));
  work.append(finish);if(stored)status.textContent='Saved '+new Date(stored.receipt).toLocaleString()+'.';else if(draft)status.textContent='Restored a local draft.';timer();
 }
 async function advance(from){state=await req('/papers/'+state.id+'/advance',{from});index=0;draw();}
 function renderReview(){
  work.oninput=null;const {review}=state;
  if(review.mc.length){const count=review.mc.filter(c=>c.correct).length;work.append(el('p',count+' of '+review.mc.length+' multiple-choice answers correct.'));
   review.mc.forEach((r,i)=>{const d=el('details'),q=state.mc[i],response=state.answers[q.id];d.append(el('summary',(i+1)+'. '+(r.answered?r.correct?'Correct':'Review':'Unanswered')),el('p',q.prompt),
    el('p','Your answer: '+(response?q.options[response.value]:'Unanswered')),el('p','Key: '+r.key),el('p',r.explanation));if(r.selectedRationale)d.append(el('p',r.selectedRationale));sources(d,q.sources);work.append(d);});}
  review.frq.forEach((r,i)=>{
   const q=state.frq[i],response=state.answers[q.id]?.value,section=el('section');section.append(el('h3',q.title),el('p',q.scenario));
   sources(section,r.sources);
   const inputs=[];
   r.parts.forEach((p,j)=>{const group=el('fieldset');group.append(el('legend',p.ask),el('p','Your response: '+(response?.['p'+j]?.text||'No written response.')));
    if('pointCorrect' in p){
     const mark=response?.['p'+j]?.point;
     if(mark)group.append(el('p','Your point '+mark.label+' at ('+mark.x+', '+mark.y+').'));
     group.append(el('p',p.shiftCorrect?'Curve shifts match.':'Review the direction of the curve shifts.'),el('p',p.pointCorrect?'Equilibrium coordinates and label match.':'Review the intersection and the requested point label.'));
    }else if('graphCorrect' in p)group.append(el('p',p.graphCorrect?'Graph shift matches the model.':'The submitted graph does not match the required shift.'));
    for(const c of p.criteria){const label=el('label'),input=el('input');input.type='checkbox';input.checked=r.marks?.[inputs.length]??false;
     if('graphCorrect' in p){input.checked=p.graphCorrect;input.disabled=true;}else if(!response?.['p'+j]?.text.trim()){input.disabled=true;input.checked=false;}
     label.append(input,document.createTextNode(c.criterion));group.append(label,el('p',c.model));inputs.push(input);}
    section.append(group);});
   const score=el('p',r.marks?'Self-score: '+r.marks.filter(Boolean).length+' / '+q.points:'');score.setAttribute('role','status');
   section.append(el('p','Common mistake: '+r.pitfall),score);
   if(response)section.append(btn('Save rubric score',async()=>{const saved=await req('/papers/'+state.id+'/marks',{item:q.id,marks:inputs.map(x=>x.checked)});score.textContent='Self-score: '+saved.earned+' / '+saved.possible;}));
   work.append(section);
  });
  work.append(el('p','These results describe this practice paper. They do not predict an AP exam score.'),btn('Print or save PDF',async()=>window.print()),link('Choose another paper',location.pathname));
 }
 operate(initialize);
}
