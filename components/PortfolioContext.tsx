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

export function PortfolioProvider({ children }: { children: ReactNode }) {
    const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
    const [activePortfolioId, setActivePortfolioIdState] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Fetch portfolios on mount
    const refreshPortfolios = async () => {
        try {
            const res = await fetch('/api/portfolios');
            if (res.ok) {
                const data = await res.json();
                setPortfolios(data);

                // Restore selection from localStorage
                const stored = localStorage.getItem('lot_tracker_active_portfolio');

                if (stored === 'all') {
                    setActivePortfolioIdState(null);
                } else if (stored && data.find((p: any) => p.id === stored)) {
                    setActivePortfolioIdState(stored);
                } else if (data.length > 0) {
                    // If no preference or invalid, default to the first one (Main)
                    // or allow 'all' as default? Let's default to first specific one to be safe, or 'all'.
                    // Let's default to 'all' if nothing is set.
                    setActivePortfolioIdState(null);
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