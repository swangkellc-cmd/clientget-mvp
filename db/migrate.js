// Applies db/schema.sql to the database at DATABASE_URL.
// Usage: node db/migrate.js   (or `npm run migrate`)
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

async function main(){
  if(!process.env.DATABASE_URL){
    console.error('DATABASE_URL is not set. Copy .env.example to .env.local and fill it in, then run with:\n  node -r dotenv/config db/migrate.js');
    process.exit(1);
  }
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
  });
  try{
    await pool.query(sql);
    console.log('Schema applied successfully.');
  }catch(err){
    console.error('Migration failed:', err.message);
    process.exit(1);
  }finally{
    await pool.end();
  }
}

main();
