'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronRight, MessageSquare, Search } from 'lucide-react';
import { ConversationListItem, ConversationStatus, UserRole } from '@psychology/types';
import { paginatedApiClient, useCurrentUser } from '@/lib/api';
import { CATEGORY, STATUS, fmt, roleName, studentName } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { Card, CaseId, CategoryBadge, EmptyState, Loading, Page, PageHeader, Pagination, StatusBadge, WaitTime } from '@/components/ui';

/**
 * One case row, two lines at every width: who + when, then topic + how long they have waited.
 * Waiting rows carry a highlighter stripe instead of a status badge, so phones stay uncluttered.
 */
export function CaseRow({ c, showRole }: { c: ConversationListItem; showRole?: boolean }) {
  const waiting = c.status === ConversationStatus.UNANSWERED;
  const last = c.lastMessageAt || c.createdAt;
  return (
    <Link
      href={`/dashboard/conversations/${c.id}`}
      className="group relative flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2 active:bg-surface-2 sm:gap-4 sm:px-6 sm:py-4"
    >
      {waiting && <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-highlight" aria-hidden />}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <CaseId>{c.caseId}</CaseId>
          <span className="min-w-0 truncate text-base font-semibold text-fg">
            {studentName(c)}
            {showRole && c.recipientRoleId && <span className="font-normal text-muted"> → {roleName(c.recipientRoleId)}</span>}
          </span>
          <time dateTime={String(last)} className="ml-auto shrink-0 text-sm text-muted sm:hidden">{fmt.short(last)}</time>
          <span className="ml-auto hidden shrink-0 sm:block"><StatusBadge status={c.status} /></span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9375rem] text-muted sm:gap-x-4">
          <CategoryBadge category={c.category} />
          {waiting ? (
            <WaitTime since={last} compact />
          ) : (
            <>
              <span className="sm:hidden"><StatusBadge status={c.status} /></span>
              <span className="hidden sm:inline">{fmt.dateTime(last)}</span>
            </>
          )}
          <span className="hidden items-center gap-1.5 sm:inline-flex" title="Xabarlar soni"><MessageSquare className="h-4 w-4" />{c._count?.messages ?? 1}</span>
        </div>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted transition group-hover:translate-x-0.5" />
    </Link>
  );
}

interface ConversationListProps {
  initialStatus?: ConversationStatus;
  title: string;
  description: string;
}

const SORTS = { activity: 'Oxirgi xabar', newest: 'Eng yangi', oldest: 'Uzoq kutgan' } as const;

export function ConversationList({ initialStatus, title, description }: ConversationListProps) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState<string>(initialStatus ?? 'ALL');
  const [category, setCategory] = useState('ALL');
  const [sortBy, setSortBy] = useState<keyof typeof SORTS>(initialStatus === ConversationStatus.UNANSWERED ? 'oldest' : 'activity');
  const { data: user } = useCurrentUser();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Any filter change starts again from page 1.
  useEffect(() => {
    setPage(1);
  }, [debounced, status, category, sortBy]);

  const params = new URLSearchParams({ page: String(page), limit: '15' });
  if (sortBy !== 'activity') params.set('sortBy', sortBy);
  if (status !== 'ALL') params.set('status', status);
  if (category !== 'ALL') params.set('category', category);
  if (debounced) params.set('search', debounced);
  const qs = params.toString();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['conversations', qs],
    queryFn: () => paginatedApiClient<ConversationListItem>(`/api/conversations?${qs}`),
    placeholderData: keepPreviousData,
  });

  return (
    <Page>
      <PageHeader title={title} description={description} />

      <Card className="space-y-3 p-3 sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <label className="relative">
            <span className="sr-only">Murojaat raqamini qidirish</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
            <input type="search" inputMode="search" enterKeyHint="search" className="field pl-12" placeholder="Qidirish, masalan #A81F42" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <div className="grid grid-cols-2 gap-3 lg:contents">
            <select className="field min-w-0 pl-3 pr-8 sm:pl-4" aria-label="Mavzu" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="ALL">Mavzular</option>
              {Object.entries(CATEGORY).map(([key, c]) => <option key={key} value={key}>{c.label}</option>)}
            </select>
            <select className="field min-w-0 pl-3 pr-8 sm:pl-4" aria-label="Tartiblash" value={sortBy} onChange={(e) => setSortBy(e.target.value as keyof typeof SORTS)}>
              {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </div>
        {!initialStatus && (
          <div className="-mx-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="radiogroup" aria-label="Holat">
            {[['ALL', 'Hammasi'] as const, ...Object.entries(STATUS).filter(([k]) => k !== 'IN_PROGRESS').map(([k, v]) => [k, v.label] as const)].map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={status === key}
                onClick={() => setStatus(key)}
                className={cn(
                  'h-10 shrink-0 rounded-full border px-4 text-[0.9375rem] font-semibold transition',
                  status === key ? 'border-accent bg-accent text-on-accent' : 'border-line bg-surface text-fg-2 hover:border-line-strong active:bg-surface-2',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        {isLoading ? (
          <Loading label="Murojaatlar yuklanmoqda…" />
        ) : isError ? (
          <EmptyState title="Murojaatlar yuklanmadi" text="Internetni tekshirib, qayta urinib ko‘ring." />
        ) : !data?.data.length ? (
          <EmptyState title="Murojaat topilmadi" text="Qidiruv yoki filtrni o‘zgartirib ko‘ring." />
        ) : (
          <div className="divide-y divide-line">{data.data.map((c) => <CaseRow key={c.id} c={c} showRole={user?.role === UserRole.ADMIN} />)}</div>
        )}
        {data && <Pagination meta={data.meta} onPage={setPage} noun="ta murojaat" />}
      </Card>
    </Page>
  );
}
