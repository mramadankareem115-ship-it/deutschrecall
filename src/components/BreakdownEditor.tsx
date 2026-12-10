import { useState } from 'react';
import type { Breakdown, BreakdownPart } from '../lib/progress';
import { articleRule, joinsToWord } from '../lib/breakdowns';
import { getState, saveBreakdownEdit } from '../lib/store';
import type { Word } from '../lib/types';
import { Btn, cls } from './ui';

const blank = (): BreakdownPart => ({ part: '', arabic: '', english: '' });

export default function BreakdownEditor({ word, initial, onDone }: { word: Word; initial: Breakdown | null; onDone: () => void }) {
  const [parts, setParts] = useState<BreakdownPart[]>(initial?.parts.map((p) => ({ ...p })) ?? [blank(), blank()]);
  const [separable, setSeparable] = useState(initial?.separable ?? false);
  const [note, setNote] = useState(initial?.note ?? '');
  const isVerb = word.pos === 'verb';
  const isNounWord = word.pos === 'noun' || word.pos === 'plural noun';

  const update = (i: number, patch: Partial<BreakdownPart>) =>
    setParts((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const cleaned = parts
    .filter((p) => p.part.trim())
    .map((p): BreakdownPart => {
      const out: BreakdownPart = { part: p.part.trim() };
      if (p.type) out.type = p.type;
      if (p.type === 'linking') { out.note = 'linking letter, no meaning'; return out; }
      if (p.base?.trim()) out.base = p.base.trim();
      if (p.article) out.article = p.article;
      if (p.arabic?.trim()) out.arabic = p.arabic.trim();
      if (p.english?.trim()) out.english = p.english.trim();
      if (p.type === 'prefix') out.note = separable ? 'separable prefix' : 'inseparable prefix';
      // Link to a card if the part (or its dictionary form) is a word in the list.
      const card = getState().lemmaMap.get(out.base ?? out.part);
      if (card && card.id !== word.id) out.link = card.id;
      return out;
    });
  const joins = joinsToWord(word.lemma, cleaned);

  const save = async () => {
    const bd: Breakdown = { kind: isVerb ? 'verb' : 'compound', parts: cleaned };
    if (isVerb) bd.separable = separable;
    if (isNounWord) {
      const rule = articleRule(word.lemma, word.genders.join(' / ') || word.article, cleaned);
      if (rule) bd.rule = rule;
    }
    if (note.trim()) bd.note = note.trim();
    await saveBreakdownEdit(word.id, bd);
    onDone();
  };

  const input = 'min-h-10 w-full rounded-lg border border-slate-300 bg-white px-2 dark:border-slate-700 dark:bg-slate-950';
  return (
    <div className="flex flex-col gap-3">
      {parts.map((p, i) => (
        <div key={i} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="mb-2 flex items-center gap-2">
            <span className="text-sm text-slate-500">Part {i + 1}</span>
            <select value={p.type ?? ''} onChange={(e) => update(i, { type: (e.target.value || undefined) as BreakdownPart['type'] })}
              className="min-h-9 rounded-lg border border-slate-300 px-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="">word</option>
              <option value="linking">linking letter</option>
              <option value="prefix">prefix</option>
            </select>
            <span className="flex-1" />
            <button className="px-2 text-sm text-slate-500" disabled={i === 0} onClick={() => setParts((ps) => { const c = [...ps]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; })}>↑</button>
            <button className="px-2 text-sm text-red-500" onClick={() => setParts((ps) => ps.filter((_, j) => j !== i))}>Remove</button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input className={input} placeholder="Part as in the word" value={p.part} onChange={(e) => update(i, { part: e.target.value })} lang="de" />
            {p.type !== 'linking' && (
              <>
                <input className={input} placeholder="Dictionary form (optional)" value={p.base ?? ''} onChange={(e) => update(i, { base: e.target.value })} lang="de" />
                <select className={input} value={p.article ?? ''} onChange={(e) => update(i, { article: e.target.value || undefined })}>
                  <option value="">no article</option><option>der</option><option>die</option><option>das</option>
                </select>
                <input className={input} placeholder="English" value={p.english ?? ''} onChange={(e) => update(i, { english: e.target.value })} />
                <input className={cls(input, 'ar col-span-2 text-right')} dir="rtl" lang="ar" placeholder="المعنى بالعربية" value={p.arabic ?? ''} onChange={(e) => update(i, { arabic: e.target.value })} />
              </>
            )}
          </div>
        </div>
      ))}
      <Btn onClick={() => setParts((ps) => [...ps, blank()])}>+ Add part</Btn>
      {isVerb && (
        <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={separable} onChange={(e) => setSeparable(e.target.checked)} /> Separable prefix</label>
      )}
      <input className={input} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      {!joins && cleaned.length > 0 && (
        <p className="text-sm text-amber-600 dark:text-amber-400">
          The parts spell “{cleaned.map((p) => p.part).join('')}”, not “{word.lemma}”. You can still save.
        </p>
      )}
      <div className="flex gap-2">
        <Btn kind="primary" onClick={save} disabled={cleaned.length < 2}>Save breakdown</Btn>
        <Btn kind="ghost" onClick={onDone}>Cancel</Btn>
      </div>
    </div>
  );
}
