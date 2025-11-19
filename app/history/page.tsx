// app/history/page.tsx
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';

const DEFAULT_USER_ID = 'user_default';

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

export const dynamic = 'force-dynamic';

export default async function HistoryPage() {
  const userId = await getCurrentUserId();
  if (!userId) {
    redirect('/login');
  }

  const trades: TradeRow[] = await prisma.trade.findMany({
    where: { userId },
    orderBy: { datetime: 'desc' },
  });

  return (
    <main className="min-h-screen px-4 py-8 max-w-4xl mx-auto space-y-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">Trade History</h1>
      </header>

      <section>
        {trades.length === 0 ? (
          <p className="text-sm text-gray-500">
            No trades yet. Go to the Dashboard to add your first trade.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm border-collapse">
              <thead>
                <tr className="border-b bg-black">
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
                      {new Date(t.datetime).toLocaleDateString()}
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
                    <td className="py-2 px-2 text-right">{formatQuantity(t.quantity)}</td>
                    <td className="py-2 px-2 text-right">{formatNumber(t.price, 4)}</td>
                    <td className="py-2 px-2 text-right">
                      {t.fees != null ? formatNumber(t.fees, 2) : '—'}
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
