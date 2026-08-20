import { sessionCookieHeader } from '../../../../lib/auth';

export async function POST(){
  const res = Response.json({ ok: true });
  res.headers.set('Set-Cookie', sessionCookieHeader(null, { clear: true }));
  return res;
}
