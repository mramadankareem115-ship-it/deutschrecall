import { useState } from 'react';
import { formatSources } from '../lib/csv';
import { highlightExample, IRREGULAR_FORMS } from '../lib/text';
import { speak, speakableLemma, ttsAvailable } from '../lib/tts';
import { isNoun, type Word } from '../lib/types';
import { getState, useStore, breakdownFor } from '../lib/store';
import { navigate } from '../router';
import { cls } from './ui';
import type { Breakdown } from '../lib/progress';

export const ARTICLE_COLOR: Record<string, string> = {
  der: 'text-der',
  die: 'text-die',
  das: 'text-das',
};

/** "der" in blue, "die" in red, "das" in green; "der / die" gets both colors. */
export function ArticleText({ article, className }: { article: string; className?: string }) {
  if (!article) return null;
  const parts = article.split('/').map((s) => s.trim());
  return (
    <span className={cls('font-semibold', className)}>
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && <span className="text-slate-400"> / </span>}
          <span className={ARTICLE_COLOR[p.toLowerCase()] ?? ''}>{p}</span>
        </span>
      ))}
    </span>
  );
}

export function GermanWord({ word, className, showArticle = true }: { word: Word; className?: string; showArticle?: boolean }) {
  return (
    <span className={className}>
      {showArticle && word.article && (
        <>
          <ArticleText article={word.article} />{' '}
        </>
      )}
      <span className={cls(showArticle && word.genders.length === 1 && ARTICLE_COLOR[word.genders[0]])}>{word.lemma}</span>
    </span>
  );
}

export function SpeakButton({ text, label = 'Play', className }: { text: string; label?: string; className?: string }) {
  const rate = useStore((s) => s.settings.ttsRate);
  if (!ttsAvailable()) return null;
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); speak(text, rate); }}
      aria-label={label}
      title={label}
      className={cls('inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-200 text-lg hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700', className)}
    >
      🔊
    </button>
  );
}

export function Arabic({ text, className }: { text: string; className?: string }) {
  return (
    <div dir="rtl" lang="ar" className={cls('ar text-right', className)}>
      {text}
    </div>
  );
}

export function Example({ word }: { word: Word }) {
  if (!word.example) return null;
  const extra = word.noPlural ? [] : [word.plural.replace(/\s*\(.*\)/, '')];
  const exact: string[] = [];
  // Separable verbs: "Ich rufe dich an" → highlight the verb and the prefix.
  const bd = breakdownFor(word.id);
  if (bd?.kind === 'verb') {
    const root = bd.parts.filter((p) => p.type !== 'prefix').map((p) => p.base ?? p.part).join('');
    extra.push(root);
    exact.push(...(IRREGULAR_FORMS[root] ?? []));
    if (bd.separable) exact.push(...bd.parts.filter((p) => p.type === 'prefix').map((p) => p.part));
  }
  const segs = highlightExample(word.example, word.lemma, extra, exact);
  return (
    <div className="flex items-start gap-2">
      <p lang="de" className="flex-1 text-lg leading-relaxed">
        {segs.map((s, i) =>
          s.hit ? (
            <mark key={i} className="rounded bg-amber-300/40 px-0.5 font-semibold text-inherit dark:bg-amber-400/25">{s.text}</mark>
          ) : (
            <span key={i}>{s.text}</span>
          ),
        )}
      </p>
      <SpeakButton text={word.example} label="Play example" className="h-9 w-9 text-base" />
    </div>
  );
}

export function PluralLine({ word }: { word: Word }) {
  if (!isNoun(word) || word.pos === 'plural noun') return null;
  return (
    <div className="text-slate-600 dark:text-slate-300">
      <span className="text-sm text-slate-500">Plural: </span>
      {word.noPlural ? <span className="italic text-slate-500">no plural</span> : (
        <>
          <span className="font-semibold text-die">die</span> {word.plural}
        </>
      )}
    </div>
  );
}

