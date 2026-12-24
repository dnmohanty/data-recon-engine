import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { Request, Response } from 'express';
import { Queue } from 'bullmq';
import { createClient } from 'redis';
import cors from 'cors';
import { Redis } from 'ioredis';
import rateLimit from 'express-rate-limit';
import { THRESHOLD } from './config.js';
import { ensureSchema, pool } from './db.js';
import { normalizeName } from './normalize.js';
import { computeNextState } from './stateMachine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: 'Rate limit exceeded.',
  skip: () => process.env.NODE_ENV === 'test',
});

const demoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Demo rate limit exceeded. Please try again later.',
});

app.use('/ingest', apiLimiter);
app.use('/demo', demoLimiter);

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });

const ingestQueue = new Queue('ingest', { connection });
const redisSub = createClient({ url: redisUrl });
const redisPub = createClient({ url: redisUrl });
redisSub.on('error', (err) => console.error('Redis subscriber error:', err));
redisPub.on('error', (err) => console.error('Redis publisher error:', err));
redisSub.connect().catch((err) => console.error('Redis subscriber connect failed:', err));
redisPub.connect().catch((err) => console.error('Redis publisher connect failed:', err));
ensureSchema().catch((err) => console.error('Initial schema sync failed:', err));

type RawPair = {
  a: string;
  b: string;
  shouldMatch: boolean;
};

function trigramVector(text: string): Map<string, number> {
  const padded = `  ${text}  `;
  const counts = new Map<string, number>();
  for (let i = 0; i <= padded.length - 3; i += 1) {
    const gram = padded.slice(i, i + 3);
    counts.set(gram, (counts.get(gram) ?? 0) + 1);
  }
  return counts;
}

function scorePair(a: string, b: string): number {
  const normA = normalizeName(a);
  const normB = normalizeName(b);
  if (normA === normB) return 1.0;

  const vecA = trigramVector(normA);
  const vecB = trigramVector(normB);
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (const [gram, val] of vecA) {
    magA += val * val;
    const other = vecB.get(gram);
    if (other) dot += val * other;
  }
  for (const val of vecB.values()) {
    magB += val * val;
  }

  if (magA === 0 || magB === 0) return 0;
  return Number((dot / (Math.sqrt(magA) * Math.sqrt(magB))).toFixed(4));
}

app.get('/entities', async (req: Request, res: Response) => {
  try {
    await ensureSchema();
    const rawLimit = Number(req.query.limit ?? 2000);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), 5000)
      : 2000;

    const result = await pool.query(
      `SELECT id, business_key, state, reputation_score, source_names, last_match_score, created_at, updated_at
       FROM entities
       ORDER BY updated_at DESC, created_at DESC
       LIMIT $1`,
      [limit]
    );

    res.json({
      entities: result.rows.map((row) => ({
        id: String(row.id),
        businessKey: String(row.business_key),
        state: row.state === 'VERIFIED' ? 'VERIFIED' : 'NEW',
        reputation: Number(row.reputation_score),
        sourceNames: Array.isArray(row.source_names) ? row.source_names : [],
        lastMatchScore:
          row.last_match_score === null || row.last_match_score === undefined
            ? null
            : Number(row.last_match_score),
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
      })),
    });
  } catch (err) {
    console.error('Failed to fetch entities:', err);
    res.status(500).json({ error: 'Failed to load entities' });
  }
});

app.get('/review-queue', async (_req: Request, res: Response) => {
  try {
    await ensureSchema();
    const result = await pool.query(
      `SELECT rq.id,
              rq.candidate_entity_id,
              rq.target_entity_id,
              rq.candidate_name,
              rq.target_name,
              rq.similarity,
              rq.status,
              rq.created_at,
              ce.business_key AS candidate_key,
              te.business_key AS target_key,
              te.state AS target_state,
              te.reputation_score AS target_reputation
       FROM review_queue rq
       JOIN entities ce ON ce.id = rq.candidate_entity_id
       JOIN entities te ON te.id = rq.target_entity_id
       WHERE rq.status = 'PENDING'
       ORDER BY rq.similarity DESC, rq.created_at DESC`
    );

    res.json({
      items: result.rows.map((row) => ({
        id: String(row.id),
        candidateEntityId: String(row.candidate_entity_id),
        targetEntityId: String(row.target_entity_id),
        candidateKey: String(row.candidate_key),
        targetKey: String(row.target_key),
        candidateName: String(row.candidate_name),
        targetName: String(row.target_name),
        targetState: row.target_state === 'VERIFIED' ? 'VERIFIED' : 'NEW',
        targetReputation: Number(row.target_reputation),
        similarity: Number(row.similarity),
        status: String(row.status),
        createdAt: new Date(row.created_at).toISOString(),
      })),
    });
  } catch (err) {
    console.error('Failed to load review queue:', err);
    res.status(500).json({ error: 'Failed to load review queue' });
  }
});

