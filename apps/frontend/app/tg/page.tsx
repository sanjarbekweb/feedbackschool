'use client';

import { useEffect, useState } from 'react';
import { MessageCircleHeart } from 'lucide-react';
import { ApiError, apiClient, setAuthToken } from '@/lib/api';
import { postTelegramEvent, readTelegramInitData } from '@/lib/telegram';
import { Alert, Loading, buttonClass } from '@/components/ui';

/**
 * Entry point of the dashboard when it is opened from the bot's "Panel" button.
 * Signs the staff member in with Telegram's signed launch data, then opens the dashboard.
 */
export default function TelegramEntryPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    postTelegramEvent('web_app_ready');
    postTelegramEvent('web_app_expand');

    const initData = readTelegramInitData();
    if (!initData) {
      setError('Bu sahifa Telegram botidagi “Panel” tugmasi orqali ochiladi.');
      return;
    }
    apiClient<{ token?: string }>('/api/auth/telegram', { method: 'POST', body: JSON.stringify({ initData }) })
      .then((res) => {
        if (res?.token) setAuthToken(res.token);
        window.location.replace('/dashboard');
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Ulanib bo‘lmadi. Panelni qayta oching.'));
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-md text-center">
        <span className="mx-auto mb-6 grid h-14 w-14 place-items-center rounded-2xl bg-accent text-on-accent">
          <MessageCircleHeart className="h-7 w-7" />
        </span>
        <h1 className="text-[1.75rem] font-bold leading-tight">Xodimlar paneli</h1>
        {error ? (
          <div className="mt-6 space-y-4 text-left">
            <Alert>{error}</Alert>
            <a href="/login" className={buttonClass('secondary', 'lg') + ' w-full'}>Pochta va parol bilan kirish</a>
          </div>
        ) : (
          <Loading label="Kirilmoqda…" className="mt-6" />
        )}
      </div>
    </main>
  );
}
