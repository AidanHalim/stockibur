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

    // 1. Fetch trades, ticker prices, and user preferences
    const [trades, tickerPrices, user] = await Promise.all([
      prisma.trade.findMany({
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
      }),
      prisma.tickerPrice.findMany({
        where: { userId },
      }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { preferredUnit: true }
      })
    ]);

    const isLots = user?.preferredUnit === 'lots';
    const unitLabel = isLots ? 'Lots' : 'Shares';

    const priceMap = new Map<string, number>();
    tickerPrices.forEach(tp => {
      priceMap.set(tp.ticker, tp.price);
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Lot Tracker';
    workbook.lastModifiedBy = 'Lot Tracker';
    workbook.created = new Date();
    workbook.modified = new Date();

    // ==========================================
    // PREPARE REALIZED DATA (Used in multiple sheets)
    // ==========================================
    const realizedMatches: any[] = [];
    trades.forEach(t => {
      if (t.side === 'SELL' && t.sellMatches.length > 0) {
        t.sellMatches.forEach(match => {
          realizedMatches.push({
            ticker: match.buyTrade.ticker,
            broker: match.buyTrade.broker,
            buyDate: match.buyTrade.datetime,
            sellDate: t.datetime,
            quantity: match.quantity,
            buyPrice: match.buyTrade.price,
            sellPrice: t.price,
          });
        });
      }
    });

    // ==========================================
    // SHEET 1: TRADE HISTORY
    // ==========================================
    const historySheet = workbook.addWorksheet('Trade History');

    historySheet.columns = [
      { header: 'Date', key: 'date', width: 12 },
      { header: 'Ticker', key: 'ticker', width: 10 },
      { header: 'Side', key: 'side', width: 8 },
      { header: 'Broker', key: 'broker', width: 15 },
      // CHANGE: Removed decimals from format strings
      { header: `Quantity (${unitLabel})`, key: 'quantity', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Price', key: 'price', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Fees', key: 'fees', width: 10, style: { numFmt: '#,##0' } },
      { header: 'Total Value', key: 'totalValue', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Realized PnL', key: 'realizedPnl', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Notes', key: 'notes', width: 30 },
      { header: 'Trade ID', key: 'id', width: 25 },
    ];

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

      const displayQty = isLots ? t.quantity / 100 : t.quantity;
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
        quantity: displayQty,
        price: t.price,
        fees: t.fees || 0,
        totalValue: totalValue,
        realizedPnl: realizedPnl,
        notes: t.notes || '',
        id: t.id,
      });

      if (realizedPnl !== null) {
        const pnlCell = row.getCell('realizedPnl');
        pnlCell.font = {
          color: { argb: realizedPnl >= 0 ? 'FF006400' : 'FFFF0000' },
        };
      }
    });

    // ==========================================
    // SHEET 2: MONTHLY PnL (DETAILED)
    // ==========================================
    const monthlySheet = workbook.addWorksheet('Monthly PnL');

    // CHANGE: Removed decimals from format strings
    monthlySheet.columns = [
      { header: 'Month/Date', key: 'dateColumn', width: 15 },
      { header: 'Ticker', key: 'ticker', width: 10 },
      { header: 'Broker', key: 'broker', width: 15 },
      { header: 'Buy Date', key: 'buyDate', width: 12 },
      { header: 'Sell Date', key: 'sellDate', width: 12 },
      { header: `Quantity (${unitLabel})`, key: 'quantity', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Buy Price', key: 'buyPrice', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Sell Price', key: 'sellPrice', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Cost Basis', key: 'costBasis', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Proceeds', key: 'proceeds', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Realized PnL', key: 'pnl', width: 15, style: { numFmt: '#,##0' } },
      { header: 'PnL %', key: 'pnlPercent', width: 10, style: { numFmt: '0.00%' } },
    ];

    monthlySheet.getRow(1).font = { bold: true };
    monthlySheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };

    // Group by Month (YYYY-MM)
    const groupedByMonth: Record<string, typeof realizedMatches> = {};
    realizedMatches.forEach(m => {
      const d = m.sellDate instanceof Date ? m.sellDate : new Date(m.sellDate);
      const monthKey = d.toISOString().slice(0, 7); // YYYY-MM
      if (!groupedByMonth[monthKey]) groupedByMonth[monthKey] = [];
      groupedByMonth[monthKey].push(m);
    });

    // Sort months descending
    const months = Object.keys(groupedByMonth).sort().reverse();

    months.forEach(month => {
      const matches = groupedByMonth[month];
      matches.sort((a, b) => new Date(b.sellDate).getTime() - new Date(a.sellDate).getTime());

      let monthCost = 0;
      let monthProceeds = 0;
      let monthPnL = 0;

      matches.forEach(m => {
        const displayQty = isLots ? m.quantity / 100 : m.quantity;
        const cost = m.quantity * m.buyPrice;
        const proceeds = m.quantity * m.sellPrice;
        const pnl = proceeds - cost;
        const pnlPercent = cost !== 0 ? pnl / cost : 0;

        monthCost += cost;
        monthProceeds += proceeds;
        monthPnL += pnl;

        const buyDateStr = m.buyDate instanceof Date
            ? m.buyDate.toISOString().split('T')[0]
            : new Date(m.buyDate).toISOString().split('T')[0];
        const sellDateStr = m.sellDate instanceof Date
            ? m.sellDate.toISOString().split('T')[0]
            : new Date(m.sellDate).toISOString().split('T')[0];

        const row = monthlySheet.addRow({
          dateColumn: sellDateStr,
          ticker: m.ticker,
          broker: m.broker || '',
          buyDate: buyDateStr,
          sellDate: sellDateStr,
          quantity: displayQty,
          buyPrice: m.buyPrice,
          sellPrice: m.sellPrice,
          costBasis: cost,
          proceeds: proceeds,
          pnl: pnl,
          pnlPercent: pnlPercent
        });

        const pnlCell = row.getCell('pnl');
        pnlCell.font = { color: { argb: pnl >= 0 ? 'FF006400' : 'FFFF0000' } };
        const pnlPCell = row.getCell('pnlPercent');
        pnlPCell.font = { color: { argb: pnl >= 0 ? 'FF006400' : 'FFFF0000' } };
      });

      // Month Summary Row
      const summaryRow = monthlySheet.addRow({
        dateColumn: `${month} TOTAL`,
        costBasis: monthCost,
        proceeds: monthProceeds,
        pnl: monthPnL,
        pnlPercent: monthCost > 0 ? monthPnL / monthCost : 0
      });

      summaryRow.font = { bold: true };
      summaryRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };

      const sumPnlCell = summaryRow.getCell('pnl');
      sumPnlCell.font = { bold: true, color: { argb: monthPnL >= 0 ? 'FF006400' : 'FFFF0000' } };
      const sumPnlPCell = summaryRow.getCell('pnlPercent');
      sumPnlPCell.font = { bold: true, color: { argb: monthPnL >= 0 ? 'FF006400' : 'FFFF0000' } };

      monthlySheet.addRow([]); // Spacer
    });


    // ==========================================
    // SHEET 3: CURRENT INVENTORY
    // ==========================================
    const inventorySheet = workbook.addWorksheet('Current Inventory');

    // CHANGE: Removed decimals from format strings
    inventorySheet.columns = [
      { header: 'Ticker', key: 'ticker', width: 10 },
      { header: 'Broker', key: 'broker', width: 15 },
      { header: 'Buy Date', key: 'date', width: 12 },
      { header: `Orig. (${unitLabel})`, key: 'origQty', width: 12, style: { numFmt: '#,##0' } },
      { header: `Rem. (${unitLabel})`, key: 'remQty', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Buy Price', key: 'price', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Invested', key: 'invested', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Last Price', key: 'lastPrice', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Market Value', key: 'marketValue', width: 15, style: { numFmt: '#,##0' } },
      { header: 'PnL', key: 'pnl', width: 15, style: { numFmt: '#,##0' } },
      { header: 'PnL %', key: 'pnlPercent', width: 10, style: { numFmt: '0.00%' } },
    ];

    inventorySheet.getRow(1).font = { bold: true };
    inventorySheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFEEEEEE' },
    };

    const inventoryLots = trades
        .filter((t) => t.side === 'BUY')
        .map((buy) => {
          const soldQty = buy.buyMatches.reduce((sum, m) => sum + m.quantity, 0);
          const remainingQty = buy.quantity - soldQty;
          return { ...buy, remainingQty };
        })
        .filter((buy) => buy.remainingQty > 0.000001)
        .sort((a, b) => a.ticker.localeCompare(b.ticker));

    const groupedLots: Record<string, typeof inventoryLots> = {};
    inventoryLots.forEach(lot => {
      if (!groupedLots[lot.ticker]) {
        groupedLots[lot.ticker] = [];
      }
      groupedLots[lot.ticker].push(lot);
    });

    const tickers = Object.keys(groupedLots).sort();

    let grandInvested = 0;
    let grandMarketValue = 0;
    let grandPnL = 0;

    tickers.forEach(ticker => {
      const lots = groupedLots[ticker];
      const currentPrice = priceMap.get(ticker);

      let summaryRemQty = 0;
      let summaryInvested = 0;
      let summaryMarketValue = 0;
      let summaryPnL = 0;

      lots.forEach(lot => {
        const dateStr = lot.datetime instanceof Date
            ? lot.datetime.toISOString().split('T')[0]
            : new Date(lot.datetime).toISOString().split('T')[0];

        const displayOrig = isLots ? lot.quantity / 100 : lot.quantity;
        const displayRem = isLots ? lot.remainingQty / 100 : lot.remainingQty;

        const invested = lot.remainingQty * lot.price;

        let marketValue: number | null = null;
        let pnl: number | null = null;
        let pnlPercent: number | null = null;

        if (currentPrice !== undefined) {
          marketValue = lot.remainingQty * currentPrice;
          pnl = marketValue - invested;
          pnlPercent = (currentPrice - lot.price) / lot.price;
        }

        summaryRemQty += lot.remainingQty;
        summaryInvested += invested;
        if (marketValue !== null) summaryMarketValue += marketValue;
        if (pnl !== null) summaryPnL += pnl;

        const row = inventorySheet.addRow({
          ticker: lot.ticker,
          broker: lot.broker || '',
          date: dateStr,
          origQty: displayOrig,
          remQty: displayRem,
          price: lot.price,
          invested: invested,
          lastPrice: currentPrice ?? null,
          marketValue: marketValue ?? null,
          pnl: pnl ?? null,
          pnlPercent: pnlPercent ?? null,
        });

        if (pnl !== null) {
          const pnlCell = row.getCell('pnl');
          pnlCell.font = { color: { argb: pnl >= 0 ? 'FF006400' : 'FFFF0000' } };
          const pnlPCell = row.getCell('pnlPercent');
          pnlPCell.font = { color: { argb: pnl >= 0 ? 'FF006400' : 'FFFF0000' } };
        }
      });

      const displaySummaryQty = isLots ? summaryRemQty / 100 : summaryRemQty;
      const avgBuyPrice = summaryRemQty > 0 ? summaryInvested / summaryRemQty : 0;
      const hasPrice = currentPrice !== undefined;
      const summaryPnLPercent = (hasPrice && summaryInvested > 0)
          ? (summaryMarketValue - summaryInvested) / summaryInvested
          : null;

      grandInvested += summaryInvested;
      if (hasPrice) {
        grandMarketValue += summaryMarketValue;
        grandPnL += summaryPnL;
      }

      const sumRow = inventorySheet.addRow({
        ticker: `${ticker} Total`,
        broker: '',
        date: '',
        origQty: '',
        remQty: displaySummaryQty,
        price: avgBuyPrice,
        invested: summaryInvested,
        lastPrice: currentPrice ?? null,
        marketValue: hasPrice ? summaryMarketValue : null,
        pnl: hasPrice ? summaryPnL : null,
        pnlPercent: summaryPnLPercent
      });

      sumRow.font = { bold: true };
      sumRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };

      if (hasPrice) {
        const pnlCell = sumRow.getCell('pnl');
        pnlCell.font = { bold: true, color: { argb: summaryPnL >= 0 ? 'FF006400' : 'FFFF0000' } };
        const pnlPCell = sumRow.getCell('pnlPercent');
        pnlPCell.font = { bold: true, color: { argb: summaryPnL >= 0 ? 'FF006400' : 'FFFF0000' } };
      }

      inventorySheet.addRow([]);
    });

    const grandRow = inventorySheet.addRow({
      ticker: 'GRAND TOTAL',
      invested: grandInvested,
      marketValue: grandMarketValue,
      pnl: grandPnL,
    });

    grandRow.font = { bold: true, size: 12 };
    grandRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDDDDD' } };

    const grandPnlCell = grandRow.getCell('pnl');
    grandPnlCell.font = { bold: true, size: 12, color: { argb: grandPnL >= 0 ? 'FF006400' : 'FFFF0000' } };

    // ==========================================
    // SHEET 4: REALIZED (Ticker Grouped)
    // ==========================================
    const realizedSheet = workbook.addWorksheet('Realized');

    // CHANGE: Removed decimals from format strings
    realizedSheet.columns = [
      { header: 'Ticker', key: 'ticker', width: 10 },
      { header: 'Broker', key: 'broker', width: 15 },
      { header: 'Buy Date', key: 'buyDate', width: 12 },
      { header: 'Sell Date', key: 'sellDate', width: 12 },
      { header: `Quantity (${unitLabel})`, key: 'quantity', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Buy Price', key: 'buyPrice', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Sell Price', key: 'sellPrice', width: 12, style: { numFmt: '#,##0' } },
      { header: 'Cost Basis', key: 'costBasis', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Proceeds', key: 'proceeds', width: 15, style: { numFmt: '#,##0' } },
      { header: 'Realized PnL', key: 'pnl', width: 15, style: { numFmt: '#,##0' } },
      { header: 'PnL %', key: 'pnlPercent', width: 10, style: { numFmt: '0.00%' } },
    ];

    realizedSheet.getRow(1).font = { bold: true };
    realizedSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };

    realizedMatches.sort((a, b) => {
      const tickerDiff = a.ticker.localeCompare(b.ticker);
      if (tickerDiff !== 0) return tickerDiff;
      return new Date(b.sellDate).getTime() - new Date(a.sellDate).getTime();
    });

    const groupedRealized: Record<string, typeof realizedMatches> = {};
    realizedMatches.forEach(m => {
      if (!groupedRealized[m.ticker]) groupedRealized[m.ticker] = [];
      groupedRealized[m.ticker].push(m);
    });

    const realizedTickers = Object.keys(groupedRealized).sort();

    let grandRealizedCost = 0;
    let grandRealizedProceeds = 0;
    let grandRealizedPnL = 0;

    realizedTickers.forEach(ticker => {
      const matches = groupedRealized[ticker];

      let sumQty = 0;
      let sumCost = 0;
      let sumProceeds = 0;
      let sumPnL = 0;

      matches.forEach(m => {
        const displayQty = isLots ? m.quantity / 100 : m.quantity;
        const cost = m.quantity * m.buyPrice;
        const proceeds = m.quantity * m.sellPrice;
        const pnl = proceeds - cost;
        const pnlPercent = cost !== 0 ? pnl / cost : 0;

        sumQty += m.quantity;
        sumCost += cost;
        sumProceeds += proceeds;
        sumPnL += pnl;

        const buyDateStr = m.buyDate instanceof Date ? m.buyDate.toISOString().split('T')[0] : new Date(m.buyDate).toISOString().split('T')[0];
        const sellDateStr = m.sellDate instanceof Date ? m.sellDate.toISOString().split('T')[0] : new Date(m.sellDate).toISOString().split('T')[0];

        const row = realizedSheet.addRow({
          ticker: m.ticker,
          broker: m.broker || '',
          buyDate: buyDateStr,
          sellDate: sellDateStr,
          quantity: displayQty,
          buyPrice: m.buyPrice,
          sellPrice: m.sellPrice,
          costBasis: cost,
          proceeds: proceeds,
          pnl: pnl,
          pnlPercent: pnlPercent
        });

        const pnlCell = row.getCell('pnl');
        pnlCell.font = { color: { argb: pnl >= 0 ? 'FF006400' : 'FFFF0000' } };
        const pnlPCell = row.getCell('pnlPercent');
        pnlPCell.font = { color: { argb: pnl >= 0 ? 'FF006400' : 'FFFF0000' } };
      });

      const displaySumQty = isLots ? sumQty / 100 : sumQty;
      const avgBuy = sumQty > 0 ? sumCost / sumQty : 0;
      const avgSell = sumQty > 0 ? sumProceeds / sumQty : 0;
      const totalPnLPercent = sumCost > 0 ? sumPnL / sumCost : 0;

      grandRealizedCost += sumCost;
      grandRealizedProceeds += sumProceeds;
      grandRealizedPnL += sumPnL;

      const sumRow = realizedSheet.addRow({
        ticker: `${ticker} Total`,
        broker: '',
        buyDate: '',
        sellDate: '',
        quantity: displaySumQty,
        buyPrice: avgBuy,
        sellPrice: avgSell,
        costBasis: sumCost,
        proceeds: sumProceeds,
        pnl: sumPnL,
        pnlPercent: totalPnLPercent
      });

      sumRow.font = { bold: true };
      sumRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' } };
      const pnlCell = sumRow.getCell('pnl');
      pnlCell.font = { bold: true, color: { argb: sumPnL >= 0 ? 'FF006400' : 'FFFF0000' } };
      const pnlPCell = sumRow.getCell('pnlPercent');
      pnlPCell.font = { bold: true, color: { argb: sumPnL >= 0 ? 'FF006400' : 'FFFF0000' } };

      realizedSheet.addRow([]);
    });

    const rGrandRow = realizedSheet.addRow({
      ticker: 'GRAND TOTAL',
      costBasis: grandRealizedCost,
      proceeds: grandRealizedProceeds,
      pnl: grandRealizedPnL,
      pnlPercent: grandRealizedCost > 0 ? grandRealizedPnL / grandRealizedCost : 0
    });

    rGrandRow.font = { bold: true, size: 12 };
    rGrandRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDDDDD' } };
    const gpnlCell = rGrandRow.getCell('pnl');
    gpnlCell.font = { bold: true, size: 12, color: { argb: grandRealizedPnL >= 0 ? 'FF006400' : 'FFFF0000' } };
    const gpnlPCell = rGrandRow.getCell('pnlPercent');
    gpnlPCell.font = { bold: true, size: 12, color: { argb: grandRealizedPnL >= 0 ? 'FF006400' : 'FFFF0000' } };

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