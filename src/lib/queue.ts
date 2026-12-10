import type { Priority, Word } from './types';
import { isNoun } from './types';
import { CARD_TYPES, type CardType, type ReviewLogEntry, type Settings, type StoredCard, type WordMeta } from './progress';
import { cardKey, isLearning, State } from './srs';

export interface QueueItem {
  wordId: string;
  type: CardType;
  card: StoredCard | null; // null = new card
}

/** Which card types a word can produce. */
export function applicableTypes(w: Word): CardType[] {
  return CARD_TYPES.filter((t) => {
    if (t === 'article') return w.pos === 'noun' && w.genders.length === 1;
    return true;
  });
}

export function enabledTypes(w: Word, s: Settings): CardType[] {
  return applicableTypes(w).filter((t) => s.cardTypes[t]);
}

const PRIO_RANK: Record<Priority, number> = { high: 0, normal: 1, low: 2 };

export function effectivePriority(w: Word, meta?: WordMeta): Priority {
  return meta?.priority ?? w.priority;
}

/** Sort for new cards: priority (high first), then frequency (most exam appearances first), then id. */
export function compareNewOrder(a: Word, b: Word, ma?: WordMeta, mb?: WordMeta): number {
  return (
    PRIO_RANK[effectivePriority(a, ma)] - PRIO_RANK[effectivePriority(b, mb)] ||
    b.frequency - a.frequency ||
    a.id.localeCompare(b.id)
  );
}

export interface TodayCounts {
  newDone: number;
  reviewsDone: number;
  /** words that had any card answered today (for burying new siblings) */
  wordsTouched: Set<string>;
}

export function countToday(logs: ReviewLogEntry[], dayKey: string): TodayCounts {
  const c: TodayCounts = { newDone: 0, reviewsDone: 0, wordsTouched: new Set() };
  for (const l of logs) {
    if (l.day !== dayKey) continue;
    if (l.prevState === State.New) c.newDone++;
    else if (l.prevState === State.Review) c.reviewsDone++;
    c.wordsTouched.add(l.wordId);
  }
  return c;
}

export interface QueueInput {
  words: Word[];
  cards: Map<string, StoredCard>;
  meta: Map<string, WordMeta>;
  settings: Settings;
  today: TodayCounts;
  now: number;
  /** Instant the current study day ends (next rollover) */
  dayEnd: number;
}

export interface StudyQueue {
  /** Learning/relearning cards due now, earliest first */
  learningDue: QueueItem[];
  /** Learning cards due later today, earliest first */
  learningLater: QueueItem[];
  reviews: QueueItem[];
  newCards: QueueItem[];
  /** Reviews due today beyond the daily limit */
  reviewsOverLimit: number;
  /** New cards available beyond the daily limit */
  newAvailable: number;
}

