import Papa from 'papaparse';
import type { Gender, Priority, Source, Word } from './types';

export const CSV_COLUMNS = [
  'id', 'lemma', 'article', 'plural', 'part_of_speech', 'arabic', 'english',
  'example_de', 'level', 'sources', 'review_status', 'priority',
] as const;
/** Columns added in later versions; missing ones are fine. */
export const OPTIONAL_COLUMNS = ['example_ar'] as const;

export interface ParseIssue {
  row: number | null;
  id?: string;
  message: string;
}

export interface ParseResult {
  words: Word[];
  errors: ParseIssue[];
  warnings: ParseIssue[];
}

const NO_PLURAL = new Set(['', '—', '–', '-']);
const GENDERS: Gender[] = ['der', 'die', 'das'];

export function parseArticle(raw: string): Gender[] {
  const parts = raw.split('/').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return parts.filter((p): p is Gender => (GENDERS as string[]).includes(p));
}

export function parsePriority(raw: string): Priority {
  const v = raw.trim().toLowerCase();
  return v === 'low' || v === 'high' ? v : 'normal';
}

const SOURCE_RE = /^(?:(A\d|B\d|C\d)\s+)?(?:(\p{L}+)\s+)?Test\s+(\d+)\s*\/\s*(.+)$/u;

/** Parse "A1 Lesen Test 1 / Q1-3; A1 Lesen Test 4 / Q14" into structured sources. */
export function parseSources(raw: string): Source[] {
  return raw
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = SOURCE_RE.exec(s);
      if (!m) return { raw: s, level: null, skill: null, test: null, question: s };
      return { raw: s, level: m[1] ?? null, skill: m[2] ?? null, test: Number(m[3]), question: m[4].trim() };
    });
}

/** "Test 1 Q1-3, Test 4 Q14" */
export function formatSources(sources: Source[]): string {
  return sources.map((s) => (s.test != null ? `Test ${s.test} ${s.question}` : s.raw)).join(', ');
}

export function parseCsv(text: string): ParseResult {
  const errors: ParseIssue[] = [];
  const warnings: ParseIssue[] = [];
  // Strip a UTF-8 BOM if present (the master file has one).
  const clean = text.replace(/^﻿/, '');
  const res = Papa.parse<Record<string, string>>(clean, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim(),
  });
  for (const e of res.errors) {
    errors.push({ row: e.row != null ? e.row + 2 : null, message: `${e.code}: ${e.message}` });
  }
  const fields = res.meta.fields ?? [];
  for (const col of CSV_COLUMNS) {
    if (!fields.includes(col)) errors.push({ row: null, message: `Missing column "${col}"` });
  }

  const words: Word[] = [];
  const seen = new Set<string>();
  res.data.forEach((r, i) => {
    const line = i + 2; // header is line 1
    const get = (k: string) => (r[k] ?? '').trim();
    const id = get('id');
    if (!id) {
      errors.push({ row: line, message: 'Row has no id; skipped' });
      return;
    }
    if (seen.has(id)) {
      errors.push({ row: line, id, message: `Duplicate id ${id}; later row skipped` });
      return;
    }
    seen.add(id);
    const article = get('article');
    const genders = parseArticle(article);
    if (article && genders.length === 0) {
      warnings.push({ row: line, id, message: `Unknown article "${article}"` });
    }
    const plural = get('plural');
    const sources = parseSources(get('sources'));
    for (const s of sources) {
      if (s.test == null) warnings.push({ row: line, id, message: `Unparsed source "${s.raw}"` });
    }
    const prioRaw = get('priority');
    if (prioRaw && !['low', 'normal', 'high'].includes(prioRaw.toLowerCase())) {
      warnings.push({ row: line, id, message: `Unknown priority "${prioRaw}", treated as normal` });
    }
    words.push({
      id,
      lemma: get('lemma'),
      article,
      genders,
      plural,
      noPlural: NO_PLURAL.has(plural),
      pos: get('part_of_speech'),
      arabic: get('arabic'),
      english: get('english'),
      example: get('example_de'),
      exampleAr: get('example_ar'),
      level: get('level'),
      sources,
      frequency: sources.length,
      tests: [...new Set(sources.map((s) => s.test).filter((t): t is number => t != null))].sort((a, b) => a - b),
      reviewStatus: get('review_status') || 'unassessed',
      priority: parsePriority(prioRaw),
    });
  });
  return { words, errors, warnings };
}
