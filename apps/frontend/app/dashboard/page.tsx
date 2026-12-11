'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, ChevronLeft, ChevronRight, Clock, Inbox, PenLine, PieChart, X } from 'lucide-react';
import { ConversationListItem, UserRole } from '@psychology/types';
import { apiClient, paginatedApiClient, useCurrentUser, useStatistics } from '@/lib/api';
import { CATEGORY, fmt } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { useSection } from '@/lib/section';
import { CaseRow } from '@/components/conversation-list';
import { buttonClass, Card, CardHeader, EmptyState, Loading, Page } from '@/components/ui';

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentyabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const WEEKDAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function useWeek(offset: number) {
  return useMemo(() => {
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() + offset * 7 - ((today.getDay() + 6) % 7));
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return { iso: iso(d), day: d.getDate(), label: WEEKDAYS[i]!, today: iso(d) === iso(today) };
    });
    const mid = new Date(monday);
    mid.setDate(monday.getDate() + 3);
    return { days, title: `${MONTHS[mid.getMonth()]} ${mid.getFullYear()}`, month: iso(mid).slice(0, 7) };
  }, [offset]);
}

const avgLabel = (minutes: number | null | undefined) => {
  if (minutes == null) return '—';
  if (minutes < 60) return `${Math.round(minutes)} daqiqa`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} soat`;
  return `${Math.round(minutes / 1440)} kun`;
};

export default function DashboardPage() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const week = useWeek(weekOffset);
  const { data: stats } = useStatistics();
  const { data: user } = useCurrentUser();
  const admin = user?.role === UserRole.ADMIN;
  const section = useSection();
  const showRole = admin && !section;

  const { data: activity } = useQuery({
    queryKey: ['calendar-dates', week.month],
    queryFn: () => apiClient<Record<string, number>>(`/api/conversations/calendar-dates?month=${week.month}`),
  });

  // The queue: everyone still waiting, longest wait first.
  const queueQs = new URLSearchParams({ limit: '8', status: 'UNANSWERED', sortBy: 'oldest' }).toString();
  const { data: queue, isLoading: queueLoading } = useQuery({
    queryKey: ['conversations', queueQs],
    queryFn: () => paginatedApiClient<ConversationListItem>(`/api/conversations?${queueQs}`),
  });

  const qs = new URLSearchParams({ limit: '6', sortBy: 'newest', ...(selected ? { date: selected } : {}) }).toString();
  const { data: recent, isLoading } = useQuery({
    queryKey: ['conversations', qs],
    queryFn: () => paginatedApiClient<ConversationListItem>(`/api/conversations?${qs}`),
  });

  const waiting = stats?.unansweredCount ?? queue?.meta.total ?? 0;
  const total = stats?.totalConversations ?? 0;
  const answered = (stats?.answeredCount ?? 0) + (stats?.closedCount ?? 0);
  const pct = total ? Math.round((answered / total) * 100) : 0;

  return (
    <Page>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="hidden items-center gap-2 text-[0.9375rem] font-medium text-muted sm:flex">
            {stats?.dutyRole ?? 'Bosh sahifa'}
            {admin && (
              <Link href="/dashboard/section" className="font-semibold text-accent-fg hover:underline">
                Bo‘limni almashtirish
              </Link>
            )}
          </p>
          <h1 className="text-[1.5rem] font-bold leading-tight text-fg sm:mt-1 sm:text-[1.75rem]">
            {waiting ? `${waiting} ta murojaat javob kutmoqda` : 'Barcha murojaatlarga javob berilgan'}
          </h1>
        </div>
        {waiting > 0 && queue?.data[0] && (
          <Link href={`/dashboard/conversations/${queue.data[0].id}`} className={cn(buttonClass('primary'), 'hidden sm:inline-flex')}>
            <PenLine className="h-5 w-5" />Javob yozish
          </Link>
        )}
      </header>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card className="flat-list overflow-hidden">
            <CardHeader
              icon={Clock}
              title="Kutayotganlar"
              description="Eng uzoq kutayotgan yuqorida"
              action={
                <Link href="/dashboard/unanswered" className={buttonClass('ghost')}>
                  Hammasi <ChevronRight className="h-5 w-5" />
                </Link>
              }
            />
            {queueLoading ? (
              <Loading />
            ) : !queue?.data.length ? (
              <EmptyState icon={CheckCircle2} title="Kutayotgan murojaat yo‘q" text="Yangi xabar kelsa, shu yerda va Telegramda darhol ko‘rasiz." />
            ) : (
              <div className="divide-y divide-line">{queue.data.map((c) => <CaseRow key={c.id} c={c} showRole={showRole} />)}</div>
            )}
          </Card>

          <Card className="flat-list overflow-hidden">
            <CardHeader
              icon={Inbox}
              title={selected ? `${fmt.date(selected)} kungi murojaatlar` : 'So‘nggi murojaatlar'}
              description={selected ? 'Kalendarda tanlangan kun' : 'Eng yangi kelib tushganlar'}
              action={
                selected ? (
                  <button type="button" onClick={() => setSelected(null)} className={buttonClass('secondary')}>
                    <X className="h-4 w-4" /> Tozalash
                  </button>
                ) : (
                  <Link href="/dashboard/inbox" className={buttonClass('ghost')}>
                    Barchasi <ChevronRight className="h-5 w-5" />
                  </Link>
                )
              }
            />
            {isLoading ? (
              <Loading />
            ) : !recent?.data.length ? (
              <EmptyState icon={CalendarDays} title={selected ? 'Bu kunda murojaat yo‘q' : 'Hozircha murojaat yo‘q'} />
            ) : (
              <div className="divide-y divide-line">{recent.data.map((c) => <CaseRow key={c.id} c={c} showRole={showRole} />)}</div>
            )}
          </Card>
        </div>

        {/* Numbers, calendar and topics: for tablets and computers. On phones they live in Statistika. */}
        <div className="hidden content-start gap-6 sm:grid sm:grid-cols-2 xl:grid-cols-1">
          <Card className="p-5 sm:p-6 sm:col-span-2 xl:col-span-1">
            <h2 className="text-lg font-semibold">Umumiy holat</h2>
            <dl className="mt-4 space-y-4">
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-[0.9375rem] text-fg-2">Javob berilgan</dt>
                  <dd className="text-[0.9375rem] font-semibold">{answered} / {total} <span className="text-muted">({pct}%)</span></dd>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Javob berilgan murojaatlar ulushi">
                  <div className="h-full rounded-full bg-success transition-[width]" style={{ width: `${pct}%` }} />
                </div>
              </div>
              {[
                ['O‘rtacha javob vaqti', avgLabel(stats?.averageResponseTimeMinutes)],
                ['So‘nggi 24 soatda', `${stats?.recentActivityCount ?? 0} ta xabar`],
                ['Murojaat qilganlar', `${stats?.totalStudents ?? 0} nafar`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3 border-t border-line pt-4">
                  <dt className="text-[0.9375rem] text-fg-2">{label}</dt>
                  <dd className="text-[0.9375rem] font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <div className="flex items-center justify-between px-5 pt-5 sm:px-6">
              <h2 className="text-lg font-semibold">{week.title}</h2>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setWeekOffset((w) => w - 1)} aria-label="Oldingi hafta" className="grid h-11 w-11 place-items-center rounded-xl text-fg-2 hover:bg-surface-2"><ChevronLeft className="h-5 w-5" /></button>
                {weekOffset !== 0 && (
                  <button type="button" onClick={() => {
                      setWeekOffset(0);
                      setSelected(null);
                    }} className="h-11 rounded-xl px-3 text-sm font-semibold text-accent-fg hover:bg-accent-soft">Bugun</button>
                )}
                <button type="button" onClick={() => setWeekOffset((w) => w + 1)} aria-label="Keyingi hafta" className="grid h-11 w-11 place-items-center rounded-xl text-fg-2 hover:bg-surface-2"><ChevronRight className="h-5 w-5" /></button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 p-4 sm:p-5">
              {week.days.map((d) => {
                const count = activity?.[d.iso] ?? 0;
                const active = selected === d.iso;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => setSelected(active ? null : d.iso)}
                    aria-pressed={active}
                    aria-label={`${d.iso}: ${count} ta murojaat`}
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-xl py-2.5 transition',
                      active ? 'bg-accent text-on-accent' : 'hover:bg-surface-2',
                      d.today && !active && 'ring-2 ring-inset ring-accent/40',
                    )}
                  >
                    <span className={cn('text-sm font-medium', active ? 'text-on-accent/85' : 'text-muted')}>{d.label}</span>
                    <span className="text-lg font-bold">{d.day}</span>
                    <span className={cn('h-1.5 w-1.5 rounded-full', count ? (active ? 'bg-on-accent' : 'bg-accent') : 'bg-transparent')} />
                  </button>
                );
              })}
            </div>
          </Card>

          <CategoryCard breakdown={stats?.categoryBreakdown ?? {}} total={total} />
        </div>
      </div>
    </Page>
  );
}

function CategoryCard({ breakdown, total }: { breakdown: Record<string, number>; total: number }) {
  const R = 40;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const slices = Object.entries(CATEGORY).map(([key, c]) => {
    const count = breakdown[key] ?? 0;
    const len = total ? (count / total) * C : 0;
    const slice = { key, ...c, count, dash: `${len} ${C}`, offset: -offset };
    offset += len;
    return slice;
  });

  return (
    <Card>
      <CardHeader icon={PieChart} title="Mavzular" description="Murojaatlar toifasi bo‘yicha" />
      <div className="flex items-center gap-6 p-5 sm:p-6">
        <div className="relative h-36 w-36 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label="Mavzular diagrammasi">
            <circle cx="50" cy="50" r={R} fill="none" strokeWidth="14" className="stroke-surface-2" />
            {slices.map((s) => s.count > 0 && (
              <circle key={s.key} cx="50" cy="50" r={R} fill="none" strokeWidth="14" stroke={s.color} strokeDasharray={s.dash} strokeDashoffset={s.offset} />
            ))}
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <div className="text-[1.75rem] font-bold leading-none">{total}</div>
              <div className="mt-1 text-sm text-muted">jami</div>
            </div>
          </div>
        </div>
        <ul className="min-w-0 flex-1 space-y-2.5">
          {slices.map((s) => (
            <li key={s.key} className="flex items-center justify-between gap-3 text-[0.9375rem]">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="h-3 w-3 shrink-0 rounded" style={{ backgroundColor: s.color }} />
                <span className="truncate text-fg-2">{s.label}</span>
              </span>
              <span className="font-semibold text-fg">{s.count}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
