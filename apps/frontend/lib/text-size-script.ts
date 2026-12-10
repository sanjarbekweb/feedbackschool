// Shared with the server-rendered root layout, so no 'use client' here.

/**
 * One app-wide text size, chosen by the person on this device (context/03-design-system.md → Text size).
 * Everything is rem-based, so scaling the root font size grows text, buttons and spacing together.
 */
export const TEXT_SIZES = [
  { scale: 1, label: 'Odatiy' },
  { scale: 1.125, label: 'Katta' },
  { scale: 1.25, label: 'Juda katta' },
  { scale: 1.375, label: 'Eng katta' },
] as const;

export const TEXT_SIZE_KEY = 'fs-text-size';

/** Inline <head> script: applies the stored size before first paint (no jump). Keep in step with TEXT_SIZES. */
export const textSizeScript = `try{var s=[${TEXT_SIZES.map((t) => t.scale).join(',')}][+localStorage.getItem('${TEXT_SIZE_KEY}')||0];if(s)document.documentElement.style.setProperty('--text-scale',String(s));}catch(e){}`;
