// components/SettingsClient.tsx
'use client';

import { useState } from 'react';

type Props = {
  initialUsername: string;
};

export default function SettingsClient({ initialUsername }: Props) {
  // ---- username state ----
  const [username, setUsername] = useState(initialUsername);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);
  const [usernameLoading, setUsernameLoading] = useState(false);

  // ---- password state ----
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);

  async function handleUsernameSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUsernameError(null);
    setUsernameSuccess(null);
    setUsernameLoading(true);

    try {
      const res = await fetch('/api/auth/change-username', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newUsername: username }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setUsernameError(data.error ?? 'Failed to change username');
        setUsernameLoading(false);
        return;
      }

      setUsernameSuccess('Username updated successfully.');
      if (data.username) {
        setUsername(data.username);
      }
      setUsernameLoading(false);
    } catch (err: any) {
      setUsernameError(err.message ?? 'Failed to change username');
      setUsernameLoading(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match');
      return;
    }

    setPasswordLoading(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPasswordError(data.error ?? 'Failed to change password');
        setPasswordLoading(false);
        return;
      }

      setPasswordSuccess('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordLoading(false);
    } catch (err: any) {
      setPasswordError(err.message ?? 'Failed to change password');
      setPasswordLoading(false);
    }
  }

  return (
    <div className="space-y-6 text-sm">
      {/* Change username */}
      <div className="space-y-3">
        <h2 className="text-lg font-medium text-black">Change username</h2>

        {usernameError && (
          <div className="text-xs text-red-600 border border-red-200 bg-red-50 rounded px-2 py-1">
            {usernameError}
          </div>
        )}
        {usernameSuccess && (
          <div className="text-xs text-green-700 border border-green-200 bg-green-50 rounded px-2 py-1">
            {usernameSuccess}
          </div>
        )}

        <form onSubmit={handleUsernameSubmit} className="space-y-3">
          <div className="space-y-1">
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

          <button
            type="submit"
            disabled={usernameLoading}
            className="mt-1 px-4 py-1.5 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60"
          >
            {usernameLoading ? 'Saving…' : 'Update username'}
          </button>
        </form>
      </div>

      <hr className="border-gray-200" />

      {/* Change password */}
      <div className="space-y-3">
        <h2 className="text-lg font-medium text-black">Change password</h2>

        {passwordError && (
          <div className="text-xs text-red-600 border border-red-200 bg-red-50 rounded px-2 py-1">
            {passwordError}
          </div>
        )}
        {passwordSuccess && (
          <div className="text-xs text-green-700 border border-green-200 bg-green-50 rounded px-2 py-1">
            {passwordSuccess}
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="block text-gray-700" htmlFor="currentPassword">
              Current password
            </label>
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              className="w-full border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500 text-black"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <label className="block text-gray-700" htmlFor="newPassword">
              New password
            </label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              className="w-full border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500 text-black"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <label className="block text-gray-700" htmlFor="confirmPassword">
              Confirm new password
            </label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              className="w-full border rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-500 text-black"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            disabled={passwordLoading}
            className="mt-1 px-4 py-1.5 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-60"
          >
            {passwordLoading ? 'Saving…' : 'Update password'}
          </button>
        </form>
      </div>
    </div>
  );
}
