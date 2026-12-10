'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { BarChart3, CheckCircle2, ChevronRight, Clock, Inbox, LayoutDashboard, LogOut, Menu, Moon, RefreshCw, Settings, Users } from 'lucide-react';
import { CurrentUser } from '@psychology/types';
import { useLogout } from '@/lib/api';
import { haptic } from '@/lib/pwa';
import { ConnectionStatus } from '@/lib/sse';
import { cn } from '@/lib/utils';
import { useTheme } from '@/components/theme-provider';
import { InstallCard } from '@/components/pwa';
import { CONNECTION, isActive, roleOf } from '@/components/sidebar';

const TABS = [
  { label: 'Asosiy', href: '/dashboard', icon: LayoutDashboard, exact: true },
  { label: 'Kutmoqda', href: '/dashboard/unanswered', icon: Clock, badge: true },
  { label: 'Murojaatlar', href: '/dashboard/inbox', icon: Inbox },
  { label: 'O‘quvchilar', href: '/dashboard/students', icon: Users },
];

const MORE = [
  { label: 'Javob berilganlar', href: '/dashboard/answered', icon: CheckCircle2 },
  { label: 'Statistika', href: '/dashboard/statistics', icon: BarChart3 },
  { label: 'Sozlamalar', href: '/dashboard/settings', icon: Settings },
];

const tabClass = (active: boolean) =>
  cn(
    'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[0.8125rem] font-semibold transition-colors',
    active ? 'text-accent-fg' : 'text-muted',
  );

function TabIcon({ icon: Icon, active, count }: { icon: React.ComponentType<{ className?: string }>; active: boolean; count?: number }) {
  return (
    <span className={cn('relative grid h-8 w-14 place-items-center rounded-full transition-colors', active && 'bg-accent-soft')}>
      <Icon className="h-6 w-6" />
      {count ? (
        <span className="absolute -top-1.5 right-1 grid h-5 min-w-5 place-items-center rounded-full bg-highlight px-1 text-[0.6875rem] font-bold text-on-highlight ring-2 ring-surface">
          {count > 99 ? '99+' : count}
        </span>
      ) : null}
    </span>
  );
}

/** Bottom tab bar for phones and tablets: the four places staff go most, plus "Ko‘proq" for the rest. */
export function MobileNav({ unanswered = 0, user, connection }: { unanswered?: number; user: CurrentUser; connection: ConnectionStatus }) {
  const pathname = usePathname() ?? '';
  const [open, setOpen] = useState(false);
  const moreActive = MORE.some((m) => isActive(pathname, m.href));

  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  if (pathname.startsWith('/dashboard/conversations/')) return null; // full-screen chat

  return (
    <>
      <nav
        aria-label="Mobil menyu"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-xl lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
      >
        <div className="mx-auto flex h-[4.25rem] max-w-xl items-stretch justify-around">
          {TABS.map(({ label, href, icon, exact, badge }) => {
            const active = isActive(pathname, href, exact);
            return (
              <Link key={href} href={href} onClick={haptic} aria-current={active ? 'page' : undefined} className={tabClass(active)}>
                <TabIcon icon={icon} active={active} count={badge ? unanswered : 0} />
                <span className="max-w-full truncate px-0.5">{label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => {
              haptic();
              setOpen(true);
            }}
            aria-haspopup="dialog"
            aria-expanded={open}
            className={tabClass(moreActive || open)}
          >
            <TabIcon icon={Menu} active={moreActive || open} />
            Ko‘proq
          </button>
        </div>
      </nav>
      <MoreSheet open={open} onClose={() => setOpen(false)} user={user} connection={connection} />
    </>
  );
}

/** Bottom sheet: the less-used pages, theme, install, role switch and sign-out. Drag down or tap outside to close. */
function MoreSheet({ open, onClose, user, connection }: { open: boolean; onClose: () => void; user: CurrentUser; connection: ConnectionStatus }) {
  const pathname = usePathname() ?? '';
  const { theme, toggleTheme } = useTheme();
  const logout = useLogout();
  const role = roleOf(user);
  const conn = CONNECTION[connection];
  const RoleIcon = role.icon;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const row = 'flex h-14 w-full items-center gap-4 px-5 text-left text-base font-medium text-fg transition active:bg-surface-2';

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Qo‘shimcha menyu">
          <motion.button
            type="button"
            aria-label="Yopish"
            className="absolute inset-0 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-[1.75rem] bg-surface shadow-2xl"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 380 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => (info.offset.y > 90 || info.velocity.y > 600) && onClose()}
          >
            <div className="flex justify-center pb-1 pt-3" aria-hidden>
              <span className="h-1.5 w-10 rounded-full bg-line-strong" />
            </div>

            <div className="flex items-center gap-3 px-5 pb-4 pt-2">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent-fg">
                <RoleIcon className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-semibold">{role.label}</p>
                <p className="flex items-center gap-2 text-sm text-muted">
                  <span className={cn('h-2 w-2 rounded-full', conn.dot)} /> {conn.label}
                </p>
              </div>
            </div>

            <ul className="border-y border-line">
              {MORE.map(({ label, href, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link href={href} onClick={onClose} aria-current={active ? 'page' : undefined} className={cn(row, active && 'text-accent-fg')}>
                      <Icon className="h-6 w-6 shrink-0 text-fg-2" />
                      <span className="flex-1">{label}</span>
                      <ChevronRight className="h-5 w-5 text-muted" />
                    </Link>
                  </li>
                );
              })}
              <li>
                <button type="button" role="switch" aria-checked={theme === 'dark'} onClick={toggleTheme} className={row}>
                  <Moon className="h-6 w-6 shrink-0 text-fg-2" />
                  <span className="flex-1">Qorong‘i rejim</span>
                  <span className={cn('relative h-7 w-12 rounded-full transition-colors', theme === 'dark' ? 'bg-accent' : 'bg-line-strong')}>
                    <span className={cn('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', theme === 'dark' ? 'translate-x-[1.375rem]' : 'translate-x-0.5')} />
                  </span>
                </button>
              </li>
            </ul>

            <InstallCard className="mx-4 mt-4" />

            <div className="mt-2">
              <button type="button" onClick={logout} className={row}>
                <RefreshCw className="h-6 w-6 shrink-0 text-fg-2" />
                Rolni almashtirish
              </button>
              <button type="button" onClick={logout} className={cn(row, 'text-danger')}>
                <LogOut className="h-6 w-6 shrink-0" />
                Chiqish
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
