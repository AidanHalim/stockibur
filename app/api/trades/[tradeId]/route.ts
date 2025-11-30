import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

type Context = {
  params: Promise<{ tradeId: string }>;
};

// GET /api/trades/[tradeId] -> Fetch details
export async function GET(req: Request, context: Context) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const { tradeId } = await context.params;

    const trade = await prisma.trade.findUnique({
      where: { id: tradeId },
      include: {
        buyMatches: { include: { sellTrade: true } },
        sellMatches: { include: { buyTrade: true } },
      },
    });

    if (!trade || trade.userId !== userId) {
      return NextResponse.json({ ok: false, error: 'Trade not found' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, trade });
  } catch (error: any) {
    console.error('GET trade error:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

// DELETE /api/trades/[tradeId]
export async function DELETE(req: Request, context: Context) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const { tradeId } = await context.params;

    const trade = await prisma.trade.findUnique({
      where: { id: tradeId },
      include: { buyMatches: true, sellMatches: true },
    });

    if (!trade || trade.userId !== userId) {
      return NextResponse.json({ ok: false, error: 'Trade not found' }, { status: 404 });
    }

    if (trade.side === 'BUY' && trade.buyMatches.length > 0) {
      return NextResponse.json(
        { ok: false, error: 'Cannot delete this Buy trade because it has associated Sells. Please delete the Sell trades first.' },
        { status: 400 }
      );
    }

    if (trade.side === 'SELL') {
      await prisma.$transaction([
        prisma.lotMatch.deleteMany({ where: { sellTradeId: tradeId } }),
        prisma.trade.delete({ where: { id: tradeId } }),
      ]);
    } else {
      await prisma.trade.delete({ where: { id: tradeId } });
    }

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('DELETE trade error:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}

// PATCH /api/trades/[tradeId]
export async function PATCH(req: Request, context: Context) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

    const { tradeId } = await context.params;
    const body = await req.json();
    const { price, date, fees, notes, quantity, broker } = body; // Added broker

    const existing = await prisma.trade.findUnique({
      where: { id: tradeId },
      include: {
        buyMatches: { include: { sellTrade: true } },
        sellMatches: {
          include: {
            buyTrade: { include: { buyMatches: true } },
          },
          orderBy: { quantity: 'desc' },
        },
      },
    });

    if (!existing || existing.userId !== userId) {
      return NextResponse.json({ ok: false, error: 'Trade not found' }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      // Date Validation
      if (date) {
        const newDate = new Date(date);
        if (existing.side === 'BUY') {
          for (const match of existing.buyMatches) {
            const sellDate = new Date(match.sellTrade.datetime);
            if (newDate > sellDate) throw new Error(`Cannot move Buy date after Sell date (${sellDate.toLocaleDateString()}).`);
          }
        } else {
          for (const match of existing.sellMatches) {
            const buyDate = new Date(match.buyTrade.datetime);
            if (newDate < buyDate) throw new Error(`Cannot move Sell date before Buy date (${buyDate.toLocaleDateString()}).`);
          }
        }
      }

      // Quantity Logic
      if (quantity !== undefined && Number(quantity) !== existing.quantity) {
        const newQty = Number(quantity);
        if (newQty <= 0) throw new Error('Quantity must be positive');

        if (existing.side === 'BUY') {
          const totalSold = existing.buyMatches.reduce((sum, m) => sum + m.quantity, 0);
          if (newQty < totalSold - 0.000001) throw new Error(`Cannot decrease quantity below sold amount (${totalSold}).`);
        } else {
          const currentQty = existing.quantity;
          const delta = newQty - currentQty;

          if (delta < 0) {
            let amountToRemove = Math.abs(delta);
            for (const match of existing.sellMatches) {
              if (amountToRemove <= 0.000001) break;
              if (match.quantity > amountToRemove) {
                await tx.lotMatch.update({ where: { id: match.id }, data: { quantity: match.quantity - amountToRemove } });
                amountToRemove = 0;
              } else {
                await tx.lotMatch.delete({ where: { id: match.id } });
                amountToRemove -= match.quantity;
              }
            }
            if (amountToRemove > 0.000001) throw new Error('Data integrity error: Could not find enough matched lots to reduce.');
          } else {
            let amountToAdd = delta;
            for (const match of existing.sellMatches) {
              if (amountToAdd <= 0.000001) break;
              const buy = match.buyTrade;
              const totalUsed = buy.buyMatches.reduce((sum, m) => sum + m.quantity, 0);
              const remaining = buy.quantity - totalUsed;
              if (remaining > 0) {
                const addHere = Math.min(amountToAdd, remaining);
                await tx.lotMatch.update({ where: { id: match.id }, data: { quantity: match.quantity + addHere } });
                amountToAdd -= addHere;
              }
            }
            if (amountToAdd > 0.000001) throw new Error(`Cannot increase quantity. Original buy lots are exhausted.`);
          }
        }
        await tx.trade.update({ where: { id: tradeId }, data: { quantity: newQty } });
      }

      // Update basic fields including Broker
      if (price !== undefined || date || fees !== undefined || notes !== undefined || broker !== undefined) {
        await tx.trade.update({
          where: { id: tradeId },
          data: {
            ...(price !== undefined && { price: Number(price) }),
            ...(date && { datetime: new Date(date) }),
            ...(fees !== undefined && { fees: Number(fees) }),
            ...(notes !== undefined && { notes: String(notes) }),
            ...(broker !== undefined && { broker: String(broker) }), // Update Broker
          },
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('PATCH trade error:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}