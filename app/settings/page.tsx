// app/settings/page.tsx
import { redirect } from 'next/navigation';
import { getCurrentUserId } from '@/lib/auth';
import { prisma } from '@/lib/db';
import SettingsClient from '@/components/SettingsClient';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const userId = await getCurrentUserId();
  if (!userId) {
    redirect('/login');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true },
  });

  return (
    <main className="min-h-screen px-4 py-6 max-w-3xl mx-auto space-y-6 text-white">
      <h1 className="text-2xl font-semibold">Settings</h1>

      {/* Changed bg-white to bg-zinc-900 and border colors */}
      <section className="border border-zinc-800 rounded-lg bg-zinc-900 p-4 shadow-sm space-y-4">
        <SettingsClient initialUsername={user?.email ?? ''} />
      </section>
    </main>
  );
}