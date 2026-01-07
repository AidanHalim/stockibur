import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

const SESSION_COOKIE = 'session';

export async function POST() {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.lotMatch.deleteMany({
        where: {
          OR: [{ buyTrade: { userId } }, { sellTrade: { userId } }],
        },
      });
      await tx.trade.deleteMany({ where: { userId } });
      await tx.tickerPrice.deleteMany({ where: { userId } });
      await tx.portfolio.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
    });

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 0,
    });
    return res;
  } catch (error: any) {
    console.error('POST /api/settings/delete-account error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
