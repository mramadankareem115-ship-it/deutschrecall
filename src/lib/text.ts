/** Text helpers: umlaut folding, search normalization, typing comparison, example highlighting. */

const UMLAUT_TO_E: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };
const UMLAUT_TO_BASE: Record<string, string> = { ä: 'a', ö: 'o', ü: 'u', ß: 'ss' };

/** Lowercase and expand umlauts the way you'd type them without umlaut keys: ä→ae, ö→oe, ü→ue, ß→ss. */
export function foldToAscii(s: string): string {
  return s.toLowerCase().replace(/[äöüß]/g, (c) => UMLAUT_TO_E[c]);
}

/** Lowercase and strip umlaut dots: ä→a, ö→o, ü→u, ß→ss. */
export function foldToBase(s: string): string {
  return s.toLowerCase().replace(/[äöüß]/g, (c) => UMLAUT_TO_BASE[c]);
}

const AR_DIACRITICS = /[ً-ٰٟـ]/g; // tashkeel + tatweel

/** Normalize Arabic for search: drop diacritics, unify alef/ya/ta marbuta forms. */
export function normalizeArabic(s: string): string {
  return s
    .replace(AR_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

/** Build a search haystack for a word: matches with/without umlauts in either spelling. */
export function searchKeys(fields: string[]): string {
  const base = fields.join(' \u0001 ');
  const lower = base.toLowerCase();
  return [foldToBase(lower), foldToAscii(lower), normalizeArabic(lower)].join(' \u0002 ');
}

export function normalizeQuery(q: string): string {
  return normalizeArabic(foldToBase(q.trim().toLowerCase())).replace(/\s+/g, ' ');
}

/** Normalize a German answer for typing comparison (case-insensitive, ä≡ae, punctuation ignored). */
export function normalizeAnswer(s: string): string {
  return foldToAscii(s)
    .replace(/[.,!?;:'"„“”‚‘’()]/g, '')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Accepted spellings of a lemma: split "liebe / lieber", drop "(Fahrplan)" notes. */
export function lemmaAlternatives(lemma: string): string[] {
  const noNote = lemma.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const alts = noNote.split(/\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
  return alts.length ? alts : [lemma];
}

export interface TypingResult {
  correct: boolean;
  /** For nouns: whether a typed article was right (null if none typed / not a noun). */
  articleCorrect: boolean | null;
  expected: string;
}

const ARTICLES = ['der', 'die', 'das'];

export function checkTyping(input: string, lemma: string, genders: string[] = []): TypingResult {
  let typed = normalizeAnswer(input);
  let articleCorrect: boolean | null = null;
  const firstSpace = typed.indexOf(' ');
  if (genders.length && firstSpace > 0) {
    const first = typed.slice(0, firstSpace);
    if (ARTICLES.includes(first)) {
      articleCorrect = genders.includes(first);
      typed = typed.slice(firstSpace + 1);
    }
  }
  const alts = lemmaAlternatives(lemma);
  const correct = alts.some((a) => normalizeAnswer(a) === typed);
  return { correct, articleCorrect, expected: alts.join(' / ') };
}

const ENDINGS = ['ern', 'eln', 'en', 'er', 'es', 'em', 'e', 'n', 's'];

function stemOf(word: string): string {
  const w = foldToBase(word);
  for (const end of ENDINGS) {
    if (w.endsWith(end) && w.length - end.length >= 3) return w.slice(0, -end.length);
  }
  return w;
}

export interface Segment {
  text: string;
  hit: boolean;
}

/**
 * Split an example sentence into segments, marking tokens that look like a form of the lemma
 * (or its plural). Heuristic: a token matches when its umlaut-folded form starts with the stem.
 */
export function highlightExample(example: string, lemma: string, extra: string[] = []): Segment[] {
  const sources = [...lemmaAlternatives(lemma), ...extra]
    .flatMap((s) => s.split(/[\s/-]+/))
    .map((s) => s.replace(/[^\p{L}]/gu, ''))
    .filter((s) => s.length >= 2 && !ARTICLES.includes(s.toLowerCase()) && s.toLowerCase() !== 'sich');
  const stems = [...new Set(sources.map(stemOf))].filter((s) => s.length >= 2);
  const tokens = example.split(/(\p{L}+)/u);
  const segs: Segment[] = [];
  for (const t of tokens) {
    if (!t) continue;
    const isWord = /^\p{L}+$/u.test(t);
    const f = foldToBase(t);
    const hit =
      isWord &&
      stems.some((s) => (s.length <= 3 ? f === s || stemOf(t) === s : f.startsWith(s)));
    const last = segs[segs.length - 1];
    if (last && last.hit === hit && !hit) last.text += t;
    else segs.push({ text: t, hit });
  }
  return segs;
}
