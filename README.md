# DeutschRecall

A personal, Anki-style spaced-repetition app for German vocabulary (A1 → A2), with Arabic and English meanings.

It has no backend and no accounts, and it works offline. Your progress is stored in your browser (IndexedDB) on each device, so use **Settings → Backup** to move it between devices.

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (CSV parser, sources, merge, scheduling, breakdowns)
npm run validate     # CSV validation report
```

To open the dev server on your phone, join the same Wi-Fi as your computer and run `npm run dev -- --host`. Then open the `Network:` URL it prints.
Offline mode and "Add to Home Screen" need HTTPS, so for those, deploy the app (below).

## Build

```bash
npm run build        # → dist/
npm run preview      # serve dist/ at http://localhost:4173
```

## Deploy

**Netlify (simplest).** Push this folder to a Git repository and choose "Add new site → Import from Git" on Netlify. `netlify.toml` already sets the build command and the `dist` folder.
You can also run `npm run build` and drag the `dist/` folder onto https://app.netlify.com/drop.

**GitHub Pages.** Push to a GitHub repository on the `main` branch. In the repository, go to *Settings → Pages → Source* and choose **GitHub Actions**.
The workflow in `.github/workflows/deploy.yml` runs the tests and builds with `BASE_PATH=/<repo-name>/`. The site goes live at `https://<user>.github.io/<repo-name>/`.

**Install on your phone.** Open the site URL.
- Android Chrome: menu ⋮ → *Install app* / *Add to Home screen*.
- iPhone Safari: Share → *Add to Home Screen*.

After the first load, the app works without internet.

## Data

| File | What it is |
|---|---|
| `data/DeutschRecall_Vocabulary_Master_v16_AR.csv` | Source of truth (with Arabic example translations in `example_ar`). Never modified by the app. |
| `data/breakdowns.src.txt` | Hand-written word breakdowns (compounds, prefix verbs) and a lexicon of part meanings. |
| `data/breakdowns.json` | Generated from the file above with `npm run breakdowns`. Also writes `data/breakdowns-list.txt` for review. |
| `data/validation-report.txt` | Output of `npm run validate`. |

All progress (cards, review history, sort status, priority overrides, suspensions, notes, your breakdown edits) is keyed by the card `id`.

### Shipping a new CSV version (v11, v12…)

- **Option A:** import it in the app via *Settings → Word list → Import new CSV version*. You'll see "X new, Y changed, Z removed" before it is applied.
- **Option B:** replace the bundled file. Put the new CSV in `data/`, update the name in `src/lib/master.ts` and the import path in `src/lib/store.ts`, run `npm run validate`, `npm run breakdowns` and `npm test`, then rebuild.

Either way:
- New ids become new cards.
- Removed ids keep their progress, hidden. It reappears if the id comes back.

## How studying works

- **Scheduler:** FSRS (`ts-fsrs`) with learning steps 1m/10m and relearning step 10m. Every button shows its next interval.
- **Daily limits:** 15 new cards and 150 reviews by default, editable in Settings. The day rolls over at 4:00 AM, Africa/Cairo time.
- **New card order:** priority (high first) → "don't know" words before unsorted ones → exam frequency (number of sources) → id.
- **Siblings:** one new card per word per day, so a word's other card types come on later days.
- **Card types** (toggle in Settings):
  - German→meaning
  - Arabic→German
  - Article drill (nouns with one article)
  - Typing (off by default; accepts ae/oe/ue/ss)
- **Sort mode:**
  - *I know it* → the word goes to review in 21–30 days.
  - *I don't know it* → the word goes to the front of the new-card queue.
  - *Skip* → the word is shown again later.
- **Keyboard:**
  - Space = show answer (then Good)
  - 1–4 = Again / Hard / Good / Easy
  - Article drill: 1/2/3 = der/die/das
  - Z = undo
