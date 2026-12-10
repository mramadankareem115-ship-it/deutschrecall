import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type FSRS, type Grade, type StepUnit } from 'ts-fsrs';
import type { CardType, Settings, StoredCard } from './progress';

export { Rating, State };
export type { Grade };

export const cardKey = (wordId: string, type: CardType) => `${wordId}|${type}`;

const STEP_RE = /^\d+(\.\d+)?[mhd]$/;
export const validStep = (s: string) => STEP_RE.test(s.trim());

export function makeScheduler(s: Pick<Settings, 'requestRetention' | 'maxIntervalDays' | 'learningSteps' | 'relearningSteps'>, enableFuzz = true): FSRS {
  return fsrs(
    generatorParameters({
      request_retention: s.requestRetention,
      maximum_interval: s.maxIntervalDays,
      enable_fuzz: enableFuzz,
      enable_short_term: true,
      learning_steps: s.learningSteps.filter(validStep) as StepUnit[],
      relearning_steps: s.relearningSteps.filter(validStep) as StepUnit[],
    }),
  );
}

export function toFsrsCard(c: StoredCard | null, now: number): Card {
  if (!c) return createEmptyCard(new Date(now));
  return {
    due: new Date(c.due),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state as State,
    last_review: c.last_review != null ? new Date(c.last_review) : undefined,
  };
}

export function fromFsrsCard(card: Card, wordId: string, type: CardType): StoredCard {
  return {
    key: cardKey(wordId, type),
    wordId,
    type,
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.getTime() : null,
  };
}

export const GRADES: Grade[] = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy];

/** Next state for each rating, for showing intervals on the buttons. */
export function previewAll(f: FSRS, c: StoredCard | null, wordId: string, type: CardType, now: number): Record<Grade, StoredCard> {
  const p = f.repeat(toFsrsCard(c, now), new Date(now));
  const out = {} as Record<Grade, StoredCard>;
  for (const g of GRADES) out[g] = fromFsrsCard(p[g].card, wordId, type);
  return out;
}

export function answer(f: FSRS, c: StoredCard | null, wordId: string, type: CardType, grade: Grade, now: number): StoredCard {
  const r = f.next(toFsrsCard(c, now), new Date(now), grade);
  return fromFsrsCard(r.card, wordId, type);
}

/**
 * A card for a word marked "I know it": goes straight to Review with a long first interval.
 * `jitter` in [0,1) spreads due dates over +0–40% so known words don't all come back on the same day.
 */
export function knownCard(f: FSRS, wordId: string, type: CardType, now: number, days: number, jitter = Math.random()): StoredCard {
  const easy = f.next(createEmptyCard(new Date(now)), new Date(now), Rating.Easy).card;
  const interval = Math.max(1, Math.round(days * (1 + 0.4 * jitter)));
  return {
    ...fromFsrsCard(easy, wordId, type),
    state: State.Review,
    stability: Math.max(easy.stability, days),
    scheduled_days: interval,
    learning_steps: 0,
    due: now + interval * 86_400_000,
    last_review: now,
  };
}

/** Anki-style short interval label: "<1m", "10m", "3h", "4d", "1.5mo", "2y". */
export function formatInterval(ms: number): string {
  const min = ms / 60_000;
  if (min < 1) return '<1m';
  if (min < 60) return `${Math.round(min)}m`;
  const h = min / 60;
  if (h < 24) return `${Math.round(h)}h`;
  const d = h / 24;
  if (d < 30) return `${Math.round(d)}d`;
  const mo = d / 30.4;
  if (mo < 12) return `${mo < 10 ? Math.round(mo * 10) / 10 : Math.round(mo)}mo`;
  const y = d / 365;
  return `${Math.round(y * 10) / 10}y`;
}

export const isLearning = (c: StoredCard) => c.state === State.Learning || c.state === State.Relearning;
