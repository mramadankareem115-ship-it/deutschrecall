import { useSyncExternalStore } from 'react';
import bundledCsv from '../../data/DeutschRecall_Vocabulary_Master_v16_AR.csv?raw';
import { MASTER_CSV_NAME } from './master';
import generatedBreakdowns from '../../data/breakdowns.json';
import { parseCsv } from './csv';
import { getDB, loadAll, replaceAll, type DB, type ImportedCsv, type Snapshot } from './db';
import { makeBackup, parseBackup, type BackupFile } from './backup';
import { diffWords, hiddenProgressIds, type CsvDiff } from './merge';
import {
  CARD_TYPES, DEFAULT_SETTINGS,
  type Breakdown, type BreakdownEdit, type CardType, type ReviewLogEntry, type Settings, type StoredCard, type WordMeta,
} from './progress';
import { buildQueue, countToday, enabledTypes, type QueueItem, type StudyQueue } from './queue';
import { answer, cardKey, knownCard, makeScheduler, previewAll, State, type Grade } from './srs';
import { studyDay, type DayInfo } from './day';
import { effectiveBreakdown } from './breakdowns';
import type { Word } from './types';
import { searchKeys } from './text';

export const BUNDLED_CSV_NAME = MASTER_CSV_NAME;
export const GENERATED_BREAKDOWNS = generatedBreakdowns as Record<string, Breakdown>;

export interface AppState {
  ready: boolean;
  error?: string;
  words: Word[];
  wordMap: Map<string, Word>;
  lemmaMap: Map<string, Word>;
  searchIndex: Map<string, string>;
  csvSource: { name: string; importedAt: number | null };
  cards: Map<string, StoredCard>;
  meta: Map<string, WordMeta>;
  logs: ReviewLogEntry[];
  edits: Map<string, BreakdownEdit>;
  settings: Settings;
}

let state: AppState = {
  ready: false,
  words: [],
  wordMap: new Map(),
  lemmaMap: new Map(),
  searchIndex: new Map(),
  csvSource: { name: BUNDLED_CSV_NAME, importedAt: null },
  cards: new Map(),
  meta: new Map(),
  logs: [],
  edits: new Map(),
  settings: DEFAULT_SETTINGS,
};
const listeners = new Set<() => void>();
let db: DB | null = null;

function set(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const getState = () => state;
export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state));
}

function wordsFromCsv(text: string) {
  const { words } = parseCsv(text);
  return {
    words,
    wordMap: new Map(words.map((w) => [w.id, w])),
    lemmaMap: new Map(words.map((w) => [w.lemma, w])),
    searchIndex: new Map(words.map((w) => [w.id, searchKeys([w.lemma, w.article ? `${w.article} ${w.lemma}` : '', w.arabic, w.english, w.plural])])),
  };
}

function applyTheme(theme: Settings['theme']) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0f17' : '#f8fafc');
}

function mergeSettings(s?: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...s, cardTypes: { ...DEFAULT_SETTINGS.cardTypes, ...s?.cardTypes } };
}

function hydrate(snap: Snapshot) {
  const csv = snap.importedCsv;
  const ws = wordsFromCsv(csv?.text ?? bundledCsv);
  const settings = mergeSettings(snap.settings);
  applyTheme(settings.theme);
  set({
    ready: true,
    ...ws,
    csvSource: csv ? { name: csv.name, importedAt: csv.importedAt } : { name: BUNDLED_CSV_NAME, importedAt: null },
    cards: new Map(snap.cards.map((c) => [c.key, c])),
    meta: new Map(snap.words.map((m) => [m.id, m])),
    logs: [...snap.logs].sort((a, b) => a.ts - b.ts),
    edits: new Map(snap.breakdownEdits.map((e) => [e.id, e])),
    settings,
  });
}

export async function init() {
  try {
    db = await getDB();
    hydrate(await loadAll(db));
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    console.error(e);
    // Still let the app run in memory (e.g. private mode without IndexedDB).
    const ws = wordsFromCsv(bundledCsv);
    set({ ready: true, ...ws, error: `Progress can't be saved on this device: ${(e as Error).message}` });
  }
}

const DB_ = () => db;

// ---------- derived helpers ----------

export function today(now = Date.now()): DayInfo {
  return studyDay(now, state.settings.timeZone, state.settings.rolloverHour);
}

export function scheduler() {
  return makeScheduler(state.settings);
}

export function getQueue(now = Date.now()): StudyQueue {
  const d = today(now);
  return buildQueue({
    words: state.words,
    cards: state.cards,
    meta: state.meta,
    settings: state.settings,
    today: countToday(state.logs, d.key),
    now,
    dayEnd: d.end,
  });
}

export function previewItem(item: QueueItem, now = Date.now()) {
  return previewAll(scheduler(), state.cards.get(cardKey(item.wordId, item.type)) ?? null, item.wordId, item.type, now);
}

export function breakdownFor(id: string): Breakdown | null {
  return effectiveBreakdown(id, GENERATED_BREAKDOWNS, state.edits);
}

export function metaFor(id: string): WordMeta {
  return state.meta.get(id) ?? { id, status: 'unassessed' };
}

// ---------- study ----------

export async function answerItem(item: QueueItem, grade: Grade, durationMs: number, now = Date.now()) {
  const key = cardKey(item.wordId, item.type);
  const prev = state.cards.get(key) ?? null;
  const next = answer(scheduler(), prev, item.wordId, item.type, grade, now);
  const log: ReviewLogEntry = {
    cardKey: key,
    wordId: item.wordId,
    type: item.type,
    rating: grade as 1 | 2 | 3 | 4,
    prevState: prev?.state ?? State.New,
    ts: now,
    day: today(now).key,
    durationMs: Math.min(durationMs, 5 * 60_000),
    prev,
  };
  const cards = new Map(state.cards);
  cards.set(key, next);
  const d = DB_();
  if (d) {
    const tx = d.transaction(['cards', 'logs'], 'readwrite');
    tx.objectStore('cards').put(next);
    log.id = await tx.objectStore('logs').add(log);
    await tx.done;
  }
  set({ cards, logs: [...state.logs, log] });
  return next;
}

export function lastLog(): ReviewLogEntry | undefined {
  return state.logs[state.logs.length - 1];
}

/** Undo the most recent answer. Returns the item that was undone. */
export async function undoLast(): Promise<QueueItem | null> {
  const log = lastLog();
  if (!log) return null;
  const cards = new Map(state.cards);
  const d = DB_();
  if (log.prev) cards.set(log.cardKey, log.prev);
  else cards.delete(log.cardKey);
  if (d) {
    const tx = d.transaction(['cards', 'logs'], 'readwrite');
    if (log.prev) tx.objectStore('cards').put(log.prev);
    else tx.objectStore('cards').delete(log.cardKey);
    if (log.id != null) tx.objectStore('logs').delete(log.id);
    await tx.done;
  }
  set({ cards, logs: state.logs.slice(0, -1) });
  return { wordId: log.wordId, type: log.type, card: log.prev };
}

// ---------- word meta ----------

async function putMeta(m: WordMeta) {
  const meta = new Map(state.meta);
  meta.set(m.id, m);
  set({ meta });
  await DB_()?.put('words', m);
}

export const updateMeta = (id: string, patch: Partial<WordMeta>) => putMeta({ ...metaFor(id), ...patch, id });

/** Words waiting in Sort mode: unassessed and never studied. Skipped ones go last. */
export function triageList(): Word[] {
  const list = state.words.filter((w) => {
    const m = state.meta.get(w.id);
    if (m && m.status !== 'unassessed') return false;
    if (m?.suspended) return false;
    return !CARD_TYPES.some((t) => {
      const c = state.cards.get(cardKey(w.id, t));
      return c && c.state !== State.New;
    });
  });
  const rank = { high: 0, normal: 1, low: 2 };
  return list.sort((a, b) => {
    const ma = state.meta.get(a.id), mb = state.meta.get(b.id);
    const sa = ma?.skippedAt ?? 0, sb = mb?.skippedAt ?? 0;
    return (
      sa - sb ||
      rank[ma?.priority ?? a.priority] - rank[mb?.priority ?? b.priority] ||
      b.frequency - a.frequency ||
      a.id.localeCompare(b.id)
    );
  });
}

export interface TriageUndo {
  meta: WordMeta | undefined;
  cards: StoredCard[];
}

export async function triage(id: string, choice: 'known' | 'unknown' | 'skip', now = Date.now()): Promise<TriageUndo> {
  const before: TriageUndo = { meta: state.meta.get(id), cards: [] };
  if (choice === 'skip') {
    await updateMeta(id, { skippedAt: now });
    return before;
  }
  await updateMeta(id, { status: choice, triagedAt: now, skippedAt: undefined });
  if (choice === 'known') {
    const w = state.wordMap.get(id);
    if (!w) return before;
    const f = scheduler();
    const cards = new Map(state.cards);
    const created = enabledTypes(w, state.settings).map((t) => knownCard(f, id, t, now, state.settings.knownIntervalDays));
    for (const c of created) cards.set(c.key, c);
    before.cards = created;
    set({ cards });
    const d = DB_();
    if (d) {
      const tx = d.transaction('cards', 'readwrite');
      created.forEach((c) => tx.store.put(c));
      await tx.done;
    }
  }
  return before;
}

export async function undoTriage(id: string, u: TriageUndo) {
  const meta = new Map(state.meta);
  const cards = new Map(state.cards);
  if (u.meta) meta.set(id, u.meta);
  else meta.delete(id);
  for (const c of u.cards) cards.delete(c.key);
  set({ meta, cards });
  const d = DB_();
  if (d) {
    const tx = d.transaction(['words', 'cards'], 'readwrite');
    if (u.meta) tx.objectStore('words').put(u.meta);
    else tx.objectStore('words').delete(id);
    u.cards.forEach((c) => tx.objectStore('cards').delete(c.key));
    await tx.done;
  }
}

/** Forget all scheduling for a word (logs are kept for stats). Status back to unassessed. */
export async function resetWord(id: string) {
  const cards = new Map(state.cards);
  const keys = CARD_TYPES.map((t: CardType) => cardKey(id, t));
  keys.forEach((k) => cards.delete(k));
  set({ cards });
  const d = DB_();
  if (d) {
    const tx = d.transaction('cards', 'readwrite');
    keys.forEach((k) => tx.store.delete(k));
    await tx.done;
  }
  const m = metaFor(id);
  await putMeta({ ...m, status: 'unassessed', triagedAt: undefined, skippedAt: undefined });
}

// ---------- breakdown edits ----------

export async function saveBreakdownEdit(id: string, breakdown: Breakdown | null) {
  const e: BreakdownEdit = { id, breakdown, updatedAt: Date.now() };
  const edits = new Map(state.edits);
  edits.set(id, e);
  set({ edits });
  await DB_()?.put('breakdownEdits', e);
}

export async function revertBreakdown(id: string) {
  const edits = new Map(state.edits);
  edits.delete(id);
  set({ edits });
  await DB_()?.delete('breakdownEdits', id);
}

// ---------- settings ----------

export async function updateSettings(patch: Partial<Settings>) {
  const settings = mergeSettings({ ...state.settings, ...patch });
  if (patch.theme) applyTheme(settings.theme);
  set({ settings });
  await DB_()?.put('kv', settings, 'settings');
}

// ---------- backup ----------

async function snapshot(): Promise<Snapshot> {
  const d = DB_();
  if (d) return loadAll(d);
  return {
    cards: [...state.cards.values()],
    words: [...state.meta.values()],
    logs: state.logs,
    breakdownEdits: [...state.edits.values()],
    settings: state.settings,
    importedCsv: undefined,
  };
}

export async function exportBackup(): Promise<BackupFile> {
  return makeBackup(await snapshot());
}

export async function importBackup(raw: unknown) {
  const snap = parseBackup(raw);
  const d = DB_();
  if (d) await replaceAll(d, snap);
  hydrate(snap);
}

// ---------- CSV versions ----------

export function previewCsv(text: string): { diff: CsvDiff; errors: string[]; count: number } {
  const r = parseCsv(text);
  const errors = r.errors.map((e) => (e.row ? `line ${e.row}: ${e.message}` : e.message));
  if (!r.words.length) errors.push('No words found in this file.');
  return { diff: diffWords(state.words, r.words), errors, count: r.words.length };
}

export async function applyCsv(text: string, name: string) {
  const imported: ImportedCsv = { text, name, importedAt: Date.now() };
  await DB_()?.put('kv', imported, 'importedCsv');
  set({ ...wordsFromCsv(text), csvSource: { name, importedAt: imported.importedAt } });
}

export async function revertToBundledCsv() {
  await DB_()?.delete('kv', 'importedCsv');
  set({ ...wordsFromCsv(bundledCsv), csvSource: { name: BUNDLED_CSV_NAME, importedAt: null } });
}

/** Ids with progress that aren't in the current word list (kept, but hidden). */
export function hiddenIds(): string[] {
  const ids = [...state.cards.values()].map((c) => c.wordId).concat([...state.meta.keys()]);
  return hiddenProgressIds(state.words, ids);
}
