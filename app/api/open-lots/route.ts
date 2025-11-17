// app/api/open-lots/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { ensureDefaultUser, DEFAULT_USER_ID } from '@/lib/users';

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const tickerParam = url.searchParams.get('ticker');

    if (!tickerParam) {
      return NextResponse.json(
        { ok: false, error: 'ticker query param is required' },
        { status: 400 },
      );
    }

    const ticker = tickerParam.toUpperCase();
    await ensureDefaultUser();

    const buys = await prisma.trade.findMany({
      where: {
        userId: DEFAULT_USER_ID,
        ticker,
        side: 'BUY',
      },
      orderBy: { datetime: 'asc' },
      include: {
        buyMatches: true, // LotMatch[] where this trade is the buy side
      },
    });

    const lots = buys
      .map((buy) => {
        const matchedQty = buy.buyMatches.reduce(
          (sum, m) => sum + m.quantity,
          0,
        );
        const remainingQty = buy.quantity - matchedQty;

        return {
          buyTradeId: buy.id,
          ticker: buy.ticker,
          buyPrice: buy.price,
          buyDatetime: buy.datetime,
          originalQuantity: buy.quantity,
          matchedQuantity: matchedQty,
          remainingQuantity: remainingQty,
        };
      })
      .filter((lot) => lot.remainingQuantity > 0);

    return NextResponse.json({ ok: true, ticker, lots });
  } catch (error: any) {
    console.error('GET /api/open-lots error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
