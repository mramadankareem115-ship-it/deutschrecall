import type { Priority } from './types';

export type CardType = 'meaning' | 'reverse' | 'article' | 'typing';
export const CARD_TYPES: CardType[] = ['meaning', 'article', 'reverse', 'typing'];
export const CARD_TYPE_LABEL: Record<CardType, string> = {
  meaning: 'German → meaning',
  reverse: 'Arabic → German',
  article: 'Article drill',
  typing: 'Typing',
};

/** FSRS card as stored in IndexedDB (dates as epoch ms). */
export interface StoredCard {
  key: string; // `${wordId}|${type}`
  wordId: string;
  type: CardType;
  due: number;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number; // ts-fsrs State: 0 New, 1 Learning, 2 Review, 3 Relearning
  last_review: number | null;
}

export type TriageStatus = 'unassessed' | 'known' | 'unknown';

export interface WordMeta {
  id: string;
  status: TriageStatus;
  priority?: Priority; // overrides CSV priority
  suspended?: boolean;
  note?: string;
  triagedAt?: number;
  skippedAt?: number;
}

export interface ReviewLogEntry {
  id?: number;
  cardKey: string;
  wordId: string;
  type: CardType;
  rating: 1 | 2 | 3 | 4;
  /** State before the answer */
  prevState: number;
  ts: number;
  day: string;
  durationMs: number;
  /** Card before answering (null = was a new card), for undo */
  prev: StoredCard | null;
}

export interface Settings {
  newPerDay: number;
  maxReviewsPerDay: number;
  rolloverHour: number;
  timeZone: string;
  cardTypes: Record<CardType, boolean>;
  learningSteps: string[];
  relearningSteps: string[];
  requestRetention: number;
  maxIntervalDays: number;
  /** First interval (days) for words marked "I know it" in Sort mode */
  knownIntervalDays: number;
  /** Put unsorted (unassessed) words in the new-card queue too, after "don't know" words */
  includeUnsorted: boolean;
  buryNewSiblings: boolean;
  autoPlayAudio: boolean;
  ttsRate: number;
  theme: 'dark' | 'light';
}

export const DEFAULT_SETTINGS: Settings = {
  newPerDay: 15,
  maxReviewsPerDay: 150,
  rolloverHour: 4,
  timeZone: 'Africa/Cairo',
  cardTypes: { meaning: true, reverse: true, article: true, typing: false },
  learningSteps: ['1m', '10m'],
  relearningSteps: ['10m'],
  requestRetention: 0.9,
  maxIntervalDays: 3650,
  knownIntervalDays: 21,
  includeUnsorted: true,
  buryNewSiblings: true,
  autoPlayAudio: false,
  ttsRate: 0.9,
  theme: 'dark',
};

export interface BreakdownPart {
  part: string;
  /** Dictionary form when the part is spelled differently inside the word (e.g. "Schul" from "Schule") */
  base?: string;
  article?: string;
  arabic?: string;
  english?: string;
  type?: 'linking' | 'prefix';
  note?: string;
  /** Card id of this part, if it is itself a word in the list */
  link?: string;
}

export interface Breakdown {
  kind: 'compound' | 'verb';
  /** Verbs only: is the prefix separable? */
  separable?: boolean;
  parts: BreakdownPart[];
  rule?: string;
  /** Extra hint, e.g. when the meaning isn't the sum of the parts */
  note?: string;
}

/** A user edit to a breakdown: replace it, or delete it (null). */
export interface BreakdownEdit {
  id: string;
  breakdown: Breakdown | null;
  updatedAt: number;
}
