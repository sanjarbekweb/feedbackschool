'use client';

import React from 'react';
import { Moon, RefreshCw, Sun } from 'lucide-react';
import { CurrentUser } from '@psychology/types';
import { useTheme } from '@/components/theme-provider';
import { CONNECTION, roleOf } from '@/components/sidebar';
import { TextSizeButton } from '@/components/text-size-control';
import { useLogout } from '@/lib/api';
import { ConnectionStatus } from '@/lib/sse';
import { cn } from '@/lib/utils';

/**
 * Top bar. On phones: whose cabinet this is, and the "Aa" text size button. The connection line shows only
 * when something is wrong; theme, role switch and sign-out live in the "Ko‘proq" sheet.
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
          <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-fg lg:grid">
            <RoleIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-base font-semibold text-fg">{role.label}</p>
            {connection !== 'connected' && (
              <p className="flex items-center gap-1.5 text-sm text-muted lg:hidden">
                <span className={cn('h-2 w-2 rounded-full', conn.dot)} /> {conn.label}
              </p>
            )}
            <p className="hidden text-sm text-muted lg:block">kabineti</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <TextSizeButton />
          <button type="button" onClick={logout} className="hidden h-11 items-center gap-2 rounded-xl border border-line px-4 text-[0.9375rem] font-semibold text-fg-2 transition hover:bg-surface-2 hover:text-fg lg:flex">
            <RefreshCw className="h-5 w-5" />
            Rolni almashtirish
          </button>
          <button type="button" onClick={toggleTheme} className={cn(iconBtn, 'hidden lg:grid')} aria-label={theme === 'dark' ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}>
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </header>
  );
}
