import {renderPracticeFeedback} from '../lib/practice/feedback.ts';
import {selectionFromSearch,signInReason} from './econ-setup-state.mjs';
import {renderSessionReport} from './econ-session-report.mjs';
import {createSessionActions,loadCurrentHint} from './econ-session-actions.mjs';
import {renderAnswerInputs,readAnswerInputs} from './econ-answer-form.mjs';
import {createIndexedOutbox} from './practice/indexed-outbox.ts';
import {setupIdentity} from './econ-identity.mjs';
import {courses,microTopics} from '../lib/econ-practice/curriculum.mjs';
import {renderGraph} from '../lib/econ-practice/figures.mjs';
const $=id=>document.getElementById(id),root=$('econ-app');
if(root){
 const API=root.dataset.api,PROFILE_KEY='econ-profile-v1',SESSION_KEY='econ-session-v1';
 let nextHintLevel=1,hintsRemaining=true;
 let profile=null,session=null,current=null,started=0,active=0,lastTick=0,report=null,available=false,busy=false,connection=API?'connecting':'disconnected';
 const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
 const save=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
 profile=read(PROFILE_KEY,null);session=read(SESSION_KEY,null);const outbox=createIndexedOutbox(localStorage,window.indexedDB);
 const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el;};
 async function request(path,data){const response=await fetch(`${API}${path}`,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json'}:{}),...(profile?{Authorization:`Bearer ${profile.token}`}:{})},...(data?{body:JSON.stringify(data)}:{})});const result=await response.json();if(!response.ok){const error=new Error(result.error??'The request failed.');error.status=response.status;throw error;}return result;}
 function show(panel){for(const id of ['setup','question-panel','report'])$(id).hidden=id!==panel;}
 function coursesChanged(){const course=$('course').value;for(const button of root.querySelectorAll('[data-choose-course]'))button.setAttribute('aria-pressed',String(button.dataset.chooseCourse===course));$('unit').replaceChildren(new Option('All units','0'),...courses[course].units.map((u,i)=>new Option(`${i+1}. ${u}`,String(i+1))));$('course-count').textContent='Questions adapt within your chosen course and coverage.';}
 const search=new URLSearchParams(location.search);
 let skillFilter=search.get('skill'),topicFilter=search.get('topic');
 const selection=selectionFromSearch(location.search,courses,$('course').value);
 if(!Array.from($('course').options).some(o=>o.value===selection.course)){
  $('course').add(new Option(courses[selection.course].name+' (Starter)',selection.course));
 }
 if(selection.course!=='ap-micro'||!Object.hasOwn(microTopics,topicFilter)||selection.unit&&Number(topicFilter.split('.')[0])!==selection.unit)topicFilter=null;
 $('course').value=selection.course;coursesChanged();$('unit').value=String(selection.unit);$('course').addEventListener('change',()=>{skillFilter=null;topicFilter=null;coursesChanged();});$('unit').addEventListener('change',()=>{skillFilter=null;topicFilter=null;});
 if(topicFilter)$('course-count').textContent='Focused practice in '+microTopics[topicFilter]+'.';
 if(skillFilter&&skillFilter.startsWith(selection.course+':'))$('course-count').textContent='Focused practice: '+skillFilter.slice(selection.course.length+1).replaceAll('-',' ')+'.';
 function ready(){ $('start').disabled=!available||!$('consent').checked||busy;const reason=signInReason({connection,configured:!!root.dataset.signin,consent:$('consent').checked,busy});$('prepare-signin').disabled=!!reason;$('signin-reason').textContent=reason; }
 for(const button of root.querySelectorAll('[data-choose-course]'))button.addEventListener('click',()=>{$('course').value=button.dataset.chooseCourse;skillFilter=null;topicFilter=null;coursesChanged();});
 $('consent').addEventListener('change',ready);ready();
 async function flush(){
  const queue=await outbox.list();for(const event of queue){
   const receipt=await request(`/sessions/${event.sessionId}/answers`,event.payload);
   if(receipt.persisted!==true||receipt.eventId!==event.payload.eventId)throw new Error('No storage receipt was returned. Your answer remains queued.');
   await outbox.acknowledge(event,receipt);
   if(current?.presentationId===event.payload.presentationId)displayReceipt(receipt);
  }
 }
 function displayReceipt(r){
  $('skip').hidden=true;$('confidence').disabled=true;$('answer-options').disabled=true;$('retry-save').hidden=true;$('receipt').textContent=r.receiptId?'Submission saved separately because an answer was already recorded or its attempt number was out of sequence. The scored answer has not changed.':r.countsTowardResult===false?'Answer saved to your history, but received after the deadline or session completion. It does not count toward this assessment.':'Answer saved to your response history.';$('submit-answer').disabled=true;$('next').hidden=false;$('hint').hidden=true;
  if('correct' in r){
   renderPracticeFeedback($('feedback'),r);
   if(session.mode==='practice'&&current){
    const twin=node('button','Try a twin');twin.type='button';
    twin.addEventListener('click',()=>runSessionAction(()=>next(current.presentationId)));
    $('feedback').append(twin);
   }
   if(current?.item?.course==='ap-macro'&&current.item.primarySkill){
    const lesson=node('a','Review the idea');lesson.href='/economics-practice/ap-macro/lessons/'+encodeURIComponent(current.item.primarySkill)+'/';lesson.target='_blank';lesson.rel='noopener';$('feedback').append(lesson);
   }
  }
  else $('feedback').replaceChildren(node('p',r.receiptId?'This submission is available in your downloaded history and is excluded from scores and ability estimates.':'Answer recorded. Explanations will appear when you finish the diagnostic.'));
  if(!$('question-panel').hidden)$('next').focus();
 }
 async function next(twinOf){
  await flush();const result=await request(`/sessions/${session.sessionId}/next`,twinOf?{twinOf}:{});if(result.done){await finish();return;}
  nextHintLevel=1;hintsRemaining=true;$('hint').textContent='Show a hint';$('hint-history').replaceChildren();
  $('skip').hidden=false;current=result;started=performance.now();active=0;lastTick=performance.now();
  const q=result.item;$('flag-question').open=false;$('flag-note').value='';$('flag-status').textContent='';
  const clock=$('drill-clock');clock.hidden=!session.drill&&!session.quizDeadline;
  const sources=$('question-sources');sources.replaceChildren();
  for(const source of q.sources??[]){
   if(!/^https:\/\//i.test(source.url))continue;
   const link=node('a',source.title);link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';
   const citation=node('p',source.vintage+' ');citation.append(link);sources.append(citation);
  }
  $('question-heading').textContent=q.prompt;$('question-meta').textContent=`${courses[session.course].name} · Unit ${q.unit} · Question ${result.sequence}`;
  $('figure').innerHTML=renderGraph(q.graph);$('feedback').replaceChildren();$('receipt').textContent='';$('next').hidden=true;$('submit-answer').disabled=false;$('hint').hidden=session.mode==='assessment';$('hint').disabled=false;
  $('confidence').disabled=false;for(const input of $('confidence').querySelectorAll('input'))input.checked=false;
  renderAnswerInputs($('answer-options'),q);
  show('question-panel');$('question-heading').focus();
 }
 async function finish(){await flush();await request(`/sessions/${session.sessionId}/complete`,{});report=await request(`/sessions/${session.sessionId}/report`);save(SESSION_KEY,null);renderSessionReport($('report-content'),report);show('report');$('report-heading').focus();}
 const identity=setupIdentity({request,flush,getProfile:()=>profile,setProfile:p=>{profile=p;save(PROFILE_KEY,p);},getSession:()=>session,setSession:s=>{session=s;save(SESSION_KEY,s);},beginSession:next,ready,show,save});
 $('start').addEventListener('click',async()=>{busy=true;ready();$('setup-error').textContent='';try{await identity.ensureProfile();await flush();session=await request('/sessions',{course:$('course').value,mode:['mixed','speed'].includes($('mode').value)?'practice':$('mode').value,...($('mode').value==='speed'?{drill:'ninety-seconds'}:{}),...($('mode').value==='mixed'?{order:'interleaved'}:{}),unit:Number($('unit').value),...(topicFilter?{topic:topicFilter}:{}),...(skillFilter&&$('mode').value==='practice'?{skill:skillFilter}:{})});session.setupSearch=location.search;save(SESSION_KEY,session);$('resume-session').hidden=true;await next();}catch(e){$('setup-error').textContent=e.message;}finally{busy=false;ready();}});
 $('flag-form').addEventListener('submit',async e=>{
  e.preventDefault();if(!current)return;const id=current.presentationId;
  try{await request('/profile/item-flag',{presentationId:id,reason:$('flag-reason').value,note:$('flag-note').value});
   if(current?.presentationId===id)$('flag-status').textContent='Flag saved for the editor.';}
  catch(error){if(current?.presentationId===id)$('flag-status').textContent=error.message;}
 });
 $('answer-form').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;busy=true;$('submit-answer').disabled=true;try{
  const value=readAnswerInputs($('answer-options'),current.item);
  const confidence=$('confidence').querySelector('input:checked')?.value;
  const elapsed=Math.round(performance.now()-started);const event={sessionId:session.sessionId,payload:{eventId:crypto.randomUUID(),presentationId:current.presentationId,attemptNumber:1,response:value,...(confidence?{confidence}:{}),elapsedMs:elapsed,activeMs:Math.min(elapsed,Math.round(active)),submittedAt:new Date().toISOString()}};
  const queue=await outbox.list();if(queue.some(q=>q.payload.presentationId===current.presentationId))throw new Error('This answer is already queued. Reconnect to save it.');await outbox.enqueue(event);$('confidence').disabled=true;$('answer-options').disabled=true;$('receipt').textContent='Saving answer…';await flush();
 }catch(error){if(error.status===401&&profile?.identityKind==='account'){await identity.refresh();show('setup');}let queued=true;try{queued=(await outbox.list()).some(e=>e.payload.presentationId===current?.presentationId);}catch{};$('retry-save').hidden=!queued;$('submit-answer').disabled=queued;$('answer-options').disabled=queued;$('receipt').textContent=queued?`${error.message} Your queued answer remains on this browser. Reconnect to retry.`:error.message;}finally{busy=false;}});
 const runSessionAction=createSessionActions({isBusy:()=>busy,setBusy:value=>{busy=value;for(const id of ['next','finish','retry-save','skip'])$(id).disabled=value;ready();},onError:error=>{$('receipt').textContent=error.message;}});
 $('retry-save').addEventListener('click',()=>runSessionAction(flush));
 $('next').addEventListener('click',()=>runSessionAction(next));$('finish').addEventListener('click',()=>runSessionAction(finish));
 $('hint').addEventListener('click',()=>{if(busy||!current)return;const presentationId=current.presentationId,sessionId=session.sessionId;$('hint').disabled=true;loadCurrentHint({presentationId,request:()=>request(`/sessions/${sessionId}/hint`,{presentationId,level:nextHintLevel}),isCurrent:id=>current?.presentationId===id&&!$('hint').hidden,show:(hint,step)=>{const total=step.total??1;$('hint-history').append(node('li',hint));nextHintLevel++;hintsRemaining=nextHintLevel<=total;$('hint').textContent=hintsRemaining?'Show hint '+nextHintLevel+' of '+total:'All hints shown';},onError:error=>{$('receipt').textContent=error.message;}}).finally(()=>{if(current?.presentationId===presentationId)$('hint').disabled=!hintsRemaining;});});
 $('skip').addEventListener('click',()=>runSessionAction(async()=>{
  await flush();await request('/sessions/'+session.sessionId+'/skip',{presentationId:current.presentationId});await next();
 }));
 const shortcuts=$('enable-shortcuts');shortcuts.checked=read('econ-shortcuts-v1',false)===true;
 shortcuts.addEventListener('change',()=>save('econ-shortcuts-v1',shortcuts.checked));
 root.addEventListener('keydown',e=>{
  if(!shortcuts.checked||$('question-panel').hidden||e.altKey||e.ctrlKey||e.metaKey||e.repeat||busy)return;
  const target=e.target;if(!(target instanceof HTMLElement)||target.isContentEditable||target.closest('input,textarea,select,button,a,summary'))return;
  const key=e.key.toLowerCase();let control;
  if(/^[1-5]$/.test(key))control=$('answer-options').querySelectorAll('input[type="radio"]')[Number(key)-1];
  else if(key==='enter')control=$('next').hidden?$('submit-answer'):$('next');
  else if(key==='h'&&!$('hint').hidden)control=$('hint');
  else if(key==='g'){
   control=$('answer-options').querySelector('input[type="range"],.micro-plot input,details summary')??$('figure').querySelector('summary');
   if(control){e.preventDefault();control.focus();}return;
  }else if(key==='f'){e.preventDefault();$('flag-question').open=true;$('flag-reason').focus();return;}
  else if(key==='?'){e.preventDefault();$('session-shortcuts').open=true;shortcuts.focus();return;}
  if(control&&!control.disabled&&!control.closest('fieldset:disabled')&&!control.hidden){e.preventDefault();control.click();}
 });
 $('resume-session').addEventListener('click',()=>runSessionAction(async()=>{
  await next();$('resume-session').hidden=true;
 }));
 $('again').addEventListener('click',()=>{session=null;current=null;show('setup');});
 $('export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`economics-session-${report.sessionId}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 setInterval(()=>{const now=performance.now();if(session?.quizDeadline&&current){const seconds=Math.max(0,Math.ceil((Date.parse(session.quizDeadline)-Date.now())/1000));$('drill-clock').textContent=seconds?'Assignment time remaining '+Math.floor(seconds/60)+' min '+seconds%60+' sec.':'The assignment deadline has passed. You can still save this response to your history.';}else if(session?.drillDeadline&&current){const remain=Math.max(0,Math.ceil((Date.parse(session.drillDeadline)-Date.now())/1000));$('drill-clock').textContent=remain?remain+' seconds left in the fluency drill.':'Time is up. You can finish the question already on screen.';}else if(session?.drill&&current){const seconds=Math.max(0,Math.floor((Date.now()-Date.parse(session.startedAt))/1000));$('drill-clock').textContent='Elapsed '+Math.floor(seconds/60)+' min '+seconds%60+' sec';}if(current&&!document.hidden)active+=Math.min(now-lastTick,1200);lastTick=now;},1000);
 window.addEventListener('online',()=>flush().catch(e=>$('connection-status').textContent=e.message));
 if(!API){$('connection-status').textContent='Preview: the response service is not connected. Sessions are disabled until answers can be saved.';}
 else (root.healthReady??request('/health')).then(async health=>{available=true;connection='connected';root.dataset.signin=health.signInConfigured?'true':'';$('connection-status').textContent='Response service connected. Submitted answers receive a storage receipt.';ready();if(profile){if(await identity.refresh()===false)return;await flush();if(session){
   const explicitSetup=search.has('course')&&(location.search!==session.setupSearch||location.hash==='#setup'&&performance.getEntriesByType('navigation')[0]?.type!=='reload');
   if(explicitSetup)$('resume-session').hidden=false;else await next();
  }}}).catch(e=>{if(!available)connection='disconnected';ready();$('connection-status').textContent=`Response service unavailable: ${e.message}`;});
}
