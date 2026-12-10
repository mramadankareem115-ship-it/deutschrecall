import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { answerItem, getQueue, previewItem, undoLast, updateMeta, useStore, lastLog } from '../lib/store';
import { pickNext, LEARN_AHEAD_MS, type QueueItem } from '../lib/queue';
import { cardKey, formatInterval, GRADES, Rating, State, type Grade } from '../lib/srs';
import { checkTyping, type TypingResult } from '../lib/text';
import { speak, speakableLemma } from '../lib/tts';
import type { Word } from '../lib/types';
import { CARD_TYPE_LABEL } from '../lib/progress';
import { Arabic, ArticleText, GermanWord, SpeakButton, WordInfo } from '../components/word';
import { Btn, cls } from '../components/ui';
import { goBack, navigate } from '../router';

const GRADE_STYLE: Record<number, string> = {
  [Rating.Again]: 'bg-red-600 hover:bg-red-500',
  [Rating.Hard]: 'bg-amber-600 hover:bg-amber-500',
  [Rating.Good]: 'bg-emerald-600 hover:bg-emerald-500',
  [Rating.Easy]: 'bg-sky-600 hover:bg-sky-500',
};
const GRADE_LABEL: Record<number, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };
const UMLAUTS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'];

export default function Study() {
  const state = useStore((s) => s);
  const { settings, wordMap } = state;
  const [current, setCurrent] = useState<QueueItem | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [articlePick, setArticlePick] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [typingResult, setTypingResult] = useState<TypingResult | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const reviewsSinceNew = useRef(0);
  const lastKey = useRef<string | undefined>(undefined);
  const shownAt = useRef(Date.now());
  const inputRef = useRef<HTMLInputElement>(null);

  const showItem = useCallback((item: QueueItem | null) => {
    setCurrent(item);
    setRevealed(false);
    setArticlePick(null);
    setTyped('');
    setTypingResult(null);
    shownAt.current = Date.now();
    setNow(Date.now());
  }, []);

  const next = useCallback(() => {
    const n = Date.now();
    showItem(pickNext(getQueue(n), n, reviewsSinceNew.current, lastKey.current));
  }, [showItem]);

  useEffect(() => {
    if (state.ready) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.ready]);

  const queue = useMemo(() => getQueue(now), [now, state.cards, state.settings, state.meta, state.words, state.logs]); // eslint-disable-line react-hooks/exhaustive-deps

  // While waiting for learning cards, re-check every few seconds.
  useEffect(() => {
    if (current) return;
    const t = setInterval(() => {
      const n = Date.now();
      const item = pickNext(getQueue(n), n, reviewsSinceNew.current);
      if (item) showItem(item);
      else setNow(n);
    }, 5000);
    return () => clearInterval(t);
  }, [current, showItem]);

  const word: Word | undefined = current ? wordMap.get(current.wordId) : undefined;
  const preview = useMemo(() => (current ? previewItem(current, now) : null), [current, now]);

  const reveal = useCallback(() => {
    if (!current || !word || revealed) return;
    setRevealed(true);
    setNow(Date.now());
    if (settings.autoPlayAudio) speak(speakableLemma(word.lemma, word.article), settings.ttsRate);
  }, [current, word, revealed, settings.autoPlayAudio, settings.ttsRate]);

  const rate = useCallback(async (g: Grade) => {
    if (!current || busy) return;
    setBusy(true);
    const key = cardKey(current.wordId, current.type);
    const wasNew = !state.cards.get(key) || state.cards.get(key)!.state === State.New;
    try {
      await answerItem(current, g, Date.now() - shownAt.current);
    } finally {
      setBusy(false);
    }
    reviewsSinceNew.current = wasNew ? 0 : reviewsSinceNew.current + 1;
    lastKey.current = key;
    next();
  }, [current, busy, state.cards, next]);

  const pickArticle = useCallback((a: string) => {
    if (!word || articlePick) return;
    setArticlePick(a);
    setRevealed(true);
    setNow(Date.now());
    if (settings.autoPlayAudio) speak(speakableLemma(word.lemma, word.article), settings.ttsRate);
  }, [word, articlePick, settings.autoPlayAudio, settings.ttsRate]);

  const checkTyped = useCallback(() => {
    if (!word || typingResult) return;
    const r = checkTyping(typed, word.lemma, word.genders);
    setTypingResult(r);
    setRevealed(true);
    setNow(Date.now());
    if (settings.autoPlayAudio) speak(speakableLemma(word.lemma, word.article), settings.ttsRate);
  }, [word, typed, typingResult, settings.autoPlayAudio, settings.ttsRate]);

  const articleCorrect = !!(word && articlePick && word.genders.includes(articlePick as never));
  const suggested: Grade | null =
    current?.type === 'article' && articlePick ? (articleCorrect ? Rating.Good : Rating.Again)
      : current?.type === 'typing' && typingResult ? (typingResult.correct && typingResult.articleCorrect !== false ? Rating.Good : typingResult.correct ? Rating.Hard : Rating.Again)
        : null;

  const undo = useCallback(async () => {
    const item = await undoLast();
    if (item) {
      lastKey.current = undefined;
      showItem(item);
    }
  }, [showItem]);

  // Keyboard: Space = reveal / Good, 1–4 = ratings, 1–3 = der/die/das in the article drill, Enter = continue.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const inInput = (e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA';
      if (inInput) return;
      if (!current) return;
      if (e.key === 'z' || e.key === 'u') { undo(); return; }
      if (current.type === 'article' && !articlePick) {
        const a = { '1': 'der', '2': 'die', '3': 'das' }[e.key];
        if (a) { e.preventDefault(); pickArticle(a); }
        return;
      }
      if (current.type === 'article' && articlePick && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault(); rate(suggested!); return;
      }
      if (!revealed) {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (current.type === 'typing') checkTyped(); else reveal(); }
        return;
      }
      if (['1', '2', '3', '4'].includes(e.key)) { e.preventDefault(); rate(Number(e.key) as Grade); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); rate(suggested ?? Rating.Good); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, revealed, articlePick, reveal, rate, pickArticle, checkTyped, suggested, undo]);

  useEffect(() => {
    if (current?.type === 'typing' && !typingResult) setTimeout(() => inputRef.current?.focus(), 50);
  }, [current, typingResult]);

  const learningCount = queue.learningDue.length + queue.learningLater.length;
  const counts = (
    <div className="flex gap-3 text-sm font-semibold tabular-nums" aria-label="Cards left">
      <span className="text-sky-500" title="New">{queue.newCards.length}</span>
      <span className="text-orange-500" title="Learning">{learningCount}</span>
      <span className="text-emerald-500" title="Review">{queue.reviews.length}</span>
    </div>
  );

  const header = (
    <header className="pt-safe flex items-center gap-2 px-3 pb-2">
      <button onClick={() => goBack()} className="rounded-lg px-3 py-2 text-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800" aria-label="Back">←</button>
      <div className="flex-1">{counts}</div>
      {lastLog() && (
        <button onClick={undo} className="rounded-lg px-3 py-2 text-sm text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800" title="Undo last answer (Z)">
          ↶ Undo
        </button>
      )}
    </header>
  );

  if (!state.ready) return null;

  if (!current || !word) {
    const nextLearn = queue.learningLater[0]?.card?.due;
    return (
      <div className="mx-auto flex min-h-full max-w-2xl flex-col">
        {header}
        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          {nextLearn ? (
            <>
              <div className="text-5xl">⏳</div>
              <h2 className="text-2xl font-bold">Almost done</h2>
              <p className="text-slate-500">
                {queue.learningLater.length} learning card{queue.learningLater.length > 1 ? 's' : ''} left. The next one is due in{' '}
                <b>{formatInterval(Math.max(0, nextLearn - now - LEARN_AHEAD_MS) + 1)}</b> (at {new Date(nextLearn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).
              </p>
              <p className="text-sm text-slate-500">This page will continue by itself.</p>
            </>
          ) : (
            <>
              <div className="text-5xl">🎉</div>
              <h2 className="text-2xl font-bold">Done for today</h2>
              <p className="text-slate-500">
                {queue.newAvailable > 0 && <>You've reached today's limit of {settings.newPerDay} new cards. </>}
                {queue.reviewsOverLimit > 0 && <>{queue.reviewsOverLimit} more reviews are due but over the daily limit. </>}
                Come back tomorrow (new day starts at {settings.rolloverHour}:00).
              </p>
              <div className="flex gap-2">
                <Btn onClick={() => navigate('/sort')}>Sort new words</Btn>
                <Btn onClick={() => navigate('/settings')} kind="ghost">Change limits</Btn>
              </div>
            </>
          )}
          <Btn kind="primary" onClick={() => goBack()}>Home</Btn>
        </main>
      </div>
    );
  }

  const isNewCard = !current.card || current.card.state === State.New;
  const prompt = (() => {
    switch (current.type) {
      case 'meaning':
        return (
          <div className="flex flex-col items-center gap-3 text-center">
            <h2 lang="de" className="text-4xl font-bold leading-tight sm:text-5xl"><GermanWord word={word} /></h2>
            <div className="flex items-center gap-2 text-slate-500">
              <span>{word.pos}</span>
              <SpeakButton text={speakableLemma(word.lemma, word.article)} label="Play word" />
            </div>
          </div>
        );
      case 'reverse':
      case 'typing':
        return (
          <div className="flex flex-col items-center gap-2 text-center">
            <Arabic text={word.arabic} className="text-center text-4xl font-semibold" />
            <span className="text-slate-500">{word.pos}{current.type === 'typing' && word.genders.length ? ' · add the article if you know it' : ''}</span>
          </div>
        );
      case 'article':
        return (
          <div className="flex flex-col items-center gap-3 text-center">
            <h2 lang="de" className="text-4xl font-bold sm:text-5xl">
              {articlePick ? <GermanWord word={word} /> : <><span className="text-slate-400">___</span> {word.lemma}</>}
            </h2>
            {articlePick && (
              <p className={cls('text-lg font-semibold', articleCorrect ? 'text-emerald-500' : 'text-red-500')}>
                {articleCorrect ? '✓ Correct' : <>✗ It's <ArticleText article={word.article} /> {word.lemma}</>}
              </p>
            )}
          </div>
        );
    }
  })();

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      {header}
      <div className="flex items-center justify-between px-4 text-xs text-slate-500">
        <span>{CARD_TYPE_LABEL[current.type]}{isNewCard && <span className="ml-2 rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-500">new</span>}</span>
        <span className="flex gap-1">
          <button className="rounded px-2 py-1 hover:bg-slate-200 dark:hover:bg-slate-800" onClick={() => navigate(`/word/${word.id}`)}>Details</button>
          <button className="rounded px-2 py-1 hover:bg-slate-200 dark:hover:bg-slate-800" onClick={async () => { await updateMeta(word.id, { suspended: true }); lastKey.current = undefined; next(); }}>Suspend</button>
        </span>
      </div>

      <main
        className="flex flex-1 flex-col overflow-y-auto px-4 pb-4"
        onClick={() => { if (!revealed && (current.type === 'meaning' || current.type === 'reverse')) reveal(); }}
      >
        <div className={cls('flex flex-col justify-center', revealed ? 'pt-6' : 'flex-1')}>{prompt}</div>

        {current.type === 'typing' && (
          <form className="mx-auto mt-6 flex w-full max-w-md flex-col gap-3" onSubmit={(e) => { e.preventDefault(); checkTyped(); }}>
            <input
              ref={inputRef}
              lang="de"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={!!typingResult}
              autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
              placeholder="Type the German word"
              className={cls(
                'min-h-12 rounded-xl border bg-white px-4 text-xl dark:bg-slate-900',
                typingResult ? (typingResult.correct ? 'border-emerald-500' : 'border-red-500') : 'border-slate-300 dark:border-slate-700',
              )}
            />
            {!typingResult && (
              <div className="flex flex-wrap gap-2">
                {UMLAUTS.map((u) => (
                  <button key={u} type="button" className="min-h-11 min-w-11 rounded-lg bg-slate-200 text-lg font-semibold dark:bg-slate-800"
                    onClick={() => { setTyped((t) => t + u); inputRef.current?.focus(); }}>{u}</button>
                ))}
                <span className="self-center text-xs text-slate-500">or type ae / oe / ue / ss</span>
              </div>
            )}
            {typingResult && (
              <p className={cls('text-lg font-semibold', typingResult.correct ? 'text-emerald-500' : 'text-red-500')}>
                {typingResult.correct ? '✓ Correct' : `✗ You typed “${typed || '—'}”`}
                {typingResult.articleCorrect === false && <span className="block text-base text-amber-500">The word is right, but the article is <ArticleText article={word.article} />.</span>}
              </p>
            )}
          </form>
        )}

        {revealed && (
          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
            <WordInfo word={word} showHeader={current.type !== 'meaning' && current.type !== 'article'} />
          </div>
        )}
      </main>

      <footer className="pb-safe border-t border-slate-200 bg-slate-50 px-3 pt-3 dark:border-slate-800 dark:bg-[#0b0f17]">
        {current.type === 'article' && !articlePick ? (
          <div className="grid grid-cols-3 gap-2">
            {(['der', 'die', 'das'] as const).map((a, i) => (
              <button key={a} onClick={() => pickArticle(a)}
                className={cls('min-h-16 rounded-2xl text-2xl font-bold text-white', { der: 'bg-der', die: 'bg-die', das: 'bg-das' }[a])}>
                {a}<span className="block text-xs font-normal opacity-70">{i + 1}</span>
              </button>
            ))}
          </div>
        ) : current.type === 'article' && articlePick ? (
          <button onClick={() => rate(suggested!)} disabled={busy}
            className={cls('min-h-16 w-full rounded-2xl text-xl font-semibold text-white', articleCorrect ? 'bg-emerald-600' : 'bg-red-600')}>
            Continue <span className="text-sm font-normal opacity-80">({articleCorrect ? 'Good' : 'Again'} · {preview && formatInterval(preview[suggested!].due - now)})</span>
          </button>
        ) : !revealed ? (
          current.type === 'typing' ? (
            <Btn kind="primary" className="min-h-16 w-full text-xl" onClick={checkTyped}>Check</Btn>
          ) : (
            <Btn kind="primary" className="min-h-16 w-full text-xl" onClick={reveal}>Show answer <span className="hidden text-sm opacity-70 sm:inline">(Space)</span></Btn>
          )
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {GRADES.map((g) => (
              <button key={g} disabled={busy} onClick={() => rate(g)}
                className={cls(
                  'flex min-h-16 flex-col items-center justify-center rounded-2xl text-white transition',
                  GRADE_STYLE[g],
                  suggested && suggested !== g && 'opacity-50',
                  suggested === g && 'ring-2 ring-white/70',
                )}>
                <span className="text-xs opacity-90">{preview && formatInterval(preview[g].due - now)}</span>
                <span className="font-semibold">{GRADE_LABEL[g]}</span>
                <span className="hidden text-[10px] opacity-60 sm:block">{g}</span>
              </button>
            ))}
          </div>
        )}
      </footer>
    </div>
  );
}

