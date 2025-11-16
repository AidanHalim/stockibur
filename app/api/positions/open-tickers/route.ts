// app/api/positions/open-tickers/route.ts
import { NextResponse } from 'next/server';
import { ensureDefaultUser } from '@/lib/users';
import { getOpenTickers } from '@/lib/positions';

export async function GET() {
  try {
    await ensureDefaultUser();
    const tickers = await getOpenTickers();
    return NextResponse.json({ ok: true, tickers });
  } catch (error: any) {
    console.error('GET /api/positions/open-tickers error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
