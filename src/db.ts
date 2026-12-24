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
      await pool.query(`
        ALTER TABLE entities
          ADD COLUMN IF NOT EXISTS source_names TEXT[] NOT NULL DEFAULT '{}',
          ADD COLUMN IF NOT EXISTS last_match_score NUMERIC(5,4),
          ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS review_queue (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          candidate_entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
          target_entity_id UUID NOT NULL REFERENCES entities(id) ON DELETE CASCADE,
          candidate_name TEXT NOT NULL,
          target_name TEXT NOT NULL,
          similarity NUMERIC(5,4) NOT NULL,
          status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}
