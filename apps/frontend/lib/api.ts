import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiResponse,
  CurrentUser,
  DashboardStatistics,
  PaginatedResponse,
  PaginationMeta,
  SectionSummary,
  UserRole,
} from '@psychology/types';
import { clearSection, getSection } from './section';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const TOKEN_KEY = 'feedbackschool_access_token';

export function getAuthToken(): string | null {
  if (typeof window !== 'undefined') {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }
  return null;
}

export function setAuthToken(token: string): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {}
  }
}

export function removeAuthToken(): void {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {}
  }
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public details?: unknown,
    public status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function requestEnvelope<T, TMeta = never>(
  endpoint: string,
  options: RequestInit = {},
): Promise<ApiResponse<T, TMeta>> {
  const url = `${API_BASE}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  const token = getAuthToken();
  const section = getSection();
  const defaultHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body !== undefined && { 'Content-Type': 'application/json' }),
    ...(token && { Authorization: `Bearer ${token}` }),
    ...(section && { 'X-Section': section }),
  };

  const response = await fetch(url, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
    credentials: 'include', // Includes HTTP-only session cookies
  });

  const data: ApiResponse<T, TMeta> = await response.json().catch(() => ({
    success: false,
    error: {
      code: 'PARSE_ERROR',
      message: 'Server javobini o‘qib bo‘lmadi.',
    },
  }));

  if (!response.ok || !data.success) {
    throw new ApiError(
      data.error?.code || 'UNKNOWN_ERROR',
      data.error?.message || `So‘rov bajarilmadi (${response.status}).`,
      data.error?.details,
      response.status,
    );
  }

  return data;
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await requestEnvelope<T>(endpoint, options);
  return response.data as T;
}

export async function paginatedApiClient<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<PaginatedResponse<T>> {
  const response = await requestEnvelope<T[], PaginationMeta>(endpoint, options);

  if (!Array.isArray(response.data) || !response.meta) {
    throw new ApiError(
      'INVALID_PAGINATION_RESPONSE',
      'Ro‘yxatni yuklab bo‘lmadi.',
    );
  }

  return {
    data: response.data,
    meta: response.meta,
  };
}

/* ---------- Shared queries ---------- */

export const useCurrentUser = () =>
  useQuery({ queryKey: ['currentUser'], queryFn: () => apiClient<CurrentUser>('/api/auth/me'), retry: false });

export const useStatistics = () =>
  useQuery({ queryKey: ['statistics'], queryFn: () => apiClient<DashboardStatistics>('/api/statistics'), staleTime: 15_000 });

/** Admins: every section with its waiting count, for the section picker. */
export const useSections = (enabled = true) =>
  useQuery({ queryKey: ['sections'], queryFn: () => apiClient<SectionSummary[]>('/api/statistics/sections'), enabled, staleTime: 15_000 });

/** Where a freshly signed-in person lands: admins choose a section first, staff go straight to work. */
export const homeFor = (user?: Pick<CurrentUser, 'role'> | null) =>
  user?.role === UserRole.ADMIN ? '/dashboard/section' : '/dashboard';

/** Signs out (server cookie + local token + cache) and returns to the sign-in page. */
export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await apiClient('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    removeAuthToken();
    clearSection();
    queryClient.clear();
    router.replace('/login');
  }, [router, queryClient]);
}