app.post('/review-queue/demo', async (_req: Request, res: Response) => {
  const samples = [
    {
      targetKey: 'review-global-tech',
      targetName: 'Global Tech',
      candidateKey: 'review-global-technologies',
      candidateName: 'Global Technologies LLC',
      similarity: 0.8942,
    },
    {
      targetKey: 'review-united-airlines',
      targetName: 'United Airlines',
      candidateKey: 'review-united-air-lines',
      candidateName: 'United Air Lines Inc.',
      similarity: 0.9085,
    },
    {
      targetKey: 'review-acme-corp',
      targetName: 'Acme Corp',
      candidateKey: 'review-acme-labs',
      candidateName: 'Acme Labs',
      similarity: 0.8124,
    },
    {
      targetKey: 'review-stripe-inc',
      targetName: 'Stripe, Inc.',
      candidateKey: 'review-striper-fishing',
      candidateName: 'Striper Fishing Co',
      similarity: 0.774,
    },
  ];

  await ensureSchema();
  const client = await pool.connect();
  let created = 0;

  try {
    await client.query('BEGIN');
    for (const sample of samples) {
      const targetRes = await client.query(
        `INSERT INTO entities (business_key, state, reputation_score, source_names, last_match_score, updated_at)
         VALUES ($1, 'NEW', 3.5, ARRAY[$2::text], NULL, CURRENT_TIMESTAMP)
         ON CONFLICT (business_key) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
         RETURNING id`,
        [sample.targetKey, sample.targetName]
      );
      const candidateRes = await client.query(
        `INSERT INTO entities (business_key, state, reputation_score, source_names, last_match_score, updated_at)
         VALUES ($1, 'NEW', 1.0, ARRAY[$2::text], NULL, CURRENT_TIMESTAMP)
         ON CONFLICT (business_key) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
         RETURNING id`,
        [sample.candidateKey, sample.candidateName]
      );

      const targetId = targetRes.rows[0].id;
      const candidateId = candidateRes.rows[0].id;

      const existing = await client.query(
        `SELECT id FROM review_queue
         WHERE candidate_entity_id = $1 AND target_entity_id = $2 AND status = 'PENDING'`,
        [candidateId, targetId]
      );

      if (existing.rows.length === 0) {
        await client.query(
          `INSERT INTO review_queue (candidate_entity_id, target_entity_id, candidate_name, target_name, similarity, status)
           VALUES ($1, $2, $3, $4, $5, 'PENDING')`,
          [
            candidateId,
            targetId,
            sample.candidateName,
            sample.targetName,
            sample.similarity,
          ]
        );
        created += 1;
      }
    }
    await client.query('COMMIT');
    res.status(201).json({ created });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Failed to seed review queue:', err);
    res.status(500).json({ error: 'Failed to seed review queue' });
  } finally {
    client.release();
  }
});

app.post('/review-queue/:id/approve', async (req: Request, res: Response) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  await ensureSchema();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(1)');

    const itemRes = await client.query(
      `SELECT id, candidate_entity_id, target_entity_id, candidate_name, similarity
       FROM review_queue
       WHERE id = $1 AND status = 'PENDING'
       FOR UPDATE`,
      [id]
    );

    if (itemRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Pending review item not found' });
      return;
    }

    const item = itemRes.rows[0];
    const targetRes = await client.query(
      'SELECT id, business_key, state, reputation_score, source_names FROM entities WHERE id = $1',
      [item.target_entity_id]
    );
    const candidateRes = await client.query(
      'SELECT id, source_names FROM entities WHERE id = $1',
      [item.candidate_entity_id]
    );

    if (targetRes.rows.length === 0 || candidateRes.rows.length === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Referenced entity not found' });
      return;
    }

    const target = targetRes.rows[0];
    const candidate = candidateRes.rows[0];
    const nextState = computeNextState(
      target.state,
      parseFloat(target.reputation_score)
    );
    const mergedNames = Array.from(
      new Set<string>([
        ...(Array.isArray(target.source_names) ? target.source_names : []),
        ...(Array.isArray(candidate.source_names) ? candidate.source_names : []),
        String(item.candidate_name),
      ])
    );

    const updatedTarget = await client.query(
      `UPDATE entities
       SET state = $1,
           reputation_score = $2,
           source_names = $3,
           last_match_score = $4,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $5
       RETURNING id, business_key, state, reputation_score, source_names, last_match_score, updated_at`,
      [
        nextState.state,
        nextState.reputation_score,
        mergedNames,
        Number(item.similarity),
        target.id,
      ]
    );

    await client.query(
      `UPDATE review_queue SET status = 'APPROVED' WHERE id = $1`,
      [item.id]
    );

    await client.query('DELETE FROM entities WHERE id = $1', [candidate.id]);
    await client.query('COMMIT');

    const row = updatedTarget.rows[0];
    try {
      await redisPub.publish(
        'entity_updates',
        JSON.stringify({
          eventId: `review_approve_${item.id}`,
          id: String(row.id),
          businessKey: String(row.business_key),
          state: row.state,
          reputation: Number(row.reputation_score),
          sourceName: String(item.candidate_name),
          sourceNames: row.source_names ?? mergedNames,
          matchScore: Number(row.last_match_score),
          matchType: 'SEMANTIC',
          updatedAt: new Date(row.updated_at).toISOString(),
        })
      );
    } catch (pubErr) {
      console.error('Failed to publish review approval to SSE:', pubErr);
    }

    res.json({ status: 'APPROVED', mergedInto: String(row.id) });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Failed to approve review item:', err);
    res.status(500).json({ error: 'Failed to approve review item' });
  } finally {
    client.release();
  }
});

