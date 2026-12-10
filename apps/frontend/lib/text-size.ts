'use client';

import { useEffect, useState } from 'react';
import { TEXT_SIZES, TEXT_SIZE_KEY } from './text-size-script';

export { TEXT_SIZES };
const EVENT = 'fs-text-size';

const clamp = (step: number) => Math.min(TEXT_SIZES.length - 1, Math.max(0, Math.round(step) || 0));

function readStep() {
  try {
    return clamp(Number(localStorage.getItem(TEXT_SIZE_KEY)));
  } catch {
    return 0;
  }
}

function applyStep(step: number) {
  document.documentElement.style.setProperty('--text-scale', String(TEXT_SIZES[step]!.scale));
}

/** Current step and a setter; every control on the page stays in sync. */
export function useTextSize() {
  const [step, setStepState] = useState(0);

  useEffect(() => {
    setStepState(readStep());
    const sync = () => setStepState(readStep());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setStep = (next: number) => {
    const value = clamp(next);
    applyStep(value);
    try {
      localStorage.setItem(TEXT_SIZE_KEY, String(value));
    } catch {
      // Private mode: the size still applies for this visit.
    }
    window.dispatchEvent(new Event(EVENT));
  };

  return { step, setStep, label: TEXT_SIZES[step]!.label, max: TEXT_SIZES.length - 1 };
}
