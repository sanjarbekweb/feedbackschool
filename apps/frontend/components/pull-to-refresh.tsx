'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, Loader2 } from 'lucide-react';
import { haptic } from '@/lib/pwa';

const THRESHOLD = 64;
const MAX = 110;

/**
 * Pull down at the top of a scroll area to refresh, like a native app.
 * An installed iPhone app has no browser reload, so this is the only way to "refresh" there.
 * Touch only; mouse and keyboard users never see it.
 */
export function PullToRefresh({
  scrollRef,
  onRefresh,
  enabled = true,
  children,
}: {
  scrollRef: React.RefObject<HTMLElement>;
  onRefresh: () => Promise<unknown>;
  enabled?: boolean;
  children: React.ReactNode;
}) {
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const busy = useRef(false);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !enabled) return;
    let startY: number | null = null;
    let current = 0;
    let armed = false;

    const start = (e: TouchEvent) => {
      startY = el.scrollTop <= 0 && !busy.current ? e.touches[0]!.clientY : null;
    };
    const move = (e: TouchEvent) => {
      if (startY === null) return;
      const dy = e.touches[0]!.clientY - startY;
      if (dy <= 0 || el.scrollTop > 0) {
        if (current) {
          current = 0;
          setPull(0);
        }
        return;
      }
      current = Math.min(dy * 0.45, MAX);
      if (current >= THRESHOLD && !armed) haptic();
      armed = current >= THRESHOLD;
      setDragging(true);
      setPull(current);
    };
    const end = async () => {
      if (startY === null) return;
      startY = null;
      setDragging(false);
      const go = current >= THRESHOLD;
      current = 0;
      armed = false;
      if (!go) return setPull(0);
      busy.current = true;
      setRefreshing(true);
      setPull(THRESHOLD);
      try {
        // Keep the spinner up long enough to be seen, even when the data is already fresh.
        await Promise.all([refresh.current(), new Promise((r) => setTimeout(r, 500))]);
      } finally {
        busy.current = false;
        setRefreshing(false);
        setPull(0);
      }
    };

    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [scrollRef, enabled]);

  const progress = Math.min(pull / THRESHOLD, 1);
  const transition = dragging ? 'none' : 'transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)';

  return (
    <div className="relative">
      <div
        aria-hidden={!refreshing}
        role={refreshing ? 'status' : undefined}
        className="pointer-events-none absolute inset-x-0 top-0 flex justify-center"
        style={{ transform: `translateY(${pull - 44}px)`, opacity: progress, transition }}
      >
        <span className="grid h-10 w-10 place-items-center rounded-full border border-line bg-surface text-accent shadow-md">
          {refreshing ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-label="Yangilanmoqda" />
          ) : (
            <ArrowDown className="h-5 w-5 transition-transform" style={{ transform: `rotate(${progress >= 1 ? 180 : 0}deg)` }} />
          )}
        </span>
      </div>
      <div style={{ transform: pull ? `translateY(${pull}px)` : undefined, transition }}>{children}</div>
    </div>
  );
}
