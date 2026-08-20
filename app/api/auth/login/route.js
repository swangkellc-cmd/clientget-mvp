import { getPool } from '../../../../lib/db';
import { verifyPassword, createSessionToken, sessionCookieHeader } from '../../../../lib/auth';

export async function POST(req){
  let body;
  try{
    body = await req.json();
  }catch{
    return Response.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  if(!email || !password){
    return Response.json({ error: 'Email and password are required.' }, { status: 400 });
  }

  try{
    const pool = getPool();
    const { rows } = await pool.query('select id, password_hash from users where email = $1', [email]);
    // Same generic error whether the email doesn't exist or the password is wrong,
    // so we don't leak which emails have accounts.
    if(!rows.length || !(await verifyPassword(password, rows[0].password_hash))){
      return Response.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const token = await createSessionToken(rows[0].id);
    const res = Response.json({ ok: true });
    res.headers.set('Set-Cookie', sessionCookieHeader(token));
    return res;
  }catch(e){
    return Response.json({ error: 'Login failed. ' + e.message }, { status: 500 });
  }
}
