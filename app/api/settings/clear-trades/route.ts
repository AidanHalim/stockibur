import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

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
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('POST /api/settings/clear-trades error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
