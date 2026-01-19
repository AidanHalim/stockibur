// lib/auth.ts
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';

const SESSION_COOKIE = 'session';

type JwtPayload = {
  userId: string;
};

export function signSessionToken(userId: string): string {
  const secret = process.env.APP_SECRET;
  if (!secret) {
    throw new Error('APP_SECRET is not set');
  }
  return jwt.sign({ userId } as JwtPayload, secret, {
    expiresIn: '30d',
  });
}

export function verifySessionToken(token: string): JwtPayload | null {
  const secret = process.env.APP_SECRET;
  if (!secret) return null;

  try {
    const decoded = jwt.verify(token, secret) as JwtPayload;
    if (!decoded?.userId) return null;
    return decoded;
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const saltRounds = 12;
  return bcrypt.hash(password, saltRounds);
}

export async function verifyPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// For server components: get current userId from cookies()
export async function getCurrentUserId(): Promise<string | null> {
  const cookieStore = await cookies(); // <- await fixes the TS error
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = verifySessionToken(token);
  return payload?.userId ?? null;
}
