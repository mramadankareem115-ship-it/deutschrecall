import type { Word } from './types';
import type { ReviewLogEntry, StoredCard, WordMeta } from './progress';
import { shiftDayKey } from './day';
import { wordStatus, type WordStatus } from './queue';
import { CARD_TYPES } from './progress';
import { cardKey } from './srs';

/** Consecutive study days ending today (or yesterday, if nothing done yet today). */
export function streak(logs: ReviewLogEntry[], todayKey: string): number {
  const days = new Set(logs.map((l) => l.day));
  let d = days.has(todayKey) ? todayKey : shiftDayKey(todayKey, -1);
  let n = 0;
  while (days.has(d)) {
    n++;
    d = shiftDayKey(d, -1);
  }
  return n;
}

export function reviewsPerDay(logs: ReviewLogEntry[], todayKey: string, days = 30) {
  const counts = new Map<string, { total: number; again: number }>();
  for (const l of logs) {
    const c = counts.get(l.day) ?? { total: 0, again: 0 };
    c.total++;
    if (l.rating === 1) c.again++;
    counts.set(l.day, c);
  }
  const out: { day: string; total: number; again: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = shiftDayKey(todayKey, -i);
    out.push({ day, ...(counts.get(day) ?? { total: 0, again: 0 }) });
  }
  return out;
}

export function statusCounts(words: Word[], cards: Map<string, StoredCard>, meta: Map<string, WordMeta>) {
  const c: Record<WordStatus, number> = { new: 0, learning: 0, review: 0, known: 0, suspended: 0 };
  for (const w of words) c[wordStatus(w, cards, meta.get(w.id))]++;
  return c;
}

export function perTestProgress(words: Word[], cards: Map<string, StoredCard>, meta: Map<string, WordMeta>) {
  const out: { test: number; total: number; known: number; studied: number }[] = [];
  const all = [...new Set(words.flatMap((w) => w.tests))].sort((a, b) => a - b);
  for (const t of all) {
    const ws = words.filter((w) => w.tests.includes(t));
    let known = 0, studied = 0;
    for (const w of ws) {
      const s = wordStatus(w, cards, meta.get(w.id));
      if (s === 'known') known++;
      if (s === 'known' || s === 'review' || s === 'learning') studied++;
    }
    out.push({ test: t, total: ws.length, known, studied });
  }
  return out;
}

export function hardestWords(words: Word[], cards: Map<string, StoredCard>, limit = 20) {
  return words
    .map((w) => {
      let lapses = 0, reps = 0;
      for (const t of CARD_TYPES) {
        const c = cards.get(cardKey(w.id, t));
        if (c) { lapses += c.lapses; reps += c.reps; }
      }
      return { word: w, lapses, reps };
    })
    .filter((x) => x.lapses > 0)
    .sort((a, b) => b.lapses - a.lapses || b.reps - a.reps)
    .slice(0, limit);
}
