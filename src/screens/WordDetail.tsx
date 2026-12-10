import { useState } from 'react';
import { breakdownFor, GENERATED_BREAKDOWNS, metaFor, resetWord, revertBreakdown, saveBreakdownEdit, updateMeta, useStore } from '../lib/store';
import { applicableTypes, effectivePriority, wordStatus } from '../lib/queue';
import { CARD_TYPE_LABEL } from '../lib/progress';
import { cardKey, formatInterval, State } from '../lib/srs';
import { WordInfo } from '../components/word';
import BreakdownEditor from '../components/BreakdownEditor';
import { Badge, Btn, Card, Screen, STATUS_STYLE, cls } from '../components/ui';
import type { Priority } from '../lib/types';

const STATE_NAME = ['new', 'learning', 'review', 'relearning'];

export default function WordDetail({ id }: { id: string }) {
  const s = useStore((x) => x);
  const word = s.wordMap.get(id);
  const [editing, setEditing] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const meta = s.meta.get(id) ?? metaFor(id);
  const [note, setNote] = useState(meta.note ?? '');

  if (!word) return <Screen title="Word not found"><p>No word with id {id} in the current list.</p></Screen>;

  const status = wordStatus(word, s.cards, meta);
  const prio = effectivePriority(word, meta);
  const bd = breakdownFor(id);
  const edited = s.edits.has(id);
  const now = Date.now();

  return (
    <Screen title={word.lemma} right={<Badge className={STATUS_STYLE[status]}>{status}</Badge>}>
      <div className="flex flex-col gap-4">
        <Card><WordInfo word={word} /></Card>

        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-semibold">Word breakdown {edited && <span className="text-xs font-normal text-indigo-500">(your edit)</span>}</h3>
            {!editing && <Btn kind="ghost" className="text-sm" onClick={() => setEditing(true)}>{bd ? 'Edit' : 'Add'}</Btn>}
          </div>
          {editing ? (
            <BreakdownEditor word={word} initial={bd} onDone={() => setEditing(false)} />
          ) : (
            <>
              {!bd && <p className="text-sm text-slate-500">No breakdown for this word.</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                {bd && <Btn kind="ghost" className="text-sm text-red-500" onClick={() => saveBreakdownEdit(id, null)}>Delete breakdown</Btn>}
                {edited && GENERATED_BREAKDOWNS[id] !== undefined && <Btn kind="ghost" className="text-sm" onClick={() => revertBreakdown(id)}>Restore original</Btn>}
                {edited && GENERATED_BREAKDOWNS[id] === undefined && bd && <Btn kind="ghost" className="text-sm" onClick={() => revertBreakdown(id)}>Remove my breakdown</Btn>}
              </div>
            </>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span>Priority</span>
            <div className="flex overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700">
              {(['low', 'normal', 'high'] as Priority[]).map((p) => (
                <button key={p} onClick={() => updateMeta(id, { priority: p === word.priority ? undefined : p })}
                  className={cls('min-h-10 px-4 text-sm', prio === p ? 'bg-indigo-600 text-white' : 'hover:bg-slate-200 dark:hover:bg-slate-800')}>
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => updateMeta(id, { suspended: !meta.suspended })}>{meta.suspended ? 'Unsuspend' : 'Suspend'}</Btn>
            {confirmReset ? (
              <>
                <Btn kind="danger" onClick={async () => { await resetWord(id); setConfirmReset(false); }}>Yes, reset progress</Btn>
                <Btn kind="ghost" onClick={() => setConfirmReset(false)}>Cancel</Btn>
              </>
            ) : (
              <Btn kind="ghost" onClick={() => setConfirmReset(true)}>Reset progress</Btn>
            )}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-slate-500">Personal note</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (meta.note ?? '') && updateMeta(id, { note: note.trim() || undefined })}
              rows={2} className="rounded-xl border border-slate-300 bg-white p-2 dark:border-slate-700 dark:bg-slate-950" placeholder="e.g. a memory trick (saved automatically)" dir="auto" />
          </label>
        </Card>

        <Card>
          <h3 className="mb-2 font-semibold">Cards</h3>
          <table className="w-full text-sm">
            <thead className="text-left text-slate-500"><tr><th className="py-1 font-normal">Type</th><th className="font-normal">State</th><th className="font-normal">Due</th><th className="font-normal">Reviews</th><th className="font-normal">Lapses</th></tr></thead>
            <tbody>
              {applicableTypes(word).map((t) => {
                const c = s.cards.get(cardKey(id, t));
                const on = s.settings.cardTypes[t];
                return (
                  <tr key={t} className={cls('border-t border-slate-200 dark:border-slate-800', !on && 'opacity-50')}>
                    <td className="py-1.5">{CARD_TYPE_LABEL[t]}{!on && ' (off)'}</td>
                    <td>{c ? STATE_NAME[c.state] : 'new'}</td>
                    <td>{c && c.state !== State.New ? (c.due <= now ? 'now' : `in ${formatInterval(c.due - now)}`) : '—'}</td>
                    <td>{c?.reps ?? 0}</td>
                    <td>{c?.lapses ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-500">{word.id} · sorted as: {meta.status}</p>
        </Card>
      </div>
    </Screen>
  );
}
