'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

/* ---------- Install (Add to Home Screen) ---------- */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'pwa_install_dismissed';
let deferred: BeforeInstallPromptEvent | null = null;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version += 1;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Registers the service worker (production only) and starts listening for the install prompt. Call once. */
export function initPwa() {
  if (typeof window === 'undefined') return;
  // The inline head script may have caught the event before React hydrated.
  const early = (window as Window & { __bip?: BeforeInstallPromptEvent }).__bip;
  if (early) {
    deferred = early;
    emit();
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // keep it for our own button instead of the browser's mini-bar
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    emit();
  });
  if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
    // Register after the page has loaded, so it never competes with first paint.
    const register = () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export type InstallMode = 'prompt' | 'ios' | 'installed' | 'unsupported';

/** How this device can install the app: a real prompt (Android/desktop Chrome), manual steps (iOS Safari), or not at all. */
export function useInstall() {
  useSyncExternalStore(subscribe, () => version, () => 0);
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    setMounted(true);
    try {
      setDismissed(localStorage.getItem(DISMISS_KEY) === '1');
    } catch {}
  }, []);

  const mode: InstallMode = !mounted
    ? 'unsupported'
    : isStandalone()
      ? 'installed'
      : deferred
        ? 'prompt'
        : isIos()
          ? 'ios'
          : 'unsupported';

  return {
    mode,
    dismissed,
    dismiss: () => {
      setDismissed(true);
      try {
        localStorage.setItem(DISMISS_KEY, '1');
      } catch {}
    },
    install: async () => {
      if (!deferred) return false;
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      emit();
      return outcome === 'accepted';
    },
  };
}

/* ---------- Device signals ---------- */

/** True while the device has a network connection. */
export function useOnline() {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener('online', l);
      window.addEventListener('offline', l);
      return () => {
        window.removeEventListener('online', l);
        window.removeEventListener('offline', l);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** The waiting count on the home-screen icon (installed app; Android, iOS 16.4+, desktop). */
export function useAppBadge(count: number) {
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (!nav.setAppBadge) return;
    (count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge?.())?.catch(() => undefined);
  }, [count]);
}

/**
 * iOS Safari keeps 100dvh when the keyboard opens, so the composer would hide under it.
 * We publish the visible height as --app-h and size the app shell with it.
 */
export function useVisualViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const update = () => {
      const keyboard = window.innerHeight - vv.height > 120;
      if (keyboard) {
        root.style.setProperty('--app-h', `${Math.round(vv.height)}px`);
        window.scrollTo(0, 0);
      } else {
        root.style.removeProperty('--app-h');
      }
    };
    vv.addEventListener('resize', update);
    return () => {
      vv.removeEventListener('resize', update);
      root.style.removeProperty('--app-h');
    };
  }, []);
}

/** Light haptic tick on Android; silently nothing elsewhere. */
export const haptic = () => {
  try {
    navigator.vibrate?.(8);
  } catch {}
};
