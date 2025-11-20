import { prisma } from '@/lib/db';
import AddTradePanel from '@/components/AddTradePanel';
import InventoryTable, {
  InventorySummary,
  InventoryLotForClient,
} from '@/components/InventoryTable';
import { formatNumber, formatQuantity } from '@/lib/format';
import { getCurrentUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';

// local type for realized rows
type RealizedRow = {
  ticker: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  buyDatetime: Date;
  sellDatetime: Date;
  pnl: number;
};

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const userId = await getCurrentUserId();
  if (!userId) {
    redirect('/login');
  }
  // Fetch base data SEQUENTIALLY (Supabase free pool is tiny)
  const buysWithMatchesRaw = await prisma.trade.findMany({
    where: { userId, side: 'BUY' },
    orderBy: { datetime: 'asc' },
    include: {
      buyMatches: true,
    },
  });

  const lotMatchesRaw = await prisma.lotMatch.findMany({
    where: {
      buyTrade: {
        userId,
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

    if (remainingQty <= 0) return [];

    return [
      {
        ticker: buy.ticker as string,
        buyDatetime: buy.datetime as Date,
        buyPrice: buy.price as number,
        originalQuantity: buy.quantity as number,
        remainingQuantity: remainingQty,
      },
    ];
  });

  // Group inventory lots by ticker -> summary + details for modal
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
      buyDatetime: lot.buyDatetime.toISOString(),
      buyPrice: lot.buyPrice,
      originalQuantity: lot.originalQuantity,
      remainingQuantity: lot.remainingQuantity,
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
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
      ticker: buy.ticker as string,
      quantity: qty,
      buyPrice,
      sellPrice,
      buyDatetime: buy.datetime as Date,
      sellDatetime: sell.datetime as Date,
      pnl,
    };
  });

  realizedRows.sort(
    (a, b) => a.sellDatetime.getTime() - b.sellDatetime.getTime(),
  );

  const totalRealizedPnl = realizedRows.reduce((sum, r) => sum + r.pnl, 0);

  return (
    // CHANGE: Changed <main> to <div> to avoid conflict with layout.tsx
    <div className="w-full max-w-4xl mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-white">Dashboard</h1>
      </div>

      {/* Add Trade panel (Buy vs Sell forms) */}
      <section className="flex justify-center my-4">
        <AddTradePanel />
      </section>

      {/* Inventory / Unrealized */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-medium text-white">Inventory (Unrealized)</h2>
        </div>
        <InventoryTable summaries={inventorySummaries} />
      </section>

      {/* Realized PnL */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-medium text-white">Realized (Closed Lots)</h2>
          <div className="text-sm text-zinc-400">
            Total Realized PnL:{' '}
            <span
              className={
                totalRealizedPnl > 0
                  ? 'text-green-500 font-semibold'
                  : totalRealizedPnl < 0
                  ? 'text-red-500 font-semibold'
                  : 'font-semibold text-white'
              }
            >
              {formatNumber(totalRealizedPnl, 2)}
            </span>
          </div>
        </div>
        {realizedRows.length === 0 ? (
          <p className="text-sm text-zinc-500">
            No realized PnL yet. When you sell and allocate lots, closed
            portions will appear here.
          </p>
        ) : (
          <div className="overflow-x-auto text-sm border border-zinc-800 rounded-lg">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="border-b border-zinc-700 bg-zinc-900 text-zinc-300">
                  <th className="text-left py-2 px-3 font-medium">Ticker</th>
                  <th className="text-left py-2 px-3 font-medium">Buy Date</th>
                  <th className="text-right py-2 px-3 font-medium">Buy Price</th>
                  <th className="text-left py-2 px-3 font-medium">Sell Date</th>
                  <th className="text-right py-2 px-3 font-medium">Sell Price</th>
                  <th className="text-right py-2 px-3 font-medium">Quantity</th>
                  <th className="text-right py-2 px-3 font-medium">Realized PnL</th>
                </tr>
              </thead>
              <tbody>
                {realizedRows.map((r, idx) => (
                  <tr key={idx} className="border-b border-zinc-800 last:border-0 hover:bg-zinc-900/50 transition-colors">
                    <td className="py-2 px-3 font-mono text-zinc-300">{r.ticker}</td>
                    <td className="py-2 px-3 text-zinc-400">
                      {r.buyDatetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                    </td>
                    <td className="py-2 px-3 text-right text-zinc-400">{formatNumber(r.buyPrice, 2)}</td>
                    <td className="py-2 px-3 text-zinc-400">
                      {r.sellDatetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                    </td>
                    <td className="py-2 px-3 text-right text-zinc-400">{formatNumber(r.sellPrice, 2)}</td>
                    <td className="py-2 px-3 text-right text-zinc-400">{formatQuantity(r.quantity)}</td>
                    <td className="py-2 px-3 text-right">
                      {(() => {
                        let roiText: string | null = null;
                        if (r.buyPrice > 0) {
                          const roi = ((r.sellPrice - r.buyPrice) / r.buyPrice) * 100;
                          roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
                        }

                        const pnlClass =
                          r.pnl > 0
                            ? 'text-green-500 font-medium'
                            : r.pnl < 0
                            ? 'text-red-500 font-medium'
                            : 'text-zinc-400';

                        return (
                          <span className={pnlClass}>
                            {formatNumber(r.pnl, 2)}
                            {roiText && ` (${roiText})`}
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}