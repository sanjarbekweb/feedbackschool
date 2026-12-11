'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Loader2, Lock, MessageSquareQuote, MoreVertical, RotateCcw, Send, ShieldAlert } from 'lucide-react';
import { ConversationDetail, ConversationMessage, ConversationStatus, SenderType } from '@psychology/types';
import { ApiError, apiClient, paginatedApiClient } from '@/lib/api';
import { CATEGORY, STATUS, dayLabel, fmt, personDetail, roleName, sameDay, studentLine, studentName } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/pwa';
import { Alert, Button, Card, CaseId, CategoryBadge, EmptyState, Loading, StatusBadge } from '@/components/ui';
import { TextSizeButton } from '@/components/text-size-control';

const MAX = 4000;
/** The counter appears only when it matters. */
const WARN_AT = MAX - 400;
/** One-tap openers for busy staff; they fill the box, the person finishes the sentence. */
const STARTERS = [
  'Xabaringiz uchun rahmat. ',
  'Tushundim, bu haqda gaplashamiz. ',
  'Iltimos, tanaffusda kabinetimga kiring. ',
  'Batafsilroq yoza olasizmi? ',
];

export default function ConversationPage() {
  const id = useParams()?.id as string;
  const router = useRouter();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showStarters, setShowStarters] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

  const { data: conv, isLoading } = useQuery({
    queryKey: ['conversation', id],
    queryFn: () => apiClient<ConversationDetail>(`/api/conversations/${id}`),
    enabled: Boolean(id),
  });
  const { data: messages } = useQuery({
    queryKey: ['messages', id, page],
    queryFn: () => paginatedApiClient<ConversationMessage>(`/api/conversations/${id}/messages?limit=30&page=${page}`),
    enabled: Boolean(id),
  });

  const refresh = () =>
    ['conversation', 'messages', 'conversations', 'statistics'].forEach((key) =>
      queryClient.invalidateQueries({ queryKey: key === 'conversation' || key === 'messages' ? [key, id] : [key] }),
    );

  const send = useMutation({
    mutationFn: (content: string) => apiClient(`/api/conversations/${id}/messages`, { method: 'POST', body: JSON.stringify({ content }) }),
    onMutate: () => setError(null),
    onSuccess: () => {
      haptic();
      setDraft('');
      setPage(1);
      refresh();
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Javob yuborilmadi.'),
  });

  const setStatus = useMutation({
    mutationFn: (status: ConversationStatus) => apiClient(`/api/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onMutate: (status) => {
      const previous = queryClient.getQueryData<ConversationDetail>(['conversation', id]);
      queryClient.setQueryData<ConversationDetail>(['conversation', id], (c) => (c ? { ...c, status } : c));
      return { previous };
    },
    onError: (_e, _s, ctx) => {
      setError('Holat o‘zgarmadi. Qayta urinib ko‘ring.');
      if (ctx?.previous) queryClient.setQueryData(['conversation', id], ctx.previous);
    },
    onSuccess: refresh,
  });

  useEffect(() => {
    if (page === 1) endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages?.data.length, page]);

  // The reply box grows with the text, up to about six lines, then scrolls.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = 'auto';
    const full = box.scrollHeight + 2; // + top/bottom border
    box.style.height = `${Math.min(full, 168)}px`;
    box.style.overflowY = full > 168 ? 'auto' : 'hidden';
  }, [draft]);

  if (isLoading) return <Loading className="h-full" label="Murojaat yuklanmoqda…" />;
  if (!conv) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Murojaat topilmadi"
        action={<Button variant="secondary" onClick={() => router.push('/dashboard/inbox')}>Murojaatlarga qaytish</Button>}
      />
    );
  }

  const closed = conv.status === ConversationStatus.CLOSED;
  const name = studentName(conv);
  const cls = personDetail(conv);
  const role = roleName(conv.recipientRoleId);
  const text = draft.trim();
  const submit = () => text && text.length <= MAX && !send.isPending && send.mutate(text);
  const back = () => (window.history.length > 1 ? router.back() : router.push('/dashboard/inbox'));
  const act = (status: ConversationStatus) => {
    setMenuOpen(false);
    haptic();
    setStatus.mutate(status);
  };

  const actions = (
    <>
      {!closed && conv.status !== ConversationStatus.ANSWERED && (
        <Button variant="secondary" onClick={() => act(ConversationStatus.ANSWERED)} disabled={setStatus.isPending}>
          <CheckCircle2 className="h-5 w-5 text-success" /> Javob berildi
        </Button>
      )}
      {closed ? (
        <Button variant="secondary" onClick={() => act(ConversationStatus.ANSWERED)} disabled={setStatus.isPending}>
          <RotateCcw className="h-5 w-5" /> Qayta ochish
        </Button>
      ) : (
        <Button variant="danger" onClick={() => act(ConversationStatus.CLOSED)} disabled={setStatus.isPending}>
          <Lock className="h-5 w-5" /> Yopish
        </Button>
      )}
    </>
  );

  return (
    <div className="mx-auto flex h-full max-w-content gap-6">
      <section className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-surface lg:rounded-2xl lg:border lg:border-line">
        {/* Header: back, who, status; actions inline on tablets, in a menu on phones */}
        <header
          className="relative flex shrink-0 items-center gap-2 border-b border-line bg-surface px-2 py-2 sm:gap-3 sm:px-5 sm:py-3 lg:px-6 lg:py-4"
          style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
        >
          <button type="button" onClick={back} aria-label="Orqaga" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-fg-2 hover:bg-surface-2 active:bg-surface-2">
            <ArrowLeft className="h-6 w-6" />
          </button>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="line-clamp-2 break-words text-base font-semibold sm:text-lg">{name}</p>
            <p className="mt-0.5 truncate text-sm text-muted">
              {cls && <span className="font-semibold text-fg-2">{cls} · </span>}
              <span className="2xl:hidden">{STATUS[conv.status]?.label} · {CATEGORY[conv.category]?.label ?? conv.category} · </span>
              {conv.caseId}
            </p>
          </div>
          <TextSizeButton />
          <div className="hidden gap-2 sm:flex 2xl:hidden">{actions}</div>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label="Amallar"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-fg-2 hover:bg-surface-2 active:bg-surface-2 sm:hidden"
          >
            <MoreVertical className="h-6 w-6" />
          </button>
          {menuOpen && (
            <>
              <button type="button" aria-label="Menyuni yopish" className="fixed inset-0 z-30 cursor-default sm:hidden" onClick={() => setMenuOpen(false)} />
              <div role="menu" className="absolute right-2 top-full z-40 mt-1 grid w-60 gap-2 rounded-2xl border border-line bg-surface p-2 shadow-xl sm:hidden [&>*]:w-full [&>*]:justify-start">
                {actions}
              </div>
            </>
          )}
        </header>

        {/* Messages */}
        <div className="flex-1 space-y-3 overflow-y-auto overscroll-y-contain bg-bg px-3 py-4 sm:space-y-4 sm:px-6 sm:py-6 lg:px-10">
          {messages && messages.meta.hasNextPage && (
            <div className="text-center">
              <Button variant="secondary" onClick={() => setPage((p) => p + 1)}>Eskiroq xabarlar</Button>
            </div>
          )}
          {messages?.data.map((m, i) => {
            const staff = m.senderType === SenderType.STAFF;
            const prev = messages.data[i - 1];
            const newDay = !prev || !sameDay(prev.createdAt, m.createdAt);
            return (
              <React.Fragment key={m.id}>
                {newDay && (
                  <div className="flex justify-center py-1">
                    <span className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold text-fg-2">{dayLabel(m.createdAt)}</span>
                  </div>
                )}
                <div className={cn('flex', staff ? 'justify-end' : 'justify-start')}>
                  <div
                    className={cn(
                      'max-w-[88%] rounded-2xl px-4 py-3 sm:max-w-[75%] xl:max-w-[62%]',
                      staff ? 'rounded-br-md bg-accent text-on-accent' : 'rounded-bl-md border border-line bg-surface text-fg',
                    )}
                  >
                    <div className={cn('mb-1 flex items-center gap-2 text-sm', staff ? 'text-on-accent/80' : 'text-muted')}>
                      <span className="font-semibold">{staff ? `${role} (siz)` : name}</span>
                      <time dateTime={String(m.createdAt)}>{fmt.time(m.createdAt)}</time>
                    </div>
                    <p className="select-text whitespace-pre-wrap break-words text-base leading-relaxed">{m.content}</p>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
          {page > 1 && (
            <div className="text-center">
              <Button variant="secondary" onClick={() => setPage((p) => p - 1)}>Yangiroq xabarlar</Button>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <footer
          className="shrink-0 border-t border-line bg-surface px-3 pt-3 sm:px-4 lg:px-6"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          {error && <div className="mb-3"><Alert>{error}</Alert></div>}
          {closed ? (
            <p className="flex items-center justify-center gap-2 rounded-xl bg-surface-2 p-4 text-base text-muted">
              <Lock className="h-5 w-5 shrink-0" /> Murojaat yopilgan. Javob yozish uchun qayta oching.
            </p>
          ) : (
            <>
              {!draft && showStarters && (
                <div className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0" aria-label="Tayyor iboralar">
                  {STARTERS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setDraft(t);
                        setShowStarters(false);
                        boxRef.current?.focus();
                      }}
                      className="h-10 shrink-0 rounded-full border border-line bg-surface px-4 text-sm font-medium text-fg-2 transition hover:border-accent hover:text-accent-fg active:bg-surface-2"
                    >
                      {t.trim()}
                    </button>
                  ))}
                </div>
              )}
              <form
                className="flex items-end gap-2 sm:gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
                {!draft && (
                  <button
                    type="button"
                    onClick={() => setShowStarters((v) => !v)}
                    aria-expanded={showStarters}
                    aria-label="Tayyor iboralar"
                    className={cn(
                      'grid size-[min(3rem,52px)] shrink-0 place-items-center rounded-full text-fg-2 transition hover:bg-surface-2 active:bg-surface-2',
                      showStarters && 'bg-accent-soft text-accent-fg',
                    )}
                  >
                    <MessageSquareQuote className="h-6 w-6" />
                  </button>
                )}
                <label className="min-w-0 flex-1">
                  <span className="sr-only">Javobingiz</span>
                  <textarea
                    ref={boxRef}
                    rows={1}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit();
                    }}
                    placeholder="Javob yozing…"
                    enterKeyHint="enter"
                    autoCapitalize="sentences"
                    disabled={send.isPending}
                    className="field block h-12 min-h-12 resize-none overflow-y-hidden rounded-3xl px-4 py-3 leading-normal"
                  />
                </label>
                <button
                  type="submit"
                  aria-label="Yuborish"
                  disabled={!text || draft.length > MAX || send.isPending}
                  className="grid size-[min(3rem,52px)] shrink-0 place-items-center rounded-full bg-accent text-on-accent transition hover:bg-accent-hover active:scale-95 disabled:opacity-40"
                >
                  {send.isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                </button>
              </form>
              <div className={cn('mt-1.5 justify-between gap-3 px-2 text-sm text-muted', draft.length > WARN_AT ? 'flex' : 'hidden lg:flex')}>
                <span className="hidden lg:inline">Ctrl + Enter — yuborish</span>
                {draft.length > WARN_AT && (
                  <span className={cn('ml-auto tabular-nums', draft.length > MAX && 'font-semibold text-danger')}>
                    {draft.length} / {MAX}
                  </span>
                )}
              </div>
            </>
          )}
        </footer>
      </section>

      {/* Details panel — only on wide screens, where there is room for it */}
      <aside className="hidden w-80 shrink-0 space-y-6 2xl:block">
        <Card className="space-y-5 p-6">
          <h2 className="text-lg font-semibold">Murojaat haqida</h2>
          <dl className="space-y-4 text-[0.9375rem]">
            {[
              ['Holat', <StatusBadge key="s" status={conv.status} />],
              ['Mavzu', <CategoryBadge key="c" category={conv.category} />],
              ['Kim yozgan', studentLine(conv)],
              ['Yaratilgan', fmt.dateTime(conv.createdAt)],
              ['Oxirgi faollik', fmt.dateTime(conv.lastMessageAt || conv.updatedAt)],
              ['Xabarlar', conv._count?.messages ?? messages?.meta.total ?? 0],
            ].map(([label, value]) => (
              <div key={String(label)} className="flex items-center justify-between gap-3">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-semibold text-fg">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-2 border-t border-line pt-5">{actions}</div>
        </Card>
        <Card className="p-6 text-[0.9375rem] text-muted">
          <ShieldAlert className="mb-2 h-6 w-6 text-accent" />
          Javobingiz yozgan kishiga Telegram botda darhol, to‘liq matni bilan yetkaziladi. U sizni ismingiz bilan emas, «{role}» deb ko‘radi.
        </Card>
      </aside>
    </div>
  );
}
