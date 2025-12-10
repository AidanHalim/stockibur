import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return new NextResponse('Unauthorized', { status: 401 });

    const body = await req.json();
    const { unit } = body;

    if (unit !== 'lots' && unit !== 'shares') {
      return NextResponse.json({ ok: false, error: 'Invalid unit' }, { status: 400 });
    }

    await prisma.user.update({
      where: { id: userId },
      data: { preferredUnit: unit },
    });

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('Update preference error:', error);
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
}