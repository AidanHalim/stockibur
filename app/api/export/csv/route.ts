import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    // Fetch all trades with their relations to calculate PnL
    const trades = await prisma.trade.findMany({
      where: { userId },
      orderBy: { datetime: 'desc' }, // Newest first
      include: {
        sellMatches: {
          include: {
            buyTrade: true,
          },
        },
      },
    });

    // Define CSV Headers
    const headers = [
      'Date',
      'Ticker',
      'Side',
      'Quantity',
      'Price',
      'Fees',
      'Total Value',
      'Realized PnL',
      'Notes',
      'Trade ID'
    ];

    // Map trades to CSV rows
    const rows = trades.map((t) => {
      // 1. Format Date (YYYY-MM-DD)
      const dateStr = t.datetime instanceof Date 
        ? t.datetime.toISOString().split('T')[0] 
        : new Date(t.datetime).toISOString().split('T')[0];

      // 2. Calculate Total Value
      const totalValue = (t.quantity * t.price).toFixed(2);

      // 3. Calculate Realized PnL (Only for SELLs)
      let realizedPnl = '';
      if (t.side === 'SELL') {
        const pnl = t.sellMatches.reduce((sum, match) => {
          const costBasis = match.buyTrade.price * match.quantity;
          const sellProceeds = t.price * match.quantity;
          return sum + (sellProceeds - costBasis);
        }, 0);
        // Only show if we actually have matches (allocated)
        if (t.sellMatches.length > 0) {
          realizedPnl = pnl.toFixed(2);
        }
      }

      // 4. Handle CSV escaping for text fields (quotes, commas)
      const cleanNotes = t.notes ? `"${t.notes.replace(/"/g, '""')}"` : '';

      return [
        dateStr,
        t.ticker,
        t.side,
        t.quantity,
        t.price.toFixed(2),
        t.fees ? t.fees.toFixed(2) : '0.00',
        totalValue,
        realizedPnl,
        cleanNotes,
        t.id
      ].join(',');
    });

    // Combine headers and rows
    const csvContent = [headers.join(','), ...rows].join('\n');

    // Return as a downloadable file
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