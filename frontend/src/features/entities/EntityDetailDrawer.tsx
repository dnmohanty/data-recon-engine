'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { CheckCircle2, CircleDot, Copy, X } from 'lucide-react';
import { useState } from 'react';
import type { EntityRecord } from '@/schemas/entityEvent';

type EntityDetailDrawerProps = {
  entity: EntityRecord | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function EntityDetailDrawer({
  entity,
  open,
  onOpenChange,
}: EntityDetailDrawerProps) {
  const [copied, setCopied] = useState(false);

  const copyId = async () => {
    if (!entity) return;
    try {
      await navigator.clipboard.writeText(entity.id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog.Root open={open && entity !== null} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col border-l border-hairline bg-surface text-ink focus:outline-none">
          {entity && (
            <>
              <div className="flex items-start justify-between gap-4 border-b border-hairline px-5 py-4">
                <div className="min-w-0">
                  <Dialog.Title className="font-mono text-sm font-semibold text-ink truncate">
                    {entity.businessKey}
                  </Dialog.Title>
                  <Dialog.Description className="mt-1 flex items-center gap-2 font-mono text-[11px] text-ink-muted">
                    <span className="truncate">{entity.id}</span>
                    <button
                      type="button"
                      onClick={copyId}
                      className="inline-flex items-center gap-1 border border-hairline bg-canvas px-1.5 py-0.5 text-[10px] text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <Copy className="h-2.5 w-2.5" />
                      {copied ? 'COPIED' : 'COPY'}
                    </button>
                  </Dialog.Description>
                </div>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Close entity details"
                    className="border border-hairline p-1.5 text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </Dialog.Close>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-6">
                <div className="grid grid-cols-2 gap-3">
                  <div className="border border-hairline bg-canvas p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      State
                    </div>
                    <div className="mt-2">
                      {entity.state === 'VERIFIED' ? (
                        <span className="inline-flex items-center gap-1.5 border border-status-ok/30 bg-status-ok/10 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-status-ok">
                          <CheckCircle2 className="h-3 w-3" />
                          VERIFIED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 border border-status-warn/30 bg-status-warn/10 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-status-warn">
                          <CircleDot className="h-3 w-3" />
                          NEW
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="border border-hairline bg-canvas p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-ink-subtle">
                      Last Match Similarity
                    </div>
                    <div className="mt-2 font-mono text-lg font-semibold text-ink tabular-nums">
                      {entity.lastMatchScore !== null
                        ? `${(entity.lastMatchScore * 100).toFixed(2)}%`
                        : 'Initial'}
                    </div>
                  </div>
                </div>

                <div className="border border-hairline bg-canvas p-4">
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                    <span>Reputation Score</span>
                    <span className="text-ink tabular-nums">
                      {entity.reputation.toFixed(1)} / 10.0
                    </span>
                  </div>
                  <div className="mt-2.5 h-2 w-full border border-hairline bg-elevated overflow-hidden">
                    <div
                      className={
                        entity.reputation >= 5
                          ? 'h-full bg-status-ok'
                          : 'h-full bg-accent'
                      }
                      style={{
                        width: `${Math.min(100, Math.max(0, (entity.reputation / 10) * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-ink-muted">
                    {entity.reputation >= 5
                      ? 'Threshold 5.0 met — entity is VERIFIED.'
                      : `${(5 - entity.reputation).toFixed(1)} points needed to reach VERIFIED.`}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-mono text-[11px] uppercase tracking-wider text-ink-subtle">
                      Merged Source Names
                    </h3>
                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {entity.sourceNames.length}
                    </span>
                  </div>
                  {entity.sourceNames.length === 0 ? (
                    <div className="border border-hairline bg-canvas px-3 py-4 font-mono text-xs text-ink-subtle">
                      No source name variants recorded yet.
                    </div>
                  ) : (
                    <ul className="border border-hairline bg-canvas divide-y divide-hairline">
                      {entity.sourceNames.map((variant) => (
                        <li
                          key={variant}
                          className="px-3 py-2 font-mono text-xs text-ink"
                        >
                          {variant}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="border border-hairline bg-canvas divide-y divide-hairline font-mono text-xs">
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-ink-subtle uppercase text-[11px]">
                      Created
                    </span>
                    <span className="text-ink-muted tabular-nums">
                      {new Date(entity.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-ink-subtle uppercase text-[11px]">
                      Last Updated
                    </span>
                    <span className="text-ink-muted tabular-nums">
                      {new Date(entity.updatedAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t border-hairline px-5 py-3 flex items-center justify-between font-mono text-[11px] text-ink-subtle">
                <span>Press ESC to close</span>
                <span>j / k to navigate rows</span>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
