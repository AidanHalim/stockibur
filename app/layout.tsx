// app/layout.tsx
import './globals.css';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Lot Tracker',
  description: 'Per-lot stock tracking and PnL',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-100 text-slate-900">
        <div className="min-h-screen flex flex-col">
          {/* Top navigation */}
          <header className="border-b bg-white">
            <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
              <Link href="/" className="text-sm font-semibold">
                Lot Tracker
              </Link>
              <nav className="flex items-center gap-4 text-sm">
                <Link
                  href="/trades"
                  className="hover:text-blue-600"
                >
                  Trades
                </Link>
                <Link
                  href="/unrealized"
                  className="hover:text-blue-600"
                >
                  Unrealized PnL
                </Link>
              </nav>
            </div>
          </header>

          {/* Page content */}
          <main className="flex-1">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
