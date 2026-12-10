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

/** Irregular present-tense / past forms of common A1 verbs, so they get highlighted in examples. */
export const IRREGULAR_FORMS: Record<string, string[]> = {
  sein: ['bin', 'bist', 'ist', 'sind', 'seid', 'war', 'warst', 'waren', 'gewesen'],
  haben: ['habe', 'hast', 'hat', 'habt', 'hatte', 'hatten', 'gehabt'],
  werden: ['werde', 'wirst', 'wird', 'werdet', 'wurde', 'geworden'],
  können: ['kann', 'kannst', 'könnt', 'konnte'],
  müssen: ['muss', 'musst', 'müsst', 'musste'],
  dürfen: ['darf', 'darfst', 'dürft', 'durfte'],
  wollen: ['will', 'willst', 'wollt', 'wollte'],
  sollen: ['soll', 'sollst', 'sollt', 'sollte'],
  mögen: ['mag', 'magst', 'mögt', 'mochte'],
  möchten: ['möchte', 'möchtest', 'möchtet'],
  wissen: ['weiß', 'weißt', 'wisst', 'wusste'],
  essen: ['isst', 'aß', 'gegessen'],
  geben: ['gibt', 'gibst', 'gab', 'gegeben'],
  nehmen: ['nimmt', 'nimmst', 'nahm', 'genommen'],
  sehen: ['sieht', 'siehst', 'sah', 'gesehen'],
  lesen: ['liest', 'las', 'gelesen'],
  sprechen: ['spricht', 'sprichst', 'sprach', 'gesprochen'],
  helfen: ['hilft', 'hilfst', 'half', 'geholfen'],
  treffen: ['trifft', 'triffst', 'traf', 'getroffen'],
  fahren: ['fährt', 'fährst', 'fuhr', 'gefahren'],
  schlafen: ['schläft', 'schläfst', 'schlief', 'geschlafen'],
  laufen: ['läuft', 'läufst', 'lief', 'gelaufen'],
  gehen: ['ging', 'gegangen'],
  kommen: ['kam', 'gekommen'],
  finden: ['fand', 'gefunden'],
  bringen: ['brachte', 'gebracht'],
  schreiben: ['schrieb', 'geschrieben'],
  trinken: ['trank', 'getrunken'],
  bleiben: ['blieb', 'geblieben'],
  fliegen: ['flog', 'geflogen'],
  bieten: ['bot', 'geboten'],
  tun: ['tut', 'tue', 'tat'],
  gelten: ['gilt', 'galt'],
  beginnen: ['begann', 'begonnen'],
  scheinen: ['schien', 'geschienen'],
  singen: ['sang', 'gesungen'],
  sitzen: ['saß', 'gesessen'],
  ziehen: ['zog', 'gezogen'],
  bitten: ['bat', 'gebeten'],
  denken: ['dachte', 'gedacht'],
  kennen: ['kannte', 'gekannt'],
  rufen: ['rief', 'gerufen'],
  halten: ['hält', 'hielt'],
  leihen: ['lieh', 'geliehen'],
  laden: ['lädt', 'lud'],
  steigen: ['stieg', 'gestiegen'],
  vergessen: ['vergiss', 'vergisst', 'vergaß'],
  stehen: ['stand', 'gestanden'],
  fallen: ['fällt', 'fiel', 'gefallen'],
  waschen: ['wäscht', 'wusch', 'gewaschen'],
  schneiden: ['schnitt', 'geschnitten'],
  gießen: ['goss', 'gegossen'],
  schließen: ['schloss', 'geschlossen'],
  heißen: ['hieß', 'geheißen'],
  liegen: ['lag', 'gelegen'],
  stellen: [],
};

export interface Segment {
  text: string;
  hit: boolean;
}

/**
 * Split an example sentence into segments, marking tokens that look like a form of the lemma
 * (or its plural). Heuristic: a token matches when its umlaut-folded form starts with the stem.
 */
export function highlightExample(example: string, lemma: string, extra: string[] = [], exact: string[] = []): Segment[] {
  const exactSet = new Set(exact.map((e) => foldToBase(e)));
  const alts = lemmaAlternatives(lemma);
  const irregular = alts.flatMap((a) => IRREGULAR_FORMS[a.replace(/^sich\s+/, '').toLowerCase()] ?? []);
  irregular.forEach((f) => exactSet.add(foldToBase(f)));
  const sources = [...alts, ...extra]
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
    // Also try the word without a participle "ge-" (geändert → ändert, umgezogen → umzogen).
    const forms = [f, f.replace(/^ge/, ''), f.replace(/^(\p{L}{2,5}?)ge/u, '$1')].filter((x) => x.length >= 2);
    const hit =
      isWord &&
      (exactSet.has(f) ||
        stems.some((s) =>
          forms.some((g) =>
            s.length <= 3
              ? g === s || stemOf(g) === s || (g.startsWith(s) && g.length <= s.length + 4)
              : g.startsWith(s) || (s.length >= 4 && g.endsWith(s)),
          ),
        ));
    const last = segs[segs.length - 1];
    if (last && last.hit === hit && !hit) last.text += t;
    else segs.push({ text: t, hit });
  }
  return segs;
}
