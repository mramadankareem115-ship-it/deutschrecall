import type { Word } from './types';

const COMPARED: (keyof Word)[] = [
  'lemma', 'article', 'plural', 'pos', 'arabic', 'english', 'example', 'exampleAr', 'level', 'priority', 'reviewStatus',
];
const sourcesKey = (w: Word) => w.sources.map((s) => s.raw).join('; ');

export interface CsvDiff {
  added: Word[];
  removed: Word[];
  changed: { before: Word; after: Word; fields: string[] }[];
  unchanged: number;
}

/**
 * Compare the current word list with a new CSV version by id.
 * New ids → new cards; removed ids → their progress is kept but hidden.
 */
export function diffWords(current: Word[], next: Word[]): CsvDiff {
  const cur = new Map(current.map((w) => [w.id, w]));
  const nxt = new Map(next.map((w) => [w.id, w]));
  const diff: CsvDiff = { added: [], removed: [], changed: [], unchanged: 0 };
  for (const w of next) {
    const before = cur.get(w.id);
    if (!before) {
      diff.added.push(w);
      continue;
    }
    const fields = COMPARED.filter((f) => before[f] !== w[f]).map(String);
    if (sourcesKey(before) !== sourcesKey(w)) fields.push('sources');
    if (fields.length) diff.changed.push({ before, after: w, fields });
    else diff.unchanged++;
  }
  for (const w of current) if (!nxt.has(w.id)) diff.removed.push(w);
  return diff;
}

/** Ids that have stored progress but are not in the active word list (hidden, not deleted). */
export function hiddenProgressIds(words: Word[], progressIds: Iterable<string>): string[] {
  const active = new Set(words.map((w) => w.id));
  return [...new Set(progressIds)].filter((id) => !active.has(id)).sort();
}
