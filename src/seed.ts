import { ensureSchema, pool } from './db.js';

const count = Math.max(1, Number(process.argv[2] || 1000));
const prefixes = [
  'Apex',
  'Vertex',
  'Zenith',
  'Quantum',
  'Nexus',
  'Omega',
  'Stratos',
  'Orion',
  'Horizon',
  'Titan',
  'Atlas',
  'Cobalt',
  'Terra',
  'Nova',
  'Pulse',
  'Meridian',
];
const suffixes = ['Corp', 'Incorporated', 'LLC', 'Holdings', 'Systems', 'Labs'];

async function seed() {
  await ensureSchema();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (let i = 1; i <= count; i++) {
      const base = prefixes[i % prefixes.length];
      const suffix = suffixes[i % suffixes.length];
      const businessKey = `seed-${base.toLowerCase()}-${i}`;
      const steps = (i % 19) + 1;
      const reputation = Math.min(10, 1 + (steps - 1) * 0.5);
      const state = reputation >= 5 ? 'VERIFIED' : 'NEW';
      const sourceNames = [
        `${base} ${i} ${suffix}`,
        `${base} ${i} Inc.`,
      ];
      const matchScore =
        steps === 1 ? null : Number((0.92 + ((i % 80) / 1000)).toFixed(4));

      await client.query(
        `INSERT INTO entities (business_key, state, reputation_score, source_names, last_match_score, updated_at)
         VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP - ($6 || ' seconds')::interval)
         ON CONFLICT (business_key) DO NOTHING`,
        [businessKey, state, reputation, sourceNames, matchScore, i * 15]
      );
    }
    await client.query('COMMIT');
    console.log(`Seeded up to ${count} entities.`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
