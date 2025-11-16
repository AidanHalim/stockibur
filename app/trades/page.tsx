// app/trades/page.tsx
import { prisma } from '@/lib/db';
import AddTradePanel from '@/components/AddTradePanel';
import InventoryTable, {
  InventorySummary,
} from '@/components/InventoryTable';

const DEFAULT_USER_ID = 'user_default';

// local type matching your Trade model shape
type TradeRow = {
  id: string;
  userId: string;
  ticker: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  datetime: Date;
  fees: number | null;
  notes: string | null;
};

type RealizedRow = {
  ticker: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  buyDatetime: Date;
  sellDatetime: Date;
  pnl: number;
};

// For server → client serialization of inventory lots
type InventoryLotForClient = {
  buyDatetime: string; // ISO
  buyPrice: number;
  originalQuantity: number;
  remainingQuantity: number;
};

// Force dynamic because we're hitting the DB
export const dynamic = 'force-dynamic';

export default async function TradesPage() {
  // Fetch base data SEQUENTIALLY to be nicer to Supabase's 1-connection pooler
  const tradesRaw = await prisma.trade.findMany({
    where: { userId: DEFAULT_USER_ID },
    orderBy: { datetime: 'desc' },
  });

  const buysWithMatchesRaw = await prisma.trade.findMany({
    where: { userId: DEFAULT_USER_ID, side: 'BUY' },
    orderBy: { datetime: 'asc' },
    include: {
      buyMatches: true, // LotMatch[] where this trade is the buy side
    },
  });

  const lotMatchesRaw = await prisma.lotMatch.findMany({
    where: {
      buyTrade: {
        userId: DEFAULT_USER_ID,
      },
    },
    include: {
      buyTrade: true,
      sellTrade: true,
    },
  });

  const trades = tradesRaw as TradeRow[];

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

  // Group inventory lots by ticker → summary + details for modal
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
          userId: DEFAULT_USER_ID,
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
      // If the pool times out or anything else goes wrong, just log and continue
      console.error('Error loading ticker prices:', err);
      // inventorySummaries stays without current price info (UI will just show empty inputs)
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
    <main className="min-h-screen px-4 py-8 max-w-4xl mx-auto space-y-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Trades</h1>
        <p className="text-sm text-white">
          Track buys and sells by lot. Inventory shows your open (unrealized) lots;
          realized section shows closed portions with PnL.
        </p>
      </header>

      {/* Add Trade panel (Buy vs Sell forms) */}
      <section className="p-4 border rounded-md shadow-sm bg-white">
        <h2 className="text-lg font-medium mb-3">Add Trade</h2>
        <AddTradePanel />
      </section>

      {/* Inventory / Unrealized */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-medium">Inventory (Unrealized)</h2>
          <p className="text-xs text-white">
            Summary per ticker. Set a current price to see unrealized PnL.
          </p>
        </div>
        <InventoryTable summaries={inventorySummaries} />
      </section>

      {/* Realized PnL */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-medium">Realized (Closed Lots)</h2>
          <div className="text-sm">
            Total Realized PnL:{' '}
            <span
              className={
                totalRealizedPnl > 0
                  ? 'text-green-600 font-semibold'
                  : totalRealizedPnl < 0
                  ? 'text-red-600 font-semibold'
                  : 'font-semibold'
              }
            >
              {totalRealizedPnl.toFixed(2)}
            </span>
          </div>
        </div>
        {realizedRows.length === 0 ? (
          <p className="text-sm text-white">
            No realized PnL yet. When you sell and allocate lots, closed portions
            will appear here.
          </p>
        ) : (
          <div className="overflow-x-auto text-sm">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="text-left py-2 px-2">Ticker</th>
                  <th className="text-left py-2 px-2">Buy Date</th>
                  <th className="text-right py-2 px-2">Buy Price</th>
                  <th className="text-left py-2 px-2">Sell Date</th>
                  <th className="text-right py-2 px-2">Sell Price</th>
                  <th className="text-right py-2 px-2">Quantity</th>
                  <th className="text-right py-2 px-2">Realized PnL</th>
                </tr>
              </thead>
              <tbody>
                {realizedRows.map((r, idx) => (
                  <tr key={idx} className="border-b last:border-0">
                    <td className="py-2 px-2 font-mono">{r.ticker}</td>
                    <td className="py-2 px-2">
                      {r.buyDatetime.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 text-right">{r.buyPrice}</td>
                    <td className="py-2 px-2">
                      {r.sellDatetime.toLocaleString()}
                    </td>
                    <td className="py-2 px-2 text-right">{r.sellPrice}</td>
                    <td className="py-2 px-2 text-right">{r.quantity}</td>
                    <td className="py-2 px-2 text-right">
                      <span
                        className={
                          r.pnl > 0
                            ? 'text-green-600 font-semibold'
                            : r.pnl < 0
                            ? 'text-red-600 font-semibold'
                            : ''
                        }
                      >
                        {r.pnl.toFixed(2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* All trades / raw ledger */}
      <section>
        <h2 className="text-lg font-medium mb-3">All Trades</h2>
        {trades.length === 0 ? (
          <p className="text-sm text-white">
            No trades yet. Add your first trade above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm border-collapse">
              <thead>
                <tr className="border-b bg-gray-50">
                  <th className="text-left py-2 px-2">Date/Time</th>
                  <th className="text-left py-2 px-2">Ticker</th>
                  <th className="text-left py-2 px-2">Side</th>
                  <th className="text-right py-2 px-2">Quantity</th>
                  <th className="text-right py-2 px-2">Price</th>
                  <th className="text-right py-2 px-2">Fees</th>
                  <th className="text-left py-2 px-2">Notes</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((t) => (
                  <tr key={t.id} className="border-b last:border-0">
                    <td className="py-2 px-2">
                      {new Date(t.datetime).toLocaleString()}
                    </td>
                    <td className="py-2 px-2 font-mono">{t.ticker}</td>
                    <td className="py-2 px-2">
                      <span
                        className={
                          t.side === 'BUY'
                            ? 'text-green-600 font-semibold'
                            : 'text-red-600 font-semibold'
                        }
                      >
                        {t.side}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right">{t.quantity}</td>
                    <td className="py-2 px-2 text-right">{t.price}</td>
                    <td className="py-2 px-2 text-right">
                      {t.fees != null ? t.fees : '—'}
                    </td>
                    <td className="py-2 px-2">{t.notes ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
