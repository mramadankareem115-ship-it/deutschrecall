import { useCallback, useEffect, useMemo, useState } from 'react';
import { triage, triageList, undoTriage, useStore, type TriageUndo } from '../lib/store';
import { GermanWord, SpeakButton, WordInfo } from '../components/word';
import { Btn, Screen } from '../components/ui';
import { speakableLemma } from '../lib/tts';
import { navigate } from '../router';

export default function Triage() {
  const s = useStore((x) => x);
  // Freeze the order for this session so skipped words don't jump around.
  const [order, setOrder] = useState<string[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [showMeaning, setShowMeaning] = useState(false);
  const [history, setHistory] = useState<{ id: string; undo: TriageUndo }[]>([]);
  const [tally, setTally] = useState({ known: 0, unknown: 0, skip: 0 });

  useEffect(() => {
    if (s.ready && !order) setOrder(triageList().map((w) => w.id));
  }, [s.ready, order]);

  const remaining = useMemo(() => (order ?? []).slice(idx).filter((id) => s.wordMap.has(id)), [order, idx, s.wordMap]);
  const word = remaining.length ? s.wordMap.get(remaining[0]) : undefined;

  const choose = useCallback(async (c: 'known' | 'unknown' | 'skip') => {
    if (!word) return;
    const undo = await triage(word.id, c);
    setHistory((h) => [...h, { id: word.id, undo }]);
    setTally((t) => ({ ...t, [c]: t[c] + 1 }));
    setShowMeaning(false);
    setIdx((i) => i + 1 + (order!.slice(i).indexOf(word.id)));
  }, [word, order]);

  const undo = useCallback(async () => {
    const last = history[history.length - 1];
    if (!last) return;
    await undoTriage(last.id, last.undo);
    setHistory((h) => h.slice(0, -1));
    const pos = order!.indexOf(last.id);
    setIdx(pos >= 0 ? pos : 0);
    setShowMeaning(false);
  }, [history, order]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      if (e.key === '1' || e.key === 'ArrowRight') choose('known');
      else if (e.key === '2' || e.key === 'ArrowLeft') choose('unknown');
      else if (e.key === '3' || e.key === 'ArrowDown') choose('skip');
      else if (e.key === ' ') { e.preventDefault(); setShowMeaning((v) => !v); }
      else if (e.key === 'z') undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, undo]);

  return (
    <Screen
      title="Sort new words"
      right={history.length > 0 && <Btn kind="ghost" onClick={undo} className="text-sm">↶ Undo</Btn>}
    >
      <p className="mb-3 text-sm text-slate-500">
        {remaining.length} to sort · this session: {tally.known} known, {tally.unknown} to learn, {tally.skip} skipped
      </p>
      {!word ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <div className="text-5xl">✅</div>
          <h2 className="text-2xl font-bold">Nothing left to sort</h2>
          <Btn kind="primary" onClick={() => navigate('/study', true)}>Study now</Btn>
        </div>
      ) : (
        <>
          <div className="flex flex-1 flex-col justify-center gap-4" onClick={() => setShowMeaning(true)}>
            <div className="flex flex-col items-center gap-2 text-center">
              <h2 lang="de" className="text-4xl font-bold sm:text-5xl"><GermanWord word={word} /></h2>
              <div className="flex items-center gap-2 text-slate-500">
                <span>{word.pos} · seen {word.frequency}× in exams</span>
                <SpeakButton text={speakableLemma(word.lemma, word.article)} />
              </div>
            </div>
            {showMeaning ? (
              <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
                <WordInfo word={word} showHeader={false} compact />
              </div>
            ) : (
              <button className="mx-auto text-sm text-indigo-500 underline" onClick={() => setShowMeaning(true)}>Check the meaning (Space)</button>
            )}
          </div>
          <div className="pb-safe sticky bottom-0 grid grid-cols-3 gap-2 bg-slate-50 pt-3 dark:bg-[#0b0f17]">
            <button onClick={() => choose('unknown')} className="min-h-16 rounded-2xl bg-orange-600 font-semibold text-white hover:bg-orange-500">I don't know it<span className="block text-xs font-normal opacity-70">2 / ←</span></button>
            <button onClick={() => choose('skip')} className="min-h-16 rounded-2xl bg-slate-300 font-semibold dark:bg-slate-700">Skip<span className="block text-xs font-normal opacity-70">3 / ↓</span></button>
            <button onClick={() => choose('known')} className="min-h-16 rounded-2xl bg-emerald-600 font-semibold text-white hover:bg-emerald-500">I know it<span className="block text-xs font-normal opacity-70">1 / →</span></button>
          </div>
          <p className="mt-2 text-center text-xs text-slate-500">
            "I know it" schedules the word in {s.settings.knownIntervalDays}–{Math.round(s.settings.knownIntervalDays * 1.4)} days. "I don't know it" puts it first in the new-card queue.
          </p>
        </>
      )}
    </Screen>
  );
}
