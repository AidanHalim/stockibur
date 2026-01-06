import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';
import HistoryTable from '@/components/HistoryTable';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function HistoryPage() {
  const userId = await getCurrentUserId();
  if (!userId) {
    redirect('/login');
  }

  const portfolioCookie = (await cookies()).get('lot_tracker_active_portfolio')?.value;
  const activePortfolioId = portfolioCookie && portfolioCookie !== 'all'
    ? decodeURIComponent(portfolioCookie)
    : null;

  const trades = await prisma.trade.findMany({
    where: {
      userId,
      ...(activePortfolioId ? { portfolioId: activePortfolioId } : {}),
    },
    orderBy: { datetime: 'desc' },
  });

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
        <h1 className="text-2xl font-semibold text-foreground">History</h1>
        <p className="text-sm text-zinc-500">{trades.length} trades total</p>
      </div>

      {/* Delegating rendering to client component for Edit/Delete actions */}
      <HistoryTable trades={trades} />
    </div>
  );
}
