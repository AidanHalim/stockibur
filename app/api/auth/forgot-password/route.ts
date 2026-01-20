import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { prisma } from '@/lib/db';
import { sendPasswordResetEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const { email } = await req.json();

    if (!email || typeof email !== 'string') {
      return NextResponse.json(
          { ok: false, error: 'Email is required' },
          { status: 400 },
      );
    }

    const emailNorm = email.trim().toLowerCase();

    // Look up by emailAddress instead of email
    const user = await prisma.user.findFirst({
      where: { emailAddress: emailNorm },
    });

    if (user && user.emailAddress) {
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 1000 * 60 * 60); // 1 hour

      await prisma.passwordResetToken.create({
        data: {
          token,
          expiresAt,
          userId: user.id,
        },
      });

      await sendPasswordResetEmail(user.emailAddress, token);
    }

    // Always return ok to avoid leaking whether the email exists
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('POST /api/auth/forgot-password error:', err);
    return NextResponse.json(
        { ok: false, error: err.message ?? 'Unknown error' },
        { status: 500 },
    );
  }
}
