import { getPool } from '../../../lib/db';
import { checkBrandCapacity } from '../../../lib/entitlements';

const REQUIRED_FIELDS = ['businessName','city','services'];

// Not behind middleware.js (only /dashboard and /api/generate are matched there),
// so this route checks the session cookie itself.
import { verifySessionToken, SESSION_COOKIE_NAME } from '../../../lib/auth';

async function getUserId(req){
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function GET(req){
  if(!process.env.DATABASE_URL){
    return Response.json({error:'Brand profiles require DATABASE_URL to be configured.'},{status:503});
  }
  const userId = await getUserId(req);
  if(!userId) return Response.json({error:'Not authenticated.'},{status:401});

  const pool = getPool();
  const { rows } = await pool.query(
    `select id, business_name, city, services, price_range, ideal_customer, tone, differentiator, created_at
     from brands where user_id = $1 order by created_at desc`,
    [userId]
  );
  return Response.json({ brands: rows });
}

export async function POST(req){
  if(!process.env.DATABASE_URL){
    return Response.json({error:'Brand profiles require DATABASE_URL to be configured.'},{status:503});
  }
  const userId = await getUserId(req);
  if(!userId) return Response.json({error:'Not authenticated.'},{status:401});

  let body;
  try{
    body = await req.json();
  }catch{
    return Response.json({error:'Invalid request body.'},{status:400});
  }

  const missing = REQUIRED_FIELDS.filter(f => !body[f] || String(body[f]).trim()==='');
  if(missing.length){
    return Response.json({error:`Missing required fields: ${missing.join(', ')}`},{status:400});
  }

  const capacity = await checkBrandCapacity(userId);
  if(!capacity.allowed){
    return Response.json({error: capacity.reason || 'Brand limit reached.'},{status:402});
  }

  const pool = getPool();
  const { rows } = await pool.query(
    `insert into brands(user_id, business_name, city, services, price_range, ideal_customer, tone, differentiator)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
    [userId, body.businessName, body.city, body.services, body.priceRange || null, body.idealCustomer || null, body.tone || null, body.differentiator || null]
  );

  return Response.json({ ok:true, id: rows[0].id });
}