export function SeenIn({ word }: { word: Word }) {
  const [all, setAll] = useState(false);
  if (!word.sources.length) return null;
  const MAX = 4;
  const shown = all ? word.sources : word.sources.slice(0, MAX);
  const more = word.sources.length - shown.length;
  return (
    <p className="text-xs text-slate-500">
      Seen in: {formatSources(shown)}
      {more > 0 && (
        <button type="button" className="ml-1 underline" onClick={(e) => { e.stopPropagation(); setAll(true); }}>
          +{more} more ({word.tests.length} tests)
        </button>
      )}
    </p>
  );
}

export function BreakdownChips({ breakdown, onNavigate }: { breakdown: Breakdown; onNavigate?: (id: string) => void }) {
  const wordMap = getState().wordMap;
  return (
    <div>
      <div className="flex flex-wrap items-start gap-1.5">
        {breakdown.parts.map((p, i) => {
          const linking = p.type === 'linking';
          const linked = p.link && wordMap.has(p.link);
          const chip = (
            <div
              className={cls(
                'flex min-w-12 flex-col items-center rounded-xl border px-2.5 py-1.5 text-center',
                linking
                  ? 'border-dashed border-slate-300 text-slate-400 dark:border-slate-700 dark:text-slate-500'
                  : 'border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800',
                linked && 'underline-offset-4 hover:border-indigo-400',
              )}
              title={linking ? 'linking letter, no meaning' : p.english}
            >
              <span lang="de" className="font-semibold">
                {p.type === 'prefix' ? `${p.part}-` : linking ? `-${p.part}-` : (
                  <>
                    {p.article && <span className={cls('mr-1 text-xs font-normal', ARTICLE_COLOR[p.article])}>{p.article}</span>}
                    <span className={cls(linked && 'underline decoration-dotted')}>{p.part}</span>
                  </>
                )}
              </span>
              {p.base && <span className="text-[11px] text-slate-500">from {p.base}</span>}
              {!linking && p.arabic && <span dir="rtl" lang="ar" className="ar text-sm text-slate-700 dark:text-slate-300">{p.arabic}</span>}
              {!linking && p.english && <span className="text-[11px] leading-tight text-slate-500">{p.english}</span>}
              {linking && <span className="text-[10px]">linking</span>}
            </div>
          );
          return (
            <div key={i} className="flex items-center gap-1.5">
              {i > 0 && <span className="text-slate-400">+</span>}
              {linked ? (
                <button type="button" onClick={(e) => { e.stopPropagation(); (onNavigate ?? ((id) => navigate(`/word/${id}`)))(p.link!); }}>
                  {chip}
                </button>
              ) : chip}
            </div>
          );
        })}
      </div>
      {breakdown.kind === 'verb' && (
        <p className="mt-2 text-sm text-slate-500">
          {breakdown.separable ? 'Separable prefix: it moves to the end (ich rufe … an).' : 'Inseparable prefix: it always stays on the verb.'}
        </p>
      )}
      {breakdown.rule && <p className="mt-2 text-sm text-slate-500">{breakdown.rule}</p>}
      {breakdown.note && <p className="mt-1 text-sm text-slate-500">{breakdown.note}</p>}
    </div>
  );
}

/** The back of a card / word detail: meanings, plural, example, breakdown, sources, note. */
export function WordInfo({ word, showHeader = true, compact = false }: { word: Word; showHeader?: boolean; compact?: boolean }) {
  const edits = useStore((s) => s.edits); // re-render when breakdown edits change
  void edits;
  const note = useStore((s) => s.meta.get(word.id)?.note);
  const bd = breakdownFor(word.id);
  return (
    <div className="flex flex-col gap-3">
      {showHeader && (
        <div className="flex items-center gap-3">
          <h2 lang="de" className="flex-1 text-3xl font-bold"><GermanWord word={word} /></h2>
          <SpeakButton text={speakableLemma(word.lemma, word.article)} label="Play word" />
        </div>
      )}
      <Arabic text={word.arabic} className="text-2xl font-semibold" />
      <p className="text-lg text-slate-600 dark:text-slate-300">{word.english} <span className="text-sm text-slate-500">· {word.pos}</span></p>
      {bd && (
        <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/50">
          <BreakdownChips breakdown={bd} />
        </div>
      )}
      <PluralLine word={word} />
      {!compact && <Example word={word} />}
      {note && <p className="rounded-lg bg-amber-100 p-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">📝 {note}</p>}
      <SeenIn word={word} />
    </div>
  );
}
