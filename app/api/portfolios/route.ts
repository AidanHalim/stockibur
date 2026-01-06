import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
    const userId = await getCurrentUserId();
    if (!userId) return new NextResponse('Unauthorized', { status: 401 });

    const portfolios = await prisma.portfolio.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' }
    });

    return NextResponse.json(portfolios);
}

export async function POST(req: Request) {
    // Logic to create new portfolio
    const userId = await getCurrentUserId();
    if (!userId) return new NextResponse('Unauthorized', { status: 401 });

    const { name } = await req.json();

    const portfolio = await prisma.portfolio.create({
        data: { userId, name }
    });

    return NextResponse.json(portfolio);
}