/** Build today's study queue from the current progress state. Pure function. */
export function buildQueue(q: QueueInput): StudyQueue {
  const { words, cards, meta, settings, today, now, dayEnd } = q;
  const learningDue: QueueItem[] = [];
  const learningLater: QueueItem[] = [];
  const reviewsAll: QueueItem[] = [];
  const reviewWordIds = new Set<string>();
  const newPool: { w: Word; m?: WordMeta; group: number }[] = [];

  for (const w of words) {
    const m = meta.get(w.id);
    if (m?.suspended) continue;
    let hasMissing = false;
    for (const t of enabledTypes(w, settings)) {
      const c = cards.get(cardKey(w.id, t));
      if (!c || c.state === State.New) {
        hasMissing = true;
        continue;
      }
      if (isLearning(c)) {
        if (c.due <= now) learningDue.push({ wordId: w.id, type: t, card: c });
        else if (c.due < dayEnd) learningLater.push({ wordId: w.id, type: t, card: c });
        reviewWordIds.add(w.id);
      } else if (c.due < dayEnd) {
        reviewsAll.push({ wordId: w.id, type: t, card: c });
        reviewWordIds.add(w.id);
      }
    }
    if (hasMissing) {
      const status = m?.status ?? 'unassessed';
      if (status === 'unassessed' && !settings.includeUnsorted && !hasAnyCard(w, cards)) continue;
      const group = status === 'unknown' ? 0 : status === 'unassessed' ? 1 : 2;
      newPool.push({ w, m, group });
    }
  }

  learningDue.sort((a, b) => a.card!.due - b.card!.due);
  learningLater.sort((a, b) => a.card!.due - b.card!.due);
  reviewsAll.sort((a, b) => a.card!.due - b.card!.due || a.card!.key.localeCompare(b.card!.key));
  const reviewRoom = Math.max(0, settings.maxReviewsPerDay - today.reviewsDone);
  const reviews = reviewsAll.slice(0, reviewRoom);

  newPool.sort(
    (a, b) =>
      PRIO_RANK[effectivePriority(a.w, a.m)] - PRIO_RANK[effectivePriority(b.w, b.m)] ||
      a.group - b.group ||
      b.w.frequency - a.w.frequency ||
      a.w.id.localeCompare(b.w.id),
  );
  const newRoom = Math.max(0, settings.newPerDay - today.newDone);
  const newCards: QueueItem[] = [];
  let newAvailable = 0;
  for (const { w } of newPool) {
    const buried =
      settings.buryNewSiblings && (today.wordsTouched.has(w.id) || reviewWordIds.has(w.id));
    for (const t of enabledTypes(w, settings)) {
      const c = cards.get(cardKey(w.id, t));
      if (c && c.state !== State.New) continue;
      if (buried) break;
      newAvailable++;
      if (newCards.length < newRoom) newCards.push({ wordId: w.id, type: t, card: c ?? null });
      // Only one new card per word per day when burying siblings.
      if (settings.buryNewSiblings) break;
    }
  }

  return {
    learningDue,
    learningLater,
    reviews,
    newCards,
    reviewsOverLimit: reviewsAll.length - reviews.length,
    newAvailable: Math.max(0, newAvailable - newCards.length),
  };
}

function hasAnyCard(w: Word, cards: Map<string, StoredCard>) {
  return CARD_TYPES.some((t) => {
    const c = cards.get(cardKey(w.id, t));
    return c && c.state !== State.New;
  });
}

/** Learn-ahead window: if nothing else is left, show learning cards due within this many ms. */
export const LEARN_AHEAD_MS = 20 * 60_000;

/**
 * Pick the next card to show. Learning cards due now come first; then reviews and new cards
 * are interleaved so new cards are spread through the session.
 */
export function pickNext(queue: StudyQueue, now: number, reviewsSinceNew: number, exclude?: string): QueueItem | null {
  const notExcluded = (i: QueueItem) => cardKey(i.wordId, i.type) !== exclude;
  const lDue = queue.learningDue.filter(notExcluded);
  if (lDue.length) return lDue[0];
  const reviews = queue.reviews;
  const fresh = queue.newCards;
  if (reviews.length || fresh.length) {
    if (!fresh.length) return reviews[0];
    if (!reviews.length) return fresh[0];
    const spacing = Math.max(1, Math.floor(reviews.length / fresh.length));
    return reviewsSinceNew >= spacing ? fresh[0] : reviews[0];
  }
  const ahead = queue.learningLater.filter(notExcluded).find((i) => i.card!.due - now <= LEARN_AHEAD_MS);
  if (ahead) return ahead;
  // Only the card just answered remains: show it again rather than nothing.
  return queue.learningDue[0] ?? null;
}

export type WordStatus = 'new' | 'learning' | 'review' | 'known' | 'suspended';
export const KNOWN_DAYS = 21;

export function wordStatus(w: Word, cards: Map<string, StoredCard>, meta?: WordMeta): WordStatus {
  if (meta?.suspended) return 'suspended';
  const own = CARD_TYPES.map((t) => cards.get(cardKey(w.id, t))).filter(
    (c): c is StoredCard => !!c && c.state !== State.New,
  );
  if (!own.length) return 'new';
  if (own.some(isLearning)) return 'learning';
  if (own.every((c) => c.scheduled_days >= KNOWN_DAYS)) return 'known';
  return 'review';
}

export { isNoun };
