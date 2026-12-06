import {displayNumber as num,microModels,microOutcome,type MicroModel,type PlottedPoint} from './micro-models.ts';

const svgNS='http://www.w3.org/2000/svg';
const svg=(tag:string,attributes:Record<string,string|number>,text='')=>{
  const el=document.createElementNS(svgNS,tag);
  for(const [name,value] of Object.entries(attributes))el.setAttribute(name,String(value));
  el.textContent=text;return el;
};
function el<K extends keyof HTMLElementTagNameMap>(tag:K,text=''){const node=document.createElement(tag);node.textContent=text;return node;}
function table(caption:string,heads:string[],rows:string[][]){
  const t=el('table');t.createCaption().textContent=caption;
  const h=t.createTHead().insertRow();for(const name of heads){const th=el('th',name);th.scope='col';h.append(th);}
  const body=t.createTBody();for(const cells of rows){const r=body.insertRow();for(const v of cells)r.insertCell().textContent=v;}
  return t;
}
let counter=0;
export function mountMicroGraph(root:HTMLElement,model:MicroModel,setting:number,explore:boolean){
  root.replaceChildren();const m=microModels[model],result=microOutcome(model,setting),uid='micro-plot-'+(++counter);
  const left=58,right=570,top=20,bottom=260,width=600,height=320;
  const x=(n:number)=>left+(right-left)*n/m.xMax,y=(n:number)=>bottom-(bottom-top)*n/m.yMax;
  const chart=document.createElementNS(svgNS,'svg');chart.setAttribute('viewBox','0 0 '+width+' '+height);
  const title=svg('title',{id:uid+'-title'},m.title),desc=svg('desc',{id:uid+'-desc'});
  chart.setAttribute('role','img');chart.setAttribute('aria-labelledby',uid+'-title '+uid+'-desc');chart.append(title,desc);
  const summary=result.schedules.map(s=>s.label+' = '+s.equation).join('. ')+'.';
  desc.textContent=m.x+' on the horizontal axis and '+m.y+' on the vertical axis. '+summary;
  chart.append(svg('path',{d:'M'+left+' '+top+'V'+bottom+'H'+right,class:'axis'}));
  for(let i=0;i<=4;i++){
    chart.append(svg('text',{x:x(m.xMax*i/4),y:bottom+19,'text-anchor':'middle'},num(m.xMax*i/4)),
      svg('text',{x:left-5,y:y(m.yMax*i/4)+4,'text-anchor':'end'},num(m.yMax*i/4)));
  }
  chart.append(svg('text',{x:(left+right)/2,y:height-7,'text-anchor':'middle'},m.x),
    svg('text',{transform:'translate(16 '+((top+bottom)/2)+') rotate(-90)','text-anchor':'middle'},m.y));
  const defs=svg('defs',{});chart.append(defs);
  if(explore)result.regions.forEach((r,i)=>{
    const pat=svg('pattern',{id:uid+'-region-'+i,patternUnits:'userSpaceOnUse',width:10+i*2,height:10+i*2,patternTransform:'rotate('+(30+i*40)+')'});
    pat.append(svg('path',{d:'M0 0V16',stroke:'currentColor','stroke-width':2}));defs.append(pat);
    chart.append(svg('polygon',{points:r.vertices.map(p=>x(p.x)+','+y(p.y)).join(' '),fill:'url(#'+uid+'-region-'+i+')',opacity:.4}));
  });
  const rows:string[][]=[],legend=el('ul');legend.className='micro-legend';
  result.schedules.forEach((s,i)=>{
    const style=['solid','dashed','dotted'][i];legend.append(el('li',s.label+' ('+style+'): '+s.equation));
    let path='',drawing=false;
    for(let j=0;j<=400;j++){const q=m.xMax*j/400,v=s.value(q);
      if(!Number.isFinite(v)||v<0||v>m.yMax){drawing=false;continue;}
      path+=(drawing?'L':'M')+x(q)+' '+y(v);drawing=true;
    }
    chart.append(svg('path',{d:path,class:'curve','stroke-dasharray':['none','12 6','2 5'][i]}));
  });
  for(let q=0;q<=m.xMax;q++)rows.push([String(q),...result.schedules.map(s=>Number.isFinite(s.value(q))?num(s.value(q)):'Undefined')]);
  const data=el('details');data.append(el('summary','Schedule data and equations'),table('Values at whole units of output',[m.x,...result.schedules.map(s=>s.label+' ('+m.y+')')],rows));
  root.append(el('p',result.description),chart,legend,data);
  const marker=svg('g',{});chart.append(marker);
  const mark=(p:PlottedPoint)=>{
    marker.replaceChildren(svg('rect',{x:x(p.x)-4,y:y(p.y)-4,width:8,height:8,fill:'currentColor'}),
      svg('text',{x:x(p.x)+(p.x>m.xMax*.65?-8:8),y:y(p.y)+(p.y>m.yMax*.85?18:-8),'text-anchor':p.x>m.xMax*.65?'end':'start'},p.label));
  };
  if(explore){
    mark({...result.point,label:'E'});const outcome=result.pointName+' at ('+num(result.point.x)+', '+num(result.point.y)+').';desc.textContent+=' '+outcome;
    root.append(el('p',outcome),table('Market outcomes',['Measure','Value','Unit'],result.observations.map(o=>[o.label,num(o.value),o.unit])));
    if(result.regions.length)root.append(table('Shaded areas in graph coordinates',['Region','Boundary vertices (quantity, price)'],result.regions.map(r=>[r.label,r.vertices.map(p=>'('+num(p.x)+', '+num(p.y)+')').join(' → ')])));
    return;
  }
  const box=el('fieldset');box.append(el('legend','Place and label your point'));
  function input(label:string,max:number){const l=el('label',label),v=el('input');v.type='number';v.min='0';v.max=String(max);v.step='any';l.append(v);box.append(l);return v;}
  const q=input(m.x,m.xMax),p=input(m.y,m.yMax),label=el('label','Point label'),name=el('input');
  name.maxLength=12;label.append(name);box.append(label);
  const status=el('p');status.setAttribute('role','status');root.append(box,status);
  const read=()=>({x:q.valueAsNumber,y:p.valueAsNumber,label:name.value.trim()});
  const update=()=>{const v=read();if(Number.isFinite(v.x)&&Number.isFinite(v.y)&&q.checkValidity()&&p.checkValidity()&&v.label){
    mark(v);status.textContent=v.label+' at ('+num(v.x)+', '+num(v.y)+').';
  }else{marker.replaceChildren();status.textContent='';}desc.textContent=m.x+' against '+m.y+'. '+summary+' '+status.textContent;};
  box.addEventListener('input',update);
  chart.addEventListener('click',e=>{
    if(root.closest('fieldset:disabled'))return;
    const transform=chart.getScreenCTM();if(!transform)return;
    const pos=new DOMPoint(e.clientX,e.clientY).matrixTransform(transform.inverse());
    if(pos.x<left||pos.x>right||pos.y<top||pos.y>bottom)return;
    q.value=num(Math.round((pos.x-left)*m.xMax/(right-left)*4)/4);
    p.value=num(Math.round((bottom-pos.y)*m.yMax/(bottom-top)*4)/4);update();
  });
  return {read};
}
