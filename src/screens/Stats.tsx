import { useMemo, useState } from 'react';
import { getQueue, today, useStore } from '../lib/store';
import { countToday } from '../lib/queue';
import { hardestWords, perTestProgress, reviewsPerDay, statusCounts, streak } from '../lib/stats';
import { Arabic, GermanWord } from '../components/word';
import { Card, Screen } from '../components/ui';
import { navigate } from '../router';

function Tile({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <Card className="flex flex-col gap-1 p-3">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-3xl font-bold tabular-nums">{value}</span>
      {sub && <span className="text-xs text-slate-500">{sub}</span>}
    </Card>
  );
}

function ReviewsChart({ data }: { data: { day: string; total: number; again: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const W = 360, H = 170, padL = 26, padB = 20, padT = 8;
  const max = Math.max(5, ...data.map((d) => d.total));
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const tick = max / step > 5 ? step * 2 : max / step > 2 ? step : step / 2;
  const top = Math.ceil(max / tick) * tick;
  const ticks = Array.from({ length: Math.round(top / tick) + 1 }, (_, i) => i * tick);
  const bw = (W - padL) / data.length;
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / top);
  const fmt = (k: string) => new Date(k + 'T12:00:00Z').toLocaleDateString([], { month: 'short', day: 'numeric' });
  const h = hover != null ? data[hover] : null;

  return (
    <div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Reviews per day, last 30 days" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W} y1={y(t)} y2={y(t)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
              <text x={padL - 6} y={y(t) + 4} textAnchor="end" className="fill-slate-500 text-[11px]">{t}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = padL + i * bw + 1;
            const w = Math.max(2, bw - 2);
            const hgt = y(0) - y(d.total);
            return (
              <g key={d.day} onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
                <rect x={padL + i * bw} y={padT} width={bw} height={H - padT - padB} fill="transparent" />
                {d.total > 0 && (
                  <path
                    d={`M${x},${y(0)} v${-Math.max(0, hgt - 4)} q0,-4 4,-4 h${w - 8} q4,0 4,4 v${Math.max(0, hgt - 4)} z`}
                    className={hover === i ? 'fill-indigo-400' : 'fill-indigo-500'}
                  />
                )}
              </g>
            );
          })}
          <line x1={padL} x2={W} y1={y(0)} y2={y(0)} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1} />
          {[0, 10, 20, 29].map((i) => (
            <text key={i} x={padL + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="fill-slate-500 text-[11px]">{i === 29 ? 'Today' : fmt(data[i].day)}</text>
          ))}
        </svg>
        {h && (
          <div className="pointer-events-none absolute top-0 rounded-lg bg-slate-900 px-2 py-1 text-xs text-white shadow dark:bg-slate-100 dark:text-slate-900"
            style={{ left: `${Math.min(80, ((padL + hover! * bw) / W) * 100)}%` }}>
            <b>{fmt(h.day)}</b>: {h.total} reviews{h.total ? `, ${h.again} Again` : ''}
          </div>
        )}
      </div>
      <button className="mt-1 text-xs text-slate-500 underline" onClick={() => setTable(!table)}>{table ? 'Hide table' : 'Show as table'}</button>
      {table && (
        <table className="mt-2 w-full text-sm">
          <thead className="text-left text-slate-500"><tr><th className="font-normal">Day</th><th className="font-normal">Reviews</th><th className="font-normal">Again</th></tr></thead>
          <tbody>{[...data].reverse().map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.total}</td><td>{d.again}</td></tr>)}</tbody>
        </table>
      )}
    </div>
  );
}

const STATUS_ROWS = [
  ['new', 'New', 'bg-sky-500'],
  ['learning', 'Learning', 'bg-orange-500'],
  ['review', 'Review', 'bg-emerald-500'],
  ['known', 'Known (interval ≥ 21 days)', 'bg-violet-500'],
  ['suspended', 'Suspended', 'bg-slate-500'],
] as const;

