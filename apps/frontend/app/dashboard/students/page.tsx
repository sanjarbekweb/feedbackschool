'use client';

import React, { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { StudentDirectoryItem } from '@psychology/types';
import { paginatedApiClient } from '@/lib/api';
import { fmt, studentClass, studentName } from '@/lib/labels';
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
        description={`Sizga murojaat qilgan o‘quvchilar${data ? ` — ${data.meta.total} nafar` : ''}`}
      />

      <Card className="flat-list overflow-hidden">
        {isLoading ? (
          <Loading label="O‘quvchilar yuklanmoqda…" />
        ) : !data?.data.length ? (
          <EmptyState icon={Users} title="Hali o‘quvchi yo‘q" text="O‘quvchi sizga murojaat yuborgach, shu yerda ko‘rinadi." />
        ) : (
          <ul className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {data.data.map((s) => {
              const cls = studentClass({ student: s });
              return (
                <li key={s.id} className="flex items-center gap-4 bg-surface px-4 py-4 sm:p-6">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-accent-soft text-[0.9375rem] font-bold text-accent-fg">
                    {cls ?? '—'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold">{studentName({ student: s })}</p>
                    <p className="mt-0.5 truncate text-[0.9375rem] text-muted">
                      {s._count?.conversations ?? 0} ta murojaat · {fmt.date(s.createdAt)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {data && <Pagination meta={data.meta} onPage={setPage} noun="nafar o‘quvchi" />}
      </Card>
    </Page>
  );
}
