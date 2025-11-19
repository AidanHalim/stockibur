// app/layout.tsx
import './globals.css';
import type { Metadata } from 'next';
import HeaderNav from '@/components/HeaderNav';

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
          <header className="border-b bg-black">
            <HeaderNav />
          </header>

          {/* Page content */}
          <main className="flex-1">{children}</main>
        </div>
      </body>
    </html>
  );
}
