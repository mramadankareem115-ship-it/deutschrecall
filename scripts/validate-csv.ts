import { readFileSync } from 'node:fs';
import { parseCsv } from '../src/lib/csv';
import { MASTER_CSV_PATH } from '../src/lib/master';

const file = process.argv[2] ?? MASTER_CSV_PATH;
const { words, errors, warnings } = parseCsv(readFileSync(file, 'utf8'));

const count = (f: (w: (typeof words)[number]) => string) => {
  const m = new Map<string, number>();
  for (const w of words) m.set(f(w), (m.get(f(w)) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};
const table = (rows: [string, number][]) => rows.map(([k, v]) => `  ${(k || '(empty)').padEnd(22)} ${v}`).join('\n');

console.log(`# Validation report: ${file}\n`);
console.log(`Rows parsed: ${words.length}`);
console.log(`Parse errors: ${errors.length}`);
errors.forEach((e) => console.log(`  line ${e.row}: ${e.message}`));
console.log(`\n## part_of_speech\n${table(count((w) => w.pos))}`);
console.log(`\n## article\n${table(count((w) => w.article))}`);

const nouns = words.filter((w) => w.pos === 'noun' || w.pos === 'plural noun');
console.log(`\n## Unusual article values`);
words.filter((w) => w.article && w.genders.length !== 1).forEach((w) => console.log(`  ${w.id} ${w.lemma}: "${w.article}"`));
console.log(`  Nouns with no article:`);
nouns.filter((w) => !w.article).forEach((w) => console.log(`    ${w.id} ${w.lemma} (${w.pos})`));
console.log(`  Non-nouns with an article:`);
words.filter((w) => w.article && !nouns.includes(w)).forEach((w) => console.log(`    ${w.id} ${w.lemma} (${w.pos})`));

const empty = words.filter((w) => w.plural === '');
const dash = words.filter((w) => w.plural === '—');
console.log(`\n## Plural`);
console.log(`  empty: ${empty.length} (nouns: ${empty.filter((w) => nouns.includes(w)).length})`);
console.log(`  "—": ${dash.length}`);
dash.forEach((w) => console.log(`    ${w.id} ${w.lemma}`));
console.log(`  Nouns with empty plural:`);
console.log('    ' + empty.filter((w) => nouns.includes(w)).map((w) => `${w.id} ${w.lemma}`).join(', '));
console.log(`  Free-text plurals:`);
words.filter((w) => /[()]/.test(w.plural)).forEach((w) => console.log(`    ${w.id} ${w.lemma}: "${w.plural}"`));

console.log(`\n## Sources`);
const all = words.flatMap((w) => w.sources);
console.log(`  total source refs: ${all.length}, unparsed: ${all.filter((s) => s.test == null).length}`);
console.log(`  non-Q question labels: ${[...new Set(all.map((s) => s.question).filter((q) => !/^Q\d/.test(q)))].join(', ')}`);
console.log(`  frequency distribution (sources per word):`);
console.log(table(count((w) => String(w.frequency)).sort((a, b) => Number(a[0]) - Number(b[0]))));
const perTest = new Map<number, number>();
words.forEach((w) => w.tests.forEach((t) => perTest.set(t, (perTest.get(t) ?? 0) + 1)));
console.log(`  words per test: ${[...perTest.entries()].sort((a, b) => a[0] - b[0]).map(([t, n]) => `T${t}=${n}`).join(' ')}`);
console.log(`  top 10 by frequency: ${[...words].sort((a, b) => b.frequency - a.frequency).slice(0, 10).map((w) => `${w.lemma}(${w.frequency})`).join(', ')}`);

console.log(`\n## Other`);
console.log(`  level: ${count((w) => w.level).map(([k, v]) => `${k}=${v}`).join(' ')}`);
console.log(`  review_status: ${count((w) => w.reviewStatus).map(([k, v]) => `${k}=${v}`).join(' ')}`);
console.log(`  priority: ${count((w) => w.priority).map(([k, v]) => `${k}=${v}`).join(' ')}`);
console.log(`  examples containing commas (quoted fields): ${words.filter((w) => w.example.includes(',')).length}`);
console.log(`  lemmas with "/" or "(": ${words.filter((w) => /[/(]/.test(w.lemma)).map((w) => `${w.id} "${w.lemma}"`).join(', ')}`);
console.log(`  multi-meaning arabic (" / "): ${words.filter((w) => w.arabic.includes(' / ')).length}, english: ${words.filter((w) => w.english.includes(' / ')).length}`);
console.log(`\nWarnings: ${warnings.length}`);
warnings.forEach((e) => console.log(`  line ${e.row} ${e.id ?? ''}: ${e.message}`));
