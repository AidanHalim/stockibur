// app/api/auth/register/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { hashPassword, signSessionToken } from '@/lib/auth';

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

    const existing = await prisma.user.findUnique({
      where: { username: usernameNorm },
    });

    if (existing) {
      return NextResponse.json(
        { ok: false, error: 'Username is already registered' },
        { status: 400 },
      );
    }

    const passwordHash = await hashPassword(String(password));

    const user = await prisma.user.create({
      data: {
        username: usernameNorm,
        passwordHash,
      },
    });

    const token = signSessionToken(user.id);

    const res = NextResponse.json({ ok: true, user: { username: user.username } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return res;
  } catch (err: any) {
    console.error('POST /api/auth/register error:', err);
    return NextResponse.json(
      { ok: false, error: err.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
