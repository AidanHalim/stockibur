import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ portfolioId: string }> },
) {
  const userId = await getCurrentUserId();
  if (!userId) return new NextResponse('Unauthorized', { status: 401 });

  const { portfolioId } = await params;
  const { name } = await req.json();

  if (!name || typeof name !== 'string' || !name.trim()) {
    return NextResponse.json({ ok: false, error: 'Name is required.' }, { status: 400 });
  }

  const portfolio = await prisma.portfolio.findFirst({
    where: { id: portfolioId, userId },
  });

  if (!portfolio) {
    return NextResponse.json({ ok: false, error: 'Portfolio not found.' }, { status: 404 });
  }

  const updated = await prisma.portfolio.update({
    where: { id: portfolioId },
    data: { name: name.trim() },
  });

  return NextResponse.json({ ok: true, portfolio: updated });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ portfolioId: string }> },
) {
  const userId = await getCurrentUserId();
  if (!userId) return new NextResponse('Unauthorized', { status: 401 });

  const { portfolioId } = await params;

  const portfolio = await prisma.portfolio.findFirst({
    where: { id: portfolioId, userId },
  });

  if (!portfolio) {
    return NextResponse.json({ ok: false, error: 'Portfolio not found.' }, { status: 404 });
  }

  const portfolioCount = await prisma.portfolio.count({ where: { userId } });
  if (portfolioCount <= 1) {
    return NextResponse.json(
      { ok: false, error: 'At least one portfolio is required.' },
      { status: 400 },
    );
  }

  await prisma.portfolio.delete({ where: { id: portfolioId } });

  return NextResponse.json({ ok: true });
}
