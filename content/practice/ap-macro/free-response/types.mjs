export const part=(ask,...criteria)=>({ask,criteria});
export const point=(criterion,model)=>({criterion,model});
export const diagram=(ask,model,shift,criterion,explanation,pointRequirement)=>({...part(ask,point(criterion,explanation)),graph:{model,shift,...(pointRequirement?{point:pointRequirement}:{})}});
export const task=(id,unit,title,scenario,parts,pitfall)=>({id,unit,title,scenario,parts,pitfall,points:parts.reduce((sum,p)=>sum+p.criteria.length,0)});
