import { z } from 'zod';
import { models } from '../../../packages/practice-graphs/models.ts';

const id=z.string().regex(/^[a-z][a-z0-9-]*$/);
const options=z.array(z.object({id,label:z.string().min(1)})).min(2).refine(a=>new Set(a.map(o=>o.id)).size===a.length);
const common={id,label:z.string().min(1)};
export const fieldSchema=z.discriminatedUnion('kind',[
  z.object({...common,kind:z.literal('select'),options}),
  z.object({...common,kind:z.literal('multi'),options}),
  z.object({...common,kind:z.literal('order'),options}),
  z.object({...common,kind:z.literal('number'),unit:z.string().min(1)}),
  z.object({...common,kind:z.literal('plot-point'),model:z.enum(['costs','welfare','externality','monopoly']),setting:z.number().int().min(0).max(6)}),
  z.object({...common,kind:z.literal('graph'),model:z.string().refine(k=>Object.hasOwn(models,k))}),
]);
export const activitySchema=z.object({
  kind:z.enum(['multi-select','sequence','direction-grid','table-completion','graph-shift','scenario-cluster','error-spotting','comparison','point-placement']),
  fields:z.array(fieldSchema).min(1).max(15).refine(a=>new Set(a.map(f=>f.id)).size===a.length),
});
export type Field=z.infer<typeof fieldSchema>;
export type Activity=z.infer<typeof activitySchema>;
export * from './structured-core.ts';
import {fits,type StructuredItem} from './structured-core.ts';
export function checkRubric(item:StructuredItem){
  activitySchema.parse(item.activity);
  if(Object.keys(item.key).length!==item.activity.fields.length)throw new Error('Rubric fields do not match activity.');
  for(const f of item.activity.fields){
    const k=item.key[f.id];
    if(!k||!fits(f,k.answer)||!k.explanation.trim()||!Number.isInteger(k.points??1)||(k.points??1)<1||
      ((f.kind==='number'||f.kind==='plot-point')&&(!Number.isFinite(k.tolerance)||Number(k.tolerance)<0)))throw new Error('Invalid rubric for '+f.id);
  }
}
