import { prisma } from '@/lib/db';
import PnLAnalytics from '@/components/PnLAnalytics';
import { formatNumber } from '@/lib/format';
import { getCurrentUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';

type RealizedTradeForClient = {
  sellTradeId: string;
  ticker: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  buyDatetime: string; 
  sellDatetime: string;
  pnl: number;
  broker?: string; // NEW field
};

export const dynamic = 'force-dynamic';

export default async function AnalyticsPage() {
  const userId = await getCurrentUserId();
  if (!userId) {
    redirect('/login');
  }

  const lotMatchesRaw = await prisma.lotMatch.findMany({
    where: {
      buyTrade: { userId },
    },
    include: {
      buyTrade: true,
      sellTrade: true,
    },
  });

  const realizedTrades: RealizedTradeForClient[] = (lotMatchesRaw as any[]).map(
    (m: any) => {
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
        buyDatetime: (buy.datetime as Date).toISOString(),
        sellDatetime: (sell.datetime as Date).toISOString(),
        pnl,
        broker: buy.broker as string | undefined, // Pass broker
      };
    },
  );

  const totalRealized = realizedTrades.reduce(
    (sum, t) => sum + t.pnl,
    0,
  );

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 space-y-8">
      <header className="flex flex-col gap-2 border-b border-zinc-800 pb-6">
        <h1 className="text-2xl font-semibold text-white">PnL Analytics</h1>
        <p className="text-sm text-zinc-400">
          Total realized PnL (all time):{' '}
          <span
            className={
              totalRealized > 0
                ? 'text-green-500 font-semibold'
                : totalRealized < 0
                ? 'text-red-500 font-semibold'
                : 'font-semibold text-white'
            }
          >
            {formatNumber(totalRealized, 2)}
          </span>
        </p>
      </header>

      <section className="space-y-4">
        <PnLAnalytics data={realizedTrades} />
      </section>
    </div>
  );
}