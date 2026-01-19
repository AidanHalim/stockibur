import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/db';
import { hashPassword } from '@/lib/auth';

type ResetTokenPayload = {
  userId: string;
  purpose: string;
};

export async function POST(req: Request) {
  try {
    const { token, password } = await req.json();

    if (!token || typeof token !== 'string') {
      return NextResponse.json(
        { ok: false, error: 'Reset token is required' },
        { status: 400 },
      );
    }

    if (!password || typeof password !== 'string') {
      return NextResponse.json(
        { ok: false, error: 'Password is required' },
        { status: 400 },
      );
    }

    const secret = process.env.APP_SECRET;
    if (!secret) {
      return NextResponse.json(
        { ok: false, error: 'APP_SECRET is not set' },
        { status: 500 },
      );
    }

    let payload: ResetTokenPayload;
    try {
      payload = jwt.verify(token, secret) as ResetTokenPayload;
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Invalid or expired reset token' },
        { status: 400 },
      );
    }

    if (!payload?.userId || payload.purpose !== 'password-reset') {
      return NextResponse.json(
        { ok: false, error: 'Invalid reset token' },
        { status: 400 },
      );
    }

    const newHash = await hashPassword(password);

    await prisma.user.update({
      where: { id: payload.userId },
      data: { passwordHash: newHash },
    });

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('POST /api/auth/reset-password error:', err);
    return NextResponse.json(
      { ok: false, error: err.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
