'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { TEXT_SIZES, useTextSize } from '@/lib/text-size';
import { haptic } from '@/lib/pwa';
import { cn } from '@/lib/utils';

/** A− · current size · A+, with four dots showing where you are. Big targets: the people who need it see poorly. */
export function TextSizeControl({ className }: { className?: string }) {
  const { step, setStep, label, max } = useTextSize();
  const change = (delta: number) => {
    haptic();
    setStep(step + delta);
  };
  const btn =
    'grid h-12 w-12 shrink-0 place-items-center rounded-full border border-line-strong bg-surface text-fg transition active:scale-95 hover:border-accent disabled:opacity-35';

  return (
    <div className={cn('flex items-center gap-3', className)} role="group" aria-label="Matn o‘lchami">
      <button type="button" className={btn} onClick={() => change(-1)} disabled={step === 0} aria-label="Matnni kichraytirish">
        <Minus className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1 text-center" aria-live="polite">
        <p className="truncate text-base font-semibold">{label}</p>
        <div className="mt-1.5 flex justify-center gap-1.5" aria-hidden>
          {TEXT_SIZES.map((t, i) => (
            <span key={t.label} className={cn('h-1.5 w-5 rounded-full', i <= step ? 'bg-accent' : 'bg-line-strong')} />
          ))}
        </div>
      </div>
      <button type="button" className={btn} onClick={() => change(1)} disabled={step === max} aria-label="Matnni kattalashtirish">
        <Plus className="h-5 w-5" />
      </button>
    </div>
  );
}

/** "Aa" button that opens the size control right under it. Used in the phone top bar and the chat header. */
export function TextSizeButton({ className }: { className?: string }) {
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Matn o‘lchami"
        aria-expanded={open}
        className={cn(
          'grid h-11 w-11 place-items-center rounded-xl text-fg-2 transition hover:bg-surface-2 active:bg-surface-2',
          open && 'bg-surface-2 text-fg',
        )}
      >
        <span aria-hidden className="text-lg font-bold leading-none tracking-tight">
          A<span className="text-[0.8em]">a</span>
        </span>
      </button>
      {open && (
        <>
          <button type="button" aria-label="Yopish" className="fixed inset-0 z-30 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-40 mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-line bg-surface p-4 shadow-xl">
            <p className="mb-3 text-[0.9375rem] font-semibold text-fg-2">Matn o‘lchami</p>
            <TextSizeControl />
          </div>
        </>
      )}
    </div>
  );
}
