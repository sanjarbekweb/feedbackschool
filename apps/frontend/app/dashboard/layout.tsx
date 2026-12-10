'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle } from 'lucide-react';
import { Sidebar } from '@/components/sidebar';
import { Navbar } from '@/components/navbar';
import { MobileNav } from '@/components/mobile-nav';
import { OfflineBar } from '@/components/pwa';
import { PullToRefresh } from '@/components/pull-to-refresh';
import { Button, Loading } from '@/components/ui';
import { ApiError, useCurrentUser, useStatistics } from '@/lib/api';
import { useAppBadge, useVisualViewportHeight } from '@/lib/pwa';
import { useRealtimeEvents } from '@/lib/sse';
import { cn } from '@/lib/utils';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const mainRef = useRef<HTMLElement>(null);
  const pathname = usePathname() ?? '';
  const isChat = pathname.startsWith('/dashboard/conversations/');
  const { data: user, error, isPending, refetch } = useCurrentUser();
  const { data: stats } = useStatistics();
  const { status } = useRealtimeEvents(Boolean(user));
  const unauthorized = error instanceof ApiError && (error.status === 401 || error.status === 403);
  const unanswered = stats?.unansweredCount ?? 0;

  useAppBadge(unanswered);
  useVisualViewportHeight();

  useEffect(() => {
    if (unauthorized) router.replace('/login');
  }, [unauthorized, router]);

  // A new page starts at the top, like a native app.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const refreshAll = useCallback(() => queryClient.refetchQueries({ type: 'active' }), [queryClient]);

  if (isPending) return <Loading className="min-h-dvh" label="Seans tekshirilmoqda…" />;

  if (error || !user) {
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <div className="card max-w-md p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-danger" />
          <h1 className="mt-4 text-xl font-semibold">{unauthorized ? 'Seans tugadi' : 'Panelga ulanib bo‘lmadi'}</h1>
          <p className="mt-2 text-base text-muted">
            {unauthorized ? 'Kirish sahifasiga o‘tilmoqda…' : 'Internetni tekshirib, qayta urinib ko‘ring.'}
          </p>
          {!unauthorized && <Button className="mt-6" onClick={() => refetch()}>Qayta urinish</Button>}
        </div>
      </div>
    );
  }

  return (
    // --app-h is the visible height while the iPhone keyboard is open (lib/pwa.ts).
    <div className="flex h-[var(--app-h,100dvh)] overflow-hidden">
      <div className="hidden lg:flex">
        <Sidebar connectionStatus={status} unanswered={unanswered} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBar />
        {/* The chat is full-screen on phones: it has its own header with a back button. */}
        <div className={cn(isChat && 'hidden lg:block')}>
          <Navbar user={user} connection={status} />
        </div>
        <main
          ref={mainRef}
          className={cn(
            'flex-1 overflow-y-auto overscroll-y-contain',
            isChat ? 'p-0 lg:p-8 2xl:p-10' : 'pb-32 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-5 sm:px-6 lg:px-10 lg:pb-10 lg:pt-8 2xl:px-14',
          )}
        >
          {isChat ? children : <PullToRefresh scrollRef={mainRef} onRefresh={refreshAll}>{children}</PullToRefresh>}
        </main>
      </div>

      <MobileNav unanswered={unanswered} user={user} connection={status} />
    </div>
  );
}
