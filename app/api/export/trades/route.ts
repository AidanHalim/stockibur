// app/api/export/trades/route.ts
import { prisma } from '@/lib/db';
import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized' },
        { status: 401 },
      );
    }

    const url = new URL(req.url);
    const format = (url.searchParams.get('format') ?? 'csv').toLowerCase();

    const trades = await prisma.trade.findMany({
      where: { userId },
      orderBy: { datetime: 'asc' },
    });

    if (format === 'json') {
      return NextResponse.json({ ok: true, trades });
    }

    // Default: CSV
    const header = [
      'id',
      'datetime',
      'ticker',
      'side',
      'quantity',
      'price',
      'fees',
      'notes',
    ];

    const rows = trades.map((t) => [
      t.id,
      t.datetime.toISOString(),
      t.ticker,
      t.side,
      t.quantity,
      t.price,
      t.fees ?? '',
      (t.notes ?? '').replace(/"/g, '""'),
    ]);

    const csvLines = [
      header.join(','),
      ...rows.map((r) =>
        r
          .map((v) =>
            typeof v === 'string' && v.includes(',')
              ? `"${v}"`
              : String(v),
          )
          .join(','),
      ),
    ];

    const csv = csvLines.join('\n');

    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="trades.csv"',
      },
    });
  } catch (error: any) {
    console.error('GET /api/export/trades error:', error);
    return NextResponse.json(
      { ok: false, error: error.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
