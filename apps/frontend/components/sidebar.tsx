'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BarChart3, CheckCircle2, Clock, Inbox, LayoutDashboard, LogOut, MessageCircleHeart, Settings, Users } from 'lucide-react';
import { CurrentUser, UserRole } from '@psychology/types';
import { ConnectionStatus } from '@/lib/sse';
import { useLogout } from '@/lib/api';
import { cn } from '@/lib/utils';
import { ADMIN_ROLE, ROLES } from '@/lib/labels';

export const NAV_ITEMS = [
  { label: 'Bosh sahifa', short: 'Asosiy', href: '/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Barcha murojaatlar', short: 'Murojaatlar', href: '/dashboard/inbox', icon: Inbox },
  { label: 'Javob kutilmoqda', short: 'Kutilmoqda', href: '/dashboard/unanswered', icon: Clock, badge: true },
  { label: 'Javob berilganlar', short: 'Javoblar', href: '/dashboard/answered', icon: CheckCircle2 },
  { label: 'O‘quvchilar', short: 'O‘quvchilar', href: '/dashboard/students', icon: Users },
  { label: 'Statistika', short: 'Statistika', href: '/dashboard/statistics', icon: BarChart3 },
  { label: 'Sozlamalar', short: 'Sozlamalar', href: '/dashboard/settings', icon: Settings },
];

export const isActive = (pathname: string, href: string, exact?: boolean) =>
  exact ? pathname === href : pathname.startsWith(href);

export const CONNECTION = {
  connected: { label: 'Jonli ulanish', dot: 'bg-success' },
  connecting: { label: 'Ulanmoqda…', dot: 'bg-warning animate-pulse' },
  disconnected: { label: 'Oflayn', dot: 'bg-danger' },
};

/** The signed-in person's role, with its icon: "Psixolog", "Administrator"… */
export const roleOf = (user: CurrentUser) =>
  user.role === UserRole.ADMIN
    ? ADMIN_ROLE
    : ROLES.find((r) => r.id === user.staffRoleId) ?? { ...ADMIN_ROLE, label: user.displayName || 'Xodim' };

export function Sidebar({
  connectionStatus,
  unanswered = 0,
}: {
  connectionStatus: ConnectionStatus;
  unanswered?: number;
}) {
  const pathname = usePathname() ?? '';
  const logout = useLogout();
  const conn = CONNECTION[connectionStatus];

  return (
    <aside className="flex h-full w-72 flex-col border-r border-line bg-surface 2xl:w-80">
      <div className="flex h-20 items-center justify-between px-6">
        <Link href="/dashboard" className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-on-accent">
            <MessageCircleHeart className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold leading-tight text-fg">
            Maktab
            <span className="block text-sm font-medium text-muted">yordam xizmati</span>
          </span>
        </Link>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-2" aria-label="Asosiy menyu">
        {NAV_ITEMS.map(({ label, href, icon: Icon, exact, badge }) => {
          const active = isActive(pathname, href, exact);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-12 items-center gap-3 rounded-xl px-4 text-[0.9375rem] font-medium transition',
                active ? 'bg-accent-soft text-accent-fg font-semibold' : 'text-fg-2 hover:bg-surface-2 hover:text-fg',
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="flex-1 truncate">{label}</span>
              {badge && unanswered > 0 && (
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-highlight px-2 text-xs font-bold text-on-highlight">{unanswered}</span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-line p-4">
        <div className="flex h-11 items-center gap-2.5 rounded-xl bg-surface-2 px-4 text-sm font-medium text-fg-2">
          <span className={cn('h-2.5 w-2.5 rounded-full', conn.dot)} />
          {conn.label}
        </div>
        <button type="button" onClick={logout} className="flex h-12 w-full items-center gap-3 rounded-xl px-4 text-[0.9375rem] font-semibold text-danger transition hover:bg-danger-soft">
          <LogOut className="h-5 w-5" />
          Chiqish
        </button>
      </div>
    </aside>
  );
}
