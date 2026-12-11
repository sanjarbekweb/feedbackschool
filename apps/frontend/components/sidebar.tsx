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
  { label: 'Yozganlar', short: 'Yozganlar', href: '/dashboard/students', icon: Users },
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

/**
 * The cabinet on screen, with its icon: the staff member's role ("Psixolog"), or for an admin the section
 * they chose ("Direktor"), or "Barcha bo‘limlar".
 */
export const roleOf = (user: CurrentUser, section = '') => {
  if (user.role === UserRole.ADMIN) {
    const chosen = ROLES.find((r) => r.id === section);
    return chosen ?? { ...ADMIN_ROLE, label: 'Barcha bo‘limlar' };
  }
  return ROLES.find((r) => r.id === user.staffRoleId) ?? { ...ADMIN_ROLE, label: user.displayName || 'Xodim' };
};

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
          <span className="grid h-10 w-10 place-items-center rounded-full bg-accent text-on-accent">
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
                'flex h-11 items-center gap-3 rounded-full px-4 text-[0.9375rem] font-medium transition-colors',
                active ? 'bg-surface-2 font-semibold text-fg' : 'text-fg-2 hover:bg-surface-2 hover:text-fg',
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="flex-1 truncate">{label}</span>
              {badge && unanswered > 0 && (
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-accent px-2 text-xs font-bold text-on-accent">{unanswered}</span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-line p-4">
        <div className="flex h-9 items-center gap-2.5 px-4 text-sm text-muted">
          <span className={cn('h-2 w-2 rounded-full', conn.dot)} />
          {conn.label}
        </div>
        <button type="button" onClick={logout} className="flex h-11 w-full items-center gap-3 rounded-full px-4 text-[0.9375rem] font-medium text-danger transition-colors hover:bg-danger-soft">
          <LogOut className="h-5 w-5" />
          Chiqish
        </button>
      </div>
    </aside>
  );
}
