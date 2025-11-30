import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import ExcelJS from 'exceljs';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    // 1. Fetch all data needed for all sheets
    // We need buyMatches to calculate inventory (how much of a buy is left)
    // We need sellMatches to calculate PnL
    const trades = await prisma.trade.findMany({
      where: { userId },
      orderBy: { datetime: 'desc' },
      include: {
        sellMatches: {
          include: {
            buyTrade: true,
          },
        },
        buyMatches: true, 
      },
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Lot Tracker';
    workbook.lastModifiedBy = 'Lot Tracker';
    workbook.created = new Date();
    workbook.modified = new Date();

    // ==========================================
    // SHEET 1: TRADE HISTORY
    // ==========================================
    const historySheet = workbook.addWorksheet('Trade History');

    historySheet.columns = [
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

    // Style header
    historySheet.getRow(1).font = { bold: true };
    historySheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFEEEEEE' },
    };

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

      const row = historySheet.addRow({
        date: dateStr,
        ticker: t.ticker,
        side: t.side,
        broker: t.broker || '',
        quantity: t.quantity,
        price: t.price,
        fees: t.fees || 0,
        totalValue: totalValue,
        realizedPnl: realizedPnl,
        notes: t.notes || '',
        id: t.id,
      });

      // Conditional formatting for PnL
      if (realizedPnl !== null) {
        const pnlCell = row.getCell('realizedPnl');
        pnlCell.font = {
          color: { argb: realizedPnl >= 0 ? 'FF006400' : 'FFFF0000' },
        };
      }
    });

    // ==========================================
    // SHEET 2: MONTHLY REALIZED PnL
    // ==========================================
    const monthlySheet = workbook.addWorksheet('Monthly PnL');
    
    monthlySheet.columns = [
      { header: 'Month', key: 'month', width: 15 },
      { header: 'Trades Closed', key: 'count', width: 15 },
      { header: 'Total Realized PnL', key: 'pnl', width: 20 },
    ];

    monthlySheet.getRow(1).font = { bold: true };
    monthlySheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFEEEEEE' },
    };

    // Calculate Monthly Aggregates
    const monthlyData = new Map<string, { pnl: number; count: number }>();

    trades.forEach((t) => {
      if (t.side === 'SELL' && t.sellMatches.length > 0) {
        const dateObj = new Date(t.datetime);
        // Format YYYY-MM
        const monthKey = dateObj.toISOString().slice(0, 7); 
        
        const pnl = t.sellMatches.reduce((sum, match) => {
          const costBasis = match.buyTrade.price * match.quantity;
          const sellProceeds = t.price * match.quantity;
          return sum + (sellProceeds - costBasis);
        }, 0);

        const current = monthlyData.get(monthKey) || { pnl: 0, count: 0 };
        monthlyData.set(monthKey, {
          pnl: current.pnl + pnl,
          count: current.count + 1,
        });
      }
    });

    // Sort by month descending
    const sortedMonths = Array.from(monthlyData.entries()).sort((a, b) => b[0].localeCompare(a[0]));

    sortedMonths.forEach(([month, data]) => {
      const row = monthlySheet.addRow({
        month: month,
        count: data.count,
        pnl: data.pnl,
      });

      const pnlCell = row.getCell('pnl');
      pnlCell.font = {
        color: { argb: data.pnl >= 0 ? 'FF006400' : 'FFFF0000' },
      };
    });

    // ==========================================
    // SHEET 3: CURRENT INVENTORY
    // ==========================================
    const inventorySheet = workbook.addWorksheet('Current Inventory');

    inventorySheet.columns = [
      { header: 'Ticker', key: 'ticker', width: 10 },
      { header: 'Broker', key: 'broker', width: 15 },
      { header: 'Buy Date', key: 'date', width: 12 },
      { header: 'Buy Price', key: 'price', width: 12 },
      { header: 'Original Qty', key: 'origQty', width: 12 },
      { header: 'Remaining Qty', key: 'remQty', width: 15 },
      { header: 'Cost Basis (Rem)', key: 'costBasis', width: 15 },
    ];

    inventorySheet.getRow(1).font = { bold: true };
    inventorySheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFEEEEEE' },
    };

    // Filter for active inventory
    const inventoryLots = trades
      .filter((t) => t.side === 'BUY')
      .map((buy) => {
        const soldQty = buy.buyMatches.reduce((sum, m) => sum + m.quantity, 0);
        const remainingQty = buy.quantity - soldQty;
        return { ...buy, remainingQty };
      })
      .filter((buy) => buy.remainingQty > 0.000001) // Filter out fully sold
      .sort((a, b) => a.ticker.localeCompare(b.ticker)); // Sort by ticker

    inventoryLots.forEach((lot) => {
      const dateStr = lot.datetime instanceof Date 
        ? lot.datetime.toISOString().split('T')[0] 
        : new Date(lot.datetime).toISOString().split('T')[0];

      inventorySheet.addRow({
        ticker: lot.ticker,
        broker: lot.broker || '',
        date: dateStr,
        price: lot.price,
        origQty: lot.quantity,
        remQty: lot.remainingQty,
        costBasis: lot.remainingQty * lot.price,
      });
    });

    // Write to buffer
    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="lot_tracker_export_${new Date().toISOString().split('T')[0]}.xlsx"`,
      },
    });

  } catch (error) {
    console.error('Excel Export error:', error);
    return new NextResponse('Internal Server Error', { status: 500 });
  }
}