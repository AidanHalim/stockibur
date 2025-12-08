import './globals.css';
import type { Metadata, Viewport } from 'next';
import HeaderNav from '@/components/HeaderNav';
import { UnitProvider } from '@/components/UnitContext'; // Import Provider
import { getCurrentUserId } from '@/lib/auth';
import { prisma } from '@/lib/db';

export const metadata: Metadata = {
  title: 'Lot Tracker',
  description: 'Per-lot stock tracking and PnL',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#000000',
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Fetch user preference on the server
  const userId = await getCurrentUserId();
  let preferredUnit = 'lots';
  
  if (userId) {
    const user = await prisma.user.findUnique({ 
      where: { id: userId }, 
      select: { preferredUnit: true } 
    });
    if (user?.preferredUnit) {
      preferredUnit = user.preferredUnit;
    }
  }

  return (
    <html lang="en">
      <body className="bg-black text-zinc-200 antialiased min-h-screen flex flex-col">
        {/* Wrap content in UnitProvider */}
        <UnitProvider initialUnit={preferredUnit}>
          <header className="border-b border-zinc-800 bg-black/50 backdrop-blur-sm sticky top-0 z-30">
            <HeaderNav />
          </header>

          <main className="flex-1">{children}</main>
        </UnitProvider>
      </body>
    </html>
  );
}