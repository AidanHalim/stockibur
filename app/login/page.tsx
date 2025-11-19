// app/login/page.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState(''); // treating as username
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
        body: JSON.stringify({ email: username, password }), // still "email" in API
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Login failed');
        setLoading(false);
        return;
      }

      // For now always go to dashboard
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message ?? 'Login failed');
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm border rounded-lg shadow-sm bg-white p-6 space-y-4">
        <h1 className="text-xl font-semibold text-center text-black">Log in</h1>

        {error && (
          <div className="text-xs text-red-600 border border-red-200 bg-red-50 rounded px-2 py-1">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1 text-sm">
            <label className="block text-gray-700" htmlFor="username">
              Username
            </label>
            <input
              id="username"
              type="text"
              autoComplete="username"
              className="w-full border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500 text-black"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1 text-sm">
            <label className="block text-gray-700" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className="w-full border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500 text-black"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 py-1.5 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60"
          >
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <div className="pt-2 border-t border-gray-200 mt-2">
          <p className="text-[11px] text-gray-600 text-center mb-2">
            Don&apos;t have an account yet?
          </p>
          <button
            type="button"
            onClick={() => router.push('/register')}
            className="w-full text-xs py-1.5 rounded-md border border-slate-300 text-slate-800 hover:bg-slate-100"
          >
            Create an account
          </button>
        </div>
      </div>
    </main>
  );
}
