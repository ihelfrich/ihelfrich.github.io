import { legacyFamilySkill } from './macro-skills.ts';

const day = 86_400_000;
export type Confidence = 'guess' | 'unsure' | 'sure';
export interface Observation {
  eventId: string; presentationId: string; itemId: string; skill: string; context: string;
  received: number; score: number; hints: number; confidence?: Confidence | null;
}
export interface SkillState {
  skill: string; responses: number; correctUnassisted: number; contexts: Set<string>;
  variants: Set<string>; alpha: number; beta: number; stabilityDays: number; last: number; due: number;
  confidence: Record<Confidence, { count: number; credit: number }>;
}
export function classifyItem(item: { course: string; family: string; primarySkill?: string; contextId?: string }) {
  const skill = item.primarySkill ?? (item.course === 'ap-macro' ? legacyFamilySkill[item.family] : undefined) ?? item.family;
  return { skill: item.course + ':' + skill, context: item.contextId ?? item.family };
}
export function estimate(state: SkillState) { return state.alpha / (state.alpha + state.beta); }
export function skillStatus(state?: SkillState, now = Date.now()) {
  if (!state) return 'Not started';
  if (state.correctUnassisted >= 3 && state.variants.size >= 3 && state.contexts.size >= 2 &&
      estimate(state) >= .75 && now <= state.due) return 'Mastered';
  return state.correctUnassisted >= 2 ? 'Practiced' : 'Learning';
}
function newSkill(skill: string): SkillState {
  return { skill, responses: 0, correctUnassisted: 0, contexts: new Set(), variants: new Set(),
    alpha: 1, beta: 1, stabilityDays: 1, last: 0, due: 0,
    confidence: { guess:{count:0,credit:0}, unsure:{count:0,credit:0}, sure:{count:0,credit:0} } };
}
export function summarizeLearning(events: readonly Observation[]) {
  const states = new Map<string, SkillState>();
  const seen = new Set<string>(), presentations = new Set<string>();
  for (const e of [...events].sort((a,b) => a.received - b.received || a.eventId.localeCompare(b.eventId))) {
    if (seen.has(e.eventId) || presentations.has(e.presentationId)) continue;
    if (!Number.isFinite(e.score) || e.score<0 || e.score>1 || !Number.isFinite(e.received) ||
        !Number.isInteger(e.hints) || e.hints<0) throw new Error('Invalid observation: '+e.eventId);
    seen.add(e.eventId); presentations.add(e.presentationId);
    const state = states.get(e.skill) ?? newSkill(e.skill);
    states.set(e.skill,state);
    const gap = state.responses ? Math.max(0,(e.received-state.last)/day) : 0;
    const retention = Math.exp(-gap/60);
    const creditWeight = e.hints>0 ? .35 : 1;
    state.alpha = 1 + (state.alpha-1)*retention + creditWeight*e.score;
    state.beta = 1 + (state.beta-1)*retention + (1-e.score);
    state.responses++; state.last=e.received;
    if (e.confidence) { state.confidence[e.confidence].count++; state.confidence[e.confidence].credit+=e.score; }
    const independent = e.score===1 && e.hints===0;
    if (independent) {
      state.correctUnassisted++; state.variants.add(e.itemId); state.contexts.add(e.context);
      state.stabilityDays = Math.min(45,state.stabilityDays*(gap>=.75*state.stabilityDays?2:1.12));
    } else state.stabilityDays = Math.max(.25,state.stabilityDays*(e.score===0?.35:.75));
    state.due = e.received + state.stabilityDays*day;
  }
  return states;
}
export function recommendReview(states: Iterable<SkillState>, now: number, limit=10) {
  return [...states].filter(s=>s.due<=now).sort((a,b)=>{
    const priority = (s: SkillState) => (now-s.due)/(s.stabilityDays*day) + 1-estimate(s);
    return priority(b)-priority(a) || a.skill.localeCompare(b.skill);
  }).slice(0,limit);
}
export function interleave<T extends { skill: string }>(candidates: readonly T[], count: number) {
  const groups = new Map<string,T[]>();
  for (const candidate of candidates) {
    const group=groups.get(candidate.skill) ?? [];
    group.push(candidate);groups.set(candidate.skill,group);
  }
  const result:T[]=[];
  for(let i=0;result.length<count && groups.size;i++) {
    for(const [skill,items] of groups) {
      if(result.length===count)break;
      result.push(items[i]);
      if(i+1===items.length)groups.delete(skill);
    }
  }
  return result;
}

// Keep the existing selector's scoring and randomization within the available group.
// An adaptive practice session may repeat a skill; in mixed mode exhaust other
// available skills at the same exposure count before returning to it.
export function mixedPracticePool<T extends {id:string;course:string;family:string;primarySkill?:string}>(
  bank:readonly T[], answered:readonly {itemId:string}[],
):T[] {
  const byId=new Map(bank.map(item=>[item.id,item]));
  const seen=new Set<string>(),counts=new Map<string,number>();
  let last='';
  for(const response of answered){
    const item=byId.get(response.itemId);if(!item)continue;
    seen.add(item.id);last=classifyItem(item).skill;counts.set(last,(counts.get(last)??0)+1);
  }
  let remaining=bank.filter(item=>!seen.has(item.id));
  if(remaining.some(item=>classifyItem(item).skill!==last))remaining=remaining.filter(item=>classifyItem(item).skill!==last);
  const minimum=remaining.reduce((n,q)=>Math.min(n,counts.get(classifyItem(q).skill)??0),Infinity);
  return remaining.filter(q=>(counts.get(classifyItem(q).skill)??0)===minimum);
}
