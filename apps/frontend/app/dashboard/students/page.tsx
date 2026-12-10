'use client';

import React, { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { CalendarDays, MessageSquare, ShieldCheck, Users } from 'lucide-react';
import { StudentDirectoryItem } from '@psychology/types';
import { paginatedApiClient } from '@/lib/api';
import { fmt } from '@/lib/labels';
import { Card, EmptyState, Loading, Page, PageHeader, Pagination } from '@/components/ui';

export default function StudentsPage() {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useQuery({
    queryKey: ['students', page],
    queryFn: () => paginatedApiClient<StudentDirectoryItem>(`/api/users/students?page=${page}&limit=24`),
    placeholderData: keepPreviousData,
  });

  return (
    <Page>
      <PageHeader
        title="O‘quvchilar"
        description={`Sizga murojaat qilgan o‘quvchilar${data ? ` — ${data.meta.total} ta` : ''}`}
      />

      <div className="flex items-start gap-3 rounded-2xl bg-accent-soft p-5 text-accent-fg">
        <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0" />
        <p className="text-base">
          <b>Shaxsiy ma’lumotlar himoyalangan.</b> O‘quvchilar faqat anonim raqam bilan ko‘rsatiladi.
        </p>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <Loading label="O‘quvchilar yuklanmoqda…" />
        ) : !data?.data.length ? (
          <EmptyState icon={Users} title="Hali o‘quvchi yo‘q" text="O‘quvchi sizga murojaat yuborgach, shu yerda ko‘rinadi." />
        ) : (
          <ul className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {data.data.map((s) => (
              <li key={s.id} className="flex items-center gap-4 bg-surface p-5 sm:p-6">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent-soft font-mono text-sm font-bold text-accent-fg">
                  {s.studentIdentifier?.slice(-4) ?? '—'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-semibold">{s.studentIdentifier ?? 'O‘quvchi'}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
                    <span className="inline-flex items-center gap-1.5"><MessageSquare className="h-4 w-4" />{s._count?.conversations ?? 0} murojaat</span>
                    <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{fmt.date(s.createdAt)}</span>
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {data && <Pagination meta={data.meta} onPage={setPage} noun="ta o‘quvchi" />}
      </Card>
    </Page>
  );
}
