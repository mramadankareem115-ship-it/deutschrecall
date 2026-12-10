import type { ReactNode } from 'react';
import { goBack } from '../router';

export function cls(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(' ');
}

export function Screen({ title, children, right, back = true }: { title: string; children: ReactNode; right?: ReactNode; back?: boolean }) {
  return (
    <div className="mx-auto flex min-h-full max-w-2xl flex-col">
      <header className="pt-safe sticky top-0 z-10 flex items-center gap-2 border-b border-slate-200 bg-slate-50/90 px-3 pb-2 backdrop-blur dark:border-slate-800 dark:bg-[#0b0f17]/90">
        {back && (
          <button onClick={() => goBack()} className="-ml-1 rounded-lg px-3 py-2 text-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800" aria-label="Back">
            ←
          </button>
        )}
        <h1 className="flex-1 truncate text-lg font-semibold">{title}</h1>
        {right}
      </header>
      <main className="flex flex-1 flex-col px-4 py-4">{children}</main>
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cls('rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900', className)}>{children}</div>;
}

export function Btn({
  children, onClick, kind = 'secondary', className, disabled, title, type = 'button',
}: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost'; className?: string; disabled?: boolean; title?: string; type?: 'button' | 'submit';
}) {
  const k = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-500 active:bg-indigo-700',
    secondary: 'bg-slate-200 text-slate-900 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
    danger: 'bg-red-600/90 text-white hover:bg-red-600',
    ghost: 'text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800',
  }[kind];
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick}
      className={cls('min-h-11 rounded-xl px-4 py-2 font-medium transition disabled:opacity-40', k, className)}>
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2">
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-sm text-slate-500">{hint}</span>}
      </span>
      <input type="checkbox" className="h-6 w-6 shrink-0 accent-indigo-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export const STATUS_STYLE: Record<string, string> = {
  new: 'bg-sky-500/15 text-sky-600 dark:text-sky-300',
  learning: 'bg-orange-500/15 text-orange-600 dark:text-orange-300',
  review: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  known: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  suspended: 'bg-slate-500/20 text-slate-600 dark:text-slate-400',
};

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cls('inline-block rounded-full px-2 py-0.5 text-xs font-medium', className)}>{children}</span>;
}
