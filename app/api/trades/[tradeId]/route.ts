import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

type Context = {
  params: Promise<{ tradeId: string }>;
};

// GET /api/trades/[tradeId] -> Fetch details with relations
export async function GET(req: Request, context: Context) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { tradeId } = await context.params;

    const trade = await prisma.trade.findUnique({
      where: { id: tradeId },
      include: {
        // If this is a BUY, get the sells that used it
        buyMatches: {
          include: {
            sellTrade: true,
          },
        },
        // If this is a SELL, get the buys it used
        sellMatches: {
          include: {
            buyTrade: true,
          },
        },
      },
    });

    if (!trade || trade.userId !== userId) {
      return NextResponse.json({ ok: false, error: 'Trade not found' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, trade });
  } catch (error: any) {
    console.error('GET trade error:', error);
    return NextResponse.json(
      { ok: false, error: error.message || 'Failed to fetch trade' },
      { status: 500 }
    );
  }
}

// DELETE /api/trades/[tradeId]
export async function DELETE(req: Request, context: Context) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { tradeId } = await context.params;

    const trade = await prisma.trade.findUnique({
      where: { id: tradeId },
      include: {
        buyMatches: true,
        sellMatches: true,
      },
    });

    if (!trade || trade.userId !== userId) {
      return NextResponse.json({ ok: false, error: 'Trade not found' }, { status: 404 });
    }

    // Block deletion of BUY trades that are in use
    if (trade.side === 'BUY' && trade.buyMatches.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Cannot delete this Buy trade because it has associated Sells. Please delete the Sell trades first.',
        },
        { status: 400 }
      );
    }

    // Cascade delete for SELL trades (clean up matches)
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
    return NextResponse.json(
      { ok: false, error: error.message || 'Failed to delete trade' },
      { status: 500 }
    );
  }
}

// PATCH /api/trades/[tradeId]
export async function PATCH(req: Request, context: Context) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { tradeId } = await context.params;
    const body = await req.json();
    const { price, date, fees, notes, quantity } = body;

    // 1. Fetch detailed trade info including all relationships needed for validation
    const existing = await prisma.trade.findUnique({
      where: { id: tradeId },
      include: {
        // If BUY: we need to know how much was sold (buyMatches)
        buyMatches: true,
        // If SELL: we need to know the source buys to check their OTHER usage
        sellMatches: {
          include: {
            buyTrade: {
              include: {
                buyMatches: true, // Needed to calculate total usage of the source buy
              },
            },
          },
          orderBy: { quantity: 'desc' }, // Order for deterministic reduction if needed
        },
      },
    });

    if (!existing || existing.userId !== userId) {
      return NextResponse.json({ ok: false, error: 'Trade not found' }, { status: 404 });
    }

    // We wrap everything in a transaction to ensure data integrity
    await prisma.$transaction(async (tx) => {
      // --- HANDLE DATE CHANGES (TIMELINE VALIDATION) ---
      if (date) {
        const newDate = new Date(date); // YYYY-MM-DD -> UTC Midnight
        
        if (existing.side === 'BUY') {
          // A BUY cannot move to AFTER any of its Sells
          // We need to fetch the sells because existing.buyMatches only has IDs in the basic fetch
          // Actually we need to include sellTrade relations in the fetch above if we want to check dates easily.
          // Let's fetch the relations now if we didn't.
          const detailedBuy = await tx.trade.findUnique({
             where: { id: tradeId },
             include: { buyMatches: { include: { sellTrade: true } } }
          });
          
          if (detailedBuy) {
            for (const match of detailedBuy.buyMatches) {
              const sellDate = new Date(match.sellTrade.datetime);
              if (newDate > sellDate) {
                throw new Error(
                  `Cannot move Buy date to ${newDate.toLocaleDateString()} because it has already been sold on ${sellDate.toLocaleDateString()}. The Buy must happen before the Sell.`
                );
              }
            }
          }
        } else {
          // A SELL cannot move to BEFORE any of its Buys
          for (const match of existing.sellMatches) {
            const buyDate = new Date(match.buyTrade.datetime);
            if (newDate < buyDate) {
              throw new Error(
                `Cannot move Sell date to ${newDate.toLocaleDateString()} because the matching Buy happened on ${buyDate.toLocaleDateString()}. The Sell must happen after the Buy.`
              );
            }
          }
        }
      }

      // --- HANDLE QUANTITY CHANGES ---
      if (quantity !== undefined && Number(quantity) !== existing.quantity) {
        const newQty = Number(quantity);
        if (newQty <= 0) throw new Error('Quantity must be positive');

        if (existing.side === 'BUY') {
          // CONSTRAINT: Can only decrease down to the amount already sold
          const totalSold = existing.buyMatches.reduce((sum, m) => sum + m.quantity, 0);
          
          if (newQty < totalSold - 0.000001) {
            throw new Error(
              `Cannot decrease quantity to ${newQty}. You have already sold ${totalSold} lots from this buy. Delete the Sell trades first if you need to reduce further.`
            );
          }
        } else {
          // EXISTING SIDE === 'SELL'
          const currentQty = existing.quantity;
          const delta = newQty - currentQty;

          if (delta < 0) {
            // DECREASING SELL QUANTITY
            let amountToRemove = Math.abs(delta);
            
            for (const match of existing.sellMatches) {
              if (amountToRemove <= 0.000001) break;

              if (match.quantity > amountToRemove) {
                await tx.lotMatch.update({
                  where: { id: match.id },
                  data: { quantity: match.quantity - amountToRemove },
                });
                amountToRemove = 0;
              } else {
                await tx.lotMatch.delete({ where: { id: match.id } });
                amountToRemove -= match.quantity;
              }
            }
            
            if (amountToRemove > 0.000001) {
              throw new Error('Data integrity error: Could not find enough matched lots to reduce.');
            }

          } else {
            // INCREASING SELL QUANTITY
            let amountToAdd = delta;

            for (const match of existing.sellMatches) {
              if (amountToAdd <= 0.000001) break;

              const buy = match.buyTrade;
              const totalUsed = buy.buyMatches.reduce((sum, m) => sum + m.quantity, 0);
              const remaining = buy.quantity - totalUsed;

              if (remaining > 0) {
                const addHere = Math.min(amountToAdd, remaining);
                await tx.lotMatch.update({
                  where: { id: match.id },
                  data: { quantity: match.quantity + addHere },
                });
                amountToAdd -= addHere;
              }
            }

            if (amountToAdd > 0.000001) {
              throw new Error(
                `Cannot increase quantity by ${delta}. The buy lots you originally allocated to do not have enough remaining shares. Please create a new Sell trade to allocate from different lots.`
              );
            }
          }
        }
        
        await tx.trade.update({
          where: { id: tradeId },
          data: { quantity: newQty },
        });
      }

      // --- HANDLE OTHER FIELDS ---
      if (price !== undefined || date || fees !== undefined || notes !== undefined) {
        await tx.trade.update({
          where: { id: tradeId },
          data: {
            ...(price !== undefined && { price: Number(price) }),
            ...(date && { datetime: new Date(date) }),
            ...(fees !== undefined && { fees: Number(fees) }),
            ...(notes !== undefined && { notes: String(notes) }),
          },
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('PATCH trade error:', error);
    return NextResponse.json(
      { ok: false, error: error.message || 'Failed to update trade' },
      { status: 500 }
    );
  }
}