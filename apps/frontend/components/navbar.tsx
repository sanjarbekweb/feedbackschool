'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronDown, Moon, Sun } from 'lucide-react';
import { CurrentUser, UserRole } from '@psychology/types';
import { useSection } from '@/lib/section';
import { useTheme } from '@/components/theme-provider';
import { CONNECTION, roleOf } from '@/components/sidebar';
import { TextSizeButton } from '@/components/text-size-control';
import { ConnectionStatus } from '@/lib/sse';
import { cn } from '@/lib/utils';

/**
 * Top bar. On phones: whose cabinet this is, and the "Aa" text size button. The connection line shows only
 * when something is wrong; theme, role switch and sign-out live in the "Ko‘proq" sheet.
 */
export function Navbar({ user, connection }: { user: CurrentUser; connection: ConnectionStatus }) {
  const { theme, toggleTheme } = useTheme();
  const section = useSection();
  const role = roleOf(user, section);
  const RoleIcon = role.icon;
  const conn = CONNECTION[connection];
  const admin = user.role === UserRole.ADMIN;
  const iconBtn = 'grid h-11 w-11 place-items-center rounded-full text-fg-2 transition-colors hover:bg-surface-2 hover:text-fg';
  const title = (
    <>
      <span className="truncate">{role.label}</span>
      {admin && <ChevronDown className="h-4 w-4 shrink-0 text-muted" />}
    </>
  );

  return (
    <header
      className="sticky top-0 z-20 shrink-0 border-b border-line bg-surface/85 backdrop-blur-xl"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}
    >
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6 lg:h-16 lg:px-10">
        <div className="flex min-w-0 items-center gap-3">
          <RoleIcon className="hidden h-5 w-5 shrink-0 text-muted lg:block" />
          <div className="min-w-0 leading-tight">
            {admin ? (
              <Link href="/dashboard/section" className="flex min-w-0 items-center gap-1 text-base font-semibold text-fg" aria-label={`Bo‘lim: ${role.label}. Almashtirish`}>
                {title}
              </Link>
            ) : (
              <p className="flex min-w-0 items-center gap-1 text-base font-semibold text-fg">{title}</p>
            )}
            {connection !== 'connected' && (
              <p className="flex items-center gap-1.5 text-sm text-muted lg:hidden">
                <span className={cn('h-2 w-2 rounded-full', conn.dot)} /> {conn.label}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <TextSizeButton />
          <button type="button" onClick={toggleTheme} className={cn(iconBtn, 'hidden lg:grid')} aria-label={theme === 'dark' ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}>
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </header>
  );
}
