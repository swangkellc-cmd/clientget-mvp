import { getPool } from '../../../../lib/db';
import { hashPassword, createSessionToken, sessionCookieHeader } from '../../../../lib/auth';

export async function POST(req){
  let body;
  try{
    body = await req.json();
  }catch{
    return Response.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  if(!email || !email.includes('@')){
    return Response.json({ error: 'A valid email is required.' }, { status: 400 });
  }
  if(password.length < 8){
    return Response.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
  }

  try{
    const pool = getPool();
    const existing = await pool.query('select id from users where email = $1', [email]);
    if(existing.rows.length){
      return Response.json({ error: 'An account with that email already exists.' }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);
    const { rows } = await pool.query(
      'insert into users(email, password_hash) values ($1, $2) returning id',
      [email, passwordHash]
    );
    const userId = rows[0].id;
    const token = await createSessionToken(userId);

    const res = Response.json({ ok: true });
    res.headers.set('Set-Cookie', sessionCookieHeader(token));
    return res;
  }catch(e){
    return Response.json({ error: 'Signup failed. ' + e.message }, { status: 500 });
  }
}
