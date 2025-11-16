// app/api/trades/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { ensureDefaultUser, DEFAULT_USER_ID } from '@/lib/users';
import { getOpenQuantityForTicker } from '@/lib/positions';

// GET /api/trades  -> list trades (optionally filter by ticker)
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const ticker = url.searchParams.get('ticker') ?? undefined;

    await ensureDefaultUser();

    const trades = await prisma.trade.findMany({
      where: {
        userId: DEFAULT_USER_ID,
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

// POST /api/trades  -> create a BUY or SELL trade
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { ticker, side, quantity, price, datetime, fees, notes } = body;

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

    const user = await ensureDefaultUser();

    const qtyNum = Number(quantity);
    const priceNum = Number(price);

    if (Number.isNaN(qtyNum) || qtyNum <= 0 || Number.isNaN(priceNum) || priceNum <= 0) {
      return NextResponse.json(
        { ok: false, error: 'quantity and price must be positive numbers' },
        { status: 400 },
      );
    }

    const upperTicker = String(ticker).toUpperCase();

    // NEW: validate SELL against current open position
    if (side === 'SELL') {
      const openQty = await getOpenQuantityForTicker(upperTicker);

      if (openQty <= 0) {
        return NextResponse.json(
          { ok: false, error: `You have no open position for ${upperTicker} to sell.` },
          { status: 400 },
        );
      }

      if (qtyNum - openQty > 1e-9) {
        return NextResponse.json(
          {
            ok: false,
            error: `You can only sell up to ${openQty} ${upperTicker}.`,
          },
          { status: 400 },
        );
      }
    }

    const trade = await prisma.trade.create({
      data: {
        userId: user.id,
        ticker: upperTicker,
        side,
        quantity: qtyNum,
        price: priceNum,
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
