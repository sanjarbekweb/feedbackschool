'use client';

import React, { useEffect } from 'react';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { initPwa, useInstall, useOnline } from '@/lib/pwa';
import { Button } from '@/components/ui';
import { cn } from '@/lib/utils';

let started = false;

/** Mounted once in the root layout: service worker + install prompt listener. Renders nothing. */
export function PwaInit() {
  useEffect(() => {
    if (started) return;
    started = true;
    initPwa();
  }, []);
  return null;
}

/**
 * "Install the app" card. Android/desktop Chrome get a one-tap button;
 * iPhone Safari has no prompt, so we show the two taps it takes.
 * `always` shows it even after "Keyinroq" (used on the settings page).
 */
export function InstallCard({ always, className }: { always?: boolean; className?: string }) {
  const { mode, dismissed, dismiss, install } = useInstall();
  if (mode === 'unsupported' || (mode === 'installed' && !always) || (dismissed && !always)) return null;

  if (mode === 'installed') {
    return (
      <div className={cn('flex items-center gap-3 rounded-2xl bg-success-soft p-4 text-[0.9375rem] font-medium text-success', className)}>
        <Smartphone className="h-5 w-5 shrink-0" /> Ilova telefoningizga o‘rnatilgan.
      </div>
    );
  }

  return (
    <section className={cn('card relative flex gap-4 p-4 sm:p-5', className)} aria-label="Ilovani o‘rnatish">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={48} height={48} className="h-12 w-12 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <h2 className="pr-8 text-base font-semibold text-fg">Panelni telefoningizga o‘rnating</h2>
        {mode === 'prompt' ? (
          <>
            <p className="mt-1 text-[0.9375rem] text-muted">Bosh ekrandan bir bosishda ochiladi, alohida oynada, brauzersiz.</p>
            <Button className="mt-3" onClick={() => void install()}>
              <Download className="h-5 w-5" /> O‘rnatish
            </Button>
          </>
        ) : (
          <ol className="mt-2 space-y-2 text-[0.9375rem] text-fg-2">
            <li className="flex items-center gap-2">
              <span className="font-semibold">1.</span> Safari pastidagi
              <Share className="h-5 w-5 shrink-0 text-accent" aria-label="Ulashish" /> tugmasini bosing
            </li>
            <li className="flex items-center gap-2">
              <span className="font-semibold">2.</span>
              <PlusSquare className="h-5 w-5 shrink-0 text-accent" /> «Bosh ekranga» ni tanlang
            </li>
          </ol>
        )}
      </div>
      {!always && (
        <button type="button" onClick={dismiss} aria-label="Keyinroq" className="absolute right-2 top-2 grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg">
          <X className="h-5 w-5" />
        </button>
      )}
    </section>
  );
}

/** A slim bar while the phone has no internet, so nobody wonders why nothing loads. */
export function OfflineBar() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-fg px-4 py-2 text-sm font-semibold text-bg">
      <WifiOff className="h-4 w-4" /> Internet yo‘q. Ulanish tiklangach, hammasi yangilanadi.
    </div>
  );
}
