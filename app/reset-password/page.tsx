'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError('Reset token is missing. Please request a new reset link.');
      return;
    }

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Unable to reset password');
        setLoading(false);
        return;
      }

      setSuccess('Your password has been reset. You can log in now.');
    } catch (err: any) {
      setError(err.message ?? 'Unable to reset password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-black w-full">
      <div className="w-full max-w-sm border border-zinc-800 rounded-lg shadow-sm bg-zinc-900 p-6 space-y-4">
        <h1 className="text-xl font-semibold text-center text-white">Reset password</h1>

        {error && (
          <div className="text-xs text-red-400 border border-red-900 bg-red-900/20 rounded px-2 py-1">
            {error}
          </div>
        )}

        {success ? (
          <div className="space-y-3">
            <p className="text-sm text-green-300 text-center">{success}</p>
            <button
              type="button"
              onClick={() => router.push('/login')}
              className="w-full text-xs py-1.5 rounded-md border border-zinc-700 text-gray-300 hover:bg-zinc-800"
            >
              Back to login
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1 text-sm">
              <label className="block text-gray-400" htmlFor="new-password">
                New password
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1 text-sm">
              <label className="block text-gray-400" htmlFor="confirm-password">
                Confirm password
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-1.5 rounded-md bg-white text-black text-sm font-medium hover:bg-gray-200 disabled:opacity-60"
            >
              {loading ? 'Resetting…' : 'Reset password'}
            </button>
          </form>
        )}

        {!success && (
          <div className="pt-2 border-t border-zinc-800 mt-2">
            <button
              type="button"
              onClick={() => router.push('/login')}
              className="w-full text-xs py-1.5 rounded-md border border-zinc-700 text-gray-300 hover:bg-zinc-800"
            >
              Back to login
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
