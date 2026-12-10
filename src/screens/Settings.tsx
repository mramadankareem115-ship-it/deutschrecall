import { useRef, useState } from 'react';
import {
  applyCsv, exportBackup, hiddenIds, importBackup, previewCsv, revertToBundledCsv, updateSettings, useStore,
} from '../lib/store';
import { CARD_TYPE_LABEL, CARD_TYPES, type Settings as S } from '../lib/progress';
import { validStep } from '../lib/srs';
import { validTimeZone } from '../lib/day';
import { hasGermanVoice, speak } from '../lib/tts';
import type { CsvDiff } from '../lib/merge';
import { Btn, Card, Screen, Toggle } from '../components/ui';

function NumberField({ label, value, min, max, step = 1, onChange, hint }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void; hint?: string }) {
  const [v, setV] = useState(String(value));
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 py-1">
      <span><span className="block">{label}</span>{hint && <span className="block text-sm text-slate-500">{hint}</span>}</span>
      <input type="number" inputMode="decimal" min={min} max={max} step={step} value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          const n = Math.min(max, Math.max(min, Number(v)));
          if (Number.isFinite(n)) { onChange(n); setV(String(n)); } else setV(String(value));
        }}
        className="min-h-11 w-24 rounded-lg border border-slate-300 bg-white px-2 text-right dark:border-slate-700 dark:bg-slate-950" />
    </label>
  );
}

function StepsField({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [v, setV] = useState(value.join(' '));
  const parts = v.split(/[\s,]+/).filter(Boolean);
  const ok = parts.every(validStep);
  return (
    <label className="flex min-h-12 items-center justify-between gap-4 py-1">
      <span><span className="block">{label}</span><span className="block text-sm text-slate-500">e.g. “1m 10m” (m / h / d)</span></span>
      <input value={v} onChange={(e) => setV(e.target.value)} onBlur={() => ok && onChange(parts)}
        className={`min-h-11 w-32 rounded-lg border bg-white px-2 text-right dark:bg-slate-950 ${ok ? 'border-slate-300 dark:border-slate-700' : 'border-red-500'}`} />
    </label>
  );
}

const download = (name: string, text: string, type: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
};

export default function Settings() {
  const s = useStore((x) => x);
  const st = s.settings;
  const set = (p: Partial<S>) => updateSettings(p);
  const backupInput = useRef<HTMLInputElement>(null);
  const csvInput = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [pendingBackup, setPendingBackup] = useState<{ raw: unknown; name: string } | null>(null);
  const [pendingCsv, setPendingCsv] = useState<{ text: string; name: string; diff: CsvDiff; errors: string[]; count: number } | null>(null);
  const [tz, setTz] = useState(st.timeZone);
  const hidden = hiddenIds();

  const doExport = async () => {
    const b = await exportBackup();
    const d = new Date().toISOString().slice(0, 10);
    download(`deutschrecall-backup-${d}.json`, JSON.stringify(b), 'application/json');
    setMsg({ kind: 'ok', text: `Exported ${b.cards.length} cards and ${b.logs.length} reviews.` });
  };

  return (
    <Screen title="Settings">
      <div className="flex flex-col gap-4">
        {msg && <p className={`rounded-xl p-3 text-sm ${msg.kind === 'ok' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-red-500/15 text-red-600 dark:text-red-300'}`}>{msg.text}</p>}

        <Card>
          <h3 className="mb-1 font-semibold">Daily limits</h3>
          <NumberField label="New cards per day" value={st.newPerDay} min={0} max={500} onChange={(n) => set({ newPerDay: n })} />
          <NumberField label="Max reviews per day" value={st.maxReviewsPerDay} min={0} max={9999} onChange={(n) => set({ maxReviewsPerDay: n })} />
          <Toggle label="Include unsorted words" hint="New cards also come from words you haven't sorted yet (after “don't know” words)" checked={st.includeUnsorted} onChange={(v) => set({ includeUnsorted: v })} />
          <Toggle label="One new card per word per day" hint="Spread a word's other card types over later days" checked={st.buryNewSiblings} onChange={(v) => set({ buryNewSiblings: v })} />
        </Card>

        <Card>
          <h3 className="mb-1 font-semibold">Card types</h3>
          {CARD_TYPES.map((t) => (
            <Toggle key={t} label={CARD_TYPE_LABEL[t]}
              hint={{ meaning: 'Front: article + word. Back: meanings, plural, example', reverse: 'Front: Arabic. Recall the German, then reveal', article: 'Nouns only: tap der / die / das', typing: 'Type the German word for the Arabic meaning' }[t]}
              checked={st.cardTypes[t]} onChange={(v) => set({ cardTypes: { ...st.cardTypes, [t]: v } })} />
          ))}
        </Card>

        <Card>
          <h3 className="mb-1 font-semibold">Scheduling (FSRS)</h3>
          <StepsField label="Learning steps" value={st.learningSteps} onChange={(v) => set({ learningSteps: v })} />
          <StepsField label="Relearning steps" value={st.relearningSteps} onChange={(v) => set({ relearningSteps: v })} />
          <NumberField label="Desired retention" hint="0.80–0.97. Higher = more reviews" value={st.requestRetention} min={0.7} max={0.99} step={0.01} onChange={(n) => set({ requestRetention: n })} />
          <NumberField label="“I know it” first interval (days)" value={st.knownIntervalDays} min={1} max={365} onChange={(n) => set({ knownIntervalDays: n })} />
          <NumberField label="New day starts at (hour)" value={st.rolloverHour} min={0} max={23} onChange={(n) => set({ rolloverHour: n })} />
          <label className="flex min-h-12 items-center justify-between gap-4 py-1">
            <span><span className="block">Time zone</span><span className="block text-sm text-slate-500">Device: {Intl.DateTimeFormat().resolvedOptions().timeZone}</span></span>
            <input value={tz} onChange={(e) => setTz(e.target.value)} onBlur={() => (validTimeZone(tz) ? set({ timeZone: tz }) : setTz(st.timeZone))}
              className="min-h-11 w-44 rounded-lg border border-slate-300 bg-white px-2 text-right dark:border-slate-700 dark:bg-slate-950" list="tzs" />
            <datalist id="tzs"><option value="Africa/Cairo" /><option value="Europe/Berlin" /><option value={Intl.DateTimeFormat().resolvedOptions().timeZone} /></datalist>
          </label>
        </Card>

        <Card>
          <h3 className="mb-1 font-semibold">Display & sound</h3>
          <Toggle label="Dark mode" checked={st.theme === 'dark'} onChange={(v) => set({ theme: v ? 'dark' : 'light' })} />
          <Toggle label="Auto-play word on reveal" checked={st.autoPlayAudio} onChange={(v) => set({ autoPlayAudio: v })} />
          <NumberField label="Speech speed" value={st.ttsRate} min={0.5} max={1.5} step={0.05} onChange={(n) => set({ ttsRate: n })} />
          <div className="flex items-center justify-between py-1">
            <span className="text-sm text-slate-500">{hasGermanVoice() ? 'German voice found.' : 'No German voice found: install one in your phone’s text-to-speech settings.'}</span>
            <Btn kind="ghost" onClick={() => speak('Guten Morgen! Wie geht es dir?', st.ttsRate)}>Test 🔊</Btn>
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <h3 className="font-semibold">Backup</h3>
          <p className="text-sm text-slate-500">Your progress lives only on this device. Export a backup regularly, and import it to move between phone and laptop.</p>
          <div className="flex flex-wrap gap-2">
            <Btn kind="primary" onClick={doExport}>Export progress (JSON)</Btn>
            <Btn onClick={() => backupInput.current?.click()}>Import backup…</Btn>
          </div>
          <input ref={backupInput} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            try { setPendingBackup({ raw: JSON.parse(await f.text()), name: f.name }); } catch { setMsg({ kind: 'err', text: 'That file is not valid JSON.' }); }
          }} />
          {pendingBackup && (
            <div className="rounded-xl border border-amber-500/50 p-3 text-sm">
              <p>Replace <b>all</b> progress on this device with “{pendingBackup.name}”? Export a backup of this device first if you're not sure.</p>
              <div className="mt-2 flex gap-2">
                <Btn kind="danger" onClick={async () => {
                  try { await importBackup(pendingBackup.raw); setMsg({ kind: 'ok', text: 'Backup imported.' }); }
                  catch (err) { setMsg({ kind: 'err', text: (err as Error).message }); }
                  setPendingBackup(null);
                }}>Replace progress</Btn>
                <Btn kind="ghost" onClick={() => setPendingBackup(null)}>Cancel</Btn>
              </div>
            </div>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <h3 className="font-semibold">Word list</h3>
          <p className="text-sm text-slate-500">
            Using <b>{s.csvSource.name}</b> ({s.words.length} words){s.csvSource.importedAt ? `, imported ${new Date(s.csvSource.importedAt).toLocaleDateString()}` : ', built into the app'}.
            {hidden.length > 0 && <> Progress for {hidden.length} word{hidden.length > 1 ? 's' : ''} not in this list is kept but hidden.</>}
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => csvInput.current?.click()}>Import new CSV version…</Btn>
            {s.csvSource.importedAt && <Btn kind="ghost" onClick={async () => { await revertToBundledCsv(); setMsg({ kind: 'ok', text: 'Back to the built-in word list.' }); }}>Use built-in list</Btn>}
          </div>
          <input ref={csvInput} type="file" accept=".csv,text/csv" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = '';
            if (!f) return;
            const text = await f.text();
            setPendingCsv({ text, name: f.name, ...previewCsv(text) });
          }} />
          {pendingCsv && (
            <div className="rounded-xl border border-indigo-500/50 p-3 text-sm">
              <p className="font-semibold">{pendingCsv.name}: {pendingCsv.count} words</p>
              <p className="mt-1"><b className="text-emerald-500">{pendingCsv.diff.added.length} new</b>, <b className="text-amber-500">{pendingCsv.diff.changed.length} changed</b>, <b className="text-red-500">{pendingCsv.diff.removed.length} removed</b>, {pendingCsv.diff.unchanged} unchanged.</p>
              {pendingCsv.errors.length > 0 && <ul className="mt-2 list-disc pl-5 text-red-500">{pendingCsv.errors.slice(0, 5).map((e) => <li key={e}>{e}</li>)}</ul>}
              <details className="mt-2">
                <summary className="cursor-pointer text-slate-500">Details</summary>
                <ul className="mt-1 max-h-60 overflow-y-auto text-xs">
                  {pendingCsv.diff.added.slice(0, 100).map((w) => <li key={w.id}>+ {w.id} {w.lemma}</li>)}
                  {pendingCsv.diff.changed.slice(0, 100).map((c) => <li key={c.after.id}>~ {c.after.id} {c.after.lemma}: {c.fields.join(', ')}</li>)}
                  {pendingCsv.diff.removed.slice(0, 100).map((w) => <li key={w.id}>− {w.id} {w.lemma} (progress kept, hidden)</li>)}
                </ul>
              </details>
              <div className="mt-2 flex gap-2">
                <Btn kind="primary" disabled={!pendingCsv.count} onClick={async () => {
                  await applyCsv(pendingCsv.text, pendingCsv.name);
                  setMsg({ kind: 'ok', text: `Now using ${pendingCsv.name}: ${pendingCsv.diff.added.length} new, ${pendingCsv.diff.changed.length} changed, ${pendingCsv.diff.removed.length} removed.` });
                  setPendingCsv(null);
                }}>Use this version</Btn>
                <Btn kind="ghost" onClick={() => setPendingCsv(null)}>Cancel</Btn>
              </div>
            </div>
          )}
        </Card>

        <Card>
          <h3 className="mb-1 font-semibold">Keyboard (desktop)</h3>
          <p className="text-sm text-slate-500">Space = show answer (then Good) · 1–4 = Again / Hard / Good / Easy · Article drill: 1 der, 2 die, 3 das · Z = undo · Sort mode: 1 know, 2 don't know, 3 skip</p>
        </Card>
      </div>
    </Screen>
  );
}
