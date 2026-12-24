'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ENTITIES_QUERY_KEY } from '@/features/entities/useEntitiesQuery';
import { API_URL, MAX_STREAM_EVENTS } from '@/lib/config';
import {
  entityEventSchema,
  type EntityEvent,
  type EntityRecord,
} from '@/schemas/entityEvent';

export type StreamStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

export type StreamEvent = EntityEvent & {
  clientId: string;
  receivedAt: number;
};

export function applyEventToEntities(
  current: EntityRecord[],
  evt: StreamEvent
): EntityRecord[] {
  const idx = current.findIndex((item) => item.id === evt.id);
  const nowIso = evt.updatedAt ?? new Date(evt.receivedAt).toISOString();

  if (idx === -1) {
    const created: EntityRecord = {
      id: evt.id,
      businessKey: evt.businessKey ?? evt.id.slice(0, 8),
      state: evt.state,
      reputation: evt.reputation,
      sourceNames: evt.sourceNames ?? (evt.sourceName ? [evt.sourceName] : []),
      lastMatchScore: evt.matchScore ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    return [created, ...current];
  }

  const existing = current[idx];
  const mergedNames = evt.sourceNames
    ? evt.sourceNames
    : evt.sourceName && !existing.sourceNames.includes(evt.sourceName)
      ? [...existing.sourceNames, evt.sourceName]
      : existing.sourceNames;

  const updated: EntityRecord = {
    ...existing,
    businessKey: evt.businessKey ?? existing.businessKey,
    state: evt.state,
    reputation: evt.reputation,
    sourceNames: mergedNames,
    lastMatchScore:
      evt.matchScore !== undefined ? evt.matchScore : existing.lastMatchScore,
    updatedAt: nowIso,
  };

  const next = current.slice();
  next[idx] = updated;
  return next;
}

export function useEntityStream(url: string = `${API_URL}/stream`) {
  const queryClient = useQueryClient();
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [bufferedEvents, setBufferedEvents] = useState<StreamEvent[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [status, setStatus] = useState<StreamStatus>('connecting');
  const [droppedCount, setDroppedCount] = useState(0);
  const [eventsPerMin, setEventsPerMin] = useState(0);

  const isPausedRef = useRef(false);
  const seqRef = useRef(0);
  const timestampsRef = useRef<number[]>([]);
  const seenEventIdsRef = useRef<Set<string>>(new Set());
  const hadErrorRef = useRef(false);

  useEffect(() => {
    const pruneAndMeasure = () => {
      const cutoff = Date.now() - 60_000;
      timestampsRef.current = timestampsRef.current.filter((t) => t >= cutoff);
      setEventsPerMin(timestampsRef.current.length);
    };

    const intervalId = window.setInterval(pruneAndMeasure, 2000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const eventSource = new EventSource(url);

    eventSource.onopen = () => {
      setStatus('open');
      if (hadErrorRef.current) {
        hadErrorRef.current = false;
        void queryClient.invalidateQueries({ queryKey: ENTITIES_QUERY_KEY });
      }
    };

    eventSource.onmessage = (event: MessageEvent<string>) => {
      let raw: unknown;
      try {
        raw = JSON.parse(event.data);
      } catch {
        setDroppedCount((count) => count + 1);
        return;
      }

      const parsed = entityEventSchema.safeParse(raw);
      if (!parsed.success) {
        setDroppedCount((count) => count + 1);
        return;
      }

      const dedupeId = parsed.data.eventId ?? (event.lastEventId || undefined);
      if (dedupeId) {
        if (seenEventIdsRef.current.has(dedupeId)) {
          return;
        }
        seenEventIdsRef.current.add(dedupeId);
        if (seenEventIdsRef.current.size > 2000) {
          const oldest = seenEventIdsRef.current.values().next().value;
          if (oldest) seenEventIdsRef.current.delete(oldest);
        }
      }

      seqRef.current += 1;
      const receivedAt = Date.now();
      const cutoff = receivedAt - 60_000;
      timestampsRef.current = [
        ...timestampsRef.current.filter((t) => t >= cutoff),
        receivedAt,
      ];
      setEventsPerMin(timestampsRef.current.length);

      const nextEvent: StreamEvent = {
        ...parsed.data,
        clientId: `${receivedAt}-${seqRef.current}`,
        receivedAt,
      };

      if (isPausedRef.current) {
        setBufferedEvents((prev) =>
          [nextEvent, ...prev].slice(0, MAX_STREAM_EVENTS)
        );
      } else {
        setEvents((prev) => [nextEvent, ...prev].slice(0, MAX_STREAM_EVENTS));
        queryClient.setQueryData<EntityRecord[]>(ENTITIES_QUERY_KEY, (prev) =>
          applyEventToEntities(prev ?? [], nextEvent)
        );
      }
    };

    eventSource.onerror = () => {
      hadErrorRef.current = true;
      setStatus(
        eventSource.readyState === EventSource.CLOSED ? 'closed' : 'reconnecting'
      );
    };

    return () => {
      eventSource.close();
    };
  }, [url, queryClient]);

  const togglePause = useCallback(() => {
    if (isPausedRef.current) {
      isPausedRef.current = false;
      setIsPaused(false);
      setBufferedEvents((queued) => {
        if (queued.length > 0) {
          setEvents((prev) => [...queued, ...prev].slice(0, MAX_STREAM_EVENTS));
          queryClient.setQueryData<EntityRecord[]>(ENTITIES_QUERY_KEY, (prev) =>
            queued
              .slice()
              .reverse()
              .reduce((acc, item) => applyEventToEntities(acc, item), prev ?? [])
          );
        }
        return [];
      });
    } else {
      isPausedRef.current = true;
      setIsPaused(true);
    }
  }, [queryClient]);

  const clearStreamLog = useCallback(() => {
    setEvents([]);
    setBufferedEvents([]);
  }, []);

  return {
    events,
    bufferedCount: bufferedEvents.length,
    isPaused,
    status,
    droppedCount,
    eventsPerMin,
    togglePause,
    clearStreamLog,
  };
}
