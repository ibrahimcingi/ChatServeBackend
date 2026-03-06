import { Pool } from 'pg';

let pool;

export function getSupabasePool() {
  if (pool) {
    return pool;
  }

  if (!process.env.SUPABASE_URI) {
    throw new Error('SUPABASE_URI is missing in environment variables.');
  }

  pool = new Pool({
    connectionString: process.env.SUPABASE_URI,
    ssl: {
      rejectUnauthorized: false,
    },
  });

  pool.on('error', (error) => {
    console.error('❌ Supabase pool error:', error.message);
  });

  return pool;
}
