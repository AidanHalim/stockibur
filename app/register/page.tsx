'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function RegisterPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Registration failed');
        setLoading(false);
        return;
      }

      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message ?? 'Registration failed');
      setLoading(false);
    }
  }

  return (
    // CHANGE: Changed <main> to <div>
    <div className="min-h-screen flex items-center justify-center px-4 bg-black w-full">
      <div className="w-full max-w-sm border border-zinc-800 rounded-lg shadow-sm bg-zinc-900 p-6 space-y-4">
        <h1 className="text-xl font-semibold text-center text-white">Create account</h1>

        {error && (
          <div className="text-xs text-red-400 border border-red-900 bg-red-900/20 rounded px-2 py-1">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1 text-sm">
            <label className="block text-gray-400" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1 text-sm">
            <label className="block text-gray-400" htmlFor="password">
              Password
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

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-1.5 rounded-md bg-white text-black text-sm font-medium hover:bg-gray-200 disabled:opacity-60"
          >
            {loading ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="text-[11px] text-gray-500 text-center">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="text-white underline hover:text-gray-300"
          >
            Log in
          </button>
        </p>
      </div>
    </div>
  );
}
