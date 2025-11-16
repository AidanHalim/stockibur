// app/page.tsx
import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4">
      <div className="max-w-md w-full space-y-4 text-center">
        <h1 className="text-3xl font-semibold">Lot Tracker</h1>
        <p className="text-sm text-gray-600">
          Track your trades by lot, see realized and unrealized PnL, and export
          everything to Excel.
        </p>

        <div className="flex flex-col gap-2 mt-4">
          <Link
            href="/trades"
            className="w-full px-4 py-2 rounded bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            Go to Trades
          </Link>
          <Link
            href="/unrealized"
            className="w-full px-4 py-2 rounded border border-gray-300 text-sm hover:bg-gray-50"
          >
            View Unrealized PnL
          </Link>
        </div>
      </div>
    </main>
  );
}
