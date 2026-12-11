/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  darkMode: ['class'],
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        'surface-2': token('surface-2'),
        line: token('border'),
        'line-strong': token('border-strong'),
        fg: token('fg'),
        'fg-2': token('fg-2'),
        muted: token('muted'),
        accent: token('accent'),
        'accent-hover': token('accent-hover'),
        'accent-fg': token('accent-fg'),
        'accent-soft': token('accent-soft'),
        'on-accent': token('on-accent'),
        highlight: token('highlight'),
        'on-highlight': token('on-highlight'),
        cat: {
          general: token('cat-general'),
          academic: token('cat-academic'),
          personal: token('cat-personal'),
          social: token('cat-social'),
          urgent: token('cat-urgent'),
        },
        success: token('success'),
        'success-soft': token('success-soft'),
        warning: token('warning'),
        'warning-soft': token('warning-soft'),
        danger: token('danger'),
        'danger-soft': token('danger-soft'),
      },
      maxWidth: { content: '100rem' },
      fontFamily: { sans: ['var(--font-sans)', 'system-ui', 'sans-serif'] },
      keyframes: {
        'bubble-in': { from: { opacity: '0', transform: 'translateY(8px) scale(0.98)' }, to: { opacity: '1', transform: 'none' } },
      },
      animation: { 'bubble-in': 'bubble-in 420ms cubic-bezier(0.2, 0.8, 0.2, 1) both' },
    },
  },
  plugins: [],
};
