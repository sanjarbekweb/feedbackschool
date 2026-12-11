'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, LayoutGrid } from 'lucide-react';
import { UserRole } from '@psychology/types';
import { useCurrentUser, useSections } from '@/lib/api';
import { ROLES } from '@/lib/labels';
import { useSection, useSetSection } from '@/lib/section';
import { cn } from '@/lib/utils';
import { Card, Loading, Page } from '@/components/ui';

/**
 * "Qaysi bo‘limga kirasiz?": where an admin (for example the principal) lands after the bot's Panel button.
 * One tap opens that section's cases; the last choice is marked. Staff with one role never see this page.
 */
export default function SectionPage() {
  const router = useRouter();
  const { data: user } = useCurrentUser();
  const admin = user?.role === UserRole.ADMIN;
  const { data: sections, isLoading } = useSections(admin);
  const current = useSection();
  const setSection = useSetSection();

  useEffect(() => {
    if (user && !admin) router.replace('/dashboard');
  }, [user, admin, router]);

  const open = (id: string) => {
    setSection(id);
    router.replace('/dashboard');
  };
  const waitingAll = sections?.reduce((sum, s) => sum + s.unanswered, 0) ?? 0;
  const rows = [
    { id: '', name: 'Barcha bo‘limlar', unanswered: waitingAll, icon: LayoutGrid },
    ...(sections ?? []).map((s) => ({ ...s, icon: ROLES.find((r) => r.id === s.id)?.icon ?? LayoutGrid })),
  ];

  return (
    <Page className="max-w-xl">
      <header>
        <h1 className="text-[1.5rem] font-bold leading-tight sm:text-[1.75rem]">Qaysi bo‘limga kirasiz?</h1>
        <p className="mt-1 text-base text-muted">Keyin yuqoridagi bo‘lim nomidan istalgan payt almashtirasiz.</p>
      </header>

      {!admin || isLoading ? (
        <Loading />
      ) : (
        <Card className="flat-list divide-y divide-line overflow-hidden">
          {rows.map((s) => {
            const Icon = s.icon;
            const chosen = s.id === current;
            return (
              <button
                key={s.id || 'all'}
                type="button"
                onClick={() => open(s.id)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-2 active:bg-surface-2 sm:px-5"
              >
                <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-full', chosen ? 'bg-accent text-on-accent' : 'bg-surface-2 text-fg-2')}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-semibold">{s.name}</span>
                  <span className={cn('block text-[0.9375rem]', s.unanswered ? 'font-medium text-accent-fg' : 'text-muted')}>
                    {s.unanswered ? `${s.unanswered} ta javob kutmoqda` : 'Kutayotgan murojaat yo‘q'}
                  </span>
                </span>
                {chosen ? <Check className="h-5 w-5 shrink-0 text-accent" aria-label="Tanlangan" /> : <ChevronRight className="h-5 w-5 shrink-0 text-muted" />}
              </button>
            );
          })}
        </Card>
      )}
    </Page>
  );
}
