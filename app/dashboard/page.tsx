import { prisma } from '@/lib/db';
import DashboardClient from '@/components/DashboardClient';
import { InventorySummary, InventoryLotForClient } from '@/components/InventoryTable';
import { RealizedRow } from '@/components/RealizedTable';
import { formatNumber } from '@/lib/format'; // Helper used in calculations if needed, but logic is moved
import { getCurrentUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const userId = await getCurrentUserId();
  if (!userId) {
    redirect('/login');
  }

  const portfolioCookie = (await cookies()).get('lot_tracker_active_portfolio')?.value;
  const activePortfolioId = portfolioCookie && portfolioCookie !== 'all'
      ? decodeURIComponent(portfolioCookie)
      : null;

  // Fetch base data
  const buysWithMatchesRaw = await prisma.trade.findMany({
    where: {
      userId,
      side: 'BUY',
      ...(activePortfolioId ? { portfolioId: activePortfolioId } : {}),
    },
    orderBy: { datetime: 'asc' },
    include: {
      buyMatches: true,
    },
  });

  const lotMatchesRaw = await prisma.lotMatch.findMany({
    where: {
      buyTrade: {
        userId,
        ...(activePortfolioId ? { portfolioId: activePortfolioId } : {}),
      },
    },
    include: {
      buyTrade: true,
      sellTrade: true,
    },
  });

  // --- Inventory lots (per BUY) ---
  const inventoryLotsRaw = (buysWithMatchesRaw as any[]).flatMap((buy: any) => {
    const matchedQty: number = (buy.buyMatches ?? []).reduce(
        (sum: number, m: any) => sum + m.quantity,
        0,
    );
    const remainingQty: number = buy.quantity - matchedQty;

    if (remainingQty <= 0.000001) return [];

    return [
      {
        id: buy.id as string,
        ticker: buy.ticker as string,
        buyDatetime: buy.datetime as Date,
        buyPrice: buy.price as number,
        originalQuantity: buy.quantity as number,
        remainingQuantity: remainingQty,
        broker: buy.broker as string | undefined,
      },
    ];
  });

  // Group inventory lots by ticker -> summary
  const summaryMap = new Map<
      string,
      {
        totalRemaining: number;
        totalCost: number;
        lots: InventoryLotForClient[];
      }
  >();

  for (const lot of inventoryLotsRaw) {
    const key = lot.ticker;
    let entry = summaryMap.get(key);
    if (!entry) {
      entry = {
        totalRemaining: 0,
        totalCost: 0,
        lots: [],
      };
      summaryMap.set(key, entry);
    }

    const remaining = lot.remainingQuantity;
    entry.totalRemaining += remaining;
    entry.totalCost += lot.buyPrice * remaining;
    entry.lots.push({
      id: lot.id,
      buyDatetime: lot.buyDatetime.toISOString(),
      buyPrice: lot.buyPrice,
      originalQuantity: lot.originalQuantity,
      remainingQuantity: lot.remainingQuantity,
      broker: lot.broker,
    });
  }

  let inventorySummaries: InventorySummary[] = Array.from(
      summaryMap.entries(),
  )
      .map(([ticker, data]) => ({
        ticker,
        totalRemaining: data.totalRemaining,
        avgBuyPrice:
            data.totalRemaining > 0 ? data.totalCost / data.totalRemaining : 0,
        lots: data.lots,
        initialCurrentPrice: null,
        initialUpdatedAt: null,
      }))
      .sort((a, b) => a.ticker.localeCompare(b.ticker));

  // Attach current prices (if any) from TickerPrice
  if (inventorySummaries.length > 0) {
    const tickers = inventorySummaries.map((s) => s.ticker);

    try {
      const tickerPrices = await (prisma as any).tickerPrice.findMany({
        where: {
          userId,
          ticker: { in: tickers },
        },
      });

      const priceMap = new Map<
          string,
          { price: number; updatedAt: string }
      >();
      for (const tp of tickerPrices) {
        priceMap.set(tp.ticker, {
          price: tp.price,
          updatedAt: tp.updatedAt.toISOString(),
        });
      }

      inventorySummaries = inventorySummaries.map((s) => {
        const p = priceMap.get(s.ticker);
        return {
          ...s,
          initialCurrentPrice: p?.price ?? null,
          initialUpdatedAt: p?.updatedAt ?? null,
        };
      });
    } catch (err) {
      console.error('Error loading ticker prices:', err);
    }
  }

  // --- Realized (closed portions) ---
  const realizedRows: RealizedRow[] = (lotMatchesRaw as any[]).map((m: any) => {
    const buy = m.buyTrade;
    const sell = m.sellTrade;
    const qty = m.quantity as number;
    const buyPrice = buy.price as number;
    const sellPrice = sell.price as number;
    const pnl = (sellPrice - buyPrice) * qty;

    return {
      sellTradeId: sell.id as string,
      ticker: buy.ticker as string,
      quantity: qty,
      buyPrice,
      sellPrice,
      buyDatetime: buy.datetime as Date,
      sellDatetime: sell.datetime as Date,
      pnl,
      broker: buy.broker as string | undefined,
    };
  });

  realizedRows.sort(
      (a, b) => a.sellDatetime.getTime() - b.sellDatetime.getTime(),
  );

  return (
      <DashboardClient
          inventorySummaries={inventorySummaries}
          realizedRows={realizedRows}
      />
  );
}
