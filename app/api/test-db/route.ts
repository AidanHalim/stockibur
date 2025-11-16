// app/api/test-db/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET() {
  try {
    const tradeCount = await prisma.trade.count();

    return NextResponse.json({
      ok: true,
      tradeCount,
    });
  } catch (error: any) {
    console.error('DB test error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 }
    );
  }
}
