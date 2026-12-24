# Data Recon Engine

Real-time entity resolution, deduplication, and reconciliation engine built with **Node.js, Express, BullMQ, PostgreSQL (`pgvector`), Redis**, and a **Next.js 16** live operations console.

## Live Demo

- **Frontend Console:** https://your-frontend.vercel.app
- **Backend API:** https://your-backend.onrender.com

![Data Recon Engine Demo](docs/demo.gif)

## Highlights

- **Hybrid Exact + Semantic Resolution:** Matches incoming records by `businessKey` first, then falls back to 384-dimensional cosine similarity (`Xenova/all-MiniLM-L6-v2` + `pgvector` HNSW index) at a configurable threshold (`0.92`).
- **Idempotent, Race-Safe Pipeline:** Deduplicates events via `processed_events` and serializes entity writes with PostgreSQL transactional advisory locks (`pg_advisory_xact_lock`).
- **Deterministic Reputation State Machine:** Tracks entity reputation (`1.0` to `10.0`, `+0.5` per corroborated match) and transitions entities from `NEW` to `VERIFIED` at `5.0`.
- **Live SSE Operations Console:** Next.js 16 + Tailwind CSS v4 dark workspace with Zod-validated SSE streaming, pause/resume event buffering, TanStack Query live cache patching, `nuqs` URL-synced filters/sorting, `@tanstack/react-virtual` row virtualization, keyboard navigation, and a Radix UI detail drawer.
- **Borderline Match Review Queue:** Captures near-threshold matches (`0.72`–`0.92`) for human-in-the-loop review with token-level side-by-side diffs and optimistic approve/reject mutations with automatic rollback.
- **Threshold Lab:** Interactive precision, recall, F1, and confusion-matrix evaluator backed by labeled pairs in `src/pairs.json`.

## Architecture

```text
POST /ingest ──▶ BullMQ (Redis) ──▶ Worker (MiniLM-L6-v2 + pgvector)
                                          │
                                          ├── exact / semantic >= 0.92 ──▶ Merge + update reputation
                                          ├── borderline 0.72 – 0.92  ──▶ Insert entity + enqueue review_queue
                                          └── < 0.72                  ──▶ Create NEW entity
                                          │
                                          ▼
                               Redis Pub/Sub (entity_updates)
                                          │
                                          ▼
                               GET /stream (SSE w/ id framing)
                                          │
                                          ▼
                       Next.js Console (Zod + TanStack Query + Virtual Table)
```

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Backend API & Worker** | Node.js, TypeScript, Express, BullMQ, Redis, `@xenova/transformers` |
| **Database** | PostgreSQL 16, `pgvector` (HNSW cosine index) |
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, Tailwind CSS v4, Zod |
| **Data & UI Primitives** | TanStack Query, TanStack Table v8, TanStack Virtual, `nuqs`, Radix UI Dialog, Lucide |
| **Testing & CI** | Vitest, React Testing Library, MSW, `axe-core`, Playwright, GitHub Actions |

## Local Development

### Prerequisites

- Node.js 22+
- Docker & Docker Compose

### 1. Start PostgreSQL (`pgvector`) and Redis

```bash
docker compose up -d
until docker compose exec -T db pg_isready -U user -d recon; do sleep 1; done
docker compose exec -T db psql -U user -d recon < init.sql
```

### 2. Install Dependencies

```bash
npm install
npm --prefix frontend install
```

### 3. Run API, Worker, and Frontend

Start each process in its own terminal:

```bash
npm start
```

```bash
npm run worker
```

```bash
npm --prefix frontend run dev
```

Open **http://localhost:3001** in your browser.

### Optional: Seed 1,000 Entities (Virtualization Demo)

```bash
npx tsx src/seed.ts 1000
```

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Focus entity search input |
| `j` / `↓` | Select next entity row |
| `k` / `↑` | Select previous entity row |
| `Enter` | Open detail drawer for selected entity |
| `Esc` | Close active drawer or ingest panel |

## API Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/entities` | List persisted entities with source name variants and last match score |
| `POST` | `/ingest` | Enqueue an entity event (`{ eventId, businessKey, data: { name } }`) |
| `POST` | `/demo` | Enqueue a 15-event demo batch (5 companies × 3 name variants) |
| `GET` | `/stream` | Server-Sent Events feed of live reconciliation updates (`id:` framed) |
| `GET` | `/review-queue` | List pending borderline matches (`0.72`–`0.92`) |
| `POST` | `/review-queue/demo` | Seed sample borderline match pairs for review |
| `POST` | `/review-queue/:id/approve` | Merge candidate into canonical target and publish SSE update |
| `POST` | `/review-queue/:id/reject` | Dismiss borderline match candidate |
| `GET` | `/threshold/pairs` | Return scored evaluation pairs from `src/pairs.json` |

## Testing & Quality Checks

```bash
# Backend typecheck + unit tests
npx tsc --noEmit && npm test

# Frontend typecheck, lint, unit/integration/a11y tests, and production build
cd frontend
npx next typegen && npx tsc --noEmit && npm run lint && npm test && npm run build

# Playwright E2E smoke test
npm run test:e2e
```

CI runs automatically on push and pull requests via `.github/workflows/ci.yml`.
