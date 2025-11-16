// app/api/export/trades/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { ensureDefaultUser, DEFAULT_USER_ID } from '@/lib/users';

export async function GET() {
  try {
    await ensureDefaultUser();

    const trades = await prisma.trade.findMany({
      where: { userId: DEFAULT_USER_ID },
      orderBy: { datetime: 'asc' },
    });

    const headers = [
      'id',
      'ticker',
      'side',
      'quantity',
      'price',
      'datetime',
      'fees',
      'notes',
    ];

    const lines = [headers.join(',')];

    for (const t of trades) {
      const row = [
        t.id,
        t.ticker,
        t.side,
        t.quantity.toString(),
        t.price.toString(),
        t.datetime.toISOString(),
        t.fees != null ? t.fees.toString() : '',
        t.notes ? t.notes.replace(/"/g, '""') : '',
      ];

      // very simple CSV escaping: wrap each field in quotes
      const csvRow = row.map((field) => `"${field}"`).join(',');
      lines.push(csvRow);
    }

    const csv = lines.join('\n');
    const dateStr = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="trades-${dateStr}.csv"`,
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
