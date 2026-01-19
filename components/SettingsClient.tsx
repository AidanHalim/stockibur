'use client';

import { useState, useRef } from 'react';
import { useUnit } from '@/components/UnitContext';
import { useRouter } from 'next/navigation';
import { usePortfolio } from '@/components/PortfolioContext';

type Props = {
  initialUsername: string;
  initialEmailAddress: string;
};

export default function SettingsClient({ initialUsername, initialEmailAddress }: Props) {
  const router = useRouter();
  const [username, setUsername] = useState(initialUsername);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);
  const [usernameLoading, setUsernameLoading] = useState(false);
  const [emailAddress, setEmailAddress] = useState(initialEmailAddress);
  const [emailAddressError, setEmailAddressError] = useState<string | null>(null);
  const [emailAddressSuccess, setEmailAddressSuccess] = useState<string | null>(null);
  const [emailAddressLoading, setEmailAddressLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);
  const [excelLoading, setExcelLoading] = useState(false);

  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loggingOut, setLoggingOut] = useState(false);

  const [legacyImportLoading, setLegacyImportLoading] = useState(false);
  const legacyFileInputRef = useRef<HTMLInputElement>(null);
  const [legacyImportOpen, setLegacyImportOpen] = useState(false);
  const [legacyPortfolioId, setLegacyPortfolioId] = useState<string>('');

  const [clearTradesLoading, setClearTradesLoading] = useState(false);
  const [clearTradesError, setClearTradesError] = useState<string | null>(null);
  const [clearTradesSuccess, setClearTradesSuccess] = useState<string | null>(null);

  const [deleteAccountLoading, setDeleteAccountLoading] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);

  // Global Context with Theme
  const { unit, setUnit, showDecimals, setShowDecimals, theme, setTheme } = useUnit();
  const { portfolios, activePortfolioId } = usePortfolio();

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

  async function handleEmailAddressSubmit(e: React.FormEvent) {
    e.preventDefault();
    setEmailAddressError(null); setEmailAddressSuccess(null); setEmailAddressLoading(true);
    try {
      const res = await fetch('/api/settings/change-email-address', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailAddress }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setEmailAddressError(data.error ?? 'Failed to update email address');
        setEmailAddressLoading(false);
        return;
      }
      setEmailAddressSuccess('Email address updated.');
      setEmailAddress(data.emailAddress ?? '');
      setEmailAddressLoading(false);
    } catch (err: any) {
      setEmailAddressError(err.message);
      setEmailAddressLoading(false);
    }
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
      if (fileInputRef.current) fileInputRef.current.value = '';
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

  const handleLegacyImportClick = () => {
    const defaultPortfolioId = activePortfolioId ?? portfolios[0]?.id ?? '';
    setLegacyPortfolioId(defaultPortfolioId);
    setLegacyImportOpen(true);
  };

  const handleLegacyPortfolioConfirm = () => {
    if (!legacyPortfolioId) {
      alert('Please select a portfolio to import into.');
      return;
    }
    setLegacyImportOpen(false);
    legacyFileInputRef.current?.click();
  };

  const handleLegacyFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!legacyPortfolioId) {
      alert('Please select a portfolio to import into.');
      if (legacyFileInputRef.current) legacyFileInputRef.current.value = '';
      return;
    }

    if (!confirm(`Importing ${file.name}. \n\nEnsure columns are: Ticker, Date, Broker, Price, Lots.\n\nProceed?`)) {
      if (legacyFileInputRef.current) legacyFileInputRef.current.value = '';
      return;
    }

    setLegacyImportLoading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('portfolioId', legacyPortfolioId);

    try {
      const res = await fetch('/api/import/spreadsheet', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      alert(`Successfully imported ${data.count} trades!`);
      window.location.reload();
    } catch (err: any) {
      alert(`Import Failed: ${err.message}`);
    } finally {
      setLegacyImportLoading(false);
        if (legacyFileInputRef.current) legacyFileInputRef.current.value = '';
    }
  };

  const handleClearTrades = async () => {
    if (!confirm('This will permanently delete all of your trades. This action cannot be undone. Continue?')) {
      return;
    }

    setClearTradesLoading(true);
    setClearTradesError(null);
    setClearTradesSuccess(null);

    try {
      const res = await fetch('/api/settings/clear-trades', { method: 'POST' });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? 'Failed to clear trades.');
      }

      setClearTradesSuccess('All trades have been cleared. Refreshing...');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err: any) {
      setClearTradesError(err.message ?? 'Failed to clear trades.');
    } finally {
      setClearTradesLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!confirm('Delete your account and all data? This cannot be undone.')) {
      return;
    }

    setDeleteAccountLoading(true);
    setDeleteAccountError(null);

    try {
      const res = await fetch('/api/settings/delete-account', { method: 'POST' });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? 'Failed to delete account.');
      }

      router.push('/login');
    } catch (err: any) {
      setDeleteAccountError(err.message ?? 'Failed to delete account.');
      setDeleteAccountLoading(false);
    }
  };

  return (
      <div className="space-y-8 text-sm">
        <div className="space-y-4">
          <h2 className="text-lg font-medium text-foreground">Display Preferences</h2>

          {/* Theme Toggle */}
          <div className="p-4 rounded-lg bg-card border border-border flex items-center justify-between">
            <div>
              <h3 className="text-foreground font-medium">Appearance</h3>
              <p className="text-muted text-xs">Switch between light and dark mode.</p>
            </div>
            <div className="flex bg-background rounded-lg p-1 border border-border">
              <button
                  onClick={() => setTheme('light')}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                      theme === 'light' ? 'bg-zinc-200 text-black shadow-sm' : 'text-muted hover:text-foreground'
                  }`}
              >
                Light
              </button>
              <button
                  onClick={() => setTheme('dark')}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                      theme === 'dark' ? 'bg-zinc-700 text-white shadow-sm' : 'text-muted hover:text-foreground'
                  }`}
              >
                Dark
              </button>
            </div>
          </div>

          {/* Quantity Unit */}
          <div className="p-4 rounded-lg bg-card border border-border flex items-center justify-between">
            <div>
              <h3 className="text-foreground font-medium">Quantity Unit</h3>
              <p className="text-muted text-xs">Choose how stock quantities are displayed.</p>
            </div>
            <div className="flex bg-background rounded-lg p-1 border border-border">
              <button
                  onClick={() => setUnit('lots')}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                      unit === 'lots'
                          ? (theme === 'dark' ? 'bg-zinc-700 text-white' : 'bg-zinc-200 text-black')
                          : 'text-muted hover:text-foreground'
                  }`}
              >
                Lots
              </button>
              <button
                  onClick={() => setUnit('shares')}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                      unit === 'shares'
                          ? (theme === 'dark' ? 'bg-zinc-700 text-white' : 'bg-zinc-200 text-black')
                          : 'text-muted hover:text-foreground'
                  }`}
              >
                Shares
              </button>
            </div>
          </div>

          {/* Decimal Places */}
          <div className="p-4 rounded-lg bg-card border border-border flex items-center justify-between">
            <div>
              <h3 className="text-foreground font-medium">Show Decimals</h3>
              <p className="text-muted text-xs">Show decimal places for prices and PnL.</p>
            </div>
            <button
                onClick={() => setShowDecimals(!showDecimals)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${showDecimals ? 'bg-green-600' : 'bg-zinc-500'}`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${showDecimals ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
          </div>
        </div>

        <hr className="border-border" />

        {/* Account Settings (Using semantic colors now) */}
        <div className="space-y-3">
          <h2 className="text-lg font-medium text-foreground">Change username</h2>
          {usernameError && <div className="text-xs text-red-500 border border-red-900/30 bg-red-900/10 rounded px-2 py-1">{usernameError}</div>}
          {usernameSuccess && <div className="text-xs text-green-500 border border-green-900/30 bg-green-900/10 rounded px-2 py-1">{usernameSuccess}</div>}
          <form onSubmit={handleUsernameSubmit} className="space-y-3">
            <div className="space-y-1">
              <label className="block text-muted">Username</label>
              <input type="text" className="w-full border border-border rounded px-2 py-1.5 text-sm bg-input text-foreground focus:outline-none focus:ring-1 focus:ring-zinc-500" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <button type="submit" disabled={usernameLoading} className="mt-1 px-4 py-1.5 rounded-md bg-foreground text-background text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-colors">{usernameLoading ? 'Saving…' : 'Update username'}</button>
          </form>
        </div>

        <hr className="border-border" />

        <div className="space-y-3">
          <h2 className="text-lg font-medium text-foreground">Email address</h2>
          <p className="text-xs text-muted">Optional: add a separate email for notifications and recovery.</p>
          {emailAddressError && <div className="text-xs text-red-500 border border-red-900/30 bg-red-900/10 rounded px-2 py-1">{emailAddressError}</div>}
          {emailAddressSuccess && <div className="text-xs text-green-500 border border-green-900/30 bg-green-900/10 rounded px-2 py-1">{emailAddressSuccess}</div>}
          <form onSubmit={handleEmailAddressSubmit} className="space-y-3">
            <div className="space-y-1">
              <label className="block text-muted">Email address</label>
              <input
                type="email"
                className="w-full border border-border rounded px-2 py-1.5 text-sm bg-input text-foreground focus:outline-none focus:ring-1 focus:ring-zinc-500"
                value={emailAddress}
                onChange={(e) => setEmailAddress(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <button
              type="submit"
              disabled={emailAddressLoading}
              className="mt-1 px-4 py-1.5 rounded-md bg-foreground text-background text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-colors"
            >
              {emailAddressLoading ? 'Saving…' : 'Update email address'}
            </button>
          </form>
        </div>

        <hr className="border-border" />

        {/* Password Reset */}
        <div className="space-y-3">
          <h2 className="text-lg font-medium text-foreground">Change password</h2>
          {passwordError && <div className="text-xs text-red-500 border border-red-900/30 bg-red-900/10 rounded px-2 py-1">{passwordError}</div>}
          {passwordSuccess && <div className="text-xs text-green-500 border border-green-900/30 bg-green-900/10 rounded px-2 py-1">{passwordSuccess}</div>}
          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            {/* Inputs updated to use bg-input, text-foreground, border-border */}
            <div className="space-y-1"><label className="block text-muted">Current password</label><input type="password" className="w-full border border-border rounded px-2 py-1.5 text-sm bg-input text-foreground focus:outline-none focus:ring-1 focus:ring-zinc-500" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></div>
            <div className="space-y-1"><label className="block text-muted">New password</label><input type="password" className="w-full border border-border rounded px-2 py-1.5 text-sm bg-input text-foreground focus:outline-none focus:ring-1 focus:ring-zinc-500" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></div>
            <div className="space-y-1"><label className="block text-muted">Confirm new password</label><input type="password" className="w-full border border-border rounded px-2 py-1.5 text-sm bg-input text-foreground focus:outline-none focus:ring-1 focus:ring-zinc-500" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required /></div>
            <button type="submit" disabled={passwordLoading} className="mt-1 px-4 py-1.5 rounded-md bg-foreground text-background text-sm font-medium hover:opacity-90 disabled:opacity-60 transition-colors">{passwordLoading ? 'Saving…' : 'Update password'}</button>
          </form>
        </div>

        <hr className="border-border" />

        {/* Export / Backup */}
        <div className="space-y-6">
          <div>
            <h2 className="text-lg font-medium text-foreground mb-1">Reports</h2>
            <p className="text-muted text-xs mb-3">Download trade history.</p>
            <div className="flex gap-3 flex-wrap">
              <button onClick={handleExportCsv} disabled={csvLoading} className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-border text-muted hover:text-foreground hover:bg-card disabled:opacity-60 transition-colors"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>{csvLoading ? 'Loading...' : 'Download CSV'}</button>
              <button onClick={handleExportExcel} disabled={excelLoading} className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-border text-green-500 hover:text-green-400 hover:bg-green-900/10 hover:border-green-700 disabled:opacity-60 transition-colors"><svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm1.8 18H14l-2-3.4-2 3.4H8.2l2.9-4.5L8.2 11H10l2 3.4 2-3.4h1.8l-2.9 4.5 2.9 4.5z" /></svg>{excelLoading ? 'Loading...' : 'Download Excel'}</button>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-medium text-foreground mb-1">Backup & Restore</h2>
            <p className="text-muted text-xs mb-3">
              Save a complete backup of your account data.
              <span className="text-red-500 font-semibold ml-1">Restoring will overwrite current data.</span>
            </p>
            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".json" className="hidden" />
            <div className="flex gap-3 flex-wrap">
              <button onClick={handleDownloadJson} className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-border text-blue-500 hover:text-blue-400 hover:bg-blue-900/10 hover:border-blue-700 transition-colors"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>Download Backup (JSON)</button>
              <button onClick={triggerImportClick} disabled={importLoading} className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-border text-amber-500 hover:text-amber-400 hover:bg-amber-900/10 hover:border-amber-700 disabled:opacity-60 transition-colors"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m-4-4v12" /></svg>{importLoading ? 'Restoring...' : 'Restore Backup (JSON)'}</button>
            </div>
            {importError && <div className="mt-3 text-xs text-red-500 border border-red-900/30 bg-red-900/10 rounded px-3 py-2">Error: {importError}</div>}
            {importSuccess && <div className="mt-3 text-xs text-green-500 border border-green-900/30 bg-green-900/10 rounded px-3 py-2">{importSuccess}</div>}
          </div>
        </div>

        {/* NEW: Legacy Import Section */}
        <hr className="border-border" />

        <div className="space-y-4">
          <h2 className="text-lg font-medium text-foreground">Import Historical Data</h2>
          <p className="text-muted text-xs">
            Import past BUY trades from an Excel file. <br/>
            <strong>Required Columns (in order):</strong> Ticker, Date, Broker, Buy Price, Lots.
          </p>

          <input
              type="file"
              ref={legacyFileInputRef}
              onChange={handleLegacyFileChange}
              accept=".xlsx"
              className="hidden"
          />

          <button
              onClick={handleLegacyImportClick}
              disabled={legacyImportLoading}
              className="flex items-center gap-2 px-4 py-1.5 rounded-md border border-border text-foreground hover:bg-muted/10 transition-colors disabled:opacity-50"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m-4-4v12" /></svg>
            {legacyImportLoading ? 'Importing...' : 'Upload Excel (.xlsx)'}
          </button>
          {legacyPortfolioId && (
            <p className="text-xs text-muted">
              Importing into: {portfolios.find((portfolio) => portfolio.id === legacyPortfolioId)?.name ?? 'Selected portfolio'}
            </p>
          )}
          {legacyImportOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
              <div className="w-full max-w-md rounded-lg border border-border bg-card p-5 shadow-lg">
                <h3 className="text-base font-medium text-foreground">Choose a portfolio</h3>
                <p className="mt-1 text-xs text-muted">Select the portfolio where imported trades should be added.</p>
                <div className="mt-4 space-y-2">
                  <label className="block text-xs text-muted">Portfolio</label>
                  <select
                    value={legacyPortfolioId}
                    onChange={(event) => setLegacyPortfolioId(event.target.value)}
                    className="w-full rounded border border-border bg-input px-2 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-zinc-500"
                  >
                    {!portfolios.length && (
                      <option value="" disabled>No portfolios available</option>
                    )}
                    {portfolios.map((portfolio) => (
                      <option key={portfolio.id} value={portfolio.id}>
                        {portfolio.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setLegacyImportOpen(false)}
                    className="px-3 py-1.5 text-sm text-muted hover:text-foreground"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleLegacyPortfolioConfirm}
                    className="rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:opacity-90"
                  >
                    Continue
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <hr className="border-border" />

        <div className="space-y-4">
          <h2 className="text-lg font-medium text-foreground">Danger zone</h2>
          <p className="text-muted text-xs">
            These actions are permanent. Make sure you have a backup if you need it later.
          </p>

          <div className="space-y-3">
            <div className="flex flex-col gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-4">
              <div>
                <h3 className="text-foreground font-medium">Clear all trades</h3>
                <p className="text-muted text-xs">Deletes your entire trade history but keeps your account.</p>
              </div>
              <button
                  type="button"
                  onClick={handleClearTrades}
                  disabled={clearTradesLoading}
                  className="w-full sm:w-auto px-4 py-2 rounded-md border border-red-500/50 text-red-500 hover:bg-red-500/10 hover:text-red-400 transition-colors disabled:opacity-60"
              >
                {clearTradesLoading ? 'Clearing trades...' : 'Clear all trades'}
              </button>
              {clearTradesError && (
                  <div className="text-xs text-red-500 border border-red-900/30 bg-red-900/10 rounded px-2 py-1">
                    {clearTradesError}
                  </div>
              )}
              {clearTradesSuccess && (
                  <div className="text-xs text-green-500 border border-green-900/30 bg-green-900/10 rounded px-2 py-1">
                    {clearTradesSuccess}
                  </div>
              )}
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-red-500/30 bg-red-500/5 p-4">
              <div>
                <h3 className="text-foreground font-medium">Delete account</h3>
                <p className="text-muted text-xs">Permanently removes your account and all saved data.</p>
              </div>
              <button
                  type="button"
                  onClick={handleDeleteAccount}
                  disabled={deleteAccountLoading}
                  className="w-full sm:w-auto px-4 py-2 rounded-md border border-red-500/50 text-red-500 hover:bg-red-500/10 hover:text-red-400 transition-colors disabled:opacity-60"
              >
                {deleteAccountLoading ? 'Deleting account...' : 'Delete account'}
              </button>
              {deleteAccountError && (
                  <div className="text-xs text-red-500 border border-red-900/30 bg-red-900/10 rounded px-2 py-1">
                    {deleteAccountError}
                  </div>
              )}
            </div>
          </div>
        </div>

        <hr className="border-border" />

        {/* Logout */}
        <div className="pt-2">
          <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="w-full sm:w-auto px-6 py-2 rounded-md border border-red-500/50 text-red-500 hover:bg-red-500/10 hover:text-red-400 transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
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
