import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

// GET /api/trades -> list trades (optionally filter by ticker and portfolio)
export async function GET(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(req.url);
    const ticker = url.searchParams.get('ticker') ?? undefined;
    const portfolioId = url.searchParams.get('portfolioId');

    // Build filter object
    const where: any = {
      userId,
      ...(ticker && { ticker: ticker.toUpperCase() }),
    };

    // Filter by portfolio if a specific ID is provided
    // If portfolioId is missing or 'all', we return all trades for the user
    if (portfolioId && portfolioId !== 'all' && portfolioId !== 'null') {
      where.portfolioId = portfolioId;
    }

    const trades = await prisma.trade.findMany({
      where,
      orderBy: {
        datetime: 'desc',
      },
    });

    return NextResponse.json(trades);
  } catch (error: any) {
    console.error('GET /api/trades error:', error);
    return NextResponse.json(
        { ok: false, error: error.message ?? 'Unknown error' },
        { status: 500 },
    );
  }
}

// POST /api/trades -> create a BUY or simple SELL trade
export async function POST(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { ticker, side, quantity, price, date, fees, notes, broker, portfolioId } = body;

    // Basic validation
    if (!ticker || !side || quantity == null || price == null || !date) {
      return NextResponse.json(
          { ok: false, error: 'ticker, side, quantity, price, date are required' },
          { status: 400 },
      );
    }

    if (side !== 'BUY' && side !== 'SELL') {
      return NextResponse.json(
          { ok: false, error: "side must be 'BUY' or 'SELL'" },
          { status: 400 },
      );
    }

    // Determine the target portfolio
    let targetPortfolioId = portfolioId;

    // If no specific portfolio selected (e.g. 'all' or null), default to the user's first portfolio
    if (!targetPortfolioId || targetPortfolioId === 'all' || targetPortfolioId === 'null') {
      const defaultPortfolio = await prisma.portfolio.findFirst({
        where: { userId },
        orderBy: { createdAt: 'asc' }, // Usually "Main Portfolio"
      });

      if (defaultPortfolio) {
        targetPortfolioId = defaultPortfolio.id;
      } else {
        // Fallback: Create "Main Portfolio" if it somehow doesn't exist (self-healing)
        const newPortfolio = await prisma.portfolio.create({
          data: {
            userId,
            name: 'Main Portfolio',
          },
        });
        targetPortfolioId = newPortfolio.id;
      }
    }

    const trade = await prisma.trade.create({
      data: {
        userId,
        ticker: String(ticker).toUpperCase(),
        side,
        quantity: Number(quantity),
        price: Number(price),
        datetime: new Date(date), // expect YYYY-MM-DD string
        fees: fees != null ? Number(fees) : null,
        notes: notes ? String(notes) : null,
        broker: broker ? String(broker) : null,
        // Ensure we pass a valid string ID, satisfying the NOT NULL constraint
        portfolioId: String(targetPortfolioId),
      },
    });

    return NextResponse.json({ ok: true, trade }, { status: 201 });
  } catch (error: any) {
    console.error('POST /api/trades error:', error);
    return NextResponse.json(
        { ok: false, error: error.message ?? 'Unknown error' },
        { status: 500 },
    );
  }
}