'use client';

import { useState } from 'react';
import {
  Check,
  GitMerge,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  useReviewDecisionMutation,
  useReviewQueueQuery,
  useSeedReviewDemoMutation,
} from '@/features/review/useReviewQueue';

function normalizeToken(token: string): string {
  return token.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function TokenDiff({ text, compareTo }: { text: string; compareTo: string }) {
  const otherSet = new Set(
    compareTo
      .split(/\s+/)
      .map(normalizeToken)
      .filter(Boolean)
  );
  const tokens = text.split(/\s+/).filter(Boolean);

  return (
    <div className="flex flex-wrap gap-1.5 font-mono text-sm">
      {tokens.map((token, idx) => {
        const matched = otherSet.has(normalizeToken(token));
        return (
          <span
            key={`${token}-${idx}`}
            className={
              matched
                ? 'border border-status-ok/30 bg-status-ok/10 px-1.5 py-0.5 text-status-ok'
                : 'border border-status-warn/40 bg-status-warn/15 px-1.5 py-0.5 text-status-warn'
            }
          >
            {token}
          </span>
        );
      })}
    </div>
  );
}

export function ReviewQueueView() {
  const {
    data: items = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useReviewQueueQuery();

  const decisionMutation = useReviewDecisionMutation();
  const seedMutation = useSeedReviewDemoMutation();
  const [actionFeedback, setActionFeedback] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleDecision = (id: string, decision: 'approve' | 'reject') => {
    setActionFeedback(null);
    decisionMutation.mutate(
      { id, decision },
      {
        onSuccess: () => {
          setActionFeedback({
            tone: 'success',
            message:
              decision === 'approve'
                ? 'Approved and merged candidate into canonical entity.'
                : 'Rejected candidate pair; entities remain separate.',
          });
        },
        onError: (err) => {
          setActionFeedback({
            tone: 'error',
            message:
              err instanceof Error
                ? `${err.message} — rolled back queue item.`
                : 'Action failed — rolled back queue item.',
          });
        },
      }
    );
  };

  const handleSeed = () => {
    setActionFeedback(null);
    seedMutation.mutate(undefined, {
      onSuccess: (res) => {
        setActionFeedback({
          tone: 'success',
          message:
            res.created > 0
              ? `Loaded ${res.created} borderline sample pairs for review.`
              : 'Sample borderline pairs are already in the queue.',
        });
      },
      onError: (err) => {
        setActionFeedback({
          tone: 'error',
          message:
            err instanceof Error ? err.message : 'Failed to seed review pairs.',
        });
      },
    });
  };

  return (
    <div className="space-y-4">
      <section className="border border-hairline bg-surface p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
              Borderline Match Review Queue
            </h2>
            <span className="border border-accent bg-accent-muted px-2 py-0.5 font-mono text-[11px] text-ink tabular-nums">
              {items.length} PENDING
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Candidates scoring between 0.72 and 0.92 require human merge
            approval. Decisions apply optimistically with rollback on error.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={seedMutation.isPending}
            onClick={handleSeed}
            className="inline-flex items-center gap-1.5 border border-accent bg-accent-muted px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-ink hover:bg-accent hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {seedMutation.isPending ? 'Seeding...' : 'Seed Samples'}
          </button>
          <button
            type="button"
            onClick={() => void refetch()}
            className="inline-flex items-center gap-1.5 border border-hairline bg-canvas px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink hover:bg-elevated cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </button>
        </div>
      </section>

      {actionFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`border px-4 py-2 font-mono text-xs ${
            actionFeedback.tone === 'error'
              ? 'border-status-err/40 bg-status-err/10 text-status-err'
              : 'border-status-ok/40 bg-status-ok/10 text-status-ok'
          }`}
        >
          {actionFeedback.message}
        </div>
      )}

      {isError && (
        <div className="border border-status-err/40 bg-status-err/10 px-4 py-3 font-mono text-xs text-status-err">
          {error instanceof Error
            ? error.message
            : 'Failed to load review queue.'}
        </div>
      )}

      {isLoading ? (
        <div className="border border-hairline bg-surface p-10 text-center font-mono text-xs text-ink-subtle">
          Loading pending review items...
        </div>
      ) : items.length === 0 ? (
        <div className="border border-hairline bg-surface p-10 text-center space-y-3">
          <p className="font-mono text-xs text-ink-muted">
            No borderline matches waiting for review.
          </p>
          <p className="font-mono text-[11px] text-ink-subtle">
            Click Seed Samples above to load borderline pairs or ingest similar
            names via + Ingest.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = (item.similarity * 100).toFixed(2);
            return (
              <article
                key={item.id}
                className="border border-hairline bg-surface"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline bg-canvas px-4 py-2.5">
                  <div className="flex items-center gap-3 font-mono text-xs">
                    <span className="inline-flex items-center gap-1.5 text-ink">
                      <GitMerge className="h-3.5 w-3.5 text-accent" />
                      Similarity
                    </span>
                    <span className="border border-accent/50 bg-accent-muted/60 px-2 py-0.5 text-ink tabular-nums">
                      {pct}%
                    </span>
                    <span className="text-[11px] text-ink-subtle tabular-nums">
                      Target Rep: {item.targetReputation.toFixed(1)} (
                      {item.targetState})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDecision(item.id, 'approve')}
                      className="inline-flex items-center gap-1.5 border border-status-ok/40 bg-status-ok/10 px-3 py-1 font-mono text-xs uppercase tracking-wider text-status-ok hover:bg-status-ok/20 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Approve & Merge
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(item.id, 'reject')}
                      className="inline-flex items-center gap-1.5 border border-status-err/40 bg-status-err/10 px-3 py-1 font-mono text-xs uppercase tracking-wider text-status-err hover:bg-status-err/20 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-hairline">
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      <span>Existing Canonical Target</span>
                      <span>{item.targetKey}</span>
                    </div>
                    <TokenDiff
                      text={item.targetName}
                      compareTo={item.candidateName}
                    />
                  </div>

                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      <span>Incoming Borderline Candidate</span>
                      <span>{item.candidateKey}</span>
                    </div>
                    <TokenDiff
                      text={item.candidateName}
                      compareTo={item.targetName}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
