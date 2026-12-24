import { Suspense } from 'react';
import { ReconWorkspace } from '@/features/entities/ReconWorkspace';

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-canvas text-ink-subtle font-mono text-xs flex items-center justify-center">
          Initializing reconciliation workspace...
        </div>
      }
    >
      <ReconWorkspace />
    </Suspense>
  );
}
