/**
 * Builds data/breakdowns.json from the hand-written data/breakdowns.src.txt.
 * Fills meanings from the lexicon (or the CSV card), links parts that are cards, adds the
 * article rule for compound nouns, and prints every breakdown for review.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { parseCsv } from '../src/lib/csv';
import { MASTER_CSV_PATH } from '../src/lib/master';
import { articleRule, joinsToWord } from '../src/lib/breakdowns';
import type { Breakdown, BreakdownPart } from '../src/lib/progress';
import { isNoun } from '../src/lib/types';

const SRC = 'data/breakdowns.src.txt';
const CSV = MASTER_CSV_PATH;
const OUT = 'data/breakdowns.json';

const { words } = parseCsv(readFileSync(CSV, 'utf8'));
const byLemma = new Map(words.map((w) => [w.lemma, w]));

const text = readFileSync(SRC, 'utf8');
const [entryBlock, lexBlock] = text.split(/^## LEXICON\s*$/m);
const lines = (b: string) => b.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

interface Lex { article?: string; arabic: string; english: string }
const lexicon = new Map<string, Lex>();
for (const l of lines(lexBlock)) {
  const [key, article, arabic, english] = l.split(' | ').map((s) => s.trim());
  if (!english) throw new Error(`Bad lexicon line: ${l}`);
  if (lexicon.has(key)) throw new Error(`Duplicate lexicon key: ${key}`);
  lexicon.set(key, { article: article === '-' ? undefined : article, arabic, english });
}

const problems: string[] = [];
const out: Record<string, Breakdown> = {};
const used = new Set<string>();

for (const l of lines(entryBlock.replace(/^## ENTRIES\s*$/m, ''))) {
  const [def, note] = l.split(' | ').map((s) => s.trim());
  const [lemma, rhs] = def.split(' = ').map((s) => s.trim());
  const word = byLemma.get(lemma);
  if (!word) { problems.push(`No card for "${lemma}"`); continue; }
  if (out[word.id]) { problems.push(`Duplicate entry "${lemma}"`); continue; }
  let separable: boolean | undefined;
  const parts: BreakdownPart[] = rhs.split(' + ').map((tokRaw) => {
    let tok = tokRaw.trim();
    if (/^-\p{L}+-$/u.test(tok)) {
      return { part: tok.slice(1, -1), type: 'linking', note: 'linking letter, no meaning' } as BreakdownPart;
    }
    const noLink = tok.endsWith('!');
    if (noLink) tok = tok.slice(0, -1);
    const lexKey = tok;
    if (/[~*]$/.test(tok)) {
      const sep = tok.endsWith('~');
      separable = sep;
      const lx = lexicon.get(tok);
      if (!lx) problems.push(`${lemma}: no lexicon entry for prefix "${tok}"`);
      used.add(tok);
      return {
        part: tok.slice(0, -1),
        type: 'prefix',
        arabic: lx?.arabic,
        english: lx?.english,
        note: sep ? 'separable prefix' : 'inseparable prefix',
      } as BreakdownPart;
    }
    const m = /^([^[#]+)(?:\[([^\]]+)\])?(?:#\w+)?$/u.exec(tok);
    if (!m) { problems.push(`${lemma}: bad part "${tok}"`); return { part: tok }; }
    const surface = m[1];
    const base = m[2] ?? surface;
    const tokNoVariant = tok.replace(/#\w+$/, '');
    let lx: Lex | undefined;
    for (const k of [lexKey, tokNoVariant, base, surface]) {
      if (lexicon.has(k)) { lx = lexicon.get(k); used.add(k); break; }
    }
    const card = byLemma.get(base);
    if (!lx && card) lx = { article: card.genders.length ? card.genders.join(' / ') : undefined, arabic: card.arabic, english: card.english };
    if (!lx) { problems.push(`${lemma}: no meaning for "${base}"`); lx = { arabic: '', english: '' }; }
    const p: BreakdownPart = { part: surface };
    if (base !== surface) p.base = base;
    if (lx.article) p.article = lx.article;
    p.arabic = lx.arabic;
    p.english = lx.english;
    if (card && !noLink && card.id !== word.id) p.link = card.id;
    return p;
  });
  if (!joinsToWord(lemma, parts)) problems.push(`${lemma}: parts don't spell the word (${parts.map((p) => p.part).join('+')})`);
  const verb = word.pos === 'verb';
  const bd: Breakdown = { kind: verb ? 'verb' : 'compound', parts };
  if (verb) bd.separable = !!separable;
  if (isNoun(word)) {
    const last = [...parts].reverse().find((p) => p.type !== 'linking');
    if (!last?.article) problems.push(`${lemma}: last part "${last?.part}" has no article`);
    else if (last.article !== word.genders.join(' / ')) problems.push(`${lemma}: last part is ${last.article} but word is ${word.article}`);
    const rule = articleRule(lemma, word.genders.join(' / '), parts);
    if (rule) bd.rule = rule;
  }
  if (note) bd.note = note;
  out[word.id] = bd;
}

for (const k of lexicon.keys()) if (!used.has(k)) console.warn(`(unused lexicon entry: ${k})`);

const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(OUT, JSON.stringify(sorted, null, 2) + '\n');

const byId = new Map(words.map((w) => [w.id, w]));
const fmtPart = (p: BreakdownPart) =>
  p.type === 'linking' ? `(-${p.part}-)` : `${p.article ? p.article + ' ' : ''}${p.part}${p.base ? ` [${p.base}]` : ''}${p.type === 'prefix' ? '-' : ''} "${p.english}" ${p.arabic}${p.link ? ' →' + p.link : ''}`;
const report: string[] = [];
for (const [id, b] of Object.entries(sorted)) {
  const w = byId.get(id)!;
  report.push(`${id}  ${w.article ? w.article + ' ' : ''}${w.lemma}  =  ${b.parts.map((p) => (p.type === 'linking' ? `-${p.part}-` : p.part)).join(' + ')}${b.kind === 'verb' ? `   [${b.separable ? 'separable' : 'inseparable'}]` : ''}`);
  for (const p of b.parts) report.push(`      ${fmtPart(p)}`);
  if (b.rule) report.push(`      rule: ${b.rule}`);
  const n = b.note;
  if (n) report.push(`      note: ${n}`);
}
writeFileSync('data/breakdowns-list.txt', report.join('\n') + '\n');
console.log(`${Object.keys(sorted).length} breakdowns written to ${OUT} (readable list: data/breakdowns-list.txt)`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n  ` + problems.join('\n  '));
  process.exit(1);
}
