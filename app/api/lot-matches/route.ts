// app/api/lot-matches/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

type Allocation = {
  buyTradeId: string;
  quantity: number;
};

export async function POST(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const body = await req.json();
    const { sellTradeId, allocations } = body as {
      sellTradeId?: string;
      allocations?: Allocation[];
    };

    if (!sellTradeId || !Array.isArray(allocations) || allocations.length === 0) {
      return NextResponse.json(
        { ok: false, error: 'sellTradeId and non-empty allocations[] are required' },
        { status: 400 },
      );
    }

    // Load sell trade with existing matches
    const sellTrade = await prisma.trade.findUnique({
      where: { id: sellTradeId },
      include: { sellMatches: true },
    });

    if (!sellTrade) {
      return NextResponse.json(
        { ok: false, error: 'Sell trade not found' },
        { status: 404 },
      );
    }

    // Must belong to the current logged-in user
    if (sellTrade.userId !== userId) {
      return NextResponse.json(
        { ok: false, error: 'Sell trade does not belong to the current user' },
        { status: 403 },
      );
    }

    if (sellTrade.side !== 'SELL') {
      return NextResponse.json(
        { ok: false, error: 'sellTradeId must refer to a SELL trade' },
        { status: 400 },
      );
    }

    // Remaining quantity on sell trade
    const alreadyMatchedSellQty = sellTrade.sellMatches.reduce(
      (sum, m) => sum + Number(m.quantity),
      0,
    );
    const sellRemaining = Number(sellTrade.quantity) - alreadyMatchedSellQty;

    if (sellRemaining <= 0) {
      return NextResponse.json(
        { ok: false, error: 'This sell trade is already fully allocated.' },
        { status: 400 },
      );
    }

    const totalAllocQty = allocations.reduce(
      (sum, a) => sum + Number(a.quantity || 0),
      0,
    );

    if (totalAllocQty <= 0) {
      return NextResponse.json(
        { ok: false, error: 'Total allocated quantity must be > 0' },
        { status: 400 },
      );
    }

    // Force full allocation (totalAlloc == sellRemaining)
    const diff = Math.abs(totalAllocQty - sellRemaining);
    if (diff > 1e-9) {
      return NextResponse.json(
        {
          ok: false,
          error: `Total allocated quantity (${totalAllocQty}) must equal the remaining sell quantity (${sellRemaining}).`,
        },
        { status: 400 },
      );
    }

    // Load all referenced buy trades with their matches
    const buyIds = allocations.map((a) => a.buyTradeId);
    const buys = await prisma.trade.findMany({
      where: {
        id: { in: buyIds },
        userId,          // <-- only this user's buys
        side: 'BUY',
      },
      include: { buyMatches: true },
    });

    if (buys.length !== buyIds.length) {
      return NextResponse.json(
        { ok: false, error: 'One or more buyTradeIds are invalid' },
        { status: 400 },
      );
    }

    // Validate ticker consistency + remaining quantities
    for (const alloc of allocations) {
      const qty = Number(alloc.quantity);
      if (!alloc.buyTradeId || !Number.isFinite(qty) || qty <= 0) {
        return NextResponse.json(
          { ok: false, error: 'Each allocation must have buyTradeId and quantity > 0' },
          { status: 400 },
        );
      }

      const buy = buys.find((b) => b.id === alloc.buyTradeId)!;

      // All allocations must be for same ticker as the sell
      if (buy.ticker !== sellTrade.ticker) {
        return NextResponse.json(
          { ok: false, error: 'All allocations must be for buys of the same ticker as the sell' },
          { status: 400 },
        );
      }

      // Check remaining buy quantity
      const alreadyMatchedBuyQty = buy.buyMatches.reduce(
        (sum, m) => sum + Number(m.quantity),
        0,
      );
      const buyRemaining = Number(buy.quantity) - alreadyMatchedBuyQty;

      if (qty - buyRemaining > 1e-9) {
        return NextResponse.json(
          {
            ok: false,
            error: `Allocation for buyTradeId ${buy.id} exceeds remaining quantity (${buyRemaining}).`,
          },
          { status: 400 },
        );
      }
    }

    // All good -> create LotMatch records in a transaction
    await prisma.$transaction(
      allocations.map((alloc) =>
        prisma.lotMatch.create({
          data: {
            buyTradeId: alloc.buyTradeId,
            sellTradeId,
            quantity: Number(alloc.quantity),
          },
        }),
      ),
    );

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error: any) {
    console.error('POST /api/lot-matches error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
