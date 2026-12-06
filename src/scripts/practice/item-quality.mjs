const $=id=>document.getElementById(id),api=$('quality-app').dataset.api,el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
let after='',working=false,version='';
async function req(path,data){
 const p=JSON.parse(localStorage.getItem('econ-profile-v1')||'null');
 if(!p?.token)throw Error('Sign in with the instructor account on the practice home.');
 const r=await fetch(api+path,{method:data?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+p.token,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
 const result=await r.json();if(!r.ok)throw Error(result.error??'The request failed.');return result;
}
async function run(fn){if(working)return;working=true;try{await fn();}catch(e){$('quality-status').textContent=e.message;}finally{working=false;}}
function button(label,fn){const b=el('button',label);b.type='button';b.addEventListener('click',()=>run(fn));return b;}
function show(q){
 const d=el('details'),heading=el('summary','Unit '+q.unit+' · '+q.title+' · '+q.id.split(':').at(-1)+(q.decision?.retired?' · retired':''));
 d.append(heading,el('p',q.prompt));
 if(q.n)d.append(el('p',q.percentCorrect.toFixed(1)+'% fully correct across '+q.n+' first responses ('+q.practice+' practice). Mean credit '+(100*q.meanCredit).toFixed(1)+'%. Mean active time '+(q.meanActiveMs/1000).toFixed(1)+' seconds. Hint rate '+(100*q.hintRate).toFixed(1)+'%.'));
 else d.append(el('p','No scored first responses in this edition.'));
 if(q.options&&q.n){const list=el('ul');for(const o of q.options)list.append(el('li',o.label+' — '+o.n+' selections ('+(100*o.n/q.n).toFixed(1)+'%)'));d.append(list);}
 if(q.models.length){for(const m of q.models)d.append(el('p',m.id+' · '+m.n+' distinct learners · corrected item–rest correlation '+(m.r===null?'unavailable':m.r.toFixed(3))+'.'));}
 else d.append(el('p','No eligible item–rest comparisons.'));
 if(q.weak)d.append(el('p','Discrimination below 0.10. Inspect the stem, distractors and evidence before retaining this version.'));
 if(q.flags.length){
  d.append(el('p','Learner reports: '+q.flags.map(f=>f.reason+' ('+f.count+')').join(', ')));
  const notes=el('ul');let cursor=0;const load=button('Read flag notes',async()=>{
   const page=await req('/admin/item-quality/flags?'+new URLSearchParams({item:q.id,version:q.version,after:String(cursor)}));
   for(const r of page.rows)notes.append(el('li',r.reason+' · '+(r.note||'No additional note.')));
   cursor=page.nextCursor;load.hidden=!page.hasMore;
  });d.append(load,notes);
 }
 if(q.decision)d.append(el('p','Editorial decision: '+q.decision.rationale));
 const label=el('label','Editorial rationale'),input=el('textarea');input.maxLength=400;input.rows=2;label.append(input);
 d.append(label,button(q.decision?.retired?'Restore this version':'Retire this version',async()=>{
  await req('/admin/item-quality/decision',{version:q.version,itemId:q.id,retired:!q.decision?.retired,rationale:input.value});await fetchPage(true);
 }));
 $('quality-list').append(d);
}
async function fetchPage(reset){
 if(reset){after='';version='';$('quality-list').replaceChildren();}
 const params=new URLSearchParams({course:$('quality-course').value,filter:$('quality-filter').value,after});
 const page=await req('/admin/item-quality?'+params);
 if(version&&page.version!==version)throw Error('The edition changed. Reload the item list.');
 version=page.version;for(const q of page.items)show(q);
 after=page.nextCursor??'';$('quality-more').hidden=!page.hasMore;
 $('quality-filters').hidden=false;$('quality-status').textContent=page.items.length?'Edition '+version+'.':'No items match this view in edition '+version+'.';
}
$('quality-filters').addEventListener('submit',e=>{e.preventDefault();run(()=>fetchPage(true));});
$('quality-more').addEventListener('click',()=>run(()=>fetchPage(false)));
window.addEventListener('storage',e=>{if(e.key==='econ-profile-v1')location.reload();});run(()=>fetchPage(true));
