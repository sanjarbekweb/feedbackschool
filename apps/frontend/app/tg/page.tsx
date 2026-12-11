'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { MessageCircleHeart } from 'lucide-react';
import { CurrentUser } from '@psychology/types';
import { ApiError, apiClient, homeFor, setAuthToken } from '@/lib/api';
import { postTelegramEvent, readTelegramInitData } from '@/lib/telegram';
import { Alert, Loading } from '@/components/ui';

/**
 * Entry point of the dashboard when it is opened from the bot's "Panel" button.
 * Signs the staff member in with Telegram's signed launch data, then: admins (for example the principal)
 * choose a section, staff go straight to their cases. Client-side navigation, with the signed-in user
 * handed to the dashboard, so there is no second page load and no second /me request.
 */
export default function TelegramEntryPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    postTelegramEvent('web_app_ready');
    postTelegramEvent('web_app_expand');

    const initData = readTelegramInitData();
    if (!initData) {
      setError('Bu sahifa Telegram botidagi “Panel” tugmasi orqali ochiladi.');
      return;
    }
    router.prefetch('/dashboard');
    apiClient<{ token?: string; user: CurrentUser }>('/api/auth/telegram', { method: 'POST', body: JSON.stringify({ initData }) })
      .then((res) => {
        if (res?.token) setAuthToken(res.token);
        queryClient.setQueryData(['currentUser'], res.user);
        router.replace(homeFor(res.user));
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Ulanib bo‘lmadi. Panelni qayta oching.'));
  }, [router, queryClient]);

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
            <p className="text-[0.9375rem] text-muted">Botda /start ni bosing, keyin «Panelni ochish».</p>
          </div>
        ) : (
          <Loading label="Kirilmoqda…" className="mt-6" />
        )}
      </div>
    </main>
  );
}
