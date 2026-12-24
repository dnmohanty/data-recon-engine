'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { API_URL } from '@/lib/config';

type Feedback = {
  tone: 'success' | 'error';
  message: string;
};

type IngestPanelProps = {
  open: boolean;
  onClose: () => void;
};

export function IngestPanel({ open, onClose }: IngestPanelProps) {
  const [businessKey, setBusinessKey] = useState('acme-corp');
  const [name, setName] = useState('Acme Corporation');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);

    const eventId = `manual_evt_${Date.now()}`;

    try {
      const res = await fetch(`${API_URL}/ingest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, businessKey, data: { name } }),
      });

      if (res.ok) {
        setFeedback({
          tone: 'success',
          message: `Queued ${eventId} (HTTP ${res.status}).`,
        });
      } else {
        const text = (await res.text()).trim();
        setFeedback({
          tone: 'error',
          message: `Ingest failed (${res.status}): ${text || res.statusText}`,
        });
      }
    } catch {
      setFeedback({
        tone: 'error',
        message: 'Network error: unable to reach API.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
      <div className="flex h-full w-full max-w-md flex-col border-l border-hairline bg-surface">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div>
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink">
              Ingest Event
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              POST /ingest with custom key and name variant
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ingest drawer"
            className="border border-hairline p-1.5 text-ink-muted hover:bg-elevated hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 p-5">
          <div>
            <label
              htmlFor="business-key"
              className="block font-mono text-[11px] uppercase tracking-wider text-ink-muted mb-1.5"
            >
              Business Key
            </label>
            <input
              id="business-key"
              value={businessKey}
              onChange={(e) => setBusinessKey(e.target.value)}
              className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="entity-name"
              className="block font-mono text-[11px] uppercase tracking-wider text-ink-muted mb-1.5"
            >
              Messy Name Variant
            </label>
            <input
              id="entity-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-hairline bg-canvas px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full border border-accent bg-accent px-4 py-2 font-mono text-xs font-medium uppercase tracking-wider text-white hover:bg-accent/90 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? 'Dispatching...' : 'Dispatch Event'}
          </button>

          {feedback && (
            <div
              className={`border px-3 py-2 font-mono text-xs ${
                feedback.tone === 'error'
                  ? 'border-status-err/40 bg-status-err/10 text-status-err'
                  : 'border-status-ok/40 bg-status-ok/10 text-status-ok'
              }`}
            >
              {feedback.message}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
