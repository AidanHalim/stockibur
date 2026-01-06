'use client';

import { useState, useRef, useEffect } from 'react';
import { usePortfolio } from '@/components/PortfolioContext';

export default function PortfolioSwitcher() {
    const { portfolios, activePortfolioId, setActivePortfolioId, refreshPortfolios } = usePortfolio();
    const [isOpen, setIsOpen] = useState(false);
    const [isCreating, setIsCreating] = useState(false);
    const [newPortfolioName, setNewPortfolioName] = useState('');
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
                            <button
                                key={p.id}
                                onClick={() => { setActivePortfolioId(p.id); setIsOpen(false); }}
                                className={`w-full text-left px-4 py-2.5 text-sm flex items-center gap-2 hover:bg-muted/10 transition-colors ${
                                    activePortfolioId === p.id ? 'text-green-500 font-medium bg-green-500/5' : 'text-foreground'
                                }`}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${activePortfolioId === p.id ? 'bg-green-500' : 'bg-zinc-400'}`} />
                                <span className="truncate">{p.name}</span>
                            </button>
                        ))}
                    </div>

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