import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { createId } from '@paralleldrive/cuid2'; // Or use crypto.randomUUID if you don't have cuid installed

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
    try {
        const userId = await getCurrentUserId();
        if (!userId) return new NextResponse('Unauthorized', { status: 401 });

        const data = await req.json();

        if (!data.trades || !Array.isArray(data.trades) || !data.matches || !Array.isArray(data.matches)) {
            return NextResponse.json({ ok: false, error: 'Invalid backup file format' }, { status: 400 });
        }

        // Map to track Old ID -> New ID mapping
        const tradeIdMap = new Map<string, string>();

        // 1. Prepare Trades with NEW IDs
        // We do this in memory first to ensure we have the mapping ready for matches
        const tradesToInsert = data.trades.map((t: any) => {
            // Generate a new ID for the trade to avoid collisions
            // If you don't have cuid2 installed, use crypto.randomUUID()
            const newId = crypto.randomUUID();

            // Store mapping
            tradeIdMap.set(t.id, newId);

            return {
                id: newId,
                userId, // Force ownership to current user
                ticker: t.ticker,
                side: t.side,
                quantity: Number(t.quantity),
                price: Number(t.price),
                datetime: new Date(t.datetime),
                fees: t.fees ? Number(t.fees) : null,
                notes: t.notes,
                broker: t.broker,
            };
        });

        // 2. Prepare Matches with UPDATED IDs
        const matchesToInsert = data.matches
            .map((m: any) => {
                const newBuyId = tradeIdMap.get(m.buyTradeId);
                const newSellId = tradeIdMap.get(m.sellTradeId);

                // If either trade is missing from the map (e.g. backup inconsistency), skip this match
                if (!newBuyId || !newSellId) return null;

                return {
                    // Generate new ID for the match too
                    id: crypto.randomUUID(),
                    buyTradeId: newBuyId,
                    sellTradeId: newSellId,
                    quantity: Number(m.quantity),
                };
            })
            .filter(Boolean); // Remove nulls

        // 3. Prepare Ticker Prices (No ID issues here usually, but safe to regenerate or upsert)
        const pricesToInsert = (data.tickerPrices || []).map((p: any) => ({
            id: crypto.randomUUID(),
            userId,
            ticker: p.ticker,
            price: Number(p.price),
            updatedAt: new Date(p.updatedAt),
        }));

        // 4. Execute Transaction
        await prisma.$transaction(async (tx) => {
            // A. Wipe existing data for this user
            // Delete matches first due to FK constraints
            await tx.lotMatch.deleteMany({
                where: {
                    buyTrade: { userId }
                }
            });
            await tx.trade.deleteMany({ where: { userId } });
            await tx.tickerPrice.deleteMany({ where: { userId } });

            // B. Restore User Preferences
            if (data.user) {
                await tx.user.update({
                    where: { id: userId },
                    data: {
                        preferredUnit: data.user.preferredUnit,
                        showDecimals: data.user.showDecimals
                    }
                });
            }

            // C. Insert Data
            if (tradesToInsert.length > 0) {
                await tx.trade.createMany({ data: tradesToInsert });
            }

            if (pricesToInsert.length > 0) {
                await tx.tickerPrice.createMany({ data: pricesToInsert });
            }

            if (matchesToInsert.length > 0) {
                await tx.lotMatch.createMany({ data: matchesToInsert });
            }
        });

        return NextResponse.json({ ok: true });
    } catch (error: any) {
        console.error('Backup Import error:', error);
        return NextResponse.json({ ok: false, error: error.message || 'Import failed' }, { status: 500 });
    }
}