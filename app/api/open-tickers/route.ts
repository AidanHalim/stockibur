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
        const portfolioId = searchParams.get('portfolioId');

        const where: any = {
            userId,
            side: 'BUY',
        };

        if (portfolioId && portfolioId !== 'all' && portfolioId !== 'null') {
            where.portfolioId = portfolioId;
        }

        // Fetch all buys to calculate remaining qty per ticker
        const buys = await prisma.trade.findMany({
            where,
            include: {
                buyMatches: true,
            },
        });

        // Aggregate open quantity by ticker
        const tickerMap = new Map<string, number>();

        for (const buy of buys) {
            const matchedQty = buy.buyMatches.reduce((sum, m) => sum + m.quantity, 0);
            const remaining = buy.quantity - matchedQty;

            if (remaining > 0.000001) {
                const current = tickerMap.get(buy.ticker) || 0;
                tickerMap.set(buy.ticker, current + remaining);
            }
        }

        const tickers = Array.from(tickerMap.entries())
            .map(([ticker, openQuantity]) => ({ ticker, openQuantity }))
            .sort((a, b) => a.ticker.localeCompare(b.ticker));

        return NextResponse.json({ ok: true, tickers });
    } catch (error: any) {
        console.error('GET /api/positions/open-tickers error:', error);
        return NextResponse.json(
            { ok: false, error: error.message || 'Unknown error' },
            { status: 500 },
        );
    }
}