import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import { ReconWorkspace } from '@/features/entities/ReconWorkspace';
import {
  installMockEventSource,
  MockEventSource,
} from '@/test/mockEventSource';

const MOCK_ENTITIES = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    businessKey: 'apex-1',
    state: 'VERIFIED',
    reputation: 6.5,
    sourceNames: ['Apex Corp', 'Apex Incorporated'],
    lastMatchScore: 0.9712,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:05:00.000Z',
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    businessKey: 'zenith-1',
    state: 'NEW',
    reputation: 2.0,
    sourceNames: ['Zenith LLC'],
    lastMatchScore: null,
    createdAt: '2026-12-20T10:01:00.000Z',
    updatedAt: '2026-12-20T10:02:00.000Z',
  },
];

const MOCK_REVIEW_ITEMS = [
  {
    id: 'rev-1',
    candidateEntityId: '33333333-3333-3333-3333-333333333333',
    targetEntityId: '11111111-1111-1111-1111-111111111111',
    candidateKey: 'global-technologies',
    targetKey: 'global-tech',
    candidateName: 'Global Technologies LLC',
    targetName: 'Global Tech',
    targetState: 'NEW',
    targetReputation: 3.5,
    similarity: 0.8942,
    status: 'PENDING',
    createdAt: '2026-12-20T10:10:00.000Z',
  },
];

const MOCK_THRESHOLD_DATA = {
  currentThreshold: 0.92,
  pairs: [
    {
      id: 1,
      a: 'Acme Corp',
      b: 'ACME Corporation',
      normalizedA: 'acme',
      normalizedB: 'acme',
      shouldMatch: true,
      similarity: 1.0,
    },
    {
      id: 2,
      a: 'Global Tech',
      b: 'Global Technologies LLC',
      normalizedA: 'global tech',
      normalizedB: 'global technologies',
      shouldMatch: true,
      similarity: 0.86,
    },
    {
      id: 3,
      a: 'Acme Corp',
      b: 'Acme Labs',
      normalizedA: 'acme',
      normalizedB: 'acme labs',
      shouldMatch: false,
      similarity: 0.78,
    },
  ],
};

const server = setupServer(
  http.get('http://localhost:3000/entities', () =>
    HttpResponse.json({ entities: MOCK_ENTITIES })
  ),
  http.get('http://localhost:3000/review-queue', () =>
    HttpResponse.json({ items: MOCK_REVIEW_ITEMS })
  ),
  http.post('http://localhost:3000/review-queue/:id/approve', () =>
    HttpResponse.json({ status: 'APPROVED' })
  ),
  http.post('http://localhost:3000/review-queue/:id/reject', () =>
    HttpResponse.json({ status: 'REJECTED' })
  ),
  http.get('http://localhost:3000/threshold/pairs', () =>
    HttpResponse.json(MOCK_THRESHOLD_DATA)
  ),
  http.post('http://localhost:3000/demo', () =>
    HttpResponse.json({ status: 'ok' }, { status: 202 })
  ),
  http.post('http://localhost:3000/ingest', () =>
    HttpResponse.json({ status: 'queued' }, { status: 202 })
  )
);

function renderWorkspace() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <NuqsTestingAdapter hasMemory>
      <QueryClientProvider client={queryClient}>
        <ReconWorkspace />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  );
}

describe('ReconWorkspace', () => {
  let restoreEventSource: () => void;

  beforeAll(() => {
    server.listen();
  });

  beforeEach(() => {
    restoreEventSource = installMockEventSource();
  });

  afterEach(() => {
    server.resetHandlers();
    restoreEventSource();
  });

  afterAll(() => {
    server.close();
  });

  it('loads persisted entities, filters by tab and search, and opens detail drawer', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    expect(await screen.findByText('Apex Corp')).toBeInTheDocument();
    expect(screen.getByText('Zenith LLC')).toBeInTheDocument();
    expect(MockEventSource.instances).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: 'VERIFIED' }));
    await waitFor(() => {
      expect(screen.queryByText('Zenith LLC')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Apex Corp')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'ALL' }));
    expect(await screen.findByText('Zenith LLC')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Search entities');
    await user.type(searchInput, 'zenith');
    await waitFor(() => {
      expect(screen.queryByText('Apex Corp')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Zenith LLC')).toBeInTheDocument();

    await user.clear(searchInput);
    expect(await screen.findByText('Apex Corp')).toBeInTheDocument();

    await user.click(screen.getByText('Apex Corp'));
    expect(await screen.findByText('Apex Incorporated')).toBeInTheDocument();
    expect(screen.getByText('97.12%')).toBeInTheDocument();
  });

  it('displays rate-limit error when demo returns 429', async () => {
    server.use(
      http.post('http://localhost:3000/demo', () =>
        HttpResponse.text('Too many requests', { status: 429 })
      )
    );
    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByText('Apex Corp');
    await user.click(screen.getByRole('button', { name: /run demo/i }));

    expect(
      await screen.findByText(/Demo rate limit reached \(429\)/i)
    ).toBeInTheDocument();
  });

  it('rolls back optimistic review approval when API returns 500', async () => {
    server.use(
      http.post('http://localhost:3000/review-queue/rev-1/approve', () =>
        HttpResponse.text('Database unavailable', { status: 500 })
      )
    );
    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByText('Apex Corp');
    await user.click(screen.getByRole('button', { name: /review queue/i }));

    expect(await screen.findByText('Technologies')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /approve & merge/i }));

    expect(await screen.findByText(/rolled back queue item/i)).toBeInTheDocument();
    expect(screen.getByText('Technologies')).toBeInTheDocument();
  });

  it('recomputes precision and recall when threshold slider moves', async () => {
    const user = userEvent.setup();
    renderWorkspace();

    await screen.findByText('Apex Corp');
    await user.click(screen.getByRole('button', { name: /threshold lab/i }));

    const slider = await screen.findByLabelText('Similarity Cutoff');
    expect(screen.getByText('50.0%')).toBeInTheDocument();

    fireEvent.change(slider, { target: { value: '0.85' } });
    await waitFor(() => {
      expect(screen.getAllByText('100.0%').length).toBeGreaterThanOrEqual(2);
    });
  });

  it('has no axe accessibility violations', async () => {
    const { container } = renderWorkspace();
    await screen.findByText('Apex Corp');

    await waitFor(async () => {
      const results = await axe.run(container, {
        rules: { 'color-contrast': { enabled: false } },
      });
      expect(results.violations).toEqual([]);
    });
  });
});
