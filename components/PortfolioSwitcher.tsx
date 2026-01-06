'use client';

import { useState, useRef, useEffect } from 'react';
import { usePortfolio } from '@/components/PortfolioContext';

export default function PortfolioSwitcher() {
    const { portfolios, activePortfolioId, setActivePortfolioId, refreshPortfolios } = usePortfolio();
    const [isOpen, setIsOpen] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [newPortfolioName, setNewPortfolioName] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editingName, setEditingName] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);

    // Close dropdown when clicking outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setIsOpen(false);
                setIsCreating(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    async function handleCreate(e: React.FormEvent) {
        e.preventDefault();
        if (!newPortfolioName.trim()) return;

        try {
            setActionError(null);
            const res = await fetch('/api/portfolios', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: newPortfolioName }),
            });

            if (res.ok) {
                const newPortfolio = await res.json();
                await refreshPortfolios();
                setActivePortfolioId(newPortfolio.id); // Switch to new one
                setIsOpen(false);
                setIsCreating(false);
                setNewPortfolioName('');
            }
        } catch (err) {
            console.error('Failed to create portfolio', err);
        }
    }

    function startEdit(id: string, name: string) {
        setEditingId(id);
        setEditingName(name);
        setActionError(null);
    }

    function cancelEdit() {
        setEditingId(null);
        setEditingName('');
    }

    async function handleRename(id: string) {
        if (!editingName.trim()) return;

        try {
            setIsSaving(true);
            setActionError(null);
            const res = await fetch(`/api/portfolios/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: editingName }),
            });

            const data = await res.json();
            if (!res.ok || !data.ok) {
                throw new Error(data.error || 'Failed to rename portfolio');
            }

            await refreshPortfolios();
            setEditingId(null);
            setEditingName('');
        } catch (err: any) {
            setActionError(err.message || 'Failed to rename portfolio');
        } finally {
            setIsSaving(false);
        }
    }

    async function handleDelete(id: string) {
        if (isDeleting) return;
        const portfolio = portfolios.find((p) => p.id === id);
        if (!portfolio) return;

        if (portfolios.length <= 1) {
            setActionError('At least one portfolio is required.');
            return;
        }

        const confirmed = window.confirm(`Delete "${portfolio.name}"? This removes all trades in the portfolio.`);
        if (!confirmed) return;

        try {
            setIsDeleting(true);
            setActionError(null);
            const res = await fetch(`/api/portfolios/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (!res.ok || !data.ok) {
                throw new Error(data.error || 'Failed to delete portfolio');
            }

            await refreshPortfolios();
            if (activePortfolioId === id) {
                setActivePortfolioId(null);
            }
        } catch (err: any) {
            setActionError(err.message || 'Failed to delete portfolio');
        } finally {
            setIsDeleting(false);
        }
    }

    return (
        <div className="relative" ref={wrapperRef}>
            {/* Trigger Icon */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                className={`p-2 rounded-md transition-colors ${
                    isOpen ? 'bg-zinc-200 dark:bg-zinc-800 text-foreground' : 'text-muted hover:text-foreground hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
                title="Switch Portfolio"
            >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
            </button>

            {/* Dropdown Menu */}
            {isOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-card border border-border rounded-lg shadow-xl z-50 overflow-hidden">
                    <div className="p-2 border-b border-border bg-muted/10 text-xs font-semibold text-muted uppercase tracking-wider">
                        Portfolios
                    </div>

                    <div className="max-h-64 overflow-y-auto">
                        <button
                            onClick={() => { setActivePortfolioId(null); setIsOpen(false); }}
                            className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-muted/10 transition-colors ${
                                activePortfolioId === null ? 'text-green-500 font-medium bg-green-500/5' : 'text-foreground'
                            }`}
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0 opacity-70" />
                            All Portfolios
                        </button>

                        {portfolios.map(p => (
                            <div
                                key={p.id}
                                className={`px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-muted/10 transition-colors ${
                                    activePortfolioId === p.id ? 'text-green-500 font-medium bg-green-500/5' : 'text-foreground'
                                }`}
                            >
                                {editingId === p.id ? (
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            handleRename(p.id);
                                        }}
                                        className="flex items-center gap-2 flex-1 min-w-0"
                                    >
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activePortfolioId === p.id ? 'bg-green-500' : 'bg-zinc-400'}`} />
                                        <input
                                            autoFocus
                                            type="text"
                                            value={editingName}
                                            onChange={(e) => setEditingName(e.target.value)}
                                            onClick={(e) => e.stopPropagation()}
                                            className="w-full bg-input border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:border-green-500"
                                        />
                                    </form>
                                ) : (
                                    <button
                                        onClick={() => { setActivePortfolioId(p.id); setIsOpen(false); }}
                                        className="flex items-center gap-2 flex-1 text-left min-w-0"
                                        type="button"
                                    >
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activePortfolioId === p.id ? 'bg-green-500' : 'bg-zinc-400'}`} />
                                        <span className="truncate">{p.name}</span>
                                    </button>
                                )}

                                {editingId === p.id ? (
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); cancelEdit(); }}
                                            className="text-xs text-muted hover:text-foreground"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            disabled={isSaving || !editingName.trim()}
                                            onClick={(e) => { e.stopPropagation(); handleRename(p.id); }}
                                            className="text-xs text-green-600 hover:text-green-500 disabled:opacity-50"
                                        >
                                            Save
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); startEdit(p.id, p.name); }}
                                            className="p-1 text-muted hover:text-foreground"
                                            aria-label={`Rename ${p.name}`}
                                        >
                                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16.862 3.487a2.1 2.1 0 012.97 2.97L7.125 19.164a4 4 0 01-1.69.995l-3.36 1.12 1.12-3.36a4 4 0 01.995-1.69L16.862 3.487z" />
                                            </svg>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); handleDelete(p.id); }}
                                            className="p-1 text-muted hover:text-red-500"
                                            aria-label={`Delete ${p.name}`}
                                        >
                                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 7h12M9 7V5a1 1 0 011-1h4a1 1 0 011 1v2m-1 0v12a2 2 0 01-2 2H9a2 2 0 01-2-2V7h8z" />
                                            </svg>
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    {actionError && (
                        <div className="px-3 py-2 text-xs text-red-500 border-t border-border bg-red-500/10">
                            {actionError}
                        </div>
                    )}

                    <div className="p-2 border-t border-border bg-muted/5">
                        {isCreating ? (
                            <form onSubmit={handleCreate} className="flex gap-2">
                                <input
                                    autoFocus
                                    type="text"
                                    value={newPortfolioName}
                                    onChange={e => setNewPortfolioName(e.target.value)}
                                    placeholder="Name..."
                                    className="flex-1 bg-input border border-border rounded px-2 py-1 text-xs text-foreground focus:outline-none focus:border-green-500"
                                />
                                <button
                                    type="submit"
                                    disabled={!newPortfolioName}
                                    className="px-2 py-1 bg-green-600 text-white rounded text-xs hover:bg-green-700 disabled:opacity-50"
                                >
                                    Add
                                </button>
                            </form>
                        ) : (
                            <button
                                onClick={() => setIsCreating(true)}
                                className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs text-muted hover:text-foreground hover:bg-muted/10 rounded transition-colors"
                            >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                                Create New Portfolio
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