export default function Stats() {
  const s = useStore((x) => x);
  const now = Date.now();
  const day = today(now);
  const q = useMemo(() => getQueue(now), [s.cards, s.meta, s.settings, s.words, s.logs]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = countToday(s.logs, day.key);
  const reviewedToday = s.logs.filter((l) => l.day === day.key).length;
  const status = useMemo(() => statusCounts(s.words, s.cards, s.meta), [s.words, s.cards, s.meta]);
  const tests = useMemo(() => perTestProgress(s.words, s.cards, s.meta), [s.words, s.cards, s.meta]);
  const hard = useMemo(() => hardestWords(s.words, s.cards), [s.words, s.cards]);
  const chart = useMemo(() => reviewsPerDay(s.logs, day.key), [s.logs, day.key]);
  const total = s.words.length || 1;

  return (
    <Screen title="Stats">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile label="Due today" value={q.reviews.length + q.learningDue.length + q.learningLater.length} sub={q.reviewsOverLimit ? `+${q.reviewsOverLimit} over limit` : undefined} />
          <Tile label="New today" value={c.newDone} sub={`${q.newCards.length} left of ${s.settings.newPerDay}`} />
          <Tile label="Reviewed today" value={reviewedToday} />
          <Tile label="Streak" value={streak(s.logs, day.key)} sub="days" />
        </div>

        <Card>
          <h3 className="mb-3 font-semibold">Words by status</h3>
          <div className="flex flex-col gap-2">
            {STATUS_ROWS.map(([k, label, color]) => (
              <div key={k} className="grid grid-cols-[1fr_auto] items-center gap-x-3 text-sm">
                <span>{label}</span>
                <span className="tabular-nums">{status[k]}</span>
                <div className="col-span-2 h-2 rounded-full bg-slate-200 dark:bg-slate-800">
                  <div className={`h-2 rounded-full ${color}`} style={{ width: `${(status[k] / total) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h3 className="mb-2 font-semibold">Reviews per day, last 30 days</h3>
          <ReviewsChart data={chart} />
        </Card>

        <Card>
          <h3 className="mb-1 font-semibold">Progress per Lesen test</h3>
          <p className="mb-3 text-xs text-slate-500">Dark = known, light = being learned</p>
          <div className="flex flex-col gap-2.5">
            {tests.map((t) => {
              const pk = t.total ? Math.round((t.known / t.total) * 100) : 0;
              return (
                <button key={t.test} className="text-left" onClick={() => navigate('/browse')}>
                  <div className="flex justify-between text-sm">
                    <span>Test {t.test}: <b>{pk}% known</b></span>
                    <span className="text-slate-500 tabular-nums">{t.known} / {t.total}</span>
                  </div>
                  <div className="mt-1 flex h-2 gap-[2px] overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className="h-2 rounded-full bg-violet-500" style={{ width: `${(t.known / (t.total || 1)) * 100}%` }} />
                    <div className="h-2 rounded-full bg-violet-500/35" style={{ width: `${((t.studied - t.known) / (t.total || 1)) * 100}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        <Card>
          <h3 className="mb-2 font-semibold">Hardest words (most lapses)</h3>
          {hard.length === 0 ? <p className="text-sm text-slate-500">No lapses yet. A lapse is pressing Again on a review card.</p> : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {hard.map(({ word, lapses }) => (
                <li key={word.id}>
                  <button onClick={() => navigate(`/word/${word.id}`)} className="flex w-full items-center gap-3 py-2 text-left">
                    <span className="flex-1 font-medium"><GermanWord word={word} /></span>
                    <Arabic text={word.arabic} className="max-w-[40%] truncate text-sm" />
                    <span className="w-16 text-right text-sm text-red-500 tabular-nums">{lapses} lapse{lapses > 1 ? 's' : ''}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Screen>
  );
}