app.post('/review-queue/:id/reject', async (req: Request, res: Response) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  try {
    await ensureSchema();
    const result = await pool.query(
      `UPDATE review_queue
       SET status = 'REJECTED'
       WHERE id = $1 AND status = 'PENDING'
       RETURNING id`,
      [id]
    );

    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Pending review item not found' });
      return;
    }

    res.json({ status: 'REJECTED', id });
  } catch (err) {
    console.error('Failed to reject review item:', err);
    res.status(500).json({ error: 'Failed to reject review item' });
  }
});

app.get('/threshold/pairs', async (_req: Request, res: Response) => {
  try {
    const raw = await fs.readFile(path.join(__dirname, 'pairs.json'), 'utf-8');
    const pairs = JSON.parse(raw) as RawPair[];
    res.json({
      currentThreshold: THRESHOLD,
      pairs: pairs.map((pair, index) => ({
        id: index + 1,
        a: pair.a,
        b: pair.b,
        normalizedA: normalizeName(pair.a),
        normalizedB: normalizeName(pair.b),
        shouldMatch: pair.shouldMatch,
        similarity: scorePair(pair.a, pair.b),
      })),
    });
  } catch (err) {
    console.error('Failed to score threshold pairs:', err);
    res.status(500).json({ error: 'Failed to load evaluation pairs' });
  }
});

app.post('/demo', async (_req: Request, res: Response) => {
  const companies = ['Apex', 'Vertex', 'Zenith', 'Quantum', 'Nexus'];
  const variants = ['Corp', 'Incorporated', ', Inc.'];
  let count = 0;
  for (const comp of companies) {
    for (let i = 0; i < variants.length; i++) {
      const eventId = `demo_${Date.now()}_${count++}`;
      await ingestQueue.add('event', {
        eventId,
        businessKey: `${comp}-1`,
        data: { name: `${comp} ${variants[i]}`.replace(' ,', ',') },
      });
    }
  }
  res.status(202).send({ status: 'Demo data queued! Watch the dashboard.' });
});

app.post('/ingest', async (req: Request, res: Response): Promise<any> => {
  const { eventId: rawId, businessKey, data, jobId } = req.body ?? {};

  if (rawId == null || rawId === '' || !businessKey) {
    return res.status(400).send('Missing eventId or businessKey');
  }

  const eventId = String(rawId);
  const finalJobId =
    process.env.NODE_ENV === 'test' && jobId ? String(jobId) : eventId;

  await ingestQueue.add(
    'event',
    { eventId, businessKey, data },
    {
      jobId: finalJobId,
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: { count: 1000 },
    }
  );

  res.status(202).send({ status: 'queued', eventId });
});

app.get('/stream', async (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const listener = (message: string) => {
    let sseId = '';
    try {
      const parsed = JSON.parse(message) as { eventId?: unknown };
      if (typeof parsed.eventId === 'string' && parsed.eventId.length > 0) {
        sseId = `id: ${parsed.eventId}\n`;
      }
    } catch {
      sseId = '';
    }
    res.write(`${sseId}data: ${message}\n\n`);
  };
  await redisSub.subscribe('entity_updates', listener);

  req.on('close', () => redisSub.unsubscribe('entity_updates', listener));
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, '0.0.0.0', () => console.log('API listening on port ' + PORT));
