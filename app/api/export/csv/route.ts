import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return new NextResponse('Unauthorized', { status: 401 });

    const trades = await prisma.trade.findMany({
      where: { userId },
      orderBy: { datetime: 'desc' },
      include: { sellMatches: { include: { buyTrade: true } } },
    });

    // Added Broker to headers
    const headers = [
      'Date', 'Ticker', 'Side', 'Broker', 'Quantity', 'Price', 'Fees', 'Total Value', 'Realized PnL', 'Notes', 'Trade ID'
    ];

    const rows = trades.map((t) => {
      const dateStr = t.datetime instanceof Date 
        ? t.datetime.toISOString().split('T')[0] 
        : new Date(t.datetime).toISOString().split('T')[0];

      const totalValue = (t.quantity * t.price).toFixed(2);

      let realizedPnl = '';
      if (t.side === 'SELL' && t.sellMatches.length > 0) {
        const pnl = t.sellMatches.reduce((sum, match) => {
          const costBasis = match.buyTrade.price * match.quantity;
          const sellProceeds = t.price * match.quantity;
          return sum + (sellProceeds - costBasis);
        }, 0);
        realizedPnl = pnl.toFixed(2);
      }

      const cleanNotes = t.notes ? `"${t.notes.replace(/"/g, '""')}"` : '';
      const cleanBroker = t.broker ? `"${t.broker.replace(/"/g, '""')}"` : ''; // Handle CSV escaping for broker

      return [
        dateStr, t.ticker, t.side, cleanBroker, t.quantity, t.price.toFixed(2),
        t.fees ? t.fees.toFixed(2) : '0.00', totalValue, realizedPnl, cleanNotes, t.id
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');

    return new NextResponse(csvContent, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="trade_history_${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });

  } catch (error) {
    console.error('Export error:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}