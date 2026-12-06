import { models,shifted,valueAt,equilibrium,describe,number,type Model,type Shifts,type Curve } from './models.ts';
const ns='http://www.w3.org/2000/svg';
const W=640,H=365,L=70,R=24,T=24,B=62;
function html<K extends keyof HTMLElementTagNameMap>(tag:K,text=''){const e=document.createElement(tag);e.textContent=text;return e;}
function shape(tag:string,attrs:Record<string,string|number>,text=''){
  const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));n.textContent=text;return n;
}
type Annotation={x:number;y:number;label:string};
const patterns=['','10 5','2 5','14 4 2 4'];
function points(c:Curve,m:Model):{x:number;y:number}[]{
  if(c.kind==='vertical')return [{x:c.at,y:0},{x:c.at,y:m.yMax}];
  if(c.kind==='line'){
    const xs=[0,m.xMax];
    if(c.slope!==0)xs.push(-c.intercept/c.slope,(m.yMax-c.intercept)/c.slope);
    return [...new Set(xs)].sort((a,b)=>a-b).filter(x=>x>=0&&x<=m.xMax)
      .map(x=>({x,y:valueAt(c,x)!})).filter(p=>p.y>=-1e-8&&p.y<=m.yMax+1e-8);
  }
  return Array.from({length:121},(_,i)=>{const x=m.xMax*i/120;return {x,y:valueAt(c,x)!};});
}
function equation(c:Curve){
  if(c.kind==='vertical')return 'x = '+number(c.at);
  return 'y = '+number(c.intercept)+(c.slope>=0?' + ':' − ')+number(Math.abs(c.slope))+'x'+(c.kind==='cycle'?' + '+number(c.amplitude)+' sin(πx/3)':'');
}
export function mountGraph(root:HTMLElement,modelKey:string,initial:Shifts={},onChange?:(s:Shifts)=>void,options:{annotation?:Annotation;hideEquilibrium?:boolean}={}) {
  const model=models[modelKey];if(!model)throw new Error('Unknown economic graph');
  let shifts={...initial};
  const chart=document.createElementNS(ns,'svg');chart.setAttribute('viewBox',`0 0 ${W} ${H}`);chart.setAttribute('role','img');
  const summary=html('p');summary.setAttribute('role','status');summary.setAttribute('aria-live','polite');
  const controls=html('fieldset'),legend=html('legend','Shift a curve');controls.append(legend);
  const details=html('details'),table=html('table');details.append(html('summary','Graph data and equations'),table);
  const x=(v:number)=>L+v/model.xMax*(W-L-R),y=(v:number)=>H-B-v/model.yMax*(H-B-T);
  let annotation:Annotation|undefined=options.annotation;
  const marks=html('fieldset'), markLegend=html('legend','Label a point');
  marks.append(markLegend);
  function coordinate(axis:string,max:number) {
    const label=html('label',axis),input=html('input');
    input.type='number';input.min='0';input.max=String(max);input.step='any';label.append(input);marks.append(label);return input;
  }
  const pointX=coordinate(model.x,model.xMax), pointY=coordinate(model.y,model.yMax);
  const nameLabel=html('label','Point label'),pointName=html('input');
  pointName.maxLength=12;pointName.value='E';nameLabel.append(pointName);marks.append(nameLabel);
  const mark=html('button','Place point');mark.type='button';mark.className='secondary';marks.append(mark);
  const notice=html('p');notice.setAttribute('role','status');marks.append(notice);
  if(annotation){pointX.value=String(annotation.x);pointY.value=String(annotation.y);pointName.value=annotation.label;}
  mark.addEventListener('click',()=>{
    const xx=pointX.valueAsNumber,yy=pointY.valueAsNumber,name=pointName.value.trim();
    if(!name||!Number.isFinite(xx)||!Number.isFinite(yy)||xx<0||xx>model.xMax||yy<0||yy>model.yMax){
      notice.textContent='Enter a label and coordinates within the axes.';return;
    }
    annotation={x:xx,y:yy,label:name};draw();onChange?.({...shifts});
    notice.textContent=name+' marked at ('+number(xx)+', '+number(yy)+').';
  });
  const sliders=new Map<string,HTMLInputElement>();
  function draw(){
    const summaryText=describe(model,shifts,!options.hideEquilibrium);
    chart.setAttribute('aria-label',model.title+'. '+summaryText);
    chart.replaceChildren(shape('title',{},model.title),shape('desc',{},summaryText));
    chart.append(shape('path',{d:`M${L} ${T} V${H-B} H${W-R}`,class:'axis'}));
    for(let i=0;i<=4;i++){
      const xx=model.xMax*i/4,yy=model.yMax*i/4;
      chart.append(shape('text',{x:x(xx),y:H-B+20,'text-anchor':'middle'},number(xx)),
        shape('text',{x:L-9,y:y(yy)+4,'text-anchor':'end'},number(yy)));
    }
    chart.append(shape('text',{x:(L+W-R)/2,y:H-9,'text-anchor':'middle'},model.x),
      shape('text',{transform:`translate(17 ${(T+H-B)/2}) rotate(-90)`,'text-anchor':'middle'},model.y));
    table.replaceChildren(html('caption','Visible curve coordinates in the axis units above'));
    const head=html('thead'),tr=html('tr');for(const h of ['Curve','Equation','x','y']){const th=html('th',h);th.scope='col';tr.append(th);}head.append(tr);table.append(head);
    const body=html('tbody');
    for(const [i,original] of model.curves.entries()){
      const curve=shifted(original,shifts[original.id]??0),pts=points(curve,model);if(!pts.length)continue;
      const coords=pts.map(p=>x(p.x)+','+y(p.y)).join(' ');
      chart.append(shape('polyline',{points:coords,class:'curve','stroke-dasharray':patterns[i], 'data-curve':curve.id}));
      const hit=shape('polyline',{points:coords,class:'curve-target','data-curve':curve.id});
      chart.append(hit);
      const anchor=pts[Math.round((pts.length-1)*(.2+.22*i))];
      const fraction=.24+.23*i,first=pts[0],last=pts.at(-1)!;
      const label=curve.kind==='cycle'?anchor:{x:first.x+(last.x-first.x)*fraction,y:first.y+(last.y-first.y)*fraction};
      chart.append(shape('text',{x:x(label.x)+4,y:y(label.y)-7,class:'graph-label'},curve.label));
      for(const p of curve.kind==='cycle'?pts.filter((_,i)=>i%10===0):pts){const row=html('tr');row.append(html('td',curve.label),html('td',equation(curve)),html('td',number(p.x)),html('td',number(p.y)));body.append(row);}
      const step=shifts[curve.id]??0;
      if(step){
        const origin=points(original,model);
        const baseX=model.xMax*(.30+.12*i),start={x:original.kind==='vertical'?original.at:baseX,y:original.kind==='vertical'?model.yMax*.65:valueAt(original,baseX)!};
        const finish={x:start.x+(original.shiftAxis==='x'?step:0),y:start.y+(original.shiftAxis==='y'?step:0)};
        const dx=Math.sign(finish.x-start.x),dy=-Math.sign(finish.y-start.y);
        if(origin.length && [start,finish].every(p=>p.x>=0&&p.x<=model.xMax&&p.y>=0&&p.y<=model.yMax)){
          const ax=x(finish.x),ay=y(finish.y);
          chart.append(shape('polyline',{points:origin.map(p=>x(p.x)+','+y(p.y)).join(' '),class:'original-curve'}));
          chart.append(shape('path',{class:'shift-arrow',d:'M'+x(start.x)+' '+y(start.y)+'L'+ax+' '+ay+'m'+(-7*dx+4*dy)+' '+(-7*dy-4*dx)+'L'+ax+' '+ay+'l'+(-7*dx-4*dy)+' '+(-7*dy+4*dx)}));
        }
      }
      const slider=sliders.get(curve.id)!;slider.value=String(shifts[curve.id]??0);
      slider.setAttribute('aria-valuetext',curve.label+', '+slider.value+' from the initial position');
    }
    const eq=equilibrium(model,shifts);
    if(eq&&!options.hideEquilibrium){chart.append(shape('circle',{cx:x(eq.x),cy:y(eq.y),r:4,class:'equilibrium-dot'}));
      const row=html('tr');row.append(html('th',modelKey==='phillips'?'At natural unemployment':'Equilibrium'),html('td','Intersection'),html('td',number(eq.x)),html('td',number(eq.y)));body.append(row);}
    if(annotation){
      const {label,x:xx,y:yy}=annotation;
      chart.append(shape('rect',{x:x(xx)-4,y:y(yy)-4,width:8,height:8,class:'equilibrium-dot'}),
        shape('text',{x:x(xx)+(xx>model.xMax*.75?-8:8),y:y(yy)+(yy>model.yMax*.8?16:-8),'text-anchor':xx>model.xMax*.75?'end':'start',class:'graph-label'},label));
      const row=html('tr');row.append(html('th',label),html('td','Your point'),html('td',number(xx)),html('td',number(yy)));body.append(row);
    }
    table.append(body);summary.textContent=summaryText+(annotation?' '+annotation.label+' marked at ('+number(annotation.x)+', '+number(annotation.y)+').':'');
  }
  function set(id:string,step:number){shifts={...shifts,[id]:Math.max(-3,Math.min(3,Math.round(step)))};draw();onChange?.({...shifts});}
  for(const c of model.curves){
    const label=html('label',c.label+(c.shiftAxis==='x'?' (left / right)':' (down / up)'));
    const input=html('input');input.type='range';input.min='-3';input.max='3';input.step='1';input.value=String(shifts[c.id]??0);
    input.addEventListener('input',()=>set(c.id,Number(input.value)));label.append(input);controls.append(label);sliders.set(c.id,input);
  }
  const reset=html('button','Reset curves');reset.type='button';reset.className='secondary';reset.addEventListener('click',()=>{shifts={...initial};annotation=undefined;pointX.value='';pointY.value='';notice.textContent='';draw();onChange?.({...shifts});});
  let drag:{id:string;axis:'x'|'y';start:number;value:number;pointer:number}|undefined;
  chart.addEventListener('pointerdown',e=>{
    if(root.closest('fieldset:disabled'))return;
    const id=(e.target as Element).getAttribute('data-curve'),c=model.curves.find(c=>c.id===id);if(!c)return;
    chart.setPointerCapture(e.pointerId);drag={id:c.id,axis:c.shiftAxis,start:c.shiftAxis==='x'?e.clientX:e.clientY,value:shifts[c.id]??0,pointer:e.pointerId};e.preventDefault();
  });
  chart.addEventListener('pointermove',e=>{
    if(!drag||drag.pointer!==e.pointerId||root.closest('fieldset:disabled'))return;
    const rect=chart.getBoundingClientRect();
    const delta=drag.axis==='x'?(e.clientX-drag.start)*W/rect.width*model.xMax/(W-L-R):(drag.start-e.clientY)*H/rect.height*model.yMax/(H-T-B);
    const next=Math.max(-3,Math.min(3,Math.round(drag.value+delta)));if(next!==(shifts[drag.id]??0))set(drag.id,next);
  });
  const end=()=>{drag=undefined;};chart.addEventListener('pointerup',end);chart.addEventListener('pointercancel',end);
  root.replaceChildren(html('p',model.note),chart,controls,reset,marks,summary,details);draw();
  return {read:()=>({...shifts}),readPoint:()=>annotation?{...annotation}:undefined};
}
