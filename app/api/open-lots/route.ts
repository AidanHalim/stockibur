// app/api/open-lots/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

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
    const tickerParam = url.searchParams.get('ticker');

    if (!tickerParam) {
      return NextResponse.json(
        { ok: false, error: 'ticker query param is required' },
        { status: 400 },
      );
    }

    const ticker = tickerParam.toUpperCase();

    const buyTrades = await prisma.trade.findMany({
      where: {
        userId,
        ticker,
        side: 'BUY',
      },
      orderBy: { datetime: 'asc' },
    });

    if (buyTrades.length === 0) {
      return NextResponse.json({ ok: true, ticker, lots: [] });
    }

    const buyIds = buyTrades.map((t) => t.id);

    const matches = await prisma.lotMatch.findMany({
      where: {
        buyTradeId: { in: buyIds },
      },
    });

    const matchedByBuyId = new Map<string, number>();
    for (const m of matches) {
      const prev = matchedByBuyId.get(m.buyTradeId) ?? 0;
      matchedByBuyId.set(m.buyTradeId, prev + Number(m.quantity));
    }

    const lots = buyTrades
      .map((t) => {
        const matchedQuantity = matchedByBuyId.get(t.id) ?? 0;
        const remainingQuantity = Number(t.quantity) - matchedQuantity;

        return {
          buyTradeId: t.id,
          ticker: t.ticker,
          buyPrice: Number(t.price),
          buyDatetime: t.datetime,
          originalQuantity: Number(t.quantity),
          matchedQuantity,
          remainingQuantity,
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
