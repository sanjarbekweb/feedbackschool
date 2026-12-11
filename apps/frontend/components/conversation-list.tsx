'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import { ConversationListItem, ConversationStatus, SenderType, UserRole } from '@psychology/types';
import { paginatedApiClient, useCurrentUser } from '@/lib/api';
import { CATEGORY, KIND_LABEL, STATUS, fmt, personBadge, personKind, roleName, studentName } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { useSection } from '@/lib/section';
import { Card, EmptyState, Loading, Page, PageHeader, Pagination, WaitTime } from '@/components/ui';

/**
 * One case row, like a chat in a messenger: avatar, who + when, then the last message.
 * A blue dot marks someone still waiting; the topic shows only when it is urgent or there is no preview.
 */
export function CaseRow({ c, showRole }: { c: ConversationListItem; showRole?: boolean }) {
  const waiting = c.status === ConversationStatus.UNANSWERED;
  const last = c.lastMessageAt || c.createdAt;
  const kind = personKind(c);
  const named = Boolean(c.student?.fullName);
  const urgent = c.category === 'URGENT';
  const preview = c.lastMessage;
  return (
    <Link
      href={`/dashboard/conversations/${c.id}`}
      prefetch={false}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 active:bg-surface-2 sm:px-5"
    >
      <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-surface-2 text-[0.9375rem] font-semibold text-fg-2">
        {personBadge(c)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className={cn('min-w-0 truncate text-base font-semibold', named ? 'text-fg' : 'text-muted')}>
            {studentName(c)}
            {kind && kind !== 'STUDENT' && <span className="font-normal text-muted"> · {KIND_LABEL[kind].toLowerCase()}</span>}
            {showRole && c.recipientRoleId && <span className="font-normal text-muted"> · {roleName(c.recipientRoleId)}</span>}
          </span>
          <time dateTime={String(last)} className={cn('ml-auto shrink-0 text-sm', waiting ? 'font-semibold text-accent-fg' : 'text-muted')}>
            {fmt.short(last)}
          </time>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-[0.9375rem] text-muted">
          <p className="min-w-0 flex-1 truncate">
            {urgent && <span className="font-semibold text-danger">Shoshilinch · </span>}
            {preview ? (
              <>
                {preview.senderType === SenderType.STAFF && <span className="text-fg-2">Siz: </span>}
                {preview.content}
              </>
            ) : (
              <>{CATEGORY[c.category]?.label ?? c.category} · {waiting ? <WaitTime since={last} tiny /> : STATUS[c.status]?.label}</>
            )}
          </p>
          {waiting && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-label="Javob kutmoqda" />}
        </div>
      </div>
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
  const [showSort, setShowSort] = useState(false);
  const { data: user } = useCurrentUser();
  const section = useSection();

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

      <div className="space-y-3">
        <div className="flex gap-2 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:gap-3">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Ism, sinf yoki murojaat raqami bo‘yicha qidirish</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
            <input type="search" inputMode="search" enterKeyHint="search" className="field rounded-full pl-12" placeholder="Ism, sinf yoki #raqam" value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <button
            type="button"
            onClick={() => setShowSort((v) => !v)}
            aria-expanded={showSort}
            aria-label="Saralash"
            className={cn(
              'grid h-12 w-12 shrink-0 place-items-center rounded-full border transition lg:hidden',
              showSort || category !== 'ALL' ? 'border-transparent bg-accent-soft text-accent-fg' : 'border-transparent bg-surface-2 text-fg-2',
            )}
          >
            <SlidersHorizontal className="h-5 w-5" />
          </button>
          <div className="hidden lg:contents">
            <select className="field min-w-0 pl-3 pr-8 sm:pl-4" aria-label="Mavzu" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="ALL">Mavzular</option>
              {Object.entries(CATEGORY).map(([key, c]) => <option key={key} value={key}>{c.label}</option>)}
            </select>
            <select className="field min-w-0 pl-3 pr-8 sm:pl-4" aria-label="Tartiblash" value={sortBy} onChange={(e) => setSortBy(e.target.value as keyof typeof SORTS)}>
              {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </div>
        {showSort && (
          <div className="grid grid-cols-2 gap-3 lg:hidden">
            <select className="field min-w-0 pl-3 pr-8" aria-label="Mavzu" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="ALL">Mavzular</option>
              {Object.entries(CATEGORY).map(([key, c]) => <option key={key} value={key}>{c.label}</option>)}
            </select>
            <select className="field min-w-0 pl-3 pr-8" aria-label="Tartiblash" value={sortBy} onChange={(e) => setSortBy(e.target.value as keyof typeof SORTS)}>
              {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        )}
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
                  'h-10 shrink-0 rounded-full px-4 text-[0.9375rem] font-semibold transition-colors',
                  status === key ? 'bg-fg text-bg' : 'bg-surface-2 text-fg-2 hover:bg-line',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      <Card className="flat-list overflow-hidden">
        {isLoading ? (
          <Loading label="Murojaatlar yuklanmoqda…" />
        ) : isError ? (
          <EmptyState title="Murojaatlar yuklanmadi" text="Internetni tekshirib, qayta urinib ko‘ring." />
        ) : !data?.data.length ? (
          <EmptyState title="Murojaat topilmadi" text="Qidiruv yoki filtrni o‘zgartirib ko‘ring." />
        ) : (
          <div className="divide-y divide-line">{data.data.map((c) => <CaseRow key={c.id} c={c} showRole={user?.role === UserRole.ADMIN && !section} />)}</div>
        )}
        {data && <Pagination meta={data.meta} onPage={setPage} noun="ta murojaat" />}
      </Card>
    </Page>
  );
}
