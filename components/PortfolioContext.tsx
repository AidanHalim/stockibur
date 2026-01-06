'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export type Portfolio = {
    id: string;
    name: string;
};

type PortfolioContextType = {
    portfolios: Portfolio[];
    activePortfolioId: string | null; // null = "All Portfolios"
    activePortfolioName: string;
    setActivePortfolioId: (id: string | null) => void;
    isLoading: boolean;
    refreshPortfolios: () => Promise<void>;
};

const PortfolioContext = createContext<PortfolioContextType | undefined>(undefined);
const PORTFOLIO_COOKIE = 'lot_tracker_active_portfolio';

const getPortfolioCookie = () => {
    if (typeof document === 'undefined') return undefined;
    const cookie = document.cookie
        .split('; ')
        .find((row) => row.startsWith(`${PORTFOLIO_COOKIE}=`));
    if (!cookie) return undefined;
    return decodeURIComponent(cookie.split('=').slice(1).join('='));
};

const setPortfolioCookie = (value: string) => {
    if (typeof document === 'undefined') return;
    document.cookie = `${PORTFOLIO_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=31536000`;
};

export function PortfolioProvider({ children }: { children: ReactNode }) {
    const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
    const [activePortfolioId, setActivePortfolioIdState] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Fetch portfolios on mount
    const refreshPortfolios = async () => {
        try {
            const res = await fetch('/api/portfolios', { cache: 'no-store' });
            if (res.ok) {
                const data = await res.json();
                setPortfolios(data);

                // Restore selection from localStorage
                const stored = localStorage.getItem('lot_tracker_active_portfolio');

                let nextPortfolioId: string | null = null;
                if (stored === 'all') {
                    nextPortfolioId = null;
                } else if (stored && data.find((p: any) => p.id === stored)) {
                    nextPortfolioId = stored;
                } else if (data.length > 0) {
                    // If no preference or invalid, default to the first one (Main)
                    // or allow 'all' as default? Let's default to first specific one to be safe, or 'all'.
                    // Let's default to 'all' if nothing is set.
                    nextPortfolioId = null;
                }

                setActivePortfolioIdState(nextPortfolioId);

                const normalized = nextPortfolioId ?? 'all';
                const cookieValue = getPortfolioCookie();

                if (cookieValue !== normalized) {
                    setPortfolioCookie(normalized);
                    if (nextPortfolioId || cookieValue) {
                        window.location.reload();
                    }
                }
            }
        } catch (e) {
            console.error(e);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        refreshPortfolios();
    }, []);

    const setActivePortfolioId = (id: string | null) => {
        setActivePortfolioIdState(id);
        localStorage.setItem('lot_tracker_active_portfolio', id || 'all');
        setPortfolioCookie(id || 'all');
        // Reload page to ensure all server components fetching data (without client-side filtering) update
        // Ideally we use router.refresh() but a full reload ensures clean state for now
        window.location.reload();
    };

    const activePortfolioName = activePortfolioId
        ? portfolios.find(p => p.id === activePortfolioId)?.name || 'Unknown'
        : 'All Portfolios';

    return (
        <PortfolioContext.Provider value={{
            portfolios,
            activePortfolioId,
            activePortfolioName,
            setActivePortfolioId,
            isLoading,
            refreshPortfolios
        }}>
            {children}
        </PortfolioContext.Provider>
    );
}

export function usePortfolio() {
    const context = useContext(PortfolioContext);
    if (!context) throw new Error('usePortfolio must be used within PortfolioProvider');
    return context;
}
