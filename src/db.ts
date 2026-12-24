import { Pool } from 'pg';

const dbUrl =
  process.env.DATABASE_URL || 'postgresql://user:password@localhost:5432/recon';

export const pool = new Pool({
  connectionString: dbUrl,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
});

let schemaReadyPromise: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(74291042)');

        await client.query('CREATE EXTENSION IF NOT EXISTS vector');

        await client.query([
          'CREATE TABLE IF NOT EXISTS entities (',
          '  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),',
          '  business_key VARCHAR(255) UNIQUE NOT NULL,',
          '  embedding vector(384),',
          '  state VARCHAR(50) NOT NULL,',
          '  reputation_score NUMERIC(5,2) NOT NULL,',
          "  source_names TEXT[] NOT NULL DEFAULT '{}',",
          '  last_match_score NUMERIC(5,4),',
          '  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,',
          '  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
          ')',
        ].join('\n'));

        await client.query([
          'ALTER TABLE entities',
          "  ADD COLUMN IF NOT EXISTS source_names TEXT[] NOT NULL DEFAULT '{}',",
          '  ADD COLUMN IF NOT EXISTS last_match_score NUMERIC(5,4),',
          '  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
        ].join('\n'));

        await client.query(
          'CREATE INDEX IF NOT EXISTS entities_embedding_idx ON entities USING hnsw (embedding vector_cosine_ops)'
        );

        await client.query([
          'CREATE TABLE IF NOT EXISTS processed_events (',
          '  event_id VARCHAR(255) PRIMARY KEY,',
          '  processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP',
          ')',
        ].join('\n'));

        await client.query([
          'CREATE TABLE IF NOT EXISTS review_queue (',
          '  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),',
          '  candidate_entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,',
          '  target_entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,',
          '  candidate_name TEXT NOT NULL,',
          '  target_name TEXT NOT NULL,',
          '  similarity NUMERIC(5,4) NOT NULL,',
          "  status VARCHAR(20) NOT NULL DEFAULT 'PENDING',",
          '  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
          ')',
        ].join('\n'));

        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}
