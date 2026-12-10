import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatSources, parseArticle, parseCsv, parseSources } from '../src/lib/csv';
import { MASTER_CSV_PATH } from '../src/lib/master';

const HEADER = 'id,lemma,article,plural,part_of_speech,arabic,english,example_de,level,sources,review_status,priority';

describe('parseCsv quirks', () => {
  const csv = [
    '﻿' + HEADER,
    'DR-00001,Frühstück,das,Frühstücke,noun,إفطار,breakfast,Zum Frühstück esse ich Brot.,A1,A1 Lesen Test 1 / Q1-3; A1 Lesen Test 4 / Q14,unassessed,normal',
    'DR-00002,Wasser,das,,noun,ماء,water,Ich trinke Wasser.,A1,A1 Lesen Test 1 / Q1-3,unassessed,high',
    'DR-00003,Mai,der,—,noun,مايو,May,Im Mai ist es warm.,A1,A1 Lesen Test 2 / Q5,unassessed,low',
    'DR-00004,Fortgeschrittene,der / die,Fortgeschrittene,noun,متقدم,advanced learner,Dieser Kurs ist für Fortgeschrittene.,A1,A1 Lesen Test 6 / Q7,unassessed,normal',
    'DR-00005,Weihnachten,,,noun,عيد الميلاد,Christmas,Weihnachten ist im Dezember.,A1,A1 Lesen Test 3 / Q2,unassessed,normal',
    'DR-00006,Stock,der,"Stockwerke (auch: Stock, nach Zahl)",noun,طابق,floor,Ich wohne im dritten Stock.,A1,A1 Lesen Test 5 / Q8,unassessed,normal',
    'DR-00007,denn,,,conjunction,لأن,because,"Ich bleibe zu Hause, denn ich bin krank.",A1,A1 Lesen Test 7 / Q1,unassessed,normal',
    'DR-00008,gern,,,adverb,بسرور / يحب أن,gladly / like to,Ich lese gern.,A1,A1 Lesen Test 1 / Beispiel Teil 3; A1 Lesen Test 10 / instructions,unassessed,URGENT',
    '',
  ].join('\r\n');
  const { words, errors, warnings } = parseCsv(csv);

  it('parses every row, strips the BOM, no errors', () => {
    expect(errors).toEqual([]);
    expect(words).toHaveLength(8);
    expect(words[0].id).toBe('DR-00001');
  });
  it('treats empty and — plural as no plural, keeps free text as-is', () => {
    expect(words[1].noPlural).toBe(true);
    expect(words[2].noPlural).toBe(true);
    expect(words[0].noPlural).toBe(false);
    expect(words[5].plural).toBe('Stockwerke (auch: Stock, nach Zahl)');
    expect(words[5].noPlural).toBe(false);
  });
  it('handles quoted fields containing commas', () => {
    expect(words[6].example).toBe('Ich bleibe zu Hause, denn ich bin krank.');
  });
  it('parses articles including "der / die" and missing article', () => {
    expect(words[0].genders).toEqual(['das']);
    expect(words[3].genders).toEqual(['der', 'die']);
    expect(words[4].genders).toEqual([]);
    expect(words[6].genders).toEqual([]);
  });
  it('keeps multi-meanings and priorities, warns on unknown priority', () => {
    expect(words[7].arabic).toBe('بسرور / يحب أن');
    expect(words[1].priority).toBe('high');
    expect(words[2].priority).toBe('low');
    expect(words[7].priority).toBe('normal');
    expect(warnings.some((w) => w.id === 'DR-00008' && /priority/.test(w.message))).toBe(true);
  });
  it('reports duplicate ids and missing columns', () => {
    const r = parseCsv(`${HEADER}\nDR-1,a,,,verb,x,y,z,A1,,unassessed,normal\nDR-1,b,,,verb,x,y,z,A1,,unassessed,normal`);
    expect(r.words).toHaveLength(1);
    expect(r.errors[0].message).toMatch(/Duplicate/);
    expect(parseCsv('id,lemma\nDR-1,a').errors.some((e) => /Missing column "arabic"/.test(e.message))).toBe(true);
  });
});

describe('parseSources', () => {
  it('parses test numbers and question labels', () => {
    const s = parseSources('A1 Lesen Test 1 / Q1-3; A1 Lesen Test 4 / Q14;A1 Lesen Test 10 / Beispiel Teil 3');
    expect(s.map((x) => [x.test, x.question, x.level, x.skill])).toEqual([
      [1, 'Q1-3', 'A1', 'Lesen'],
      [4, 'Q14', 'A1', 'Lesen'],
      [10, 'Beispiel Teil 3', 'A1', 'Lesen'],
    ]);
  });
  it('ignores empty entries and keeps unparseable text', () => {
    expect(parseSources('')).toEqual([]);
    expect(parseSources(' ; ')).toEqual([]);
    const odd = parseSources('Hörbuch Kapitel 2');
    expect(odd[0].test).toBeNull();
    expect(odd[0].raw).toBe('Hörbuch Kapitel 2');
  });
  it('formats a short "Seen in" line', () => {
    expect(formatSources(parseSources('A1 Lesen Test 1 / Q1-3; A1 Lesen Test 4 / Q14'))).toBe('Test 1 Q1-3, Test 4 Q14');
  });
  it('frequency = number of sources, tests are distinct and sorted', () => {
    const csv = `${HEADER}\nDR-1,Arbeit,die,Arbeiten,noun,عمل,work,Ich gehe zur Arbeit.,A1,A1 Lesen Test 3 / Q9; A1 Lesen Test 1 / Q1-3; A1 Lesen Test 1 / Q9,unassessed,normal`;
    const w = parseCsv(csv).words[0];
    expect(w.frequency).toBe(3);
    expect(w.tests).toEqual([1, 3]);
  });
});

describe('parseArticle', () => {
  it('handles odd spacing and case', () => {
    expect(parseArticle('Der/Die')).toEqual(['der', 'die']);
    expect(parseArticle('')).toEqual([]);
    expect(parseArticle('den')).toEqual([]);
  });
});

describe('master CSV (v16_AR)', () => {
  const { words, errors } = parseCsv(readFileSync(MASTER_CSV_PATH, 'utf8'));
  it('has 1,635 rows with unique ids and no parse errors', () => {
    expect(errors).toEqual([]);
    expect(words).toHaveLength(1635);
    expect(new Set(words.map((w) => w.id)).size).toBe(1635);
  });
  it('every source parses to a test 1–16', () => {
    for (const w of words) for (const s of w.sources) expect(s.test! >= 1 && s.test! <= 16).toBe(true);
  });
  it('every word has an Arabic translation of its example', () => {
    for (const w of words) expect(w.exampleAr, w.id).toMatch(/[\u0600-\u06FF]/);
  });
  it('accepts "der/die" without spaces', () => {
    expect(words.find((w) => w.lemma === 'Studierende')?.genders).toEqual(['der', 'die']);
  });
});
