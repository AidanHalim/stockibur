import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return new NextResponse('Unauthorized', { status: 401 });

    const body = await req.json();
    const { unit, showDecimals, theme } = body;

    const data: any = {};

    // Unit Logic
    if (unit !== undefined) {
      if (unit !== 'lots' && unit !== 'shares') {
        return NextResponse.json({ ok: false, error: 'Invalid unit' }, { status: 400 });
      }
      data.preferredUnit = unit;
    }

    // Decimals Logic
    if (showDecimals !== undefined) {
      data.showDecimals = Boolean(showDecimals);
    }

    // Theme Logic (NEW)
    if (theme !== undefined) {
      if (theme !== 'light' && theme !== 'dark') {
        return NextResponse.json({ ok: false, error: 'Invalid theme' }, { status: 400 });
      }
      data.theme = theme;
    }

    if (Object.keys(data).length > 0) {
      await prisma.user.update({
        where: { id: userId },
        data,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('Update preference error:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}