import assert from 'node:assert/strict';
export function checkUnit5(id,q){
 const nums=[...q.prompt.replaceAll(',','').matchAll(/-?\d+(?:\.\d+)?/g)].map(m=>Number(m[0]));
 const expected={};
 switch(id.slice(3)){
  case 'quantity-prices':{
   const [m0,v0,m1,v1,y0,y1]=nums;expected.before=m0*v0/y0;expected.after=m1*v1/y1;
   expected.inflation=100*(m1/m0*v1/v0/(y1/y0)-1);break;
  }
  case 'quantity-velocity':{
   const [y0,y1,m0,m1]=nums;expected.before=y0/m0;expected.after=y1/m1;expected.change=expected.after-expected.before;break;
  }
  case 'primary-deficit':{
   const [stock,primary,interest]=nums;expected.deficit=primary+interest;expected.closing=stock+expected.deficit;break;
  }
  case 'debt-ratio':{
   const [debt,gdp,deficit,newGdp]=nums;
   expected.opening=100*debt/gdp;expected.closing=100*(debt+deficit)/newGdp;expected.difference=expected.closing-expected.opening;break;
  }
  case 'funds-displacement':
  case 'saving-schedule':{
   const [,b,,s,,shift]=nums,borrow=id.endsWith('displacement');
   expected.rate=(borrow?shift:-shift)/(b+s);expected.private=-b*expected.rate;
   expected.saving=expected.private+(borrow?shift:0);break;
  }
  case 'hourly-product':{
   const [q0,h0,q1,h1]=nums;expected.initial=q0/h0;expected.final=q1/h1;expected.growth=100*(q1*h0/(q0*h1)-1);break;
  }
  case 'capital-per-worker':{
   const [k0,l0,k1,l1]=nums;expected.initial=k0/l0;expected.final=k1/l1;expected.change=100*(k1*l0/(k0*l1)-1);break;
  }
  case 'investment-replacement':{
   const [k,i,d]=nums;expected.closing=(1-d/100)*k+i;expected.net=expected.closing-k;expected.wear=i-expected.net;break;
  }
  case 'phillips-infer':{
   const [s,e,un,u,du]=nums;expected.before=e+s*(un-u);expected.after=expected.before-s*du;break;
  }
  case 'treasury-accounts':{
   expected.prior=1375.5;expected.current=1695.2;expected.change=(4896.1-4439.3)-(6271.6-6134.5);break;
  }
 }
 for(const field of q.activity.fields.filter(f=>f.kind==='number')){
  assert.ok(Object.hasOwn(expected,field.id),id+' has an unverified numerical field '+field.id);
  const keyed=q.key[field.id].answer;
  assert.ok(Number.isFinite(keyed)&&Math.abs(keyed-expected[field.id])<1e-7,id+' '+field.id+' mismatch: '+keyed+' vs '+expected[field.id]);
 }
}
