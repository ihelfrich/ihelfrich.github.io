/** Quantities are divisible. All schedules here describe original hypothetical markets. */
export const microModels = {
  costs: {title:'A print shop’s cost curves', control:'Fixed overhead schedule', x:'Print runs per day', y:'Dollars per run', xMax:16, yMax:60},
  welfare: {title:'Who pays the ticket tax?', control:'Ticket tax schedule', x:'Tickets per hour', y:'Dollars per ticket', xMax:40, yMax:48},
  externality: {title:'The dye works downstream', control:'External damage schedule', x:'Batches per day', y:'Dollars per batch', xMax:48, yMax:60},
  monopoly: {title:'One publisher sets the price', control:'Marginal cost schedule', x:'Books per hour', y:'Dollars per book', xMax:30, yMax:64}
} as const;
export type MicroModel = keyof typeof microModels;
export type Coordinates = {x:number;y:number};
export type PlottedPoint = Coordinates & {label:string};
export type Schedule = {label:string; equation:string; value:(q:number)=>number};
type Region = {label:string;vertices:Coordinates[]};
type Outcome = {description:string;schedules:Schedule[]; observations: {label:string;value:number;unit:string}[];
  regions:Region[];point:Coordinates;pointName:string};
const xy=(x:number,y:number)=>({x,y});
const schedule=(label:string,equation:string,value:(q:number)=>number)=>({label,equation,value});
const measure=(label:string,value:number,unit:string)=>({label,value,unit});
export const displayNumber=(v:number)=>Number(v.toFixed(3)).toString();
export function microOutcome(model:MicroModel,setting:number):Outcome{
  if(!Number.isInteger(setting)||setting<0||setting>6)throw new RangeError('Choose a schedule from 0 to 6.');
  if(model==='costs'){
    const q=7+setting, fixed=q*q*(q/3-2);
    const fixedExact=q*q*(q-6)%3===0?displayNumber(fixed):String(q*q*(q-6))+'/3';
    const avc=(x:number)=>12-2*x+x*x/6, mc=(x:number)=>12-4*x+x*x/2;
    return {description:'The shop pays $'+fixedExact+' in fixed overhead each day. Variable cost for q runs is 12q − 2q² + q³/6 dollars. Average costs are defined only at positive output.',
      schedules:[schedule('MC','12 − 4q + q²/2',mc),schedule('AVC','12 − 2q + q²/6',avc),schedule('ATC','('+fixedExact+') / q + AVC',x=>x>0?fixed/x+avc(x):NaN)],
      point:xy(q,mc(q)),pointName:'Minimum ATC',regions:[],
      observations:[measure('Output minimizing ATC',q,'runs/day'),measure('Break-even price',mc(q),'$/run'),measure('Shutdown threshold',avc(6),'$/run')]};
  }
  if(model==='welfare'){
    const t=2*setting,q=(44-4-t)/2,pb=44-q,ps=4+q;
    return {description:'The city collects $'+t+' per ticket from the seller. Every ticket is identical and every mutually acceptable trade takes place. Demand gives the buyer’s price and supply gives the seller’s net receipt.',
      schedules:[schedule('Demand','44 − q',x=>44-x),schedule('Supply','4 + q',x=>4+x),schedule('Supply with tax',String(4+t)+' + q',x=>4+t+x)],
      point:xy(q,pb),pointName:'Buyer price at traded quantity',
      regions:[{label:'Consumer surplus',vertices:[xy(0,44),xy(q,pb),xy(0,pb)]},{label:'Producer surplus',vertices:[xy(0,4),xy(q,ps),xy(0,ps)]},
       {label:'Tax revenue',vertices:[xy(0,ps),xy(q,ps),xy(q,pb),xy(0,pb)]},{label:'Deadweight loss',vertices:[xy(q,ps),xy(20,24),xy(q,pb)]}],
      observations:[measure('Tickets sold',q,'tickets/hour'),measure('Buyer price',pb,'$/ticket'),measure('Seller receipt',ps,'$/ticket'),measure('Consumer surplus',q*(44-pb)/2,'$/hour'),measure('Producer surplus',q*(ps-4)/2,'$/hour'),measure('Tax revenue',t*q,'$/hour'),measure('Deadweight loss',(20-q)*t/2,'$/hour')]};
  }
  if(model==='externality'){
    const damage=2*(setting+1),q=(52-4-damage)/2,price=52-q;
    return {description:'Each batch imposes $'+damage+' of damage on downstream residents. Producers and buyers are price takers. There are no other spillovers, and damage per batch is constant.',
      schedules:[schedule('Marginal benefit','52 − q',x=>52-x),schedule('Private marginal cost','4 + q',x=>4+x),schedule('Social marginal cost',String(4+damage)+' + q',x=>4+damage+x)],
      point:xy(q,price),pointName:'Efficient output and marginal benefit',
      regions:[{label:'Loss from excess production',vertices:[xy(q,price),xy(24,28),xy(24,28+damage)]}],
      observations:[measure('Unregulated output',24,'batches/day'),measure('Efficient output',q,'batches/day'),measure('Corrective tax',damage,'$/batch'),measure('Loss from excess production',(24-q)*damage/2,'$/day')]};
  }
  const mc=4+2*setting,q=(60-mc)/4,p=60-2*q,qEff=(60-mc)/2;
  return {description:'A single publisher must charge all readers the same price. Demand is linear and the marginal cost of printing another book is $'+mc+'. Fixed costs are sunk and the publisher operates.',
    schedules:[schedule('Demand','60 − 2q',x=>60-2*x),schedule('Marginal revenue','60 − 4q',x=>60-4*x),schedule('Marginal cost',String(mc),()=>mc)],
    point:xy(q,p),pointName:'Monopoly output and price',
    regions:[{label:'Lost gains from trade',vertices:[xy(q,mc),xy(q,p),xy(qEff,mc)]}],
    observations:[measure('Monopoly sales',q,'books/hour'),measure('Monopoly price',p,'$/book'),measure('Marginal revenue at chosen output',mc,'$/book'),measure('Efficient output',qEff,'books/hour'),measure('Lost gains from trade',(qEff-q)*(p-mc)/2,'$/hour')]};
}
