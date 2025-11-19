// app/api/auth/change-username/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const { newUsername } = await req.json();

    if (!newUsername || typeof newUsername !== 'string') {
      return NextResponse.json(
        { ok: false, error: 'New username is required' },
        { status: 400 },
      );
    }

    const usernameNorm = newUsername.trim();
    if (usernameNorm.length < 3) {
      return NextResponse.json(
        { ok: false, error: 'Username must be at least 3 characters' },
        { status: 400 },
      );
    }

    // We still store it in the "email" column but treat it as username
    const existing = await prisma.user.findUnique({
      where: { email: usernameNorm.toLowerCase() },
    });

    if (existing && existing.id !== userId) {
      return NextResponse.json(
        { ok: false, error: 'That username is already in use' },
        { status: 400 },
      );
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        email: usernameNorm.toLowerCase(), // stored in email column
      },
    });

    return NextResponse.json({
      ok: true,
      username: updated.email,
    });
  } catch (err: any) {
    console.error('POST /api/auth/change-username error:', err);
    return NextResponse.json(
      { ok: false, error: err.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
