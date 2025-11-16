// app/api/positions/current-prices/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { ensureDefaultUser, DEFAULT_USER_ID } from '@/lib/users';

export async function POST(req: Request) {
  try {
    await ensureDefaultUser();

    const body = await req.json();
    const { ticker, price } = body as {
      ticker?: string;
      price?: number;
    };

    if (!ticker || price == null) {
      return NextResponse.json(
        { ok: false, error: 'ticker and price are required' },
        { status: 400 },
      );
    }

    const upperTicker = ticker.toUpperCase();
    const priceNum = Number(price);

    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      return NextResponse.json(
        { ok: false, error: 'price must be a positive number' },
        { status: 400 },
      );
    }

    const record = await (prisma as any).tickerPrice.upsert({
      where: {
        userId_ticker: {
          userId: DEFAULT_USER_ID,
          ticker: upperTicker,
        },
      },
      update: {
        price: priceNum,
      },
      create: {
        userId: DEFAULT_USER_ID,
        ticker: upperTicker,
        price: priceNum,
      },
    });

    return NextResponse.json({
      ok: true,
      ticker: record.ticker,
      price: record.price,
      updatedAt: record.updatedAt.toISOString(),
    });
  } catch (error: any) {
    console.error('POST /api/positions/current-prices error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
