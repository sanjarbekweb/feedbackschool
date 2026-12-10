'use client';

import React from 'react';
import { Moon, RefreshCw, Sun } from 'lucide-react';
import { CurrentUser } from '@psychology/types';
import { useTheme } from '@/components/theme-provider';
import { CONNECTION, roleOf } from '@/components/sidebar';
import { useLogout } from '@/lib/api';
import { ConnectionStatus } from '@/lib/sse';
import { cn } from '@/lib/utils';

/**
 * Top bar. On phones it only says whose cabinet this is and whether it is live;
 * theme, role switch and sign-out live in the "Ko‘proq" sheet, one thumb-reach away.
 */
export function Navbar({ user, connection }: { user: CurrentUser; connection: ConnectionStatus }) {
  const { theme, toggleTheme } = useTheme();
  const logout = useLogout();
  const role = roleOf(user);
  const RoleIcon = role.icon;
  const conn = CONNECTION[connection];
  const iconBtn = 'grid h-11 w-11 place-items-center rounded-xl text-fg-2 transition hover:bg-surface-2 hover:text-fg';

  return (
    <header
      className="sticky top-0 z-20 shrink-0 border-b border-line bg-surface/90 backdrop-blur-lg"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
    >
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:h-20 lg:px-10">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-fg">
            <RoleIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-base font-semibold text-fg">{role.label}</p>
            <p className="flex items-center gap-1.5 text-sm text-muted">
              <span className={cn('h-2 w-2 rounded-full lg:hidden', conn.dot)} />
              <span className="lg:hidden">{conn.label}</span>
              <span className="hidden lg:inline">kabineti</span>
            </p>
          </div>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <button type="button" onClick={logout} className="flex h-11 items-center gap-2 rounded-xl border border-line px-4 text-[0.9375rem] font-semibold text-fg-2 transition hover:bg-surface-2 hover:text-fg">
            <RefreshCw className="h-5 w-5" />
            Rolni almashtirish
          </button>
          <button type="button" onClick={toggleTheme} className={iconBtn} aria-label={theme === 'dark' ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}>
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
        <button type="button" onClick={toggleTheme} className={cn(iconBtn, 'lg:hidden')} aria-label={theme === 'dark' ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}>
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
      </div>
    </header>
  );
}
