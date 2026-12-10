import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { MASTER_CSV_PATH } from '../src/lib/master';
import { effectiveBreakdown, joinsToWord } from '../src/lib/breakdowns';
import type { Breakdown, BreakdownEdit } from '../src/lib/progress';

const words = parseCsv(readFileSync(MASTER_CSV_PATH, 'utf8')).words;
const byId = new Map(words.map((w) => [w.id, w]));
const breakdowns: Record<string, Breakdown> = JSON.parse(readFileSync('data/breakdowns.json', 'utf8'));
const entries = Object.entries(breakdowns);

describe('generated breakdowns', () => {
  it('has a breakdown for a few hundred words, keyed by existing card ids', () => {
    expect(entries.length).toBeGreaterThan(400);
    for (const [id] of entries) expect(byId.has(id), id).toBe(true);
  });

  it.each(entries.map(([id, b]) => [`${id} ${byId.get(id)?.lemma}`, id, b] as const))(
    '%s: parts join back into the word (ignoring case and linking letters)',
    (_, id, b) => {
      const w = byId.get(id)!;
      expect(b.parts.length).toBeGreaterThanOrEqual(2);
      expect(joinsToWord(w.lemma, b.parts)).toBe(true);
    },
  );

  it('every part has a meaning; linking letters are marked; links point to real cards', () => {
    for (const [id, b] of entries) {
      for (const p of b.parts) {
        if (p.type === 'linking') {
          expect(p.note).toBe('linking letter, no meaning');
          expect(['s', 'n', 'es', 'en', 'er', 'e']).toContain(p.part);
          continue;
        }
        expect(p.arabic, `${id} ${p.part}`).toBeTruthy();
        expect(p.english, `${id} ${p.part}`).toBeTruthy();
        if (p.link) {
          expect(byId.has(p.link)).toBe(true);
          expect(p.link).not.toBe(id);
        }
      }
    }
  });

  it('compound nouns: the last part has the word\'s article, and the rule says so', () => {
    for (const [id, b] of entries) {
      const w = byId.get(id)!;
      if (w.pos !== 'noun' && w.pos !== 'plural noun') continue;
      const last = [...b.parts].reverse().find((p) => p.type !== 'linking')!;
      const article = w.genders.join(' / ');
      expect(last.article, w.lemma).toBe(article);
      expect(b.rule).toBe(`The last part decides the article: ${last.article} ${last.part} → ${article} ${w.lemma}.`);
    }
  });

  it('verbs say whether the prefix is separable', () => {
    const verb = (lemma: string) => breakdowns[words.find((w) => w.lemma === lemma)!.id];
    expect(verb('anrufen')).toMatchObject({ kind: 'verb', separable: true });
    expect(verb('ausprobieren').separable).toBe(true);
    expect(verb('bestellen').separable).toBe(false);
  });

  it('matches the examples from the spec', () => {
    const get = (lemma: string) => breakdowns[words.find((w) => w.lemma === lemma)!.id].parts;
    expect(get('Einzimmerwohnung').map((p) => p.part)).toEqual(['ein', 'Zimmer', 'Wohnung']);
    expect(get('Öffnungszeit').map((p) => [p.part, p.type ?? ''])).toEqual([['Öffnung', ''], ['s', 'linking'], ['Zeit', '']]);
    expect(get('rauchfrei').map((p) => p.part)).toEqual(['Rauch', 'frei']);
    expect(get('Einzimmerwohnung')[1]).toMatchObject({ part: 'Zimmer', article: 'das', arabic: 'غرفة', english: 'room' });
  });

  it('skips expressions, simple words, old compounds and loanwords', () => {
    for (const lemma of ['es gibt', 'zu Hause', 'Frühstück', 'Computer', 'Tee', 'essen']) {
      const w = words.find((x) => x.lemma === lemma);
      if (w) expect(breakdowns[w.id], lemma).toBeUndefined();
    }
  });
});

describe('joinsToWord', () => {
  it('ignores case, hyphens and linking letters', () => {
    expect(joinsToWord('Öffnungszeit', [{ part: 'Öffnung' }, { part: 's', type: 'linking' }, { part: 'Zeit' }])).toBe(true);
    expect(joinsToWord('3-Zimmer-Wohnung', [{ part: '3' }, { part: 'zimmer' }, { part: 'Wohnung' }])).toBe(true);
    expect(joinsToWord('Einzimmerwohnung', [{ part: 'ein' }, { part: 'Wohnung' }])).toBe(false);
  });
});

describe('user edits win over the generated file', () => {
  const gen: Record<string, Breakdown> = { 'DR-1': { kind: 'compound', parts: [{ part: 'a' }, { part: 'b' }] } };
  it('replaces, deletes, or falls back', () => {
    const edited: Breakdown = { kind: 'compound', parts: [{ part: 'ab' }] };
    const edits = new Map<string, BreakdownEdit>([
      ['DR-1', { id: 'DR-1', breakdown: edited, updatedAt: 1 }],
      ['DR-2', { id: 'DR-2', breakdown: null, updatedAt: 1 }],
    ]);
    expect(effectiveBreakdown('DR-1', gen, edits)).toBe(edited);
    expect(effectiveBreakdown('DR-2', { 'DR-2': gen['DR-1'] }, edits)).toBeNull();
    expect(effectiveBreakdown('DR-1', gen, new Map())).toBe(gen['DR-1']);
  });
});
