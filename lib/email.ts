import nodemailer from 'nodemailer';

type MailPayload = {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  from?: string;
};

function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function getAppBaseUrl(): string {
  return process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
}

export function createGmailTransport() {
  const user = getRequiredEnv('GMAIL_SMTP_USER');
  const pass = getRequiredEnv('GMAIL_SMTP_PASS');

  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user,
      pass,
    },
  });
}

export async function sendGmailMail({ to, subject, text, html, from }: MailPayload) {
  const transporter = createGmailTransport();
  const fallbackFrom = process.env.GMAIL_SMTP_FROM ?? getRequiredEnv('GMAIL_SMTP_USER');

  return transporter.sendMail({
    from: from ?? fallbackFrom,
    to,
    subject,
    text,
    html,
  });
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const baseUrl = getAppBaseUrl();
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  const subject = 'Reset your password';
  const text = `You requested a password reset. Use the link below to set a new password:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`;
  const html = `
    <p>You requested a password reset. Use the link below to set a new password:</p>
    <p><a href="${resetUrl}">${resetUrl}</a></p>
    <p>If you did not request this, you can ignore this email.</p>
  `;

  return sendGmailMail({ to: email, subject, text, html });
}
