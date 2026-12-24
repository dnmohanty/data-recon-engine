'use client';

import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
  type Updater,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  CircleDot,
  Pause,
  Play,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { EntityRecord } from '@/schemas/entityEvent';

const STATE_FILTERS = ['ALL', 'NEW', 'VERIFIED'] as const;
const SORT_FIELDS = [
  'updatedAt',
  'businessKey',
  'state',
  'reputation',
  'lastMatchScore',
] as const;
const SORT_DIRS = ['asc', 'desc'] as const;

type SortField = (typeof SORT_FIELDS)[number];

type EntityTableProps = {
  entities: EntityRecord[];
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  isPaused: boolean;
  bufferedCount: number;
  selectedEntityId: string | null;
  drawerOpen: boolean;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onSelectEntity: (id: string, openDrawer: boolean) => void;
  onTogglePause: () => void;
  onRefresh: () => void;
};

const columnHelper = createColumnHelper<EntityRecord>();

export function EntityTable({
  entities,
  isLoading,
  isError,
  errorMessage,
  isPaused,
  bufferedCount,
  selectedEntityId,
  drawerOpen,
  searchInputRef,
  onSelectEntity,
  onTogglePause,
  onRefresh,
}: EntityTableProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const [queryState, setQueryState] = useQueryStates(
    {
      state: parseAsStringLiteral(STATE_FILTERS).withDefault('ALL'),
      q: parseAsString.withDefault(''),
      sort: parseAsStringLiteral(SORT_FIELDS).withDefault('updatedAt'),
      dir: parseAsStringLiteral(SORT_DIRS).withDefault('desc'),
    },
    { history: 'replace' }
  );

  const sorting: SortingState = useMemo(
    () => [{ id: queryState.sort, desc: queryState.dir === 'desc' }],
    [queryState.sort, queryState.dir]
  );

  const handleSortingChange = (updater: Updater<SortingState>) => {
    const next = typeof updater === 'function' ? updater(sorting) : updater;
    const primary = next[0];
    if (!primary) {
      void setQueryState({ sort: 'updatedAt', dir: 'desc' });
      return;
    }
    const validField = SORT_FIELDS.includes(primary.id as SortField)
      ? (primary.id as SortField)
      : 'updatedAt';
    void setQueryState({
      sort: validField,
      dir: primary.desc ? 'desc' : 'asc',
    });
  };

  const filteredData = useMemo(() => {
    const term = queryState.q.trim().toLowerCase();
    return entities.filter((entity) => {
      if (queryState.state !== 'ALL' && entity.state !== queryState.state) {
        return false;
      }
      if (term) {
        const keyMatch = entity.businessKey.toLowerCase().includes(term);
        const idMatch = entity.id.toLowerCase().includes(term);
        const nameMatch = entity.sourceNames.some((n) =>
          n.toLowerCase().includes(term)
        );
        if (!keyMatch && !idMatch && !nameMatch) {
          return false;
        }
      }
      return true;
    });
  }, [entities, queryState.state, queryState.q]);

  const columns = useMemo(
    () => [
      columnHelper.accessor('businessKey', {
        header: 'Entity / Key',
        cell: (info) => {
          const row = info.row.original;
          const primaryName = row.sourceNames[0] ?? row.businessKey;
          return (
            <div className="flex flex-col min-w-0">
              <span className="font-mono text-xs text-ink truncate max-w-[220px]">
                {primaryName}
              </span>
              {primaryName !== row.businessKey && (
                <span className="font-mono text-[10px] text-ink-subtle truncate max-w-[220px]">
                  {row.businessKey}
                </span>
              )}
            </div>
          );
        },
      }),
      columnHelper.accessor('state', {
        header: 'State',
        cell: (info) => {
          const val = info.getValue();
          return val === 'VERIFIED' ? (
            <span className="inline-flex items-center gap-1.5 border border-status-ok/30 bg-status-ok/10 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-status-ok">
              <CheckCircle2 className="h-3 w-3" />
              VERIFIED
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 border border-status-warn/30 bg-status-warn/10 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-status-warn">
              <CircleDot className="h-3 w-3" />
              NEW
            </span>
          );
        },
      }),
      columnHelper.accessor('reputation', {
        header: 'Reputation',
        cell: (info) => {
          const score = info.getValue();
          const pct = Math.min(100, Math.max(0, (score / 10) * 100));
          return (
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-ink tabular-nums w-9">
                {score.toFixed(1)}
              </span>
              <div className="h-1.5 w-20 bg-elevated border border-hairline overflow-hidden">
                <div
                  className={
                    score >= 5 ? 'h-full bg-status-ok' : 'h-full bg-accent'
                  }
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        },
      }),
      columnHelper.accessor('lastMatchScore', {
        header: 'Match Score',
        cell: (info) => {
          const score = info.getValue();
          return (
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {score !== null ? `${(score * 100).toFixed(1)}%` : '—'}
            </span>
          );
        },
      }),
      columnHelper.accessor('updatedAt', {
        header: 'Updated',
        cell: (info) => (
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {new Date(info.getValue()).toLocaleTimeString()}
          </span>
        ),
      }),
    ],
    []
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting },
    onSortingChange: handleSortingChange,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (row) => row.id,
  });

  const rows = table.getRowModel().rows;

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 52,
    overscan: 12,
    initialRect: { width: 1024, height: 540 },
  });

  const virtualRows = rowVirtualizer.getVirtualItems();
  const totalSize = rowVirtualizer.getTotalSize();
  const paddingTop = virtualRows.length > 0 ? virtualRows[0].start : 0;
  const paddingBottom =
    virtualRows.length > 0
      ? totalSize - virtualRows[virtualRows.length - 1].end
      : 0;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isTyping || drawerOpen || rows.length === 0) {
        return;
      }

      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        const currentIdx = rows.findIndex((r) => r.id === selectedEntityId);
        const nextIdx =
          currentIdx < 0 ? 0 : Math.min(rows.length - 1, currentIdx + 1);
        onSelectEntity(rows[nextIdx].id, false);
        rowVirtualizer.scrollToIndex(nextIdx, { align: 'auto' });
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        const currentIdx = rows.findIndex((r) => r.id === selectedEntityId);
        const nextIdx = currentIdx <= 0 ? 0 : currentIdx - 1;
        onSelectEntity(rows[nextIdx].id, false);
        rowVirtualizer.scrollToIndex(nextIdx, { align: 'auto' });
      } else if (e.key === 'Enter' && selectedEntityId) {
        e.preventDefault();
        onSelectEntity(selectedEntityId, true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    rows,
    selectedEntityId,
    drawerOpen,
    onSelectEntity,
    rowVirtualizer,
    searchInputRef,
  ]);

  return (
    <section className="border border-hairline bg-surface">
      <div className="flex flex-col gap-3 border-b border-hairline p-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex border border-hairline bg-canvas">
            {STATE_FILTERS.map((tab) => {
              const active = queryState.state === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => void setQueryState({ state: tab })}
                  className={`px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer ${
                    active
                      ? 'bg-accent-muted text-ink border-r border-accent'
                      : 'text-ink-muted hover:text-ink hover:bg-elevated border-r border-hairline'
                  } last:border-r-0`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
            <input
              ref={searchInputRef}
              type="text"
              value={queryState.q}
              onChange={(e) => void setQueryState({ q: e.target.value })}
              aria-label="Search entities"
              placeholder="Search key, name, ID..."
              className="w-64 border border-hairline bg-canvas pl-8 pr-12 py-1.5 font-mono text-xs text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 border border-hairline px-1 py-0.5 font-mono text-[10px] text-ink-subtle">
              ⌘K
            </span>
          </div>

          <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
            {rows.length} / {entities.length} rows
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePause}
            className={`inline-flex items-center gap-1.5 border px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer ${
              isPaused
                ? 'border-accent bg-accent-muted text-ink'
                : 'border-hairline bg-canvas text-ink-muted hover:text-ink hover:bg-elevated'
            }`}
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5" />
                Resume
                {bufferedCount > 0 && (
                  <span className="ml-1 bg-accent px-1.5 py-0.5 text-[10px] text-white tabular-nums">
                    +{bufferedCount}
                  </span>
                )}
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 border border-hairline bg-canvas px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink hover:bg-elevated transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </button>
        </div>
      </div>

      {isPaused && bufferedCount > 0 && (
        <div className="flex items-center justify-between border-b border-accent/40 bg-accent-muted/30 px-4 py-2 font-mono text-xs text-ink">
          <span>
            Live cache updates paused — {bufferedCount}{' '}
            {bufferedCount === 1 ? 'event' : 'events'} buffered.
          </span>
          <button
            type="button"
            onClick={onTogglePause}
            className="underline decoration-accent underline-offset-4 hover:text-white cursor-pointer"
          >
            Flush & resume
          </button>
        </div>
      )}

      {isError && (
        <div className="border-b border-status-err/40 bg-status-err/10 px-4 py-2 font-mono text-xs text-status-err">
          {errorMessage ?? 'Failed to fetch entities from API.'}
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className="overflow-x-auto h-[540px] overflow-y-auto"
      >
        <table className="w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-canvas border-b border-hairline">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      onClick={header.column.getToggleSortingHandler()}
                      className="px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-ink-subtle select-none cursor-pointer hover:text-ink"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {flexRender(
                          header.column.columnDef.header,
                          header.getContext()
                        )}
                        {sorted === 'asc' ? (
                          <ArrowUp className="h-3 w-3 text-accent" />
                        ) : sorted === 'desc' ? (
                          <ArrowDown className="h-3 w-3 text-accent" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-50" />
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-12 text-center font-mono text-xs text-ink-subtle"
                >
                  Loading entities from GET /entities...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-12 text-center font-mono text-xs text-ink-subtle"
                >
                  {entities.length === 0
                    ? 'No entities stored yet. Click Run Demo or + Ingest to start reconciliation.'
                    : 'No entities match the current URL filters.'}
                </td>
              </tr>
            ) : (
              <>
                {paddingTop > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={columns.length}
                      style={{ height: `${paddingTop}px`, padding: 0, border: 0 }}
                    />
                  </tr>
                )}
                {virtualRows.map((virtualRow) => {
                  const row = rows[virtualRow.index];
                  const isSelected = selectedEntityId === row.id;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => onSelectEntity(row.id, true)}
                      className={`h-[52px] border-b border-hairline transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-accent-muted/40 border-l-2 border-l-accent'
                          : 'hover:bg-elevated'
                      }`}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className="px-4 py-2 whitespace-nowrap"
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
                {paddingBottom > 0 && (
                  <tr aria-hidden="true">
                    <td
                      colSpan={columns.length}
                      style={{
                        height: `${paddingBottom}px`,
                        padding: 0,
                        border: 0,
                      }}
                    />
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
      </div>

      <div className="border-t border-hairline px-4 py-2 flex items-center justify-between font-mono text-[11px] text-ink-subtle">
        <span>Click a row or press j / k + Enter to inspect entity</span>
        <span>Filters synced to URL</span>
      </div>
    </section>
  );
}
