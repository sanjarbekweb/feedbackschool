import React from 'react';
import Link from 'next/link';
import { AlertCircle, ChevronLeft, ChevronRight, Clock, Inbox, Loader2 } from 'lucide-react';
import { PaginationMeta } from '@psychology/types';
import { cn } from '@/lib/utils';
import { CATEGORY, STATUS, Tone, waitTime } from '@/lib/labels';

type Icon = React.ComponentType<{ className?: string }>;

/* ---------- Buttons ---------- */

const BUTTON = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'bg-surface-2 text-fg hover:bg-line',
  ghost: 'text-fg-2 hover:bg-surface-2 hover:text-fg',
  danger: 'bg-danger-soft text-danger hover:bg-danger/15',
};

export const buttonClass = (variant: keyof typeof BUTTON = 'primary', size: 'md' | 'lg' = 'md') =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition active:opacity-80 select-none whitespace-nowrap',
    size === 'lg' ? 'h-12 px-6 text-base' : 'h-11 px-4 text-[0.9375rem]',
    BUTTON[variant],
  );

export function Button({
  variant,
  size,
  loading,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON;
  size?: 'md' | 'lg';
  loading?: boolean;
}) {
  return (
    <button type="button" className={cn(buttonClass(variant, size), className)} disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 className="h-5 w-5 animate-spin" />}
      {children}
    </button>
  );
}

/* ---------- Layout ---------- */

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('card', className)} {...props} />;
}

export function CardHeader({ title, description, action, icon: IconCmp }: { title: string; description?: string; action?: React.ReactNode; icon?: Icon }) {
  return (
    <div className="flex items-center justify-between gap-3 py-3 pl-4 pr-2 sm:px-5">
      <div className="flex min-w-0 items-center gap-2.5">
        {IconCmp && <IconCmp className="hidden h-5 w-5 shrink-0 text-muted sm:block" />}
        <div className="min-w-0">
          <h2 className="text-[1.0625rem] font-semibold text-fg">{title}</h2>
          {description && <p className="mt-0.5 hidden text-[0.9375rem] text-muted sm:block">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[1.5rem] font-bold leading-tight text-fg sm:text-[1.75rem]">{title}</h1>
        {description && <p className="mt-1.5 text-base text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Page({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mx-auto w-full max-w-6xl space-y-5 lg:space-y-6', className)} {...props} />;
}

/* ---------- Data display ---------- */

const TONES: Record<Tone, string> = {
  accent: 'bg-accent-soft text-accent-fg',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-2 text-fg-2',
};

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[0.8125rem] font-semibold', TONES[tone], className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: 'neutral' as Tone };
  return (
    <Badge tone={s.tone}>
      <span className="h-2 w-2 rounded-full bg-current" />
      {s.label}
    </Badge>
  );
}

export function CategoryBadge({ category }: { category: string }) {
  const c = CATEGORY[category] ?? { label: category, color: 'rgb(var(--cat-general))' };
  return (
    <Badge tone={category === 'URGENT' ? 'danger' : 'neutral'}>
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color }} />
      {c.label}
    </Badge>
  );
}

/** "3 soatdan beri kutmoqda" — the most human way to say how urgent a case is. */
/** `tiny`: just "3 soat", for list rows where a yellow dot already says "waiting". */
export function WaitTime({ since, compact, tiny }: { since: string | Date; compact?: boolean; tiny?: boolean }) {
  const w = waitTime(since);
  const text = w.label === 'hozirgina' ? (tiny ? 'hozirgina' : 'hozirgina yozdi') : tiny ? w.label : compact ? `${w.label} kutmoqda` : `${w.label}dan beri kutmoqda`;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5 text-[0.9375rem] font-semibold', w.tone === 'danger' ? 'text-danger' : w.tone === 'warning' ? 'text-warning' : 'text-fg-2')}>
      <Clock className="h-4 w-4 shrink-0" />
      <span className="truncate">{text}</span>
    </span>
  );
}

export function CaseId({ children }: { children: React.ReactNode }) {
  return <span className="text-sm font-medium tabular-nums text-muted">{children}</span>;
}

export function Stat({
  label,
  value,
  hint,
  icon: IconCmp,
  href,
  highlight,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: Icon;
  href?: string;
  highlight?: boolean;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2 sm:items-center sm:gap-3">
        <span className="text-[0.9375rem] font-medium leading-snug text-muted">{label}</span>
        <IconCmp className={cn('h-5 w-5 shrink-0', highlight ? 'text-accent' : 'text-muted')} />
      </div>
      <div className={cn('mt-2 text-[1.75rem] font-bold leading-none tracking-tight tabular-nums sm:text-[2.25rem]', highlight ? 'text-accent-fg' : 'text-fg')}>{value}</div>
      {hint && <div className="mt-2 text-sm text-muted">{hint}</div>}
    </>
  );
  const cls = cn(
    'block min-w-0 rounded-2xl border p-4 transition sm:p-5',
    highlight ? 'border-accent/30 bg-accent-soft hover:border-accent/50' : 'border-line bg-surface hover:border-line-strong',
  );
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/* ---------- States ---------- */

export function Loading({ label = 'Yuklanmoqda…', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex flex-col items-center justify-center gap-3 py-20 text-base text-muted', className)}>
      <Loader2 className="h-7 w-7 animate-spin text-accent" />
      {label}
    </div>
  );
}

export function EmptyState({ icon: IconCmp = Inbox, title, text, action }: { icon?: Icon; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
      <IconCmp className="h-8 w-8 text-muted" />
      <p className="text-lg font-semibold text-fg">{title}</p>
      {text && <p className="max-w-md text-base text-muted">{text}</p>}
      {action}
    </div>
  );
}

export function Alert({ tone = 'danger', children }: { tone?: 'danger' | 'success'; children: React.ReactNode }) {
  return (
    <div role="alert" className={cn('flex items-start gap-3 rounded-xl px-4 py-3 text-[0.9375rem] font-medium', TONES[tone])}>
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

export function Pagination({ meta, onPage, noun = 'ta' }: { meta: PaginationMeta; onPage: (page: number) => void; noun?: string }) {
  if (meta.totalPages <= 1) return null;
  const from = (meta.page - 1) * meta.limit + 1;
  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-line px-4 py-4 sm:flex-row sm:px-6">
      <span className="text-[0.9375rem] text-muted">
        {from}–{Math.min(meta.page * meta.limit, meta.total)} / {meta.total} {noun}
      </span>
      <div className="flex items-center gap-2">
        <Button variant="secondary" disabled={!meta.hasPreviousPage} onClick={() => onPage(meta.page - 1)} aria-label="Oldingi sahifa">
          <ChevronLeft className="h-5 w-5" /> Oldingi
        </Button>
        <span className="min-w-16 text-center text-base font-semibold text-fg">
          {meta.page} / {meta.totalPages}
        </span>
        <Button variant="secondary" disabled={!meta.hasNextPage} onClick={() => onPage(meta.page + 1)} aria-label="Keyingi sahifa">
          Keyingi <ChevronRight className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
