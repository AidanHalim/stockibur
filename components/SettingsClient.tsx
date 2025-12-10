'use client';

import { useState } from 'react';
import { useUnit } from '@/components/UnitContext'; // Import hook

type Props = {
  initialUsername: string;
};

export default function SettingsClient({ initialUsername }: Props) {
  // ... existing username/password state ...
  const [username, setUsername] = useState(initialUsername);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);
  const [usernameLoading, setUsernameLoading] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [csvLoading, setCsvLoading] = useState(false);
  const [excelLoading, setExcelLoading] = useState(false);

  // USE GLOBAL UNIT CONTEXT
  const { unit, setUnit } = useUnit();

  // ... existing handlers (handleUsernameSubmit, handlePasswordSubmit, Exports) ...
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

  const handleExportCsv = () => {
    setCsvLoading(true);
    window.location.href = '/api/export/csv';
    setTimeout(() => setCsvLoading(false), 2000);
  };

  const handleExportExcel = () => {
    setExcelLoading(true);
    window.location.href = '/api/export/excel';
    setTimeout(() => setExcelLoading(false), 2000);
  };


  return (
    <div className="space-y-8 text-sm">
      {/* Display Preferences */}
      <div className="space-y-3">
        <h2 className="text-lg font-medium text-white">Display Preferences</h2>
        <div className="p-4 rounded-lg bg-zinc-800/50 border border-zinc-700 flex items-center justify-between">
          <div>
            <h3 className="text-white font-medium">Quantity Unit</h3>
            <p className="text-zinc-400 text-xs">Choose how stock quantities are displayed.</p>
          </div>
          <div className="flex bg-zinc-900 rounded-lg p-1 border border-zinc-700">
            <button
              onClick={() => setUnit('lots')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                unit === 'lots' ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Lots
            </button>
            <button
              onClick={() => setUnit('shares')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                unit === 'shares' ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              Shares
            </button>
          </div>
        </div>
      </div>

      <hr className="border-zinc-800" />

      {/* ... Existing Username/Password sections ... */}
      <div className="space-y-3">
        <h2 className="text-lg font-medium text-white">Change username</h2>

        {usernameError && (
          <div className="text-xs text-red-400 border border-red-900 bg-red-900/20 rounded px-2 py-1">
            {usernameError}
          </div>
        )}
        {usernameSuccess && (
          <div className="text-xs text-green-400 border border-green-900 bg-green-900/20 rounded px-2 py-1">
            {usernameSuccess}
          </div>
        )}

        <form onSubmit={handleUsernameSubmit} className="space-y-3">
          <div className="space-y-1">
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

          <button
            type="submit"
            disabled={usernameLoading}
            className="mt-1 px-4 py-1.5 rounded-md bg-white text-black text-sm font-medium hover:bg-gray-200 disabled:opacity-60 transition-colors"
          >
            {usernameLoading ? 'Saving…' : 'Update username'}
          </button>
        </form>
      </div>

      <hr className="border-zinc-800" />

      <div className="space-y-3">
        <h2 className="text-lg font-medium text-white">Change password</h2>

        {passwordError && (
          <div className="text-xs text-red-400 border border-red-900 bg-red-900/20 rounded px-2 py-1">
            {passwordError}
          </div>
        )}
        {passwordSuccess && (
          <div className="text-xs text-green-400 border border-green-900 bg-green-900/20 rounded px-2 py-1">
            {passwordSuccess}
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="space-y-3">
          <div className="space-y-1">
            <label className="block text-gray-400" htmlFor="currentPassword">
              Current password
            </label>
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
            <label className="block text-gray-400" htmlFor="newPassword">
              New password
            </label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1">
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
            disabled={passwordLoading}
            className="mt-1 px-4 py-1.5 rounded-md bg-white text-black text-sm font-medium hover:bg-gray-200 disabled:opacity-60 transition-colors"
          >
            {passwordLoading ? 'Saving…' : 'Update password'}
          </button>
        </form>
      </div>

      <hr className="border-zinc-800" />

      {/* Data Export */}
      <div className="space-y-4">
        <h2 className="text-lg font-medium text-white">Data Management</h2>
        <p className="text-zinc-400 text-xs">
          Download your trade history including realized PnL calculations.
        </p>
        <div className="flex gap-3 flex-wrap">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={csvLoading}
            className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-zinc-700 text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            {csvLoading ? 'Loading...' : 'Download CSV'}
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={excelLoading}
            className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-zinc-700 text-green-400 hover:text-green-300 hover:bg-green-900/20 hover:border-green-800 disabled:opacity-60 transition-colors"
          >
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm1.8 18H14l-2-3.4-2 3.4H8.2l2.9-4.5L8.2 11H10l2 3.4 2-3.4h1.8l-2.9 4.5 2.9 4.5z" />
            </svg>
            {excelLoading ? 'Loading...' : 'Download Excel'}
          </button>
        </div>
      </div>
    </div>
  );
}