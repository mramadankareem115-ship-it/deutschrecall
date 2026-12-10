import { describe, expect, it } from 'vitest';
import { checkTyping, highlightExample, lemmaAlternatives, normalizeQuery, searchKeys } from '../src/lib/text';
import { studyDay } from '../src/lib/day';

describe('typing check', () => {
  it('ignores case and accepts ae/oe/ue/ss', () => {
    expect(checkTyping('fruehstueck', 'Frühstück').correct).toBe(true);
    expect(checkTyping('FRÜHSTÜCK', 'Frühstück').correct).toBe(true);
    expect(checkTyping('Strasse', 'Straße').correct).toBe(true);
    expect(checkTyping('Fruhstuck', 'Frühstück').correct).toBe(false);
  });
  it('checks an optional article for nouns', () => {
    expect(checkTyping('das Frühstück', 'Frühstück', ['das'])).toMatchObject({ correct: true, articleCorrect: true });
    expect(checkTyping('der Frühstück', 'Frühstück', ['das'])).toMatchObject({ correct: true, articleCorrect: false });
    expect(checkTyping('die Fortgeschrittene', 'Fortgeschrittene', ['der', 'die']).articleCorrect).toBe(true);
  });
  it('handles alternatives and notes in lemmas', () => {
    expect(lemmaAlternatives('liebe / lieber')).toEqual(['liebe', 'lieber']);
    expect(lemmaAlternatives('an (Fahrplan)')).toEqual(['an']);
    expect(checkTyping('lieber', 'liebe / lieber').correct).toBe(true);
    expect(checkTyping('Kuehl-/Eisschrank-Kombination', 'Kühl-/Eisschrank-Kombination').correct).toBe(true);
    expect(checkTyping('Wie gehts', "Wie geht's?").correct).toBe(true);
  });
});

describe('search normalization', () => {
  const hay = searchKeys(['Mädchen', 'بنت', 'girl']);
  it.each(['mädchen', 'madchen', 'maedchen', 'MÄDCHEN', 'girl', 'بنت'])('finds %s', (q) => {
    expect(hay.includes(normalizeQuery(q))).toBe(true);
  });
  it('normalizes Arabic alef and diacritics', () => {
    expect(searchKeys(['أَكَلَ']).includes(normalizeQuery('اكل'))).toBe(true);
  });
});

describe('example highlighting', () => {
  const hits = (ex: string, lemma: string, extra: string[] = [], exact: string[] = []) =>
    highlightExample(ex, lemma, extra, exact).filter((s) => s.hit).map((s) => s.text);
  it('marks inflected forms', () => {
    expect(hits('Ich esse eine Suppe.', 'essen')).toEqual(['esse']);
    expect(hits('Möchtest du einen Saft?', 'Saft')).toEqual(['Saft']);
    expect(hits('Ich kaufe zwei Brötchen.', 'Brötchen')).toEqual(['Brötchen']);
    expect(hits('Wir essen Säfte.', 'Saft', ['Säfte'])).toEqual(['Säfte']);
  });
  it('marks irregular forms and separable prefixes', () => {
    expect(hits('Ich kann Deutsch sprechen.', 'können')).toEqual(['kann']);
    expect(hits('Er isst gern Fisch.', 'essen')).toEqual(['isst']);
    expect(hits('Ich rufe dich morgen an.', 'anrufen', ['rufen'], ['an'])).toEqual(['rufe', 'an']);
  });
});

describe('study day rollover (Africa/Cairo, 4:00)', () => {
  it('before 4am belongs to the previous day', () => {
    // 2026-03-10 01:30 UTC = 03:30 Cairo (UTC+2)
    expect(studyDay(Date.UTC(2026, 2, 10, 1, 30), 'Africa/Cairo', 4).key).toBe('2026-03-09');
    // 02:30 UTC = 04:30 Cairo
    const d = studyDay(Date.UTC(2026, 2, 10, 2, 30), 'Africa/Cairo', 4);
    expect(d.key).toBe('2026-03-10');
    expect(new Date(d.start).toISOString()).toBe('2026-03-10T02:00:00.000Z');
    expect(new Date(d.end).toISOString()).toBe('2026-03-11T02:00:00.000Z');
  });
  it('handles summer time (Cairo UTC+3 in July)', () => {
    const d = studyDay(Date.UTC(2026, 6, 1, 12), 'Africa/Cairo', 4);
    expect(new Date(d.end).toISOString()).toBe('2026-07-02T01:00:00.000Z');
  });
});
