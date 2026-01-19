import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/db';

function getBaseUrl() {
  return process.env.APP_BASE_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
}

export async function POST(req: Request) {
  try {
    const { emailAddress } = await req.json();

    if (!emailAddress || typeof emailAddress !== 'string') {
      return NextResponse.json(
        { ok: false, error: 'Email address is required' },
        { status: 400 },
      );
    }

    const normalized = emailAddress.trim().toLowerCase();
    if (!normalized) {
      return NextResponse.json(
        { ok: false, error: 'Email address is required' },
        { status: 400 },
      );
    }

    const user = await prisma.user.findUnique({
      where: { emailAddress: normalized },
      select: { id: true, emailAddress: true },
    });

    if (!user?.emailAddress) {
      return NextResponse.json({ ok: true });
    }

    const secret = process.env.APP_SECRET;
    if (!secret) {
      return NextResponse.json(
        { ok: false, error: 'APP_SECRET is not set' },
        { status: 500 },
      );
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    const resendFrom = process.env.RESEND_FROM;
    if (!resendApiKey || !resendFrom) {
      return NextResponse.json(
        { ok: false, error: 'RESEND_API_KEY or RESEND_FROM is not set' },
        { status: 500 },
      );
    }

    const token = jwt.sign({ userId: user.id, purpose: 'password-reset' }, secret, {
      expiresIn: '1h',
    });

    const resetUrl = `${getBaseUrl()}/reset-password?token=${token}`;
    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: resendFrom,
        to: user.emailAddress,
        subject: 'Reset your Stock Calibur password',
        html: `
          <p>We received a request to reset your password.</p>
          <p><a href="${resetUrl}">Reset your password</a></p>
          <p>If you did not request this, you can ignore this email.</p>
        `,
      }),
    });

    if (!resendResponse.ok) {
      const errorText = await resendResponse.text();
      throw new Error(errorText || 'Failed to send reset email.');
    }

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error('POST /api/auth/forgot-password error:', err);
    return NextResponse.json(
      { ok: false, error: err.message ?? 'Unknown error' },
      { status: 500 },
    );
  }
}
