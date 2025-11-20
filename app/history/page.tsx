import { prisma } from '@/lib/db';
import { formatNumber, formatQuantity } from '@/lib/format';
import { getCurrentUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function HistoryPage() {
  const userId = await getCurrentUserId();
  if (!userId) {
    redirect('/login');
  }

  const trades = await prisma.trade.findMany({
    where: { userId },
    orderBy: { datetime: 'desc' },
  });

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
        <h1 className="text-2xl font-semibold text-white">History</h1>
        <p className="text-sm text-zinc-500">{trades.length} trades total</p>
      </div>

      <div className="overflow-x-auto border border-zinc-800 rounded-lg">
        <table className="min-w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-700 bg-zinc-900 text-zinc-300">
              <th className="text-left py-3 px-4 font-medium">Date</th>
              <th className="text-left py-3 px-4 font-medium">Ticker</th>
              <th className="text-center py-3 px-4 font-medium">Side</th>
              <th className="text-right py-3 px-4 font-medium">Quantity</th>
              <th className="text-right py-3 px-4 font-medium">Price</th>
              <th className="text-right py-3 px-4 font-medium">Fees</th>
              <th className="text-left py-3 px-4 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody>
            {trades.map((trade) => (
              <tr
                key={trade.id}
                className="border-b border-zinc-800 last:border-0 hover:bg-zinc-900/50 transition-colors"
              >
                <td className="py-3 px-4 text-zinc-400 whitespace-nowrap">
                  {trade.datetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                </td>
                <td className="py-3 px-4 text-zinc-200 font-mono font-medium">
                  {trade.ticker}
                </td>
                <td className="py-3 px-4 text-center">
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-medium ${
                      trade.side === 'BUY'
                        ? 'bg-green-900/30 text-green-400 border border-green-900'
                        : 'bg-red-900/30 text-red-400 border border-red-900'
                    }`}
                  >
                    {trade.side}
                  </span>
                </td>
                <td className="py-3 px-4 text-right text-zinc-300">
                  {formatQuantity(trade.quantity)}
                </td>
                <td className="py-3 px-4 text-right text-zinc-300">
                  {formatNumber(trade.price, 2)}
                </td>
                <td className="py-3 px-4 text-right text-zinc-500">
                  {trade.fees ? formatNumber(trade.fees, 2) : '—'}
                </td>
                <td className="py-3 px-4 text-zinc-500 italic max-w-xs truncate">
                  {trade.notes || '—'}
                </td>
              </tr>
            ))}
            {trades.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-500">
                  No trades recorded yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}