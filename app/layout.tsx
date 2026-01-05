import './globals.css';
import type { Metadata, Viewport } from 'next';
import HeaderNav from '@/components/HeaderNav';
import { UnitProvider } from '@/components/UnitContext';
import { getCurrentUserId } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next";

export const metadata: Metadata = {
    title: 'Stock Calibur',
    description: 'No Tick Tocks, Calibrate Your Stocks',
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

    if (userId) {
        try {
            const user = await prisma.user.findUnique({
                where: { id: userId },
                select: { preferredUnit: true, showDecimals: true }
            });
            if (user) {
                preferredUnit = user.preferredUnit ?? 'lots';
                showDecimals = user.showDecimals ?? false;
            }
        } catch (e) {
            console.error("Failed to fetch user preferences:", e);
        }
    }

    return (
        <html lang="en">
        <body className="bg-black text-zinc-200 antialiased min-h-screen flex flex-col">
        <UnitProvider initialUnit={preferredUnit} initialShowDecimals={showDecimals}>
            <header className="border-b border-border bg-header backdrop-blur-sm sticky top-0 z-30 transition-colors duration-200">
                <HeaderNav/>
            </header>
            <main className="flex-1">{children}</main>
            <Analytics />
            <SpeedInsights />
        </UnitProvider>
        </body>
        </html>
    );
}