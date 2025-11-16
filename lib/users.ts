// lib/users.ts
import { prisma } from '@/lib/db';

export const DEFAULT_USER_ID = 'user_default';

export async function ensureDefaultUser() {
  let user = await prisma.user.findUnique({
    where: { id: DEFAULT_USER_ID },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        id: DEFAULT_USER_ID,
        email: 'client@example.com',
        passwordHash: 'dev-placeholder',
      },
    });
  }

  return user;
}
