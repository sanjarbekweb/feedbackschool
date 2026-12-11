'use client';

import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Briefcase, Crown, Info, Plus, UserPlus, Users } from 'lucide-react';
import { StaffAccount, StaffRoleItem, UserRole } from '@psychology/types';
import { apiClient, paginatedApiClient, useCurrentUser } from '@/lib/api';
import { InstallCard } from '@/components/pwa';
import { TextSizeControl } from '@/components/text-size-control';
import { Alert, Badge, Button, Card, CardHeader, EmptyState, Loading, Page, PageHeader, Pagination } from '@/components/ui';

const staffSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Ismni kiriting').max(80),
    staffRoleId: z.string().min(1, 'Lavozimni tanlang'),
    telegramId: z.string().regex(/^\d{1,20}$/, 'Telegram ID faqat raqamlardan iborat'),
    email: z.union([z.literal(''), z.string().email('Pochtani tekshiring')]),
    password: z.string().max(72, 'Parol 72 belgidan oshmasin'),
  })
  .refine((v) => (!v.email && !v.password) || (!!v.email && v.password.length >= 12), {
    message: 'Panel uchun pochta va kamida 12 belgili parol kiriting',
    path: ['password'],
  });
type StaffForm = z.infer<typeof staffSchema>;

const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });

export default function SettingsPage() {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [roleName, setRoleName] = useState('');
  const [notice, setNotice] = useState('');
  const { data: user, isLoading } = useCurrentUser();
  const admin = user?.role === UserRole.ADMIN;

  const roles = useQuery({ queryKey: ['staffRoles'], queryFn: () => apiClient<StaffRoleItem[]>('/api/users/roles'), enabled: admin });
  const staff = useQuery({
    queryKey: ['staff', page],
    queryFn: () => paginatedApiClient<StaffAccount>(`/api/users/staff?page=${page}&limit=10`),
    enabled: admin,
  });
  /** Admins of the teachers' Telegram group, collected by the bot: one tap fills the form below. */
  const leaders = useQuery({
    queryKey: ['groupLeaders'],
    queryFn: () => apiClient<{ telegramId: string; name: string | null; isStaff: boolean }[]>('/api/users/group-leaders'),
    enabled: admin,
  });
  const form = useForm<StaffForm>({
    resolver: zodResolver(staffSchema),
    defaultValues: { displayName: '', staffRoleId: '', telegramId: '', email: '', password: '' },
  });

  const done = (message: string, key: string) => {
    setNotice(message);
    void client.invalidateQueries({ queryKey: [key] });
  };
  const createRole = useMutation({
    mutationFn: () => apiClient('/api/users/roles', json('POST', { name: roleName.trim() })),
    onSuccess: () => {
      setRoleName('');
      done('Lavozim qo‘shildi. Endi unga xodim biriktiring.', 'staffRoles');
    },
  });
  const createStaff = useMutation({
    mutationFn: (v: StaffForm) => apiClient('/api/users/staff', json('POST', { ...v, email: v.email || undefined, password: v.password || undefined })),
    onSuccess: () => {
      form.reset();
      done('Xodim qo‘shildi. U botda /start bosishi kerak.', 'staff');
      void client.invalidateQueries({ queryKey: ['groupLeaders'] });
    },
  });
  const toggleStaff = useMutation({
    mutationFn: (p: StaffAccount) => apiClient(`/api/users/staff/${p.id}`, json('PATCH', { isActive: !p.isActive })),
    onSuccess: () => done('Kirish huquqi yangilandi.', 'staff'),
  });
  const error = createRole.error || createStaff.error || toggleStaff.error;

  if (isLoading) return <Loading label="Sozlamalar yuklanmoqda…" />;

  return (
    <Page>
      <PageHeader
        title="Sozlamalar"
        description={`${user?.displayName || user?.email || 'Hisob'} · ${admin ? 'Administrator' : 'Xodim'}`}
      />

      <div className="flex items-start gap-3 rounded-2xl bg-surface-2 p-4 text-fg-2">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-muted" />
        <p className="text-base">Har bir murojaat faqat unga biriktirilgan lavozimdagi xodimlar va administratorga ko‘rinadi.</p>
      </div>
      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Matn o‘lchami</h2>
        <p className="mt-1 text-base text-muted">Shu telefonda butun panel matnini kattalashtiradi.</p>
        <TextSizeControl className="mt-4 max-w-sm" />
      </Card>
      <InstallCard always />
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert>{error.message}</Alert>}

      {!admin ? (
        <Card><EmptyState icon={Users} title="Boshqaruv faqat administrator uchun" text="Lavozim va xodimlarni administrator boshqaradi." /></Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="space-y-6">
            <Card>
              <CardHeader icon={Briefcase} title="Lavozimlar" description="Bir lavozimdagi xodimlar murojaatlarni birgalikda ko‘radi." />
              <div className="space-y-5 p-5 sm:p-6">
                <div className="flex flex-wrap gap-2">
                  {roles.data?.map((r) => <Badge key={r.id} tone="accent">{r.name}</Badge>)}
                </div>
                <form
                  className="flex flex-col gap-3 sm:flex-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setNotice('');
                    createRole.mutate();
                  }}
                >
                  <input className="field" value={roleName} onChange={(e) => setRoleName(e.target.value)} maxLength={60} required placeholder="Yangi lavozim, masalan: Direktor o‘rinbosari" aria-label="Yangi lavozim nomi" />
                  <Button type="submit" loading={createRole.isPending} disabled={!roleName.trim()} className="h-12 shrink-0">
                    <Plus className="h-5 w-5" /> Qo‘shish
                  </Button>
                </form>
              </div>
            </Card>

            {!!leaders.data?.length && (
              <Card className="overflow-hidden">
                <CardHeader icon={Crown} title="Guruh rahbarlari" description="O‘qituvchilar guruhining adminlari. Bot ularni o‘zi ro‘yxatga oladi." />
                <ul className="divide-y divide-line">
                  {leaders.data.map((l) => (
                    <li key={l.telegramId} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-semibold">{l.name || 'Ismsiz'}</p>
                        <p className="text-sm tabular-nums text-muted">ID {l.telegramId}</p>
                      </div>
                      {l.isStaff ? (
                        <Badge tone="success">Xodim</Badge>
                      ) : (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            form.setValue('displayName', l.name ?? '');
                            form.setValue('telegramId', l.telegramId);
                            form.setFocus('staffRoleId');
                          }}
                        >
                          <UserPlus className="h-4 w-4" /> Tanlash
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card>
              <CardHeader icon={UserPlus} title="Xodim biriktirish" description="Bot va veb-panelga kirish uchun" />
              <form
                className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6"
                onSubmit={form.handleSubmit((v) => {
                  setNotice('');
                  createStaff.mutate(v);
                })}
              >
                <label>
                  <span className="label">Xodim ismi</span>
                  <input className="field" placeholder="Dilnoza Karimova" autoComplete="name" {...form.register('displayName')} />
                </label>
                <label>
                  <span className="label">Lavozimi</span>
                  <select className="field" {...form.register('staffRoleId')}>
                    <option value="">Tanlang</option>
                    {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </label>
                <label className="sm:col-span-2">
                  <span className="label">Telegram ID</span>
                  <input className="field" placeholder="123456789" inputMode="numeric" {...form.register('telegramId')} />
                  <span className="mt-2 block text-sm text-muted">Xodim hamma yozadigan o‘sha botni ochib, <b className="text-fg-2">/id</b> yozadi va raqamini sizga yuboradi. Qo‘shilgach, /start bosganda bot unga xodim menyusini ko‘rsatadi.</span>
                </label>
                <label>
                  <span className="label">Pochta <span className="font-normal text-muted">(ixtiyoriy)</span></span>
                  <input className="field" type="email" placeholder="xodim@maktab.uz" autoComplete="off" {...form.register('email')} />
                </label>
                <label>
                  <span className="label">Parol <span className="font-normal text-muted">(ixtiyoriy)</span></span>
                  <input className="field" type="password" placeholder="Kamida 12 belgi" autoComplete="new-password" {...form.register('password')} />
                </label>
                {Object.values(form.formState.errors).length > 0 && (
                  <div className="space-y-1 text-[0.9375rem] font-medium text-danger sm:col-span-2">
                    {Object.values(form.formState.errors).map((e, i) => <p key={i}>{e.message}</p>)}
                  </div>
                )}
                <Button type="submit" size="lg" loading={createStaff.isPending} className="sm:col-span-2 sm:justify-self-start">
                  <UserPlus className="h-5 w-5" /> Xodim qo‘shish
                </Button>
              </form>
            </Card>
          </div>

          <Card className="self-start overflow-hidden">
            <CardHeader icon={Users} title="Xodimlar" description="Tizimga ulangan mas’ul shaxslar" />
            {staff.isLoading ? (
              <Loading />
            ) : !staff.data?.data.length ? (
              <EmptyState icon={Users} title="Hozircha xodim yo‘q" />
            ) : (
              <ul className="divide-y divide-line">
                {staff.data.data.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-4 px-5 py-4 sm:px-6">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-2 text-base font-bold text-fg-2">
                      {(p.displayName || p.email || 'X')[0]?.toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-base font-semibold">{p.displayName || p.email || 'Xodim'}</p>
                      <p className="mt-0.5 flex items-center gap-2 text-sm text-muted">
                        {p.staffRole?.name || 'Lavozimsiz'}
                        <Badge tone={p.isActive ? 'success' : 'neutral'} className="h-6">{p.isActive ? 'Faol' : 'Yopiq'}</Badge>
                      </p>
                    </div>
                    <Button variant={p.isActive ? 'danger' : 'secondary'} disabled={toggleStaff.isPending} onClick={() => toggleStaff.mutate(p)}>
                      {p.isActive ? 'Kirishni yopish' : 'Kirishni ochish'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {staff.data && <Pagination meta={staff.data.meta} onPage={setPage} noun="ta xodim" />}
          </Card>
        </div>
      )}
    </Page>
  );
}
