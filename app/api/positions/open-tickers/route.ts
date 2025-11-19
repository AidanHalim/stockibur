// app/api/positions/open-tickers/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

type OpenTicker = {
  ticker: string;
  openQuantity: number;
};

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized' },
        { status: 401 },
      );
    }

    // 1) Get all BUY trades for this user
    const buys = await prisma.trade.findMany({
      where: {
        userId,
        side: 'BUY',
      },
      orderBy: { datetime: 'asc' },
    });

    if (buys.length === 0) {
      return NextResponse.json({ ok: true, tickers: [] });
    }

    const buyIds = buys.map((t) => t.id);

    // 2) Get all lot matches against those buys
    const matches = await prisma.lotMatch.findMany({
      where: {
        buyTradeId: { in: buyIds },
      },
    });

    // 3) Sum matched quantity per buyTradeId
    const matchedByBuyId = new Map<string, number>();
    for (const m of matches) {
      const prev = matchedByBuyId.get(m.buyTradeId) ?? 0;
      matchedByBuyId.set(m.buyTradeId, prev + Number(m.quantity));
    }

    // 4) Compute remaining per buy trade and aggregate by ticker
    const qtyByTicker = new Map<string, number>();

    for (const t of buys) {
      const matched = matchedByBuyId.get(t.id) ?? 0;
      const remaining = Number(t.quantity) - matched;
      if (remaining <= 0) continue;

      const ticker = t.ticker.toUpperCase();
      const prev = qtyByTicker.get(ticker) ?? 0;
      qtyByTicker.set(ticker, prev + remaining);
    }

    const tickers: OpenTicker[] = Array.from(qtyByTicker.entries())
      .map(([ticker, openQuantity]) => ({ ticker, openQuantity }))
      .sort((a, b) => a.ticker.localeCompare(b.ticker));

    return NextResponse.json({ ok: true, tickers });
  } catch (error: any) {
    console.error('GET /api/positions/open-tickers error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
