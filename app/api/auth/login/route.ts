// app/api/auth/login/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { signSessionToken, verifyPassword } from '@/lib/auth';

const SESSION_COOKIE = 'session';

export async function POST(req: Request) {
  try {
    const { username, password } = await req.json();

    if (!username || !password) {
      return NextResponse.json(
        { ok: false, error: 'Username and password are required' },
        { status: 400 },
      );
    }

    const usernameNorm = String(username).trim().toLowerCase();

    const user = await prisma.user.findUnique({
      where: { username: usernameNorm },
    });

    if (!user) {
      return NextResponse.json(
        { ok: false, error: 'Invalid username or password' },
        { status: 401 },
      );
    }

    const ok = await verifyPassword(String(password), user.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { ok: false, error: 'Invalid username or password' },
        { status: 401 },
      );
    }

    const token = signSessionToken(user.id);

    const res = NextResponse.json({ ok: true, user: { username: user.username } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (err: any) {
    console.error('POST /api/auth/login error:', err);
    return NextResponse.json(
      { ok: false, error: err.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
