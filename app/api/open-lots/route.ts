import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const ticker = searchParams.get('ticker');
    const portfolioId = searchParams.get('portfolioId');

    if (!ticker) {
      return NextResponse.json({ ok: false, error: 'Ticker is required' }, { status: 400 });
    }

    const where: any = {
      userId,
      side: 'BUY',
      ticker: ticker.toUpperCase(),
    };

    // Filter by portfolio if provided
    if (portfolioId && portfolioId !== 'all' && portfolioId !== 'null') {
      where.portfolioId = portfolioId;
    }

    // 1. Fetch all BUY trades for this ticker (and portfolio)
    const buys = await prisma.trade.findMany({
      where,
      orderBy: {
        datetime: 'asc', // FIFO-ish display
      },
      include: {
        buyMatches: true, // To calculate how much has been sold
      },
    });

    // 2. Filter for open lots
    const lots = buys
        .map((buy) => {
          const matchedQty = buy.buyMatches.reduce((sum, m) => sum + m.quantity, 0);
          // Use epsilon for float comparison safety
          const remainingQuantity = buy.quantity - matchedQty;

          if (remainingQuantity <= 0.000001) return null;

          return {
            buyTradeId: buy.id,
            ticker: buy.ticker,
            buyPrice: buy.price,
            buyDatetime: buy.datetime,
            originalQuantity: buy.quantity,
            matchedQuantity: matchedQty,
            remainingQuantity: remainingQuantity,
            broker: buy.broker,
          };
        })
        .filter(Boolean); // Remove nulls (closed lots)

    return NextResponse.json({ ok: true, ticker: ticker.toUpperCase(), lots });
  } catch (error: any) {
    console.error('GET /api/open-lots error:', error);
    return NextResponse.json(
        { ok: false, error: error.message || 'Unknown error' },
        { status: 500 },
    );
  }
}