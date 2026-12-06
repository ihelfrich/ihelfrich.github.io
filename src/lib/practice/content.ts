import { z } from 'zod';
import { activitySchema, checkRubric } from './structured.ts';
import { contentRevision } from './revision.ts';

const text = z.string().min(1).refine(value => value.trim().length > 0);
const base = z.object({
  id: text, course: text, family: text, unit: z.number().int().positive(),
  topic: text, prompt: text, explanation: text, version: text,
}).passthrough();
const part = z.object({
  id: text, prompt: text, answer: z.number(), tolerance: z.number().nonnegative(),
  points: z.number().positive(), explanation: text,
}).passthrough();

export const legacyItemSchema = z.discriminatedUnion('format', [
  base.extend({ format: z.literal('choice'), options: z.array(text).min(2), answerIndex: z.number().int().nonnegative() }),
  base.extend({ format: z.literal('numeric'), answer: z.number(), tolerance: z.number().nonnegative() }),
  base.extend({ format: z.literal('structured'), activity: activitySchema, key: z.record(text,z.object({
    answer: z.union([text,z.number(),z.array(text),z.record(text,z.number()),z.object({x:z.number(),y:z.number(),label:text})]), explanation: text,
    points: z.number().int().positive().optional(), tolerance: z.number().nonnegative().optional(),
  })) }),
  base.extend({ format: z.literal('multipart'), parts: z.array(part).min(1) }),
]).superRefine((item, ctx) => {
  if (item.format === 'structured') {
    try { checkRubric(item); } catch (error) { ctx.addIssue({code:'custom',message:String(error)}); }
  }
  if (item.format === 'choice' && (item.answerIndex >= item.options.length || new Set(item.options).size !== item.options.length))
    ctx.addIssue({ code: 'custom', message: 'Invalid choice options or key' });
});

export const teachingSchema = z.object({
  primarySkill: text, secondarySkills: z.array(text), cedTopic: text,
  misconceptions: z.array(text), hintLadder: z.tuple([text, text, text]),
  distractorRationales: z.array(z.object({ field:text.optional(), option: text, misconception: text, explanation: text })),
  expectedSeconds: z.number().int().positive(), difficultyPrior: z.number().min(1).max(5),
  workedSolution: z.array(text), author: text, reviewedOn: z.iso.date(),
  sources: z.array(z.object({ title: text, url: z.url(), vintage: text })),
});
export const editionSchema = z.object({
  schemaVersion: z.literal(1), itemId: text, revision: z.string().regex(/^[a-f0-9]{64}$/),
  bankVersion: text, status: z.enum(['legacy', 'draft', 'reviewed', 'published']),
  original: legacyItemSchema, teaching: teachingSchema.optional(),
}).superRefine((edition, ctx) => {
  if (edition.original.id !== edition.itemId || edition.original.version !== edition.bankVersion)
    ctx.addIssue({ code: 'custom', message: 'Edition identity differs from source' });
  if (edition.status === 'published' && !edition.teaching)
    ctx.addIssue({ code: 'custom', message: 'Reviewed teaching assets are required for publication' });
});
export type Edition = z.infer<typeof editionSchema>;

export async function migrateLegacyItem(original: z.infer<typeof legacyItemSchema>): Promise<Edition> {
  // Keep the source snapshot intact even when the current release supplies teaching assets.
  legacyItemSchema.parse(original);
  return { schemaVersion: 1, itemId: original.id, bankVersion: original.version, status: original.teaching?'reviewed':'legacy',
    ...(original.teaching?{teaching:teachingSchema.parse(original.teaching)}:{}),
    revision: await contentRevision(original), original };
}

export async function loadEdition(raw: unknown): Promise<Edition> {
  const data = editionSchema.parse(raw);
  if (await contentRevision(data.original, data.teaching) !== data.revision)
    throw new Error('Content hash mismatch for ' + data.itemId);
  return data;
}
