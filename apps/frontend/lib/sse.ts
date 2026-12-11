'use client';

import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RealtimeEvent } from '@psychology/types';
import { getAuthToken } from './api';
import { useSection } from './section';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected';

const INVALIDATES: Record<RealtimeEvent['type'], string[]> = {
  CONVERSATION_CREATED: ['conversations', 'statistics', 'calendar-dates', 'students', 'sections'],
  CONVERSATION_UPDATED: ['conversations', 'conversation', 'statistics', 'sections'],
  MESSAGE_CREATED: ['messages', 'conversations', 'conversation', 'statistics'],
  STATS_UPDATED: ['statistics'],
};
const EVENT_TYPES = Object.keys(INVALIDATES) as RealtimeEvent['type'][];

export function useRealtimeEvents(enabled = true) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const section = useSection();

  useEffect(() => {
    if (!enabled) {
      setStatus('disconnected');
      return;
    }

    let eventSource: EventSource | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | undefined;
    let reconnectAttempt = 0;
    let disposed = false;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const pending = new Set<string>();

    const connect = () => {
      setStatus('connecting');
      // EventSource cannot send headers, so the token and section ride in the query (the API strips them from logs).
      const token = getAuthToken();
      const params = new URLSearchParams({ ...(token && { token }), ...(section && { section }) }).toString();
      const sseUrl = `${API_BASE}/api/events${params ? `?${params}` : ''}`;

      eventSource = new EventSource(sseUrl, {
        withCredentials: true,
      });

      eventSource.onopen = () => {
        reconnectAttempt = 0;
        setStatus('connected');
      };

      // Coalesce bursts: collect every affected query key, refetch once after 300 ms.
      const handleEvent = (eventType: RealtimeEvent['type']) => {
        for (const key of INVALIDATES[eventType]) pending.add(key);
        if (refreshTimer) return;
        refreshTimer = setTimeout(() => {
          refreshTimer = undefined;
          pending.forEach((key) => void queryClient.invalidateQueries({ queryKey: [key] }));
          pending.clear();
        }, 300);
      };

      EVENT_TYPES.forEach((eventType) => {
        eventSource?.addEventListener(eventType, (() => handleEvent(eventType)) as EventListener);
      });

      eventSource.addEventListener('heartbeat', () => {
        setStatus('connected');
      });

      eventSource.onerror = () => {
        setStatus('disconnected');
        if (eventSource) {
          eventSource.close();
        }
        if (!disposed) {
          const delay = Math.min(1000 * 2 ** reconnectAttempt, 30_000);
          reconnectAttempt += 1;
          reconnectTimeout = setTimeout(connect, delay);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      if (refreshTimer) clearTimeout(refreshTimer);
      if (eventSource) {
        eventSource.close();
      }
      if (reconnectTimeout) {
        clearTimeout(reconnectTimeout);
      }
    };
  }, [enabled, queryClient, section]);

  return { status };
}
