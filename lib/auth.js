import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';

export const SESSION_COOKIE_NAME = 'clientget_session';
const ALG = 'HS256';
const SESSION_TTL = '30d';

function getSecret(){
  const secret = process.env.SESSION_SECRET;
  if(!secret){
    throw new Error('SESSION_SECRET is not set. Generate one with: openssl rand -base64 32');
  }
  return new TextEncoder().encode(secret);
}

export async function hashPassword(password){
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password, hash){
  return bcrypt.compare(password, hash);
}

export async function createSessionToken(userId){
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(getSecret());
}

// Returns the userId (string) if valid, otherwise null. Never throws.
export async function verifySessionToken(token){
  if(!token) return null;
  try{
    const { payload } = await jwtVerify(token, getSecret());
    return typeof payload.sub === 'string' ? payload.sub : null;
  }catch{
    return null;
  }
}

export function sessionCookieHeader(token, { clear = false } = {}){
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  if(clear){
    return `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secure}`;
  }
  return `${SESSION_COOKIE_NAME}=${token}; HttpOnly; Path=/; Max-Age=2592000; SameSite=Lax${secure}`;
}
