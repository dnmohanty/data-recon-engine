'use client';

import { Plus } from 'lucide-react';
import type { EntityRecord } from '@/schemas/entityEvent';

type KpiStripProps = {
  entities: EntityRecord[];
  eventsPerMin: number;
  droppedCount: number;
  onOpenIngest: () => void;
};

export function KpiStrip({
  entities,
  eventsPerMin,
  droppedCount,
  onOpenIngest,
}: KpiStripProps) {
  let verifiedCount = 0;
  let newCount = 0;
  let variantCount = 0;

  for (const entity of entities) {
    if (entity.state === 'VERIFIED') {
      verifiedCount += 1;
    } else {
      newCount += 1;
    }
    variantCount += entity.sourceNames.length;
  }

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <div className="bg-surface border border-hairline p-4 flex flex-col justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
          Persisted Entities
        </span>
        <div className="mt-3 flex items-baseline justify-between">
          <span className="font-mono text-2xl font-semibold text-ink tabular-nums">
            {entities.length}
          </span>
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {variantCount} names
          </span>
        </div>
      </div>

      <div className="bg-surface border border-hairline p-4 flex flex-col justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
          State Split
        </span>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums">
          <span className="whitespace-nowrap border border-status-ok/30 bg-status-ok/10 text-status-ok px-2 py-0.5">
            {verifiedCount} VERIFIED
          </span>
          <span className="whitespace-nowrap border border-status-warn/30 bg-status-warn/10 text-status-warn px-2 py-0.5">
            {newCount} NEW
          </span>
        </div>
      </div>

      <div className="bg-surface border border-hairline p-4 flex flex-col justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
          Throughput
        </span>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className="font-mono text-2xl font-semibold text-ink tabular-nums">
            {eventsPerMin}
          </span>
          <span className="font-mono text-xs text-ink-muted">evt / min</span>
        </div>
      </div>

      <div className="bg-surface border border-hairline p-4 flex flex-col justify-between">
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
          Dropped Payloads
        </span>
        <div className="mt-3 flex items-baseline justify-between">
          <span
            className={`font-mono text-2xl font-semibold tabular-nums ${
              droppedCount > 0 ? 'text-status-err' : 'text-ink'
            }`}
          >
            {droppedCount}
          </span>
          <span className="font-mono text-xs text-ink-subtle">zod guard</span>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenIngest}
        className="border border-dashed border-hairline-strong bg-canvas hover:bg-surface hover:border-accent transition-colors p-4 flex flex-col items-start justify-between text-left cursor-pointer"
      >
        <span className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
          Quick Action
        </span>
        <span className="mt-3 inline-flex items-center gap-1.5 font-mono text-xs font-medium text-ink">
          <Plus className="h-3.5 w-3.5 text-accent" />
          Ingest Record
        </span>
      </button>
    </section>
  );
}
