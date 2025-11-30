import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import ExcelJS from 'exceljs';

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

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Trade History');

    // Added Broker column
    worksheet.columns = [
      { header: 'Date', key: 'date', width: 12 },
      { header: 'Ticker', key: 'ticker', width: 10 },
      { header: 'Side', key: 'side', width: 8 },
      { header: 'Broker', key: 'broker', width: 15 }, 
      { header: 'Quantity', key: 'quantity', width: 12 },
      { header: 'Price', key: 'price', width: 12 },
      { header: 'Fees', key: 'fees', width: 10 },
      { header: 'Total Value', key: 'totalValue', width: 15 },
      { header: 'Realized PnL', key: 'realizedPnl', width: 15 },
      { header: 'Notes', key: 'notes', width: 30 },
      { header: 'Trade ID', key: 'id', width: 25 },
    ];

    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };

    trades.forEach((t) => {
      const dateStr = t.datetime instanceof Date 
        ? t.datetime.toISOString().split('T')[0] 
        : new Date(t.datetime).toISOString().split('T')[0];

      const totalValue = t.quantity * t.price;

      let realizedPnl: number | null = null;
      if (t.side === 'SELL' && t.sellMatches.length > 0) {
        realizedPnl = t.sellMatches.reduce((sum, match) => {
          const costBasis = match.buyTrade.price * match.quantity;
          const sellProceeds = t.price * match.quantity;
          return sum + (sellProceeds - costBasis);
        }, 0);
      }

      const row = worksheet.addRow({
        date: dateStr,
        ticker: t.ticker,
        side: t.side,
        broker: t.broker || '', // Map broker
        quantity: t.quantity,
        price: t.price,
        fees: t.fees || 0,
        totalValue: totalValue,
        realizedPnl: realizedPnl,
        notes: t.notes || '',
        id: t.id,
      });

      if (realizedPnl !== null) {
        const pnlCell = row.getCell('realizedPnl');
        pnlCell.font = { color: { argb: realizedPnl >= 0 ? 'FF006400' : 'FFFF0000' } };
      }
    });

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="trade_history_${new Date().toISOString().split('T')[0]}.xlsx"`,
      },
    });

  } catch (error) {
    console.error('Excel Export error:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}