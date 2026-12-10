import type { Snapshot } from './db';
import { DEFAULT_SETTINGS, type ReviewLogEntry, type StoredCard } from './progress';

export const BACKUP_APP = 'DeutschRecall';
export const BACKUP_VERSION = 1;

export interface BackupFile extends Snapshot {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
}

export function makeBackup(s: Snapshot, now = Date.now()): BackupFile {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date(now).toISOString(), ...s };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Validate a parsed backup file; throws with a readable message if it isn't one. */
export function parseBackup(raw: unknown): Snapshot {
  if (!isObj(raw) || raw.app !== BACKUP_APP) throw new Error('This is not a DeutschRecall backup file.');
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) {
    throw new Error('This backup was made by a newer version of the app.');
  }
  const arr = (k: string) => {
    const v = raw[k];
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw new Error(`Backup field "${k}" is not a list.`);
    return v;
  };
  const cards = arr('cards') as StoredCard[];
  for (const c of cards) {
    if (!isObj(c) || typeof c.key !== 'string' || typeof c.due !== 'number') throw new Error('Backup has a broken card entry.');
  }
  const logs = (arr('logs') as ReviewLogEntry[]).filter((l) => isObj(l) && typeof l.ts === 'number');
  return {
    cards,
    words: arr('words') as Snapshot['words'],
    logs,
    breakdownEdits: arr('breakdownEdits') as Snapshot['breakdownEdits'],
    settings: isObj(raw.settings) ? { ...DEFAULT_SETTINGS, ...(raw.settings as object) } : undefined,
    importedCsv: isObj(raw.importedCsv) ? (raw.importedCsv as unknown as Snapshot['importedCsv']) : undefined,
  };
}
