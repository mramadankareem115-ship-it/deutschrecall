export type Gender = 'der' | 'die' | 'das';
export type Priority = 'low' | 'normal' | 'high';

export interface Source {
  /** Original text, e.g. "A1 Lesen Test 4 / Q14" */
  raw: string;
  level: string | null;
  skill: string | null;
  /** Test number (1–10), null if the source could not be parsed */
  test: number | null;
  /** Question label, e.g. "Q1-3", "Q14", "Beispiel Teil 3" */
  question: string;
}

export interface Word {
  id: string;
  lemma: string;
  /** Raw article text from the CSV ('' for non-nouns, may be 'der / die') */
  article: string;
  /** Parsed genders; empty when the word has no article */
  genders: Gender[];
  /** Raw plural text, trimmed */
  plural: string;
  /** True when plural is empty or '—' (no plural / not used) */
  noPlural: boolean;
  pos: string;
  arabic: string;
  english: string;
  example: string;
  /** Arabic translation of the example ('' if the CSV has none) */
  exampleAr: string;
  level: string;
  sources: Source[];
  /** Number of exam appearances (= number of sources) */
  frequency: number;
  /** Distinct Lesen test numbers this word appeared in, ascending */
  tests: number[];
  reviewStatus: string;
  priority: Priority;
}

export const NOUN_POS = new Set(['noun', 'plural noun']);
export const isNoun = (w: Pick<Word, 'pos'>) => NOUN_POS.has(w.pos);
