'use client';

import { useMemo, useState } from 'react';
import { useThresholdPairsQuery } from '@/features/threshold/useThresholdPairs';
import type { ThresholdPair } from '@/schemas/entityEvent';

type OutcomeFilter = 'ALL' | 'FP' | 'FN' | 'TP' | 'TN';

const PRESETS = [0.75, 0.85, 0.9, 0.92, 0.95];
const OUTCOME_FILTERS: OutcomeFilter[] = ['ALL', 'FP', 'FN', 'TP', 'TN'];

function classifyPair(pair: ThresholdPair, threshold: number): Exclude<OutcomeFilter, 'ALL'> {
  const predicted = pair.similarity >= threshold;
  if (predicted && pair.shouldMatch) return 'TP';
  if (predicted && !pair.shouldMatch) return 'FP';
  if (!predicted && pair.shouldMatch) return 'FN';
  return 'TN';
}

export function ThresholdPlayground() {
  const { data, isLoading, isError, error } = useThresholdPairsQuery();
  const [threshold, setThreshold] = useState(0.92);
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('ALL');

  const pairs = useMemo(() => data?.pairs ?? [], [data]);

  const metrics = useMemo(() => {
    let tp = 0;
    let fp = 0;
    let fn = 0;
    let tn = 0;

    for (const pair of pairs) {
      const outcome = classifyPair(pair, threshold);
      if (outcome === 'TP') tp += 1;
      else if (outcome === 'FP') fp += 1;
      else if (outcome === 'FN') fn += 1;
      else tn += 1;
    }

    const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
    const recall = tp + fn === 0 ? 0 : tp / (tp + fn);
    const f1 =
      precision + recall === 0
        ? 0
        : (2 * precision * recall) / (precision + recall);

    return { tp, fp, fn, tn, precision, recall, f1 };
  }, [pairs, threshold]);

  const sweepPoints = useMemo(() => {
    const points: { t: number; precision: number; recall: number }[] = [];
    for (let step = 60; step <= 98; step += 2) {
      const t = step / 100;
      let tp = 0;
      let fp = 0;
      let fn = 0;
      for (const pair of pairs) {
        const predicted = pair.similarity >= t;
        if (predicted && pair.shouldMatch) tp += 1;
        else if (predicted && !pair.shouldMatch) fp += 1;
        else if (!predicted && pair.shouldMatch) fn += 1;
      }
      points.push({
        t,
        precision: tp + fp === 0 ? 1 : tp / (tp + fp),
        recall: tp + fn === 0 ? 0 : tp / (tp + fn),
      });
    }
    return points;
  }, [pairs]);

  const visiblePairs = useMemo(() => {
    return pairs
      .map((pair) => ({ pair, outcome: classifyPair(pair, threshold) }))
      .filter(({ outcome }) =>
        outcomeFilter === 'ALL' ? true : outcome === outcomeFilter
      );
  }, [pairs, threshold, outcomeFilter]);

  if (isLoading) {
    return (
      <div className="border border-hairline bg-surface p-10 text-center font-mono text-xs text-ink-subtle">
        Loading labeled evaluation pairs from pairs.json...
      </div>
    );
  }

  if (isError) {
    return (
      <div className="border border-status-err/40 bg-status-err/10 px-4 py-3 font-mono text-xs text-status-err">
        {error instanceof Error
          ? error.message
          : 'Failed to load threshold evaluation dataset.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="border border-hairline bg-surface p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
              Match Threshold Playground
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Evaluate precision/recall tradeoffs across {pairs.length} labeled
              pairs from <span className="font-mono text-ink">src/pairs.json</span>.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setThreshold(preset)}
                className={`border px-2 py-1 font-mono text-[11px] tabular-nums cursor-pointer ${
                  Math.abs(threshold - preset) < 0.001
                    ? 'border-accent bg-accent-muted text-ink'
                    : 'border-hairline bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                {preset.toFixed(2)}
              </button>
            ))}
          </div>
        </div>

        <div className="border border-hairline bg-canvas p-4 space-y-2">
          <div className="flex items-center justify-between font-mono text-xs">
            <label
              htmlFor="threshold-slider"
              className="uppercase tracking-wider text-ink-subtle"
            >
              Similarity Cutoff
            </label>
            <span className="text-lg font-semibold text-ink tabular-nums">
              {threshold.toFixed(2)}
            </span>
          </div>
          <input
            id="threshold-slider"
            type="range"
            min={0.5}
            max={0.99}
            step={0.01}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="w-full accent-[#6E3BFF] cursor-pointer"
          />
          <div className="flex justify-between font-mono text-[10px] text-ink-subtle tabular-nums">
            <span>0.50 (High Recall)</span>
            <span>Default: {(data?.currentThreshold ?? 0.92).toFixed(2)}</span>
            <span>0.99 (Strict Precision)</span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="border border-hairline bg-canvas p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
              Precision
            </div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-status-ok tabular-nums">
              {(metrics.precision * 100).toFixed(1)}%
            </div>
          </div>
          <div className="border border-hairline bg-canvas p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
              Recall
            </div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-accent tabular-nums">
              {(metrics.recall * 100).toFixed(1)}%
            </div>
          </div>
          <div className="border border-hairline bg-canvas p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
              F1 Score
            </div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular-nums">
              {(metrics.f1 * 100).toFixed(1)}%
            </div>
          </div>
          <div className="border border-hairline bg-canvas p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
              True Pos (TP)
            </div>
            <div className="mt-1.5 font-mono text-xl font-semibold text-ink tabular-nums">
              {metrics.tp}
            </div>
          </div>
          <div className="border border-hairline bg-canvas p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
              False Pos (FP)
            </div>
            <div
              className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                metrics.fp > 0 ? 'text-status-err' : 'text-status-ok'
              }`}
            >
              {metrics.fp}
            </div>
          </div>
          <div className="border border-hairline bg-canvas p-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
              False Neg (FN)
            </div>
            <div
              className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                metrics.fn > 0 ? 'text-status-warn' : 'text-status-ok'
              }`}
            >
              {metrics.fn}
            </div>
          </div>
        </div>

        <div className="border border-hairline bg-canvas p-4">
          <div className="flex items-center justify-between mb-3 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
            <span>Precision vs Recall Sweep (0.60 – 0.98)</span>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="inline-flex items-center gap-1 text-status-ok">
                <span className="h-2 w-2 bg-status-ok" />
                Precision
              </span>
              <span className="inline-flex items-center gap-1 text-accent">
                <span className="h-2 w-2 bg-accent" />
                Recall
              </span>
            </div>
          </div>
          <div className="grid grid-cols-10 sm:grid-cols-20 gap-1 items-end h-28">
            {sweepPoints.map((pt) => {
              const isCurrent = Math.abs(pt.t - threshold) < 0.015;
              return (
                <button
                  key={pt.t}
                  type="button"
                  onClick={() => setThreshold(pt.t)}
                  title={`Threshold ${pt.t.toFixed(2)}: P ${(pt.precision * 100).toFixed(1)}%, R ${(pt.recall * 100).toFixed(1)}%`}
                  className={`flex flex-col items-center justify-end h-full p-0.5 border cursor-pointer ${
                    isCurrent
                      ? 'border-accent bg-accent-muted/40'
                      : 'border-transparent hover:border-hairline'
                  }`}
                >
                  <div className="flex items-end gap-0.5 h-20 w-full justify-center">
                    <div
                      className="w-1.5 bg-status-ok"
                      style={{ height: `${Math.round(pt.precision * 100)}%` }}
                    />
                    <div
                      className="w-1.5 bg-accent"
                      style={{ height: `${Math.round(pt.recall * 100)}%` }}
                    />
                  </div>
                  <span className="mt-1 font-mono text-[9px] text-ink-subtle tabular-nums">
                    {pt.t.toFixed(2).slice(1)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border border-hairline bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline p-3">
          <div className="inline-flex border border-hairline bg-canvas">
            {OUTCOME_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setOutcomeFilter(filter)}
                className={`px-3 py-1.5 font-mono text-xs uppercase tracking-wider border-r border-hairline last:border-r-0 cursor-pointer ${
                  outcomeFilter === filter
                    ? 'bg-accent-muted text-ink'
                    : 'text-ink-muted hover:text-ink hover:bg-elevated'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
          <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
            Showing {visiblePairs.length} of {pairs.length} labeled pairs
          </span>
        </div>

        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-canvas border-b border-hairline">
              <tr>
                <th className="px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                  Name A
                </th>
                <th className="px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                  Name B
                </th>
                <th className="px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                  Score
                </th>
                <th className="px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                  Truth
                </th>
                <th className="px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                  Outcome
                </th>
              </tr>
            </thead>
            <tbody>
              {visiblePairs.map(({ pair, outcome }) => {
                const badgeClass =
                  outcome === 'TP' || outcome === 'TN'
                    ? 'border-status-ok/30 bg-status-ok/10 text-status-ok'
                    : outcome === 'FP'
                      ? 'border-status-err/40 bg-status-err/10 text-status-err'
                      : 'border-status-warn/40 bg-status-warn/10 text-status-warn';

                return (
                  <tr
                    key={pair.id}
                    className="border-b border-hairline hover:bg-elevated"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs text-ink">
                      {pair.a}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-ink">
                      {pair.b}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-ink-muted tabular-nums">
                      {(pair.similarity * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-ink-subtle">
                      {pair.shouldMatch ? 'MATCH' : 'DISTINCT'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`border px-2 py-0.5 font-mono text-[11px] ${badgeClass}`}
                      >
                        {outcome}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
