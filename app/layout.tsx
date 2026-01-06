import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google'; // 1. Import the font
import HeaderNav from '@/components/HeaderNav';
import { UnitProvider } from '@/components/UnitContext';
import { PortfolioProvider } from '@/components/PortfolioContext'; // Import
import { getCurrentUserId } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SpeedInsights } from "@vercel/speed-insights/next";

// 2. Configure the font
const inter = Inter({ subsets: ['latin'] });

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
    const userId = await getCurrentUserId();
    let preferredUnit = 'lots';
    let showDecimals = false;
    let theme = 'dark';

    if (userId) {
        try {
            const user = await prisma.user.findUnique({
                where: { id: userId },
                select: { preferredUnit: true, showDecimals: true, theme: true }
            });
            if (user) {
                preferredUnit = user.preferredUnit ?? 'lots';
                showDecimals = user.showDecimals ?? false;
                theme = user.theme ?? 'dark';
            }
        } catch (e) {
            console.error("Failed to fetch user preferences:", e);
        }
    }

    return (
        <html lang="en" className={theme}>
        {/* 3. Add inter.className AND 'tabular-nums' to force aligned numbers everywhere */}
        <body className={`${inter.className} tabular-nums bg-background text-foreground antialiased min-h-screen flex flex-col transition-colors duration-200`}>
        <UnitProvider
            initialUnit={preferredUnit}
            initialShowDecimals={showDecimals}
            initialTheme={theme}
        >
            {/* Wrap everything in PortfolioProvider inside UnitProvider */}
            <PortfolioProvider>
                <header className="border-b border-border bg-header backdrop-blur-sm sticky top-0 z-30 transition-colors duration-200">
                    <HeaderNav />
                </header>
                <main className="flex-1">{children}</main>
            </PortfolioProvider>

            <SpeedInsights />
        </UnitProvider>
        </body>
        </html>
    );
}