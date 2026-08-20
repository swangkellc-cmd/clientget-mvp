import { Pool } from 'pg';

let pool;

// Reuse one pool across hot reloads / lambda invocations.
export function getPool(){
  if(!process.env.DATABASE_URL){
    throw new Error('DATABASE_URL is not set. See .env.example.');
  }
  if(!pool){
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
    });
  }
  return pool;
}
