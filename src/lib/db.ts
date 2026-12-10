import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BreakdownEdit, ReviewLogEntry, Settings, StoredCard, WordMeta } from './progress';

export interface ImportedCsv {
  text: string;
  name: string;
  importedAt: number;
}

interface DRSchema extends DBSchema {
  cards: { key: string; value: StoredCard; indexes: { wordId: string } };
  words: { key: string; value: WordMeta };
  logs: { key: number; value: ReviewLogEntry; indexes: { day: string } };
  breakdownEdits: { key: string; value: BreakdownEdit };
  kv: { key: string; value: unknown };
}

export type DB = IDBPDatabase<DRSchema>;
let dbp: Promise<DB> | null = null;

export function getDB(name = 'deutschrecall'): Promise<DB> {
  if (!dbp) {
    dbp = openDB<DRSchema>(name, 1, {
      upgrade(db) {
        const cards = db.createObjectStore('cards', { keyPath: 'key' });
        cards.createIndex('wordId', 'wordId');
        db.createObjectStore('words', { keyPath: 'id' });
        const logs = db.createObjectStore('logs', { keyPath: 'id', autoIncrement: true });
        logs.createIndex('day', 'day');
        db.createObjectStore('breakdownEdits', { keyPath: 'id' });
        db.createObjectStore('kv');
      },
    });
  }
  return dbp;
}

export interface Snapshot {
  cards: StoredCard[];
  words: WordMeta[];
  logs: ReviewLogEntry[];
  breakdownEdits: BreakdownEdit[];
  settings: Partial<Settings> | undefined;
  importedCsv: ImportedCsv | undefined;
}

export async function loadAll(db: DB): Promise<Snapshot> {
  const [cards, words, logs, breakdownEdits, settings, importedCsv] = await Promise.all([
    db.getAll('cards'),
    db.getAll('words'),
    db.getAll('logs'),
    db.getAll('breakdownEdits'),
    db.get('kv', 'settings') as Promise<Partial<Settings> | undefined>,
    db.get('kv', 'importedCsv') as Promise<ImportedCsv | undefined>,
  ]);
  return { cards, words, logs, breakdownEdits, settings, importedCsv };
}

/** Replace everything (used by backup import). */
export async function replaceAll(db: DB, s: Snapshot): Promise<void> {
  const tx = db.transaction(['cards', 'words', 'logs', 'breakdownEdits', 'kv'], 'readwrite');
  await Promise.all([
    tx.objectStore('cards').clear(),
    tx.objectStore('words').clear(),
    tx.objectStore('logs').clear(),
    tx.objectStore('breakdownEdits').clear(),
  ]);
  for (const c of s.cards) tx.objectStore('cards').put(c);
  for (const w of s.words) tx.objectStore('words').put(w);
  for (const l of s.logs) tx.objectStore('logs').put(l);
  for (const e of s.breakdownEdits) tx.objectStore('breakdownEdits').put(e);
  if (s.settings) tx.objectStore('kv').put(s.settings, 'settings');
  if (s.importedCsv) tx.objectStore('kv').put(s.importedCsv, 'importedCsv');
  else tx.objectStore('kv').delete('importedCsv');
  await tx.done;
}
