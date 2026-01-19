'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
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
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: username, password }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Login failed');
        setLoading(false);
        return;
      }

      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message ?? 'Login failed');
      setLoading(false);
    }
  }

  return (
    // CHANGE: Changed <main> to <div> to avoid nested <main> tags
    <div className="min-h-screen flex items-center justify-center px-4 bg-black w-full">
      <div className="w-full max-w-sm border border-zinc-800 rounded-lg shadow-sm bg-zinc-900 p-6 space-y-4">
        <h1 className="text-xl font-semibold text-center text-white">Log in</h1>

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
              autoComplete="current-password"
              className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => router.push('/forgot-password')}
                className="text-xs text-gray-400 hover:text-gray-200"
              >
                Forgot password?
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-1.5 rounded-md bg-white text-black text-sm font-medium hover:bg-gray-200 disabled:opacity-60"
          >
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <div className="pt-2 border-t border-zinc-800 mt-2">
          <p className="text-[11px] text-gray-500 text-center mb-2">
            Don&apos;t have an account yet?
          </p>
          <button
            type="button"
            onClick={() => router.push('/register')}
            className="w-full text-xs py-1.5 rounded-md border border-zinc-700 text-gray-300 hover:bg-zinc-800"
          >
            Create an account
          </button>
        </div>
      </div>
    </div>
  );
}
