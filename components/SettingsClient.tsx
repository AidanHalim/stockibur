'use client';

import { useState, useRef } from 'react';
import { useUnit } from '@/components/UnitContext';
import { useRouter } from 'next/navigation';

type Props = {
  initialUsername: string;
};

export default function SettingsClient({ initialUsername }: Props) {
  const router = useRouter();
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

  // Backup State
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Logout State
  const [loggingOut, setLoggingOut] = useState(false);

  // Global Context
  const { unit, setUnit, showDecimals, setShowDecimals } = useUnit();

  async function handleLogout() {
    setLoggingOut(true);
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) {
        setLoggingOut(false);
        return;
      }
      router.push('/login');
    } catch {
      setLoggingOut(false);
    }
  }

  async function handleUsernameSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUsernameError(null); setUsernameSuccess(null); setUsernameLoading(true);
    try {
      const res = await fetch('/api/auth/change-username', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ newUsername: username }) });
      const data = await res.json();
      if (!res.ok || !data.ok) { setUsernameError(data.error ?? 'Failed to change username'); setUsernameLoading(false); return; }
      setUsernameSuccess('Username updated successfully.'); if (data.username) setUsername(data.username); setUsernameLoading(false);
    } catch (err: any) { setUsernameError(err.message); setUsernameLoading(false); }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError(null); setPasswordSuccess(null);
    if (newPassword !== confirmPassword) { setPasswordError('Mismatch'); return; }
    setPasswordLoading(true);
    try {
      const res = await fetch('/api/auth/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentPassword, newPassword }) });
      const data = await res.json();
      if (!res.ok || !data.ok) { setPasswordError(data.error ?? 'Failed to change password'); setPasswordLoading(false); return; }
      setPasswordSuccess('Updated.'); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setPasswordLoading(false);
    } catch (err: any) { setPasswordError(err.message); setPasswordLoading(false); }
  }

  const handleExportCsv = () => { setCsvLoading(true); window.location.href = '/api/export/csv'; setTimeout(() => setCsvLoading(false), 2000); };
  const handleExportExcel = () => { setExcelLoading(true); window.location.href = '/api/export/excel'; setTimeout(() => setExcelLoading(false), 2000); };

  const handleDownloadJson = () => {
    window.location.href = '/api/backup/export';
  };

  const triggerImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!confirm("WARNING: Importing a backup will completely WIPE and REPLACE your current data. This cannot be undone. Are you sure?")) {
      if (fileInputRef.current) fileInputRef.current.value = ''; // Reset input
      return;
    }

    setImportLoading(true);
    setImportError(null);
    setImportSuccess(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const jsonText = event.target?.result as string;
        const jsonData = JSON.parse(jsonText);

        const res = await fetch('/api/backup/import', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(jsonData),
        });

        const result = await res.json();

        if (!res.ok || !result.ok) {
          throw new Error(result.error || 'Import failed');
        }

        setImportSuccess('Data restored successfully! Refreshing...');
        // Reload page to reflect new data (and potentially new unit/decimals settings)
        setTimeout(() => window.location.reload(), 1500);

      } catch (err: any) {
        console.error(err);
        setImportError(err.message || 'Invalid backup file');
      } finally {
        setImportLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
      <div className="space-y-8 text-sm">
        {/* Display Preferences */}
        <div className="space-y-4">
          <h2 className="text-lg font-medium text-white">Display Preferences</h2>

          <div className="p-4 rounded-lg bg-zinc-800/50 border border-zinc-700 flex items-center justify-between">
            <div>
              <h3 className="text-white font-medium">Quantity Unit</h3>
              <p className="text-zinc-400 text-xs">Choose how stock quantities are displayed.</p>
            </div>
            <div className="flex bg-zinc-900 rounded-lg p-1 border border-zinc-700">
              <button onClick={() => setUnit('lots')} className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${unit === 'lots' ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>Lots</button>
              <button onClick={() => setUnit('shares')} className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${unit === 'shares' ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}>Shares</button>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-zinc-800/50 border border-zinc-700 flex items-center justify-between">
            <div>
              <h3 className="text-white font-medium">Show Decimals</h3>
              <p className="text-zinc-400 text-xs">Show decimal places for prices and PnL (e.g., 10,500.00 vs 10,500).</p>
            </div>
            <button
                onClick={() => setShowDecimals(!showDecimals)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${showDecimals ? 'bg-green-600' : 'bg-zinc-700'}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${showDecimals ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>
        </div>

        <hr className="border-zinc-800" />

        {/* Account Settings */}
        <div className="space-y-3">
          <h2 className="text-lg font-medium text-white">Change username</h2>
          {usernameError && <div className="text-xs text-red-400 border border-red-900 bg-red-900/20 rounded px-2 py-1">{usernameError}</div>}
          {usernameSuccess && <div className="text-xs text-green-400 border border-green-900 bg-green-900/20 rounded px-2 py-1">{usernameSuccess}</div>}
          <form onSubmit={handleUsernameSubmit} className="space-y-3">
            <div className="space-y-1"><label className="block text-gray-400">Username</label><input type="text" className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500" value={username} onChange={(e) => setUsername(e.target.value)} required /></div>
            <button type="submit" disabled={usernameLoading} className="mt-1 px-4 py-1.5 rounded-md bg-white text-black text-sm font-medium hover:bg-gray-200 disabled:opacity-60 transition-colors">{usernameLoading ? 'Saving…' : 'Update username'}</button>
          </form>
        </div>

        <hr className="border-zinc-800" />

        <div className="space-y-3">
          <h2 className="text-lg font-medium text-white">Change password</h2>
          {passwordError && <div className="text-xs text-red-400 border border-red-900 bg-red-900/20 rounded px-2 py-1">{passwordError}</div>}
          {passwordSuccess && <div className="text-xs text-green-400 border border-green-900 bg-green-900/20 rounded px-2 py-1">{passwordSuccess}</div>}
          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <div className="space-y-1"><label className="block text-gray-400">Current password</label><input type="password" className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></div>
            <div className="space-y-1"><label className="block text-gray-400">New password</label><input type="password" className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></div>
            <div className="space-y-1"><label className="block text-gray-400">Confirm new password</label><input type="password" className="w-full border border-zinc-700 rounded px-2 py-1.5 text-sm bg-transparent text-white focus:outline-none focus:ring-1 focus:ring-zinc-500" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required /></div>
            <button type="submit" disabled={passwordLoading} className="mt-1 px-4 py-1.5 rounded-md bg-white text-black text-sm font-medium hover:bg-gray-200 disabled:opacity-60 transition-colors">{passwordLoading ? 'Saving…' : 'Update password'}</button>
          </form>
        </div>

        <hr className="border-zinc-800" />

        {/* Data Export / Import */}
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-medium text-white mb-1">Reports</h2>
            <p className="text-zinc-400 text-xs mb-3">
              Download your trade history including realized PnL calculations for analysis.
            </p>
            <div className="flex gap-3 flex-wrap">
              <button onClick={handleExportCsv} disabled={csvLoading} className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-zinc-700 text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-60 transition-colors">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                {csvLoading ? 'Loading...' : 'Download CSV'}
              </button>
              <button onClick={handleExportExcel} disabled={excelLoading} className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-zinc-700 text-green-400 hover:text-green-300 hover:bg-green-900/20 hover:border-green-800 disabled:opacity-60 transition-colors">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm1.8 18H14l-2-3.4-2 3.4H8.2l2.9-4.5L8.2 11H10l2 3.4 2-3.4h1.8l-2.9 4.5 2.9 4.5z" /></svg>
                {excelLoading ? 'Loading...' : 'Download Excel'}
              </button>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-medium text-white mb-1">Backup & Restore</h2>
            <p className="text-zinc-400 text-xs mb-3">
              Save a complete backup of your account data or restore from a previous backup file.
              <span className="text-red-400 font-semibold ml-1">Restoring will overwrite current data.</span>
            </p>

            <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".json"
                className="hidden"
            />

            <div className="flex gap-3 flex-wrap">
              <button
                  onClick={handleDownloadJson}
                  className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-zinc-700 text-blue-400 hover:text-blue-300 hover:bg-blue-900/20 hover:border-blue-800 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                Download Backup (JSON)
              </button>

              <button
                  onClick={triggerImportClick}
                  disabled={importLoading}
                  className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-zinc-700 text-amber-400 hover:text-amber-300 hover:bg-amber-900/20 hover:border-amber-800 disabled:opacity-60 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m-4-4v12" /></svg>
                {importLoading ? 'Restoring...' : 'Restore Backup (JSON)'}
              </button>
            </div>

            {importError && (
                <div className="mt-3 text-xs text-red-400 border border-red-900 bg-red-900/20 rounded px-3 py-2">
                  Error: {importError}
                </div>
            )}
            {importSuccess && (
                <div className="mt-3 text-xs text-green-400 border border-green-900 bg-green-900/20 rounded px-3 py-2">
                  {importSuccess}
                </div>
            )}
          </div>
        </div>

        <hr className="border-zinc-800" />

        {/* Logout Section */}
        <div className="pt-2">
          <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full sm:w-auto px-6 py-2 rounded-md border border-red-900/50 text-red-500 hover:bg-red-900/10 hover:text-red-400 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            {loggingOut ? 'Logging out...' : 'Log out'}
          </button>
        </div>
      </div>
  );
}