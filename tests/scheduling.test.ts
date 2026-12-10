import { describe, expect, it } from 'vitest';
import { parseCsv } from '../src/lib/csv';
import { DEFAULT_SETTINGS, type ReviewLogEntry, type Settings, type StoredCard, type WordMeta } from '../src/lib/progress';
import { buildQueue, countToday, pickNext, wordStatus } from '../src/lib/queue';
import { answer, cardKey, formatInterval, knownCard, makeScheduler, previewAll, Rating, State } from '../src/lib/srs';
import { studyDay } from '../src/lib/day';

const H = 'id,lemma,article,plural,part_of_speech,arabic,english,example_de,level,sources,review_status,priority';
const words = parseCsv(
  [
    H,
    'DR-1,Tee,der,Tees,noun,شاي,tea,Ich trinke Tee.,A1,A1 Lesen Test 1 / Q1,unassessed,normal',
    'DR-2,Kaffee,der,Kaffees,noun,قهوة,coffee,Ich trinke Kaffee.,A1,A1 Lesen Test 1 / Q1; A1 Lesen Test 2 / Q1; A1 Lesen Test 3 / Q1,unassessed,normal',
    'DR-3,essen,,,verb,يأكل,to eat,Ich esse.,A1,A1 Lesen Test 1 / Q1; A1 Lesen Test 2 / Q1,unassessed,normal',
    'DR-4,Brot,das,Brote,noun,خبز,bread,Wir kaufen Brot.,A1,A1 Lesen Test 1 / Q1,unassessed,high',
    'DR-5,Ferien,die,Ferien,plural noun,عطلة,holidays,In den Ferien.,A1,A1 Lesen Test 1 / Q1,unassessed,low',
  ].join('\n'),
).words;

const MIN = 60_000, DAY = 86_400_000;
const NOW = Date.UTC(2026, 2, 10, 8); // 10:00 Cairo
const s: Settings = { ...DEFAULT_SETTINGS, cardTypes: { meaning: true, reverse: false, article: false, typing: false } };
const f = makeScheduler(s, false);
const day = studyDay(NOW, s.timeZone, s.rolloverHour);

function q(cards = new Map<string, StoredCard>(), meta = new Map<string, WordMeta>(), logs: ReviewLogEntry[] = [], settings = s, now = NOW) {
  const d = studyDay(now, settings.timeZone, settings.rolloverHour);
  return buildQueue({ words, cards, meta, settings, today: countToday(logs, d.key), now, dayEnd: d.end });
}

describe('FSRS answers and button intervals', () => {
  it('new card follows learning steps 1m / 10m', () => {
    const p = previewAll(f, null, 'DR-1', 'meaning', NOW);
    expect(p[Rating.Again].due - NOW).toBe(1 * MIN);
    expect(p[Rating.Good].due - NOW).toBe(10 * MIN);
    expect(p[Rating.Good].state).toBe(State.Learning);
    expect(p[Rating.Easy].state).toBe(State.Review);
    expect(p[Rating.Easy].due - NOW).toBeGreaterThanOrEqual(DAY);
  });
  it('graduates after the last step, and a lapse goes to relearning', () => {
    let c = answer(f, null, 'DR-1', 'meaning', Rating.Good, NOW);
    c = answer(f, c, 'DR-1', 'meaning', Rating.Good, NOW + 10 * MIN);
    expect(c.state).toBe(State.Review);
    expect(c.scheduled_days).toBeGreaterThanOrEqual(1);
    const later = c.due;
    c = answer(f, c, 'DR-1', 'meaning', Rating.Again, later);
    expect(c.state).toBe(State.Relearning);
    expect(c.lapses).toBe(1);
    expect(c.due - later).toBe(10 * MIN);
  });
  it('intervals grow with Good answers', () => {
    let c = answer(f, null, 'DR-1', 'meaning', Rating.Easy, NOW);
    const first = c.scheduled_days;
    c = answer(f, c, 'DR-1', 'meaning', Rating.Good, c.due);
    expect(c.scheduled_days).toBeGreaterThan(first);
  });
  it('formats intervals like Anki', () => {
    expect(formatInterval(30_000)).toBe('<1m');
    expect(formatInterval(10 * MIN)).toBe('10m');
    expect(formatInterval(3 * DAY)).toBe('3d');
    expect(formatInterval(45 * DAY)).toBe('1.5mo');
    expect(formatInterval(400 * DAY)).toBe('1.1y');
  });
  it('known words get a long first interval (+0–40%)', () => {
    for (const j of [0, 0.5, 0.999]) {
      const c = knownCard(f, 'DR-1', 'meaning', NOW, 21, j);
      expect(c.state).toBe(State.Review);
      expect(c.scheduled_days).toBeGreaterThanOrEqual(21);
      expect(c.scheduled_days).toBeLessThanOrEqual(30);
      expect(wordStatus(words[0], new Map([[c.key, c]]))).toBe('known');
      expect(c.due).toBe(NOW + c.scheduled_days * DAY);
    }
  });
});

