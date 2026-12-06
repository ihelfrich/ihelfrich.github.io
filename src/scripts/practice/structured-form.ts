import {mountMicroGraph} from '../../../packages/practice-graphs/micro-widget.ts';
import { mountGraph } from '../../../packages/practice-graphs/widget.ts';
import {models} from '../../../packages/practice-graphs/models.ts';
import {validStructured,formatField,type Activity,type Answer} from '../../lib/practice/structured-core.ts';
const readers=new WeakMap<HTMLElement,()=>Record<string,Answer>>();
export function renderStructured(root:HTMLElement,item:{activity:Activity}){
  const doc=root.ownerDocument;
  const fields: {id:string;read:()=>Answer}[]=[];
  const tabular=['direction-grid','table-completion','comparison'].includes(item.activity.kind);
  const table=doc.createElement('table'),body=doc.createElement('tbody');
  if(tabular){
    const caption=table.createCaption();caption.textContent=item.activity.kind==='direction-grid'?'Predicted changes':item.activity.kind==='comparison'?'Compare the cases':'Complete the table';
    const header=table.createTHead().insertRow();
    for(const heading of ['Variable or case','Your answer']){
      const th=doc.createElement('th');th.scope='col';th.textContent=heading;header.append(th);
    }
    table.append(body);root.append(table);
  }
  for(const field of item.activity.fields){
    const group=doc.createElement('fieldset'),legend=doc.createElement('legend');legend.textContent=field.label;group.append(legend);
    if(tabular){
      const row=body.insertRow(),head=doc.createElement('th');head.scope='row';head.textContent=field.label;row.append(head);
      legend.className='practice-sr-only';row.insertCell().append(group);
    }else root.append(group);
    const mkSelect=(caption:string,options:{id:string;label:string}[])=>{
      const label=doc.createElement('label'),select=doc.createElement('select');label.textContent=caption;
      const blank=doc.createElement('option');blank.value='';blank.textContent='Choose…';select.append(blank);
      for(const o of options){const row=doc.createElement('option');row.value=o.id;row.textContent=o.label;select.append(row);}
      select.required=true;label.append(select);group.append(label);return select;
    };
    let read:()=>Answer;
    if(field.kind==='plot-point'){
      const container=doc.createElement('div');container.className='micro-plot';group.append(container);
      const widget=mountMicroGraph(container,field.model,field.setting,false)!;read=widget.read;
    }else if(field.kind==='graph'){
      const container=doc.createElement('div');group.append(container);
      const initial=Object.fromEntries(models[field.model].curves.map(c=>[c.id,0]));
      const widget=mountGraph(container,field.model,initial);read=widget.read;
    }else if(field.kind==='number'){
      const label=doc.createElement('label'),input=doc.createElement('input');input.type='number';input.step='any';input.required=true;input.inputMode='decimal';
      label.textContent=field.unit;label.append(input);group.append(label);read=()=>input.value;
    }else if(field.kind==='multi'){
      const inputs=field.options.map(o=>{const label=doc.createElement('label'),input=doc.createElement('input');input.type='checkbox';input.value=o.id;label.append(input,doc.createTextNode(o.label));group.append(label);return input;});
      read=()=>inputs.filter(i=>i.checked).map(i=>i.value);
    }else if(field.kind==='order'){
      const selects=field.options.map((_,i)=>mkSelect('Step '+(i+1),field.options));read=()=>selects.map(s=>s.value);
    }else{const select=mkSelect('Response',field.options);read=()=>select.value;}
    fields.push({id:field.id,read});
  }
  readers.set(root,()=>{
    const response=Object.fromEntries(fields.map(f=>[f.id,f.read()]));
    if(!validStructured(item,response))throw new Error('Complete each part. Use each event once in an ordered sequence.');
    return response;
  });
}
export function readStructured(root:HTMLElement){
  const read=readers.get(root);if(!read)throw new Error('Question controls are unavailable.');return read();
}
export function displayStructured(item:{activity:Activity},answer:Record<string,Answer>){
  return item.activity.fields.map(f=>f.label+' — '+formatField(f,answer?.[f.id])).join('; ');
}
