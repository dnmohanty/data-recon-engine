'use client';

import type { ReactNode } from 'react';
import {
  Database,
  Layers,
  Plus,
  Radio,
  Search,
  Sliders,
  Zap,
} from 'lucide-react';
import type { StreamStatus } from '@/features/stream/useEntityStream';

export type WorkspaceView = 'entities' | 'review' | 'threshold';

type AppShellProps = {
  activeView: WorkspaceView;
  pendingReviewCount: number;
  status: StreamStatus;
  runningDemo: boolean;
  demoMessage: { tone: 'success' | 'error'; message: string } | null;
  onSelectView: (view: WorkspaceView) => void;
  onRunDemo: () => void;
  onOpenIngest: () => void;
  onFocusSearch: () => void;
  children: ReactNode;
};

const VIEW_TITLES: Record<WorkspaceView, string> = {
  entities: 'Entities Workspace',
  review: 'Review Queue',
  threshold: 'Threshold Lab',
};

const STATUS_META: Record<
  StreamStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  open: {
    label: 'LIVE',
    dotClass: 'bg-status-ok',
    badgeClass: 'border-status-ok/30 bg-status-ok/10 text-status-ok',
  },
  connecting: {
    label: 'CONNECTING',
    dotClass: 'bg-status-warn',
    badgeClass: 'border-status-warn/30 bg-status-warn/10 text-status-warn',
  },
  reconnecting: {
    label: 'RECONNECTING',
    dotClass: 'bg-status-warn',
    badgeClass: 'border-status-warn/30 bg-status-warn/10 text-status-warn',
  },
  closed: {
    label: 'CLOSED',
    dotClass: 'bg-status-err',
    badgeClass: 'border-status-err/30 bg-status-err/10 text-status-err',
  },
};

export function AppShell({
  activeView,
  pendingReviewCount,
  status,
  runningDemo,
  demoMessage,
  onSelectView,
  onRunDemo,
  onOpenIngest,
  onFocusSearch,
  children,
}: AppShellProps) {
  const statusMeta = STATUS_META[status];

  const navButtonClass = (active: boolean) =>
    `w-full flex items-center justify-between px-2.5 py-2 font-mono text-xs transition-colors cursor-pointer ${
      active
        ? 'border border-accent bg-accent-muted text-ink'
        : 'border border-transparent text-ink-muted hover:text-ink hover:bg-elevated'
    }`;

  return (
    <div className="min-h-screen flex bg-canvas text-ink">
      <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-hairline bg-surface">
        <div className="h-14 flex items-center gap-2.5 border-b border-hairline px-4">
          <span className="flex h-6 w-6 items-center justify-center bg-accent font-mono text-xs font-bold text-white">
            R
          </span>
          <span className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
            Recon Engine
          </span>
        </div>

        <nav aria-label="Workspace navigation" className="flex-1 p-2 space-y-1">
          <div className="px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
            Workspace
          </div>
          <button
            type="button"
            aria-current={activeView === 'entities' ? 'page' : undefined}
            onClick={() => onSelectView('entities')}
            className={navButtonClass(activeView === 'entities')}
          >
            <span className="flex items-center gap-2.5">
              <Database className="h-3.5 w-3.5 text-accent" />
              Entities
            </span>
          </button>
          <button
            type="button"
            aria-current={activeView === 'review' ? 'page' : undefined}
            onClick={() => onSelectView('review')}
            className={navButtonClass(activeView === 'review')}
          >
            <span className="flex items-center gap-2.5">
              <Layers className="h-3.5 w-3.5" />
              Review Queue
            </span>
            {pendingReviewCount > 0 && (
              <span className="border border-accent bg-accent px-1.5 py-0.5 text-[10px] text-white tabular-nums">
                {pendingReviewCount}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-current={activeView === 'threshold' ? 'page' : undefined}
            onClick={() => onSelectView('threshold')}
            className={navButtonClass(activeView === 'threshold')}
          >
            <span className="flex items-center gap-2.5">
              <Sliders className="h-3.5 w-3.5" />
              Threshold Lab
            </span>
          </button>
        </nav>

        <div className="border-t border-hairline p-3 font-mono text-[11px] text-ink-subtle flex items-center gap-2">
          <Radio className="h-3.5 w-3.5 text-ink-muted" />
          <span>SSE /stream</span>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-14 flex items-center justify-between gap-4 border-b border-hairline bg-canvas/95 backdrop-blur px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-mono text-sm font-semibold uppercase tracking-wider text-ink truncate">
              {VIEW_TITLES[activeView]}
            </h1>
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider ${statusMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 ${statusMeta.dotClass}`} />
              {statusMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {activeView === 'entities' && (
              <button
                type="button"
                onClick={onFocusSearch}
                className="hidden sm:inline-flex items-center gap-2 border border-hairline bg-surface px-2.5 py-1.5 font-mono text-xs text-ink-muted hover:text-ink hover:bg-elevated cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Search</span>
                <span className="border border-hairline px-1 text-[10px] text-ink-subtle">
                  ⌘K
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={runningDemo}
              onClick={onRunDemo}
              className="inline-flex items-center gap-1.5 border border-hairline-strong bg-surface px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-ink hover:bg-elevated disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 text-status-warn" />
              {runningDemo ? 'Running...' : 'Run Demo'}
            </button>
            <button
              type="button"
              onClick={onOpenIngest}
              className="inline-flex items-center gap-1.5 border border-accent bg-accent px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-white hover:bg-accent/90 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Ingest
            </button>
          </div>
        </header>

        <div className="flex md:hidden border-b border-hairline bg-surface">
          {(['entities', 'review', 'threshold'] as const).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => onSelectView(view)}
              className={`flex-1 py-2 font-mono text-[11px] uppercase tracking-wider border-r border-hairline last:border-r-0 ${
                activeView === view
                  ? 'bg-accent-muted text-ink'
                  : 'text-ink-muted'
              }`}
            >
              {view}
            </button>
          ))}
        </div>

        {demoMessage && (
          <div
            role="status"
            aria-live="polite"
            className={`border-b px-4 lg:px-6 py-2 font-mono text-xs ${
              demoMessage.tone === 'error'
                ? 'border-status-err/40 bg-status-err/10 text-status-err'
                : 'border-status-ok/40 bg-status-ok/10 text-status-ok'
            }`}
          >
            {demoMessage.message}
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 space-y-5 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
