'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Loader2, Lock, MessageCircleHeart, Moon, Send, ShieldCheck, Sun, Zap } from 'lucide-react';
import { ApiError, apiClient, setAuthToken } from '@/lib/api';
import { useTheme } from '@/components/theme-provider';
import { Alert, buttonClass } from '@/components/ui';
import { cn } from '@/lib/utils';

const BOT = process.env.NEXT_PUBLIC_BOT_USERNAME?.replace(/^@/, '');
const BOT_URL = BOT ? `https://t.me/${BOT}` : null;

const POINTS = [
  { icon: ShieldCheck, title: 'Ochiq', text: 'Har bir murojaatda kim yozgani ko‘rinadi: o‘quvchi, ota-ona yoki o‘qituvchi.' },
  { icon: Lock, title: 'Alohida', text: 'Har bir lavozim faqat o‘ziga yozilgan murojaatlarni ko‘radi.' },
  { icon: Zap, title: 'Tezkor', text: 'Yangi xabarlar Telegramdagi o‘sha botda va shu panelda darhol paydo bo‘ladi.' },
];

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { theme, toggleTheme } = useTheme();

  // The passwordless role picker was removed (2026-12-11): anyone could sign in as staff with it.
  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiClient<{ token?: string }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      if (res?.token) setAuthToken(res.token);
      window.location.href = '/dashboard';
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Ulanib bo‘lmadi. Qayta urinib ko‘ring.');
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand panel (laptop+) */}
      <section className="relative hidden overflow-hidden bg-accent p-12 text-on-accent lg:flex lg:flex-col lg:justify-between 2xl:p-16">
        <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-on-accent/10 blur-3xl" />
        <div className="absolute -bottom-40 -left-20 h-[28rem] w-[28rem] rounded-full bg-black/10 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-on-accent/15"><MessageCircleHeart className="h-6 w-6" /></span>
          <span className="text-xl font-bold">Maktab yordam xizmati</span>
        </div>
        <div className="relative space-y-8">
          <h2 className="max-w-lg text-[2.75rem] font-bold leading-[1.1] tracking-tight">Maktab ovozini eshitadigan joy</h2>
          <ul className="space-y-5">
            {POINTS.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-on-accent/15"><Icon className="h-5 w-5" /></span>
                <div>
                  <p className="text-lg font-semibold">{title}</p>
                  <p className="text-base text-on-accent/80">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-on-accent/70">Javoblaringiz yozgan kishiga to‘liq matni bilan darhol yetkaziladi.</p>
      </section>

      {/* Role picker */}
      <section className="relative flex min-w-0 items-center justify-center px-4 py-12 sm:px-8">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}
          className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-xl border border-line bg-surface text-fg-2 hover:text-fg sm:right-8 sm:top-8"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="w-full max-w-xl">
          <div className="mb-8 lg:hidden">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent text-on-accent shadow-lg shadow-accent/30"><MessageCircleHeart className="h-7 w-7" /></span>
          </div>
          <a href="/" className="mb-6 inline-flex h-11 items-center gap-2 rounded-xl text-base font-medium text-muted hover:text-fg">
            <ArrowLeft className="h-5 w-5" /> Bosh sahifa
          </a>
          <h1 className="text-[2rem] font-bold leading-tight sm:text-[2.5rem]">Xodimlar paneli</h1>
          <p className="mt-2 text-lg text-muted">Panel Telegram botidagi “Panel” tugmasi orqali ochiladi va sizni o‘zi tanib oladi.</p>

          {BOT_URL && (
            <a href={BOT_URL} target="_blank" rel="noopener noreferrer" className={cn(buttonClass('primary', 'lg'), 'mt-8 w-full')}>
              <Send className="h-5 w-5 shrink-0" /> <span className="min-w-0 truncate">Botni ochish: @{BOT}</span>
            </a>
          )}

          <form onSubmit={login} className="mt-10 space-y-4 border-t border-line pt-8">
            <p className="text-base font-semibold text-fg">Kompyuterdan: pochta va parol bilan</p>
            {error && <Alert>{error}</Alert>}
            <label className="block">
              <span className="mb-1.5 block text-[0.9375rem] font-medium text-fg-2">Elektron pochta</span>
              <input className="field" type="email" autoComplete="username" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[0.9375rem] font-medium text-fg-2">Parol</span>
              <input className="field" type="password" autoComplete="current-password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button type="submit" disabled={loading} className={cn(buttonClass('secondary', 'lg'), 'w-full')}>
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : null} Kirish
            </button>
            <p className="text-[0.9375rem] text-muted">Pochta va parolni administrator Sozlamalarda beradi.</p>
          </form>

          <p className="mt-8 flex items-start gap-2 text-[0.9375rem] text-muted">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
            Har bir lavozim faqat o‘ziga tegishli murojaatlarni ko‘radi.
          </p>
        </motion.div>
      </section>
    </div>
  );
}
