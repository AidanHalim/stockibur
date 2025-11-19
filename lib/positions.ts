// lib/positions.ts
import { prisma } from '@/lib/db';

/**
 * Returns net open quantity (BUYS - SELLS) for a ticker for a given user.
 */
export async function getOpenQuantityForTicker(userId: string, ticker: string) {
  const upperTicker = ticker.toUpperCase();

  const grouped = await prisma.trade.groupBy({
    by: ['side'],
    where: {
      userId,
      ticker: upperTicker,
    },
    _sum: {
      quantity: true,
    },
  });

  let buyQty = 0;
  let sellQty = 0;

  for (const g of grouped) {
    if (g.side === 'BUY') buyQty = g._sum.quantity ?? 0;
    if (g.side === 'SELL') sellQty = g._sum.quantity ?? 0;
  }

  return buyQty - sellQty;
}

/**
 * For SELL dropdown: tickers with open (long) quantity > 0 for a given user.
 */
export async function getOpenTickers(userId: string) {
  const grouped = await prisma.trade.groupBy({
    by: ['ticker', 'side'],
    where: { userId },
    _sum: { quantity: true },
  });

  const byTicker = new Map<string, { buy: number; sell: number }>();

  for (const g of grouped) {
    const entry = byTicker.get(g.ticker) ?? { buy: 0, sell: 0 };
    if (g.side === 'BUY') entry.buy = g._sum.quantity ?? 0;
    if (g.side === 'SELL') entry.sell = g._sum.quantity ?? 0;
    byTicker.set(g.ticker, entry);
  }

  const tickers = Array.from(byTicker.entries())
    .map(([ticker, q]) => ({
      ticker,
      openQuantity: q.buy - q.sell,
    }))
    .filter((t) => t.openQuantity > 0)
    .sort((a, b) => a.ticker.localeCompare(b.ticker));

  return tickers;
}
