'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { MessageCircleHeart } from 'lucide-react';
import { CurrentUser } from '@psychology/types';
import { ApiError, apiClient, homeFor, setAuthToken } from '@/lib/api';
import { Alert, Loading } from '@/components/ui';

/**
 * Opened from the bot's "Brauzerda ochish" button: `/kirish#<one-time code>`. Staff never type a password.
 * The code is in the fragment (never sent to a server log), removed from the address bar at once, and
 * exchanged for a session. It works once and for 5 minutes.
 */
export default function LinkLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const code = window.location.hash.slice(1);
    window.history.replaceState(null, '', '/kirish');
    if (!/^[\w-]{20,64}$/.test(code)) {
      setError('Havola to‘liq emas. Botda «Panelni ochish» tugmasini qayta bosing.');
      return;
    }
    router.prefetch('/dashboard');
    apiClient<{ token?: string; user: CurrentUser }>('/api/auth/link', { method: 'POST', body: JSON.stringify({ code }) })
      .then((res) => {
        if (res?.token) setAuthToken(res.token);
        queryClient.setQueryData(['currentUser'], res.user);
        router.replace(homeFor(res.user));
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Ulanib bo‘lmadi. Botda «Panelni ochish» ni qayta bosing.'));
  }, [router, queryClient]);

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent text-on-accent">
          <MessageCircleHeart className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-[1.75rem] font-bold leading-tight">Xodimlar paneli</h1>
        {error ? (
          <div className="mt-6 text-left">
            <Alert>{error}</Alert>
          </div>
        ) : (
          <Loading label="Kirilmoqda…" className="mt-2 py-10" />
        )}
      </div>
    </main>
  );
}
