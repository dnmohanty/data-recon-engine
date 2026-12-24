'use client';

import { useCallback, useRef, useState } from 'react';
import { parseAsStringLiteral, useQueryState } from 'nuqs';
import {
  AppShell,
  type WorkspaceView,
} from '@/components/layout/AppShell';
import { EntityDetailDrawer } from '@/features/entities/EntityDetailDrawer';
import { EntityTable } from '@/features/entities/EntityTable';
import { useEntitiesQuery } from '@/features/entities/useEntitiesQuery';
import { IngestPanel } from '@/features/ingest/IngestPanel';
import { KpiStrip } from '@/features/overview/KpiStrip';
import { ReviewQueueView } from '@/features/review/ReviewQueueView';
import { useReviewQueueQuery } from '@/features/review/useReviewQueue';
import { useEntityStream } from '@/features/stream/useEntityStream';
import { ThresholdPlayground } from '@/features/threshold/ThresholdPlayground';
import { API_URL } from '@/lib/config';

const VIEWS = ['entities', 'review', 'threshold'] as const;

type DemoMessage = {
  tone: 'success' | 'error';
  message: string;
};

export function ReconWorkspace() {
  const [activeView, setActiveView] = useQueryState(
    'view',
    parseAsStringLiteral(VIEWS).withDefault('entities')
  );

  const {
    data: entities = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useEntitiesQuery();

  const { data: reviewItems = [] } = useReviewQueueQuery();

  const {
    bufferedCount,
    isPaused,
    status,
    droppedCount,
    eventsPerMin,
    togglePause,
  } = useEntityStream();

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [ingestOpen, setIngestOpen] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [runningDemo, setRunningDemo] = useState(false);
  const [demoMessage, setDemoMessage] = useState<DemoMessage | null>(null);

  const selectedEntity =
    entities.find((item) => item.id === selectedEntityId) ?? null;

  const handleSelectEntity = useCallback((id: string, openDrawer: boolean) => {
    setSelectedEntityId(id);
    if (openDrawer) {
      setDrawerOpen(true);
    }
  }, []);

  const handleFocusSearch = useCallback(() => {
    searchInputRef.current?.focus();
  }, []);

  const handleSelectView = useCallback(
    (view: WorkspaceView) => {
      void setActiveView(view);
    },
    [setActiveView]
  );

  const runDemo = async () => {
    setRunningDemo(true);
    setDemoMessage(null);

    try {
      const res = await fetch(`${API_URL}/demo`, { method: 'POST' });

      if (res.ok) {
        setDemoMessage({
          tone: 'success',
          message: 'Demo batch queued (15 events). Watch the table update live.',
        });
      } else if (res.status === 429) {
        setDemoMessage({
          tone: 'error',
          message: 'Demo rate limit reached (429). Try again later.',
        });
      } else {
        const text = (await res.text()).trim();
        setDemoMessage({
          tone: 'error',
          message: `Demo failed (${res.status}): ${text || res.statusText}`,
        });
      }
    } catch {
      setDemoMessage({
        tone: 'error',
        message: 'Unable to reach API. Server may be offline or waking up.',
      });
    } finally {
      setRunningDemo(false);
    }
  };

  return (
    <>
      <AppShell
        activeView={activeView}
        pendingReviewCount={reviewItems.length}
        status={status}
        runningDemo={runningDemo}
        demoMessage={demoMessage}
        onSelectView={handleSelectView}
        onRunDemo={runDemo}
        onOpenIngest={() => setIngestOpen(true)}
        onFocusSearch={handleFocusSearch}
      >
        {activeView === 'entities' && (
          <>
            <KpiStrip
              entities={entities}
              eventsPerMin={eventsPerMin}
              droppedCount={droppedCount}
              onOpenIngest={() => setIngestOpen(true)}
            />
            <EntityTable
              entities={entities}
              isLoading={isLoading}
              isError={isError}
              errorMessage={error instanceof Error ? error.message : null}
              isPaused={isPaused}
              bufferedCount={bufferedCount}
              selectedEntityId={selectedEntityId}
              drawerOpen={drawerOpen}
              searchInputRef={searchInputRef}
              onSelectEntity={handleSelectEntity}
              onTogglePause={togglePause}
              onRefresh={() => void refetch()}
            />
          </>
        )}
        {activeView === 'review' && <ReviewQueueView />}
        {activeView === 'threshold' && <ThresholdPlayground />}
      </AppShell>
      <EntityDetailDrawer
        entity={selectedEntity}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      />
      <IngestPanel open={ingestOpen} onClose={() => setIngestOpen(false)} />
    </>
  );
}
