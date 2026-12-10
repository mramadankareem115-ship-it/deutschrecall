import { useEffect, useMemo, useState } from 'react';
import { getQueue, today, triageList, useStore, updateSettings } from '../lib/store';
import { countToday } from '../lib/queue';
import { streak } from '../lib/stats';
import { navigate } from '../router';
import { cls } from '../components/ui';

export default function Home() {
  const s = useStore((x) => x);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    const vis = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);
  const q = useMemo(() => getQueue(now), [now, s.cards, s.meta, s.settings, s.words, s.logs]); // eslint-disable-line react-hooks/exhaustive-deps
  const day = today(now);
  const done = countToday(s.logs, day.key);
  const reviewedToday = s.logs.filter((l) => l.day === day.key).length;
  const unsorted = useMemo(() => triageList().length, [s.meta, s.cards, s.words]); // eslint-disable-line react-hooks/exhaustive-deps
  const learning = q.learningDue.length + q.learningLater.length;
  const total = q.newCards.length + learning + q.reviews.length;
  const str = streak(s.logs, day.key);

  const tile = (label: string, path: string, icon: string, sub?: string) => (
    <button onClick={() => navigate(path)}
      className="flex min-h-24 flex-col items-start justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900">
      <span className="text-2xl">{icon}</span>
      <span>
        <span className="block font-semibold">{label}</span>
        {sub && <span className="block text-sm text-slate-500">{sub}</span>}
      </span>
    </button>
  );

  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-2xl flex-col gap-4 px-4">
      <header className="flex items-center justify-between pt-3">
        <div>
          <h1 className="text-2xl font-bold">Deutsch<span className="text-indigo-500">Recall</span></h1>
          <p className="text-sm text-slate-500">{str > 0 ? `🔥 ${str}-day streak · ` : ''}{reviewedToday} reviewed today</p>
        </div>
        <button
          onClick={() => updateSettings({ theme: s.settings.theme === 'dark' ? 'light' : 'dark' })}
          className="h-11 w-11 rounded-full bg-slate-200 text-xl dark:bg-slate-800" aria-label="Toggle light/dark mode">
          {s.settings.theme === 'dark' ? '☀️' : '🌙'}
        </button>
      </header>

      {s.error && <p className="rounded-xl bg-red-500/15 p-3 text-sm text-red-600 dark:text-red-300">{s.error}</p>}

      <button onClick={() => navigate('/study')}
        className={cls('flex min-h-44 flex-col items-center justify-center gap-3 rounded-3xl p-6 text-white shadow-lg transition active:scale-[0.99]',
          total ? 'bg-indigo-600 hover:bg-indigo-500' : 'bg-slate-700 hover:bg-slate-600')}>
        <span className="text-3xl font-bold">{total ? 'Study' : 'All done for now'}</span>
        <span className="flex gap-6 text-center">
          <span><span className="block text-2xl font-bold tabular-nums text-sky-200">{q.newCards.length}</span><span className="text-xs opacity-80">new</span></span>
          <span><span className="block text-2xl font-bold tabular-nums text-orange-200">{learning}</span><span className="text-xs opacity-80">learning</span></span>
          <span><span className="block text-2xl font-bold tabular-nums text-emerald-200">{q.reviews.length}</span><span className="text-xs opacity-80">review</span></span>
        </span>
        <span className="text-xs opacity-70">{done.newDone}/{s.settings.newPerDay} new · {done.reviewsDone}/{s.settings.maxReviewsPerDay} reviews today</span>
      </button>

      <div className="grid grid-cols-2 gap-3">
        {tile('Sort new words', '/sort', '🗂️', `${unsorted} unsorted`)}
        {tile('Browse', '/browse', '🔎', `${s.words.length} words`)}
        {tile('Stats', '/stats', '📊')}
        {tile('Settings', '/settings', '⚙️', 'Limits, cards, backup')}
      </div>
    </div>
  );
}
