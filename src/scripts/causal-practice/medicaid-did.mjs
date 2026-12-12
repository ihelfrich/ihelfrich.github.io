const root=document.querySelector('[data-medicaid-did]');
if(root){
  const $=s=>root.querySelector(s);
  let data=[],csvText='';
  const fmt=x=>Number(x).toFixed(2);
  fetch('/data/causal-practice/medicaid-expansion-did-v1.csv').then(r=>{if(!r.ok)throw Error('Could not load the hosted panel');return r.text()}).then(csv=>{
    csvText=csv;
    const [head,...lines]=csv.trim().split(/\r?\n/),keys=head.split(',');
    data=lines.map(line=>Object.fromEntries(line.split(',').map((v,i)=>[keys[i],v])));
    render();
  }).catch(e=>{$('[data-md-feedback]').textContent=e.message});
  function mean(rows,weighted){let sw=0,sy=0;for(const r of rows){const w=weighted?+r.population_weight_2013:1;sw+=w;sy+=w*(+r.mortality_rate)}return sy/sw}
  function render(){
    if(!data.length)return;
    const year=+$('[data-md-year]').value,weighted=$('[data-md-weight]').value==='weighted';
    $('[data-md-year-value]').textContent=year;
    const cell=(y,t)=>data.filter(r=>+r.year===y&&+r.treatment_2014===t),vals={};
    for(const y of [2013,year])for(const t of [0,1])vals[y+':'+t]=mean(cell(y,t),weighted);
    const dt=vals[year+':1']-vals['2013:1'],dc=vals[year+':0']-vals['2013:0'],did=dt-dc;
    $('[data-md-did]').textContent=fmt(did);
    $('[data-md-treated-change]').textContent=fmt(dt);
    $('[data-md-control-change]').textContent=fmt(dc);
    $('[data-md-count]').textContent=new Intl.NumberFormat().format(data.length/11);
    $('[data-md-feedback]').textContent=weighted?'Population weighting shifts the comparison toward larger counties. The estimate describes a different weighted contrast; it does not become causal merely because it uses population weights.':'Each county receives equal weight, so a small county counts as much as a large county. Select population weighting to see how the target population changes.';
    const means=[];for(let y=2009;y<=2019;y++)for(let t=0;t<=1;t++)means.push({y,t,v:mean(cell(y,t),weighted)});
    const W=680,H=300,L=55,R=18,T=20,B=38,x=y=>L+(y-2009)/10*(W-L-R),lo=Math.min(...means.map(d=>d.v)),hi=Math.max(...means.map(d=>d.v)),pad=(hi-lo)*.08||1,yf=v=>T+(hi+pad-v)/(hi-lo+2*pad)*(H-T-B),colors=['#537487','#d0603b'];
    let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="County mortality by year and expansion group" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#fff"/>';
    for(let i=0;i<4;i++){let value=lo-pad+(hi-lo+2*pad)*i/3,yy=yf(value);svg+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+yy+'" y2="'+yy+'" stroke="#ddd"/><text x="'+(L-8)+'" y="'+(yy+4)+'" text-anchor="end" font-size="11" fill="#445">'+value.toFixed(0)+'</text>'}
    for(let t=0;t<=1;t++){const series=means.filter(d=>d.t===t),pts=series.map(d=>x(d.y)+','+yf(d.v)).join(' ');svg+='<polyline fill="none" stroke="'+colors[t]+'" stroke-width="3" points="'+pts+'"/>';for(const d of series)svg+='<circle cx="'+x(d.y)+'" cy="'+yf(d.v)+'" r="3" fill="'+colors[t]+'"/>'}
    for(let y=2009;y<=2019;y+=2)svg+='<text x="'+x(y)+'" y="'+(H-12)+'" text-anchor="middle" font-size="11" fill="#445">'+y+'</text>';
    svg+='<text x="'+L+'" y="14" font-size="11" fill="#445">Deaths per 100,000 adults</text><text x="'+(W-175)+'" y="22" font-size="12" fill="'+colors[1]+'">● Expanded in 2014</text><text x="'+(W-175)+'" y="41" font-size="12" fill="'+colors[0]+'">● Not expanded by 2019</text></svg>';
    $('[data-md-plot]').innerHTML=svg;
  }
  $('[data-md-year]').addEventListener('input',render);
  $('[data-md-weight]').addEventListener('change',render);
  $('[data-md-reset]').addEventListener('click',()=>{$('[data-md-year]').value='2014';$('[data-md-weight]').value='unweighted';render()});
  $('[data-md-console]').addEventListener('click',()=>{
    if(!csvText)return;
    const year=+$('[data-md-year]').value,weighted=$('[data-md-weight]').value==='weighted';
    const weight=weighted?' [pweight=population_weight_2013]':'';
    const doFile=[
      '* Two-period contrast for the currently selected post year and target population.',
      'import delimited using "medicaid-expansion-did-v1.csv", clear',
      'generate post_selected = year >= '+year,
      'regress mortality_rate i.treatment_2014##i.post_selected'+weight+' if year == 2013 | year == '+year+', vce(cluster state_fips)',
      '* State-clustered uncertainty follows the policy-assignment level.',
      '* This compact classroom contrast is not the paper’s full multi-period analysis.',
      ''
    ].join('\n');
    sessionStorage.setItem('causal-practice.console.transfer',JSON.stringify({id:'medicaid-did',csvName:'medicaid-expansion-did-v1.csv',csv:csvText,doName:'medicaid-expansion-did.do',doFile}));
    location.href='/learn/econometrics-kit/Console/?practice=medicaid-did';
  });
}
