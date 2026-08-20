import { NextResponse } from 'next/server';
import { verifySessionToken, SESSION_COOKIE_NAME } from './lib/auth';

export const config = {
  matcher: ['/dashboard/:path*', '/api/generate/:path*']
};

export async function middleware(req){
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const userId = await verifySessionToken(token);

  if(!userId){
    if(req.nextUrl.pathname.startsWith('/api/')){
      return NextResponse.json({ error: 'Not authenticated. Please log in.' }, { status: 401 });
    }
    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('next', req.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Pass the verified user id downstream (as a request header) so route handlers
  // don't need to re-verify the JWT themselves.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-user-id', userId);
  return NextResponse.next({ request: { headers: requestHeaders } });
}
