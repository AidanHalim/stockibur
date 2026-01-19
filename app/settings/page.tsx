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
        select: { email: true, email_address: true },
    });

    return (
        <div className="min-h-screen px-4 py-6 max-w-3xl mx-auto space-y-6 text-foreground">
            <h1 className="text-2xl font-semibold">Settings</h1>

            <section className="border border-border rounded-lg bg-card p-4 shadow-sm space-y-4">
                <SettingsClient
                    initialUsername={user?.email ?? ''}
                    initialEmailAddress={user?.email_address ?? ''}
                />
            </section>
        </div>
    );
}
