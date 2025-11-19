// app/api/trades/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

// GET /api/trades  -> list trades (optionally filter by ticker)
export async function GET(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const url = new URL(req.url);
    const ticker = url.searchParams.get('ticker') ?? undefined;

    const trades = await prisma.trade.findMany({
      where: {
        userId,
        ...(ticker && { ticker: ticker.toUpperCase() }),
      },
      orderBy: {
        datetime: 'desc',
      },
    });

    return NextResponse.json(trades);
  } catch (error: any) {
    console.error('GET /api/trades error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}

// POST /api/trades  -> create a BUY or simple SELL trade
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
    const { ticker, side, quantity, price, datetime, fees, notes } = body;

    // Basic validation
    if (!ticker || !side || quantity == null || price == null || !datetime) {
      return NextResponse.json(
        { ok: false, error: 'ticker, side, quantity, price, datetime are required' },
        { status: 400 },
      );
    }

    if (side !== 'BUY' && side !== 'SELL') {
      return NextResponse.json(
        { ok: false, error: "side must be 'BUY' or 'SELL'" },
        { status: 400 },
      );
    }

    const trade = await prisma.trade.create({
      data: {
        userId,
        ticker: String(ticker).toUpperCase(),
        side,
        quantity: Number(quantity),
        price: Number(price),
        datetime: new Date(datetime), // expect ISO string
        ...(fees != null && { fees: Number(fees) }),
        ...(notes && { notes: String(notes) }),
      },
    });

    return NextResponse.json({ ok: true, trade }, { status: 201 });
  } catch (error: any) {
    console.error('POST /api/trades error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
