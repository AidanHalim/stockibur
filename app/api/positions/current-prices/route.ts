// app/api/positions/current-prices/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

// POST /api/positions/current-prices
// body: { ticker: string, price: number }
export async function POST(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const body = await req.json();
    let { ticker, price } = body;

    if (!ticker || price == null) {
      return NextResponse.json(
        { ok: false, error: 'ticker and price are required' },
        { status: 400 },
      );
    }

    ticker = String(ticker).toUpperCase();
    const priceNum = Number(price);

    if (!Number.isFinite(priceNum)) {
      return NextResponse.json(
        { ok: false, error: 'price must be a number' },
        { status: 400 },
      );
    }

    // Upsert without relying on Prisma’s composite type (avoid TS/type hassles)
    const existing = await (prisma as any).tickerPrice.findFirst({
      where: { userId, ticker },
    });

    let record;
    if (existing) {
      record = await (prisma as any).tickerPrice.update({
        where: { id: existing.id },
        data: {
          price: priceNum,
          updatedAt: new Date(),
        },
      });
    } else {
      record = await (prisma as any).tickerPrice.create({
        data: {
          userId,
          ticker,
          price: priceNum,
        },
      });
    }

    return NextResponse.json({ ok: true, tickerPrice: record });
  } catch (error: any) {
    console.error('POST /api/positions/current-prices error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
