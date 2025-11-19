// app/page.tsx
import { getCurrentUserId } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const userId = await getCurrentUserId();

  if (userId) {
    redirect('/dashboard');
  }

  redirect('/login');
}
