import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { diffWords, hiddenProgressIds } from '../src/lib/merge';

const H = 'id,lemma,article,plural,part_of_speech,arabic,english,example_de,level,sources,review_status,priority';
const row = (id: string, lemma: string, en = 'x', src = 'A1 Lesen Test 1 / Q1') =>
  `${id},${lemma},,,verb,ع,${en},Satz.,A1,${src},unassessed,normal`;

describe('diffWords (merge by id)', () => {
  const v10 = parseCsv([H, row('DR-1', 'essen'), row('DR-2', 'trinken'), row('DR-3', 'gehen')].join('\n')).words;
  const v11 = parseCsv(
    [H, row('DR-1', 'essen'), row('DR-2', 'trinken', 'to drink'), row('DR-4', 'laufen'), row('DR-3', 'gehen', 'x', 'A1 Lesen Test 2 / Q3')]
      .filter((_, i) => i !== 4)
      .join('\n'),
  ).words;

  it('finds new, changed and removed ids', () => {
    const d = diffWords(v10, v11);
    expect(d.added.map((w) => w.id)).toEqual(['DR-4']);
    expect(d.removed.map((w) => w.id)).toEqual(['DR-3']);
    expect(d.changed.map((c) => [c.after.id, c.fields])).toEqual([['DR-2', ['english']]]);
    expect(d.unchanged).toBe(1);
  });
  it('detects source changes', () => {
    const v12 = parseCsv([H, row('DR-1', 'essen', 'x', 'A1 Lesen Test 2 / Q3')].join('\n')).words;
    expect(diffWords(v10.slice(0, 1), v12).changed[0].fields).toEqual(['sources']);
  });
  it('progress for removed ids is hidden, not deleted', () => {
    expect(hiddenProgressIds(v11, ['DR-1', 'DR-3', 'DR-3', 'DR-9'])).toEqual(['DR-3', 'DR-9']);
  });
});
