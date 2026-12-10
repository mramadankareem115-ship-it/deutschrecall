import { useDeferredValue, useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { normalizeQuery } from '../lib/text';
import { effectivePriority, wordStatus, type WordStatus } from '../lib/queue';
import { Arabic, GermanWord } from '../components/word';
import { Badge, Screen, STATUS_STYLE, cls } from '../components/ui';
import { navigate } from '../router';

const STATUSES: WordStatus[] = ['new', 'learning', 'review', 'known', 'suspended'];

type Filters = { pos: string; article: string; test: string; priority: string; status: string };
const EMPTY: Filters = { pos: '', article: '', test: '', priority: '', status: '' };

// Remember search & filters while navigating to a word and back.
let saved = { q: '', f: EMPTY, limit: 80 };

export default function Browse() {
  const s = useStore((x) => x);
  const [q, setQ] = useState(saved.q);
  const [f, setF] = useState<Filters>(saved.f);
  const [limit, setLimit] = useState(saved.limit);
  const dq = useDeferredValue(q);
  const posList = useMemo(() => {
    const n = new Map<string, number>();
    s.words.forEach((w) => n.set(w.pos, (n.get(w.pos) ?? 0) + 1));
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  }, [s.words]);
  const testList = useMemo(() => [...new Set(s.words.flatMap((w) => w.tests))].sort((a, b) => a - b), [s.words]);
  saved = { q, f, limit };

  const results = useMemo(() => {
    const nq = normalizeQuery(dq);
    return s.words.filter((w) => {
      if (f.pos && w.pos !== f.pos) return false;
      if (f.article && (f.article === 'none' ? w.genders.length > 0 : !w.genders.includes(f.article as never))) return false;
      if (f.test && !w.tests.includes(Number(f.test))) return false;
      if (f.priority && effectivePriority(w, s.meta.get(w.id)) !== f.priority) return false;
      if (f.status && wordStatus(w, s.cards, s.meta.get(w.id)) !== f.status) return false;
      if (nq && !(s.searchIndex.get(w.id) ?? '').includes(nq)) return false;
      return true;
    });
  }, [dq, f, s.words, s.meta, s.cards, s.searchIndex]);

  const sel = (key: keyof Filters, label: string, options: [string, string][]) => (
    <select
      aria-label={label}
      value={f[key]}
      onChange={(e) => { setF({ ...f, [key]: e.target.value }); setLimit(80); }}
      className={cls('min-h-10 rounded-lg border px-2 text-sm dark:bg-slate-900',
        f[key] ? 'border-indigo-500 text-indigo-600 dark:text-indigo-300' : 'border-slate-300 dark:border-slate-700')}
    >
      <option value="">{label}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  return (
    <Screen title="Browse">
      <input
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setLimit(80); }}
        placeholder="Search German, Arabic or English"
        className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-lg dark:border-slate-700 dark:bg-slate-900"
        autoCapitalize="off" autoCorrect="off" spellCheck={false}
      />
      <div className="mt-3 flex flex-wrap gap-2">
        {sel('pos', 'Part of speech', posList.map((p) => [p, p]))}
        {sel('article', 'Article', [['der', 'der'], ['die', 'die'], ['das', 'das'], ['none', 'no article']])}
        {sel('test', 'Lesen test', testList.map((t) => [String(t), `Test ${t}`]))}
        {sel('priority', 'Priority', [['high', 'high'], ['normal', 'normal'], ['low', 'low']])}
        {sel('status', 'Status', STATUSES.map((x) => [x, x]))}
        {(Object.values(f).some(Boolean) || q) && (
          <button className="min-h-10 px-2 text-sm text-slate-500 underline" onClick={() => { setF(EMPTY); setQ(''); }}>Clear</button>
        )}
      </div>
      <p className="mt-3 text-sm text-slate-500">{results.length} words</p>
      <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
        {results.slice(0, limit).map((w) => {
          const st = wordStatus(w, s.cards, s.meta.get(w.id));
          const prio = effectivePriority(w, s.meta.get(w.id));
          return (
            <li key={w.id}>
              <button onClick={() => navigate(`/word/${w.id}`)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-slate-100 dark:hover:bg-slate-900">
                <div className="min-w-0 flex-1">
                  <div lang="de" className="truncate text-lg font-medium"><GermanWord word={w} /></div>
                  <div className="truncate text-sm text-slate-500">{w.english}</div>
                </div>
                <div className="flex max-w-[45%] flex-col items-end gap-1">
                  <Arabic text={w.arabic} className="truncate text-base" />
                  <span className="flex gap-1">
                    {prio !== 'normal' && <Badge className={prio === 'high' ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300' : 'bg-slate-500/15 text-slate-500'}>{prio}</Badge>}
                    <Badge className={STATUS_STYLE[st]}>{st}</Badge>
                  </span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      {results.length > limit && (
        <button className="mt-3 min-h-12 rounded-xl bg-slate-200 dark:bg-slate-800" onClick={() => setLimit(limit + 200)}>
          Show more ({results.length - limit} left)
        </button>
      )}
    </Screen>
  );
}
