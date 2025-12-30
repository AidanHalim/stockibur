import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const userId = await getCurrentUserId();
        if (!userId) return new NextResponse('Unauthorized', { status: 401 });

        // 1. Fetch all data for the user
        const [trades, matches, tickerPrices, userPrefs] = await Promise.all([
            prisma.trade.findMany({ where: { userId } }),
            prisma.lotMatch.findMany({
                where: {
                    buyTrade: { userId } // Ensure matches belong to user's trades
                }
            }),
            prisma.tickerPrice.findMany({ where: { userId } }),
            prisma.user.findUnique({ where: { id: userId }, select: { preferredUnit: true, showDecimals: true } })
        ]);

        const backupData = {
            version: 1,
            date: new Date().toISOString(),
            user: userPrefs,
            trades,
            matches,
            tickerPrices,
        };

        return new NextResponse(JSON.stringify(backupData, null, 2), {
            headers: {
                'Content-Type': 'application/json',
                'Content-Disposition': `attachment; filename="lot_tracker_backup_${new Date().toISOString().split('T')[0]}.json"`,
            },
        });

    } catch (error) {
        console.error('Backup Export error:', error);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}