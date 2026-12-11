'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Loader2, MessageCircleHeart, Moon, Send, Sun } from 'lucide-react';
import { CurrentUser } from '@psychology/types';
import { ApiError, apiClient, homeFor, setAuthToken } from '@/lib/api';
import { useTheme } from '@/components/theme-provider';
import { Alert, buttonClass } from '@/components/ui';
import { cn } from '@/lib/utils';

const BOT = process.env.NEXT_PUBLIC_BOT_USERNAME?.replace(/^@/, '');
const BOT_URL = BOT ? `https://t.me/${BOT}` : null;

/**
 * Staff sign in through the bot, never with a password (owner, 2026-12-11): "Panelni ochish" opens the panel
 * in Telegram, or gives a one-time link for a computer. Email + password stays only for an admin account
 * that has no Telegram, folded away.
 */
export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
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
      const res = await apiClient<{ token?: string; user: CurrentUser }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      if (res?.token) setAuthToken(res.token);
      // No reload and no second /me round trip: the dashboard starts with the user already known.
      queryClient.setQueryData(['currentUser'], res.user);
      router.replace(homeFor(res.user));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Ulanib bo‘lmadi. Qayta urinib ko‘ring.');
      setLoading(false);
    }
  };

  return (
    <main className="relative flex min-h-dvh items-center justify-center px-4 py-12">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}
        className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full text-fg-2 hover:bg-surface-2"
      >
        {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
      </button>

      <div className="w-full max-w-sm">
        <a href="/" className="-ml-2 mb-8 inline-flex h-11 items-center gap-2 rounded-full px-2 text-[0.9375rem] font-medium text-muted hover:text-fg">
          <ArrowLeft className="h-5 w-5" /> Bosh sahifa
        </a>
        <span className="grid h-14 w-14 place-items-center rounded-2xl bg-accent text-on-accent"><MessageCircleHeart className="h-7 w-7" /></span>
        <h1 className="mt-5 text-[1.75rem] font-bold leading-tight">Xodimlar paneli</h1>
        <p className="mt-2 text-base text-muted">Parol kerak emas. Botda <b className="text-fg">Panelni ochish</b> tugmasini bosing.</p>
        <ol className="mt-5 space-y-2 text-[0.9375rem] text-fg-2">
          <li><b className="text-fg">Telefonda:</b> «Telegramda ochish». Panel o‘sha yerda ochiladi.</li>
          <li><b className="text-fg">Kompyuterda:</b> «Brauzerda ochish». Havola 5 daqiqa ishlaydi.</li>
        </ol>

        {BOT_URL && (
          <a href={BOT_URL} target="_blank" rel="noopener noreferrer" className={cn(buttonClass('primary', 'lg'), 'mt-6 w-full')}>
            <Send className="h-5 w-5 shrink-0" /> <span className="min-w-0 truncate">Botni ochish: @{BOT}</span>
          </a>
        )}

        <details className="group mt-10 border-t border-line pt-4" open={Boolean(error)}>
          <summary className="flex h-11 cursor-pointer list-none items-center justify-center text-sm font-medium text-muted hover:text-fg">
            Telegramsiz administrator kirishi
          </summary>
        <form onSubmit={login} className="mt-3 space-y-3">
          {error && <Alert>{error}</Alert>}
          <label className="block">
            <span className="sr-only">Elektron pochta</span>
            <input className="field" type="email" placeholder="Elektron pochta" autoComplete="username" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="block">
            <span className="sr-only">Parol</span>
            <input className="field" type="password" placeholder="Parol" autoComplete="current-password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button type="submit" disabled={loading} className={cn(buttonClass('secondary', 'lg'), 'w-full')}>
            {loading && <Loader2 className="h-5 w-5 animate-spin" />} Kirish
          </button>
        </form>
        </details>
      </div>
    </main>
  );
}
