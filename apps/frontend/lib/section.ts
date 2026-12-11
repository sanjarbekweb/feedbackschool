'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/**
 * The section (staff role) an admin works in, e.g. the principal choosing "Direktor".
 * Sent with every request as `X-Section`; the API applies it to admins only. Empty = all sections.
 * Kept in localStorage so the dashboard remembers it; the Panel button still asks every time.
 */
const KEY = 'feedbackschool_section';
const listeners = new Set<() => void>();

export function getSection(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

function write(section: string) {
  try {
    if (section) localStorage.setItem(KEY, section);
    else localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useSection = () => useSyncExternalStore(subscribe, getSection, () => '');

/** Switches section and drops cached lists of the old one (keeps the signed-in user). */
export function useSetSection() {
  const queryClient = useQueryClient();
  return useCallback(
    (section: string) => {
      if (section === getSection()) return;
      write(section);
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'currentUser' && q.queryKey[0] !== 'sections' });
    },
    [queryClient],
  );
}

export const clearSection = () => write('');
