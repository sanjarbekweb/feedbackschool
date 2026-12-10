'use client';

import React from 'react';
import { Activity, BarChart3, CheckCircle2, Clock, Inbox, Lock, PieChart, Timer } from 'lucide-react';
import { useStatistics } from '@/lib/api';
import { CATEGORY } from '@/lib/labels';
import { Card, CardHeader, Loading, Page, PageHeader, Stat } from '@/components/ui';

const pct = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);

function Bars({ rows, total }: { rows: { label: string; value: number; color: string }[]; total: number }) {
  return (
    <div className="space-y-5 p-5 sm:p-6">
      <div className="flex h-4 overflow-hidden rounded-full bg-surface-2" aria-hidden>
        {rows.map((r) => <div key={r.label} style={{ width: `${pct(r.value, total)}%`, backgroundColor: r.color }} />)}
      </div>
      <ul className="space-y-4">
        {rows.map((r) => (
          <li key={r.label}>
            <div className="mb-1.5 flex items-center justify-between text-[0.9375rem]">
              <span className="flex items-center gap-2.5 font-medium text-fg-2">
                <span className="h-3 w-3 rounded" style={{ backgroundColor: r.color }} />
                {r.label}
              </span>
              <span className="font-semibold text-fg">
                {r.value} <span className="font-normal text-muted">· {pct(r.value, total)}%</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full transition-all" style={{ width: `${pct(r.value, total)}%`, backgroundColor: r.color }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function StatisticsPage() {
  const { data: s, isLoading } = useStatistics();
  if (isLoading || !s) return <Loading label="Ko‘rsatkichlar hisoblanmoqda…" />;

  const total = s.totalConversations;
  const avg = s.averageResponseTimeMinutes;
  const avgLabel = avg == null ? '—' : avg < 60 ? `${avg} daq` : `${Math.round(avg / 6) / 10} soat`;

  return (
    <Page>
      <PageHeader title="Statistika" description="Murojaatlar ko‘rsatkichlari, javob tezligi va taqsimot — barcha davr" />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 xl:gap-6">
        <Stat label="Jami murojaatlar" value={total} icon={Inbox} hint="Barcha davr" />
        <Stat highlight label="Kutilmoqda" value={s.unansweredCount} icon={Clock} hint={`${pct(s.unansweredCount, total)}% javobsiz`} />
        <Stat label="Javob berilgan" value={s.answeredCount} icon={CheckCircle2} hint={<span className="text-success">{pct(s.answeredCount, total)}% natija</span>} />
        <Stat label="O‘rtacha javob vaqti" value={avgLabel} icon={Timer} hint="Murojaatdan birinchi javobgacha" />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader icon={BarChart3} title="Holatlar" description="Murojaatlar qaysi bosqichda" />
          <Bars
            total={total}
            rows={[
              { label: 'Kutilmoqda', value: s.unansweredCount, color: '#D97706' },
              { label: 'Jarayonda', value: s.inProgressCount, color: '#4F46E5' },
              { label: 'Javob berilgan', value: s.answeredCount, color: '#059669' },
              { label: 'Yopilgan', value: s.closedCount, color: '#71717A' },
            ]}
          />
        </Card>
        <Card>
          <CardHeader icon={PieChart} title="Mavzular" description="Nima haqida yozishmoqda" />
          <Bars total={total} rows={Object.entries(CATEGORY).map(([k, c]) => ({ label: c.label, value: s.categoryBreakdown?.[k] ?? 0, color: c.color }))} />
        </Card>
        <Card>
          <CardHeader icon={Activity} title="Faollik" description="Xizmat sifati ko‘rsatkichlari" />
          <dl className="divide-y divide-line">
            {[
              { icon: Activity, label: 'So‘nggi 24 soatda faol', value: `${s.recentActivityCount} ta` },
              { icon: Clock, label: 'Ko‘rib chiqilmoqda', value: `${s.inProgressCount} ta` },
              { icon: Lock, label: 'Arxivlangan (yopilgan)', value: `${s.closedCount} ta` },
              { icon: Timer, label: 'O‘rtacha javob vaqti', value: avgLabel },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
                <dt className="flex items-center gap-3 text-[0.9375rem] text-fg-2">
                  <Icon className="h-5 w-5 text-muted" />
                  {label}
                </dt>
                <dd className="text-lg font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </Page>
  );
}
