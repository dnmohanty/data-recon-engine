import { Worker } from 'bullmq';
import { pipeline } from '@xenova/transformers';
import { createClient } from 'redis';
import { Redis } from 'ioredis';
import { REVIEW_THRESHOLD, THRESHOLD } from './config.js';
import { ensureSchema, pool } from './db.js';
import { normalizeName } from './normalize.js';
import { computeNextState } from './stateMachine.js';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

await ensureSchema();

const redisPub = createClient({ url: redisUrl });
redisPub.on('error', (err) => console.error('Worker Redis error:', err));
await redisPub.connect();

const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
const loadEmbedder = () => pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
type EmbedderFn = Awaited<ReturnType<typeof loadEmbedder>>;
let embedderPromise: Promise<EmbedderFn> | null = null;
const embedder = async (
  text: Parameters<EmbedderFn>[0],
  options?: Parameters<EmbedderFn>[1]
) => {
  if (!embedderPromise) {
    console.log('Loading MiniLM embedding model...');
    embedderPromise = loadEmbedder().catch((err) => {
      embedderPromise = null;
      throw err;
    });
  }
  const model = await embedderPromise;
  return model(text, options);
};
console.log('Worker ready and listening for jobs');

type MatchType = 'EXACT' | 'SEMANTIC' | 'CREATED';

const worker = new Worker(
  'ingest',
  async (job) => {
    const { eventId, businessKey, data } = job.data;
    const sourceName =
      typeof data?.name === 'string' && data.name.trim().length > 0
        ? data.name.trim()
        : String(businessKey);

    const normalizedName = normalizeName(sourceName);
    const emb = Array.from(
      (await embedder(normalizedName, { pooling: 'mean', normalize: true })).data
    );
    const embString = `[${emb.join(',')}]`;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const checkRes = await client.query(
        'INSERT INTO processed_events (event_id) VALUES ($1) ON CONFLICT (event_id) DO NOTHING RETURNING event_id',
        [eventId]
      );
      if (checkRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return;
      }

      await client.query('SELECT pg_advisory_xact_lock(1)');

      let entityId: string;
      let resolvedBusinessKey: string;
      let newStateData: { state: string; reputation_score: number };
      let sourceNames: string[];
      let updatedAtIso: string;
      let matchScore: number | null;
      let matchType: MatchType;

      const exactRes = await client.query(
        'SELECT id, state, reputation_score FROM entities WHERE business_key = $1',
        [businessKey]
      );

      if (exactRes.rows.length > 0) {
        const match = exactRes.rows[0];
        entityId = match.id;
        newStateData = computeNextState(
          match.state,
          parseFloat(match.reputation_score)
        );
        matchScore = 1.0;
        matchType = 'EXACT';
        const updateRes = await client.query(
          `UPDATE entities
           SET state = $1,
               reputation_score = $2,
               source_names = CASE
                 WHEN $4::text = ANY(source_names) THEN source_names
                 ELSE array_append(source_names, $4::text)
               END,
               last_match_score = $5,
               updated_at = CURRENT_TIMESTAMP
           WHERE id = $3
           RETURNING business_key, source_names, updated_at`,
          [
            newStateData.state,
            newStateData.reputation_score,
            entityId,
            sourceName,
            matchScore,
          ]
        );
        resolvedBusinessKey = updateRes.rows[0].business_key;
        sourceNames = updateRes.rows[0].source_names ?? [];
        updatedAtIso = new Date(updateRes.rows[0].updated_at).toISOString();
      } else {
        const matchRes = await client.query(
          `SELECT id, state, reputation_score, 1 - (embedding <=> $1::vector) AS similarity
           FROM entities
           WHERE 1 - (embedding <=> $1::vector) >= $2
           ORDER BY embedding <=> $1::vector ASC
           LIMIT 1`,
          [embString, THRESHOLD]
        );

        if (matchRes.rows.length > 0) {
          const match = matchRes.rows[0];
          entityId = match.id;
          newStateData = computeNextState(
            match.state,
            parseFloat(match.reputation_score)
          );
          matchScore = Number(parseFloat(match.similarity).toFixed(4));
          matchType = 'SEMANTIC';
          const updateRes = await client.query(
            `UPDATE entities
             SET state = $1,
                 reputation_score = $2,
                 source_names = CASE
                   WHEN $4::text = ANY(source_names) THEN source_names
                   ELSE array_append(source_names, $4::text)
                 END,
                 last_match_score = $5,
                 updated_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING business_key, source_names, updated_at`,
            [
              newStateData.state,
              newStateData.reputation_score,
              entityId,
              sourceName,
              matchScore,
            ]
          );
          resolvedBusinessKey = updateRes.rows[0].business_key;
          sourceNames = updateRes.rows[0].source_names ?? [];
          updatedAtIso = new Date(updateRes.rows[0].updated_at).toISOString();
        } else {
          const borderlineRes = await client.query(
            `SELECT id, business_key, source_names, 1 - (embedding <=> $1::vector) AS similarity
             FROM entities
             WHERE embedding IS NOT NULL
               AND 1 - (embedding <=> $1::vector) >= $2
               AND 1 - (embedding <=> $1::vector) < $3
             ORDER BY embedding <=> $1::vector ASC
             LIMIT 1`,
            [embString, REVIEW_THRESHOLD, THRESHOLD]
          );

          matchScore = null;
          matchType = 'CREATED';
          const insertRes = await client.query(
            `INSERT INTO entities (business_key, embedding, state, reputation_score, source_names, last_match_score, updated_at)
             VALUES ($1, $2, $3, $4, ARRAY[$5::text], NULL, CURRENT_TIMESTAMP)
             RETURNING id, business_key, source_names, updated_at`,
            [businessKey, embString, 'NEW', 1.0, sourceName]
          );
          entityId = insertRes.rows[0].id;
          resolvedBusinessKey = insertRes.rows[0].business_key;
          sourceNames = insertRes.rows[0].source_names ?? [sourceName];
          updatedAtIso = new Date(insertRes.rows[0].updated_at).toISOString();
          newStateData = { state: 'NEW', reputation_score: 1.0 };

          if (borderlineRes.rows.length > 0) {
            const candidateTarget = borderlineRes.rows[0];
            const targetName =
              Array.isArray(candidateTarget.source_names) &&
              candidateTarget.source_names.length > 0
                ? String(candidateTarget.source_names[0])
                : String(candidateTarget.business_key);
            const borderlineScore = Number(
              parseFloat(candidateTarget.similarity).toFixed(4)
            );
            await client.query(
              `INSERT INTO review_queue (candidate_entity_id, target_entity_id, candidate_name, target_name, similarity, status)
               VALUES ($1, $2, $3, $4, $5, 'PENDING')`,
              [entityId, candidateTarget.id, sourceName, targetName, borderlineScore]
            );
          }
        }
      }

      await client.query('COMMIT');

      try {
        await redisPub.publish(
          'entity_updates',
          JSON.stringify({
            eventId: String(eventId),
            id: entityId,
            businessKey: resolvedBusinessKey,
            state: newStateData.state,
            reputation: newStateData.reputation_score,
            sourceName,
            sourceNames,
            matchScore,
            matchType,
            updatedAt: updatedAtIso,
          })
        );
      } catch (pubErr) {
        console.error('Failed to publish to SSE:', pubErr);
      }
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
  { connection, concurrency: Number(process.env.WORKER_CONCURRENCY || 5) }
);

worker.on('failed', (job, err) => console.error(`Job ${job?.id} failed:`, err));