describe('daily queue', () => {
  it('orders new cards by priority, then frequency, then id', () => {
    expect(q().newCards.map((i) => i.wordId)).toEqual(['DR-4', 'DR-2', 'DR-3', 'DR-1', 'DR-5']);
  });
  it('triaged "don\'t know" words come before unsorted ones of the same priority', () => {
    const meta = new Map<string, WordMeta>([['DR-1', { id: 'DR-1', status: 'unknown' }]]);
    expect(q(undefined, meta).newCards.map((i) => i.wordId)).toEqual(['DR-4', 'DR-1', 'DR-2', 'DR-3', 'DR-5']);
    const onlySorted = { ...s, includeUnsorted: false };
    expect(q(undefined, meta, [], onlySorted).newCards.map((i) => i.wordId)).toEqual(['DR-1']);
  });
  it('respects the daily new limit, counting new cards already done today', () => {
    const logs = [{ day: day.key, prevState: State.New, wordId: 'DR-9' } as ReviewLogEntry];
    const r = q(undefined, undefined, logs, { ...s, newPerDay: 3 });
    expect(r.newCards).toHaveLength(2);
    expect(r.newAvailable).toBe(3);
  });
  it('skips suspended words', () => {
    const meta = new Map<string, WordMeta>([['DR-4', { id: 'DR-4', status: 'unassessed', suspended: true }]]);
    expect(q(undefined, meta).newCards.map((i) => i.wordId)).not.toContain('DR-4');
  });
  it('due reviews are capped by the daily review limit', () => {
    const cards = new Map<string, StoredCard>();
    for (const w of words) {
      const c = knownCard(f, w.id, 'meaning', NOW - 30 * DAY, 21, 0.5);
      cards.set(c.key, c);
    }
    const logs = [{ day: day.key, prevState: State.Review, wordId: 'DR-9' } as ReviewLogEntry];
    const r = q(cards, undefined, logs, { ...s, maxReviewsPerDay: 3 });
    expect(r.reviews).toHaveLength(2);
    expect(r.reviewsOverLimit).toBe(3);
    expect(r.newCards).toHaveLength(0);
  });
  it('review cards due before the 4am rollover count as due today', () => {
    const c = { ...knownCard(f, 'DR-1', 'meaning', NOW, 21, 0.5), due: day.end - MIN };
    const c2 = { ...knownCard(f, 'DR-2', 'meaning', NOW, 21, 0.5), key: cardKey('DR-2', 'meaning'), wordId: 'DR-2', due: day.end + MIN };
    const r = q(new Map([[c.key, c], [c2.key, c2]]));
    expect(r.reviews.map((i) => i.wordId)).toEqual(['DR-1']);
  });
  it('learning cards are due by the minute; later ones wait', () => {
    const c = answer(f, null, 'DR-1', 'meaning', Rating.Good, NOW); // due in 10m
    const cards = new Map([[c.key, c]]);
    expect(q(cards).learningDue).toHaveLength(0);
    expect(q(cards).learningLater).toHaveLength(1);
    expect(q(cards, undefined, [], s, NOW + 10 * MIN).learningDue).toHaveLength(1);
  });
  it('buries new sibling cards of a word studied today', () => {
    const all = { ...s, cardTypes: { meaning: true, reverse: true, article: true, typing: false } };
    const r = q(undefined, undefined, [], all);
    // one new card per word
    expect(r.newCards.map((i) => `${i.wordId}:${i.type}`)).toEqual(['DR-4:meaning', 'DR-2:meaning', 'DR-3:meaning', 'DR-1:meaning', 'DR-5:meaning']);
    const c = answer(f, null, 'DR-4', 'meaning', Rating.Easy, NOW);
    const logs = [{ day: day.key, prevState: State.New, wordId: 'DR-4' } as ReviewLogEntry];
    expect(q(new Map([[c.key, c]]), undefined, logs, all).newCards.map((i) => i.wordId)).not.toContain('DR-4');
    // next day the article card for Brot appears (plural nouns get no article drill)
    const tomorrow = NOW + DAY;
    const r2 = q(new Map([[c.key, c]]), undefined, logs, all, tomorrow);
    expect(r2.newCards.find((i) => i.wordId === 'DR-4')?.type).toBe('article');
    expect(r2.newCards.some((i) => i.wordId === 'DR-5' && i.type === 'article')).toBe(false);
  });
  it('pickNext: learning first, then spreads new cards among reviews', () => {
    const r = { learningDue: [], learningLater: [], reviews: [1, 2, 3, 4].map((n) => ({ wordId: `R${n}`, type: 'meaning' as const, card: null })), newCards: [{ wordId: 'N1', type: 'meaning' as const, card: null }, { wordId: 'N2', type: 'meaning' as const, card: null }], reviewsOverLimit: 0, newAvailable: 0 };
    expect(pickNext(r, NOW, 0)?.wordId).toBe('R1');
    expect(pickNext(r, NOW, 2)?.wordId).toBe('N1');
  });
});

describe('word status', () => {
  it('new → learning → review → known', () => {
    const cards = new Map<string, StoredCard>();
    const w = words[0];
    expect(wordStatus(w, cards)).toBe('new');
    let c = answer(f, null, w.id, 'meaning', Rating.Good, NOW);
    cards.set(c.key, c);
    expect(wordStatus(w, cards)).toBe('learning');
    c = answer(f, c, w.id, 'meaning', Rating.Good, NOW + 10 * MIN);
    cards.set(c.key, c);
    expect(wordStatus(w, cards)).toBe('review');
    cards.set(c.key, knownCard(f, w.id, 'meaning', NOW, 30, 0.5));
    expect(wordStatus(w, cards)).toBe('known');
    expect(wordStatus(w, cards, { id: w.id, status: 'known', suspended: true })).toBe('suspended');
  });
});
