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
      {/* CHANGE: Switched to dark theme background and text */}
      <body className="bg-black text-zinc-200 antialiased min-h-screen flex flex-col">
        {/* Top navigation */}
        <header className="border-b border-zinc-800 bg-black/50 backdrop-blur-sm sticky top-0 z-30">
          <HeaderNav />
        </header>

        {/* Page content */}
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}