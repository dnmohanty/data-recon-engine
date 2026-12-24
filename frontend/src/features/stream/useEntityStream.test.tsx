import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENTITIES_QUERY_KEY } from '@/features/entities/useEntitiesQuery';
import { useEntityStream } from '@/features/stream/useEntityStream';
import type { EntityRecord } from '@/schemas/entityEvent';
import {
  installMockEventSource,
  MockEventSource,
} from '@/test/mockEventSource';

describe('useEntityStream', () => {
  let restoreEventSource: () => void;
  let queryClient: QueryClient;

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    restoreEventSource = installMockEventSource();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  afterEach(() => {
    restoreEventSource();
    queryClient.clear();
  });

  it('validates messages, updates query cache, and counts malformed payloads', () => {
    const { result } = renderHook(
      () => useEntityStream('http://localhost:3000/stream'),
      { wrapper }
    );

    const es = MockEventSource.instances[0];
    expect(es).toBeDefined();

    act(() => {
      es.emitOpen();
    });
    expect(result.current.status).toBe('open');

    act(() => {
      es.emitMessage('not-valid-json');
      es.emitMessage(JSON.stringify({ id: 'missing-fields' }));
      es.emitMessage(
        JSON.stringify({ id: 'e-1', state: 'BOGUS', reputation: 2.0 })
      );
    });
    expect(result.current.droppedCount).toBe(3);
    expect(result.current.events).toHaveLength(0);

    act(() => {
      es.emitMessage(
        JSON.stringify({
          eventId: 'evt-1',
          id: 'entity-1',
          businessKey: 'apex-1',
          state: 'NEW',
          reputation: 1.5,
          sourceName: 'Apex Corp',
          sourceNames: ['Apex Corp'],
          matchScore: 0.96,
          matchType: 'SEMANTIC',
        }),
        'evt-1'
      );
    });

    expect(result.current.events).toHaveLength(1);
    const cached =
      queryClient.getQueryData<EntityRecord[]>(ENTITIES_QUERY_KEY) ?? [];
    expect(cached).toHaveLength(1);
    expect(cached[0].businessKey).toBe('apex-1');
    expect(cached[0].reputation).toBe(1.5);

    act(() => {
      es.emitMessage(
        JSON.stringify({
          eventId: 'evt-1',
          id: 'entity-1',
          state: 'VERIFIED',
          reputation: 5.0,
        }),
        'evt-1'
      );
    });
    expect(result.current.events).toHaveLength(1);
  });

  it('buffers events while paused and flushes on resume', () => {
    const { result } = renderHook(
      () => useEntityStream('http://localhost:3000/stream'),
      { wrapper }
    );
    const es = MockEventSource.instances[0];

    act(() => {
      es.emitOpen();
      result.current.togglePause();
    });
    expect(result.current.isPaused).toBe(true);

    act(() => {
      es.emitMessage(
        JSON.stringify({
          eventId: 'evt-2',
          id: 'entity-2',
          businessKey: 'vertex-1',
          state: 'VERIFIED',
          reputation: 5.5,
          sourceNames: ['Vertex Inc'],
        })
      );
    });

    expect(result.current.bufferedCount).toBe(1);
    expect(
      queryClient.getQueryData<EntityRecord[]>(ENTITIES_QUERY_KEY)
    ).toBeUndefined();

    act(() => {
      result.current.togglePause();
    });

    expect(result.current.isPaused).toBe(false);
    expect(result.current.bufferedCount).toBe(0);
    const cached =
      queryClient.getQueryData<EntityRecord[]>(ENTITIES_QUERY_KEY) ?? [];
    expect(cached).toHaveLength(1);
    expect(cached[0].id).toBe('entity-2');
  });

  it('invalidates entities query when reconnecting after an error', () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(
      () => useEntityStream('http://localhost:3000/stream'),
      { wrapper }
    );
    const es = MockEventSource.instances[0];

    act(() => {
      es.emitOpen();
    });
    expect(invalidateSpy).not.toHaveBeenCalled();

    act(() => {
      es.emitError(false);
    });
    expect(result.current.status).toBe('reconnecting');

    act(() => {
      es.emitOpen();
    });
    expect(result.current.status).toBe('open');
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ENTITIES_QUERY_KEY,
    });
  });
});
