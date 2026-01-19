'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export default function ResetPasswordPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!token) {
      setError('Reset token is missing.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Failed to reset password.');
        setLoading(false);
        return;
      }

      setSuccess('Password updated. You can log in now.');
      setLoading(false);
    } catch (err: any) {
      setError(err.message ?? 'Failed to reset password.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-black w-full">
      <div className="w-full max-w-sm border border-zinc-800 rounded-lg shadow-sm bg-zinc-900 p-6 space-y-4">
        <h1 className="text-xl font-semibold text-center text-white">Reset Password</h1>

        <p className="text-xs text-gray-400 text-center">
          Enter a new password for your account.
        </p>

        {error && (
          <div className="text-xs text-red-400 border border-red-900 bg-red-900/20 rounded px-2 py-1">
            {error}
          </div>
        )}
        {success && (
          <div className="text-xs text-green-400 border border-green-900 bg-green-900/20 rounded px-2 py-1">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1 text-sm">
            <label className="block text-gray-400" htmlFor="password">
              New password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1 text-sm">
            <label className="block text-gray-400" htmlFor="confirmPassword">
              Confirm new password
            </label>
            <input
              id="confirmPassword"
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
            {loading ? 'Updating…' : 'Reset password'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => router.push('/login')}
          className="w-full text-xs py-1.5 rounded-md border border-zinc-700 text-gray-300 hover:bg-zinc-800"
        >
          Back to login
        </button>
      </div>
    </div>
  );
}
