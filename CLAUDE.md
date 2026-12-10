# DeutschRecall — project notes for Claude

A personal, Anki-style spaced-repetition web app for German vocabulary (A1 → A2).
Single user, no accounts, no backend. Mobile-first, works offline (PWA).

- **Live site:** https://mramadankareem115-ship-it.github.io/deutschrecall/
- **Repo:** https://github.com/mramadankareem115-ship-it/deutschrecall (public, branch `main`)
- Every push to `main` runs the tests and redeploys GitHub Pages (`.github/workflows/deploy.yml`).

## About the user
- Egyptian Arabic native speaker learning German to work in Germany. Chats in Egyptian Arabic (sometimes English); answer in the same language.
- The app's interface labels stay in simple English. All Arabic text is RTL.
- Studies mostly on the phone (iPhone/iPad Safari, installed as a home-screen app).
- Before changing anything visible, or a new word list, show a short report/summary first; push after the user agrees.

## Stack
Vite + React 19 + TypeScript, Tailwind CSS v4, PapaParse, `idb` (IndexedDB), `ts-fsrs` (FSRS scheduler), `vite-plugin-pwa`, Vitest.
Font: `@fontsource/noto-naskh-arabic` (bundled for offline). Hash routing (`#/study`, `#/word/DR-00001`), so GitHub Pages needs no 404 tricks.

```bash
npm install
npm run dev          # local dev server
npm test             # all unit tests (must pass before pushing)
npm run build        # tsc -b && vite build → dist/
npm run validate     # CSV validation report → paste/compare with data/validation-report.txt
npm run breakdowns   # data/breakdowns.src.txt → data/breakdowns.json + data/breakdowns-list.txt
```
`BASE_PATH=/deutschrecall/` is set by the workflow for Pages; locally the base is `/`.

## Data (read carefully)
- **Master word list:** `data/DeutschRecall_Vocabulary_Master_v16_AR.csv` (1,635 words, ids `DR-00001`…`DR-01635`).
  Read-only source of truth: never rewrite it. Its name lives in `src/lib/master.ts` and in the `?raw` import at the top of `src/lib/store.ts`.
- Columns: `id, lemma, article, plural, part_of_speech, arabic, english, example_de, example_ar, level, sources, review_status, priority`.
  `example_ar` is optional in the parser (added in v16).
- Quirks the parser handles (`src/lib/csv.ts`): UTF-8 BOM; quoted fields with commas; article `der / die` or `der/die`
  (5 nouns) and missing article (Weihnachten); plural empty or `—` = no plural; free-text plurals shown as-is;
  lemmas like `liebe / lieber`, `an (Fahrplan)`, `kein / keine`; source labels like `Beispiel Teil 3`, `instructions`.
- `sources` ("A1 Lesen Test 4 / Q14; …") → number of sources = exam frequency. **Per the user, sources are NOT shown per word**
  (no "Seen in" line, no "seen N× in exams"). They are still used for: new-card ordering, the Browse test filter, and per-test progress in Stats (Tests 1–16, derived from the data).
- **Progress is keyed by card `id`.** New ids → new cards; removed ids → progress kept but hidden (`hiddenProgressIds`).

### Updating to a new CSV version (the user sends a file in chat)
1. Copy it into `data/`, run the validation report on it and diff against the current list (`diffWords` in `src/lib/merge.ts`):
   rows, parse errors, new / changed / removed ids, which fields changed, odd articles, new part-of-speech values.
2. Show the user the summary; ask about anything ambiguous before applying.
3. `git mv` the old CSV to the new name (history keeps the old one), update `src/lib/master.ts` + the import in `src/lib/store.ts`,
   update the counts in `tests/csv.test.ts` ("master CSV" block), regenerate `data/validation-report.txt`.
4. Write breakdowns for new compound words / prefix verbs (below), run `npm run breakdowns`, `npm test`, `npm run build`.
5. Commit, push, wait for the Pages workflow to succeed, tell the user to close and reopen the app to get the update.

## Word breakdowns
- Hand-written in `data/breakdowns.src.txt` (entries + a LEXICON of part meanings). Never generated at runtime; no AI calls.
  Syntax: `Lemma = part + -s- + part | optional note`; `an~` separable prefix, `be*` inseparable prefix;
  `Schul[Schule]` = spelled form [dictionary form]; `Stelle#place!` = lexicon variant, don't link; linking letters `-s- -n- -en- -es- -er-`.
- Meanings come from the lexicon first, then from the part's own card in the CSV. Parts that are cards get `link` (tap-through).
- Compound nouns get the rule "The last part decides the article: die Wohnung → die Einzimmerwohnung."
- Skip: multi-word expressions, simple words, opaque old compounds (Frühstück, Rucksack, Hochzeit, bekommen, vergessen), pure loanwords.
- Currently 474 breakdowns. Tests check every breakdown spells the word (ignoring case/linking letters), last part's article = word's article, links exist.
- The user can edit/delete breakdowns in the app; edits are stored with progress and win over the generated file.

## Code map
- `src/lib/types.ts` Word type · `csv.ts` parser + sources · `merge.ts` CSV diff · `text.ts` umlaut folding, search, typing check, example highlighting (+ `IRREGULAR_FORMS`)
- `src/lib/progress.ts` stored types + `DEFAULT_SETTINGS` · `srs.ts` FSRS wrapper, interval labels, "known" cards · `queue.ts` daily queue, `pickNext`, word status
- `src/lib/day.ts` study day (rollover 4:00, time zone default `Africa/Cairo`) · `stats.ts` · `db.ts` IndexedDB · `backup.ts` export/import JSON
- `src/lib/store.ts` app state (useSyncExternalStore) and all actions · `src/lib/breakdowns.ts` join check, rule, user-edit overlay
- Screens: `Home, Study, Triage (Sort mode), Browse, WordDetail, Stats, Settings`; components in `src/components/` (`word.tsx` = card back, chips, TTS buttons)
- Tests in `tests/` (csv, merge, text, scheduling, breakdowns).

## Behaviour decisions already made (don't change without asking)
- FSRS, learning steps 1m/10m, relearning 10m, retention 0.9. Ratings show next interval like Anki.
- Daily limits: 15 new, 150 reviews (editable). Day rolls over at 4:00 AM.
- New-card order: priority (high first) → "don't know" words → unsorted words → exam frequency → id. One new card per word per day (siblings buried).
- Card types: German→meaning, Arabic→German, article drill (only nouns with exactly one article), typing (off by default; accepts ae/oe/ue/ss, optional article).
- Sort mode: "I know it" → review in 21–30 days (status "known" = every card interval ≥ 21 days); "I don't know it" → front of new queue; Skip → later.
- Colors: der blue, die red, das green. Dark mode default.
- Backup import replaces all progress (with confirmation). In-app CSV import shows "X new, Y changed, Z removed" before applying.

## Git / GitHub notes
- Commit attribution lines and no model names in commits/code. Push to `main` (it deploys).
- Claude's GitHub access can push to this existing repo but cannot create new repos. A new cloud session must have this repo selected to push.
- `npm audit` shows moderate advisories in build-time deps of `vite-plugin-pwa` (workbox-build); not shipped to users.
