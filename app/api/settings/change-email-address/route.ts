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

    const { emailAddress } = await req.json();

    if (emailAddress !== null && emailAddress !== undefined && typeof emailAddress !== 'string') {
      return NextResponse.json(
        { ok: false, error: 'Email address must be a string' },
        { status: 400 },
      );
    }

    const normalizedEmail = typeof emailAddress === 'string' ? emailAddress.trim() : '';
    const nextEmail = normalizedEmail.length > 0 ? normalizedEmail.toLowerCase() : null;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        email_address: nextEmail,
      },
      select: {
        email_address: true,
      },
    });

    return NextResponse.json({
      ok: true,
      emailAddress: updated.email_address ?? '',
    });
  } catch (err: any) {
    console.error('POST /api/settings/change-email-address error:', err);
    return NextResponse.json(
      { ok: false, error: err.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
