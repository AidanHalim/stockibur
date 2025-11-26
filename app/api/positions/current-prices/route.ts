import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

// GET /api/positions/current-prices?ticker=AAPL
export async function GET(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const ticker = searchParams.get('ticker');

    if (!ticker) {
      return NextResponse.json({ ok: false, error: 'Ticker parameter required' }, { status: 400 });
    }

    const tickerPrice = await prisma.tickerPrice.findUnique({
      where: {
        userId_ticker: {
          userId,
          ticker: ticker.toUpperCase(),
        },
      },
    });

    // Return null if no price exists, rather than 404, so the frontend can just leave the field blank
    return NextResponse.json({ ok: true, tickerPrice });
  } catch (error: any) {
    console.error('GET /api/positions/current-prices error:', error);
    return NextResponse.json(
      { ok: false, error: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}

// POST /api/positions/current-prices -> Upsert price
export async function POST(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { ticker, price } = body;

    if (!ticker || price == null) {
      return NextResponse.json(
        { ok: false, error: 'Ticker and price are required' },
        { status: 400 }
      );
    }

    const upperTicker = String(ticker).toUpperCase();
    const priceNum = Number(price);

    const tickerPrice = await prisma.tickerPrice.upsert({
      where: {
        userId_ticker: {
          userId,
          ticker: upperTicker,
        },
      },
      update: {
        price: priceNum,
      },
      create: {
        userId,
        ticker: upperTicker,
        price: priceNum,
      },
    });

    return NextResponse.json({ ok: true, tickerPrice });
  } catch (error: any) {
    console.error('POST /api/positions/current-prices error:', error);
    return NextResponse.json(
      { ok: false, error: error.message || 'Unknown error' },
      { status: 500 }
    );
  }
}