import { canonicalJSON } from '../econ-practice/canonical-json.mjs';

export async function contentRevision(item: Record<string, unknown>, teaching?: unknown) {
  const { version: _bankVersion, revision: _previousRevision, teaching: embeddedTeaching, ...content } = item;
  teaching ??= embeddedTeaching;
  const bytes = new TextEncoder().encode(canonicalJSON(teaching ? { content, teaching } : content));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, b => b.toString(16).padStart(2, '0')).join('');
}

