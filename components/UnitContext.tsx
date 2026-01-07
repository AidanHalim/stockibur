'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

type Unit = 'lots' | 'shares';
type Theme = 'light' | 'dark'; // New Type

type UnitContextType = {
    unit: Unit;
    setUnit: (u: Unit) => Promise<void>;
    toDisplay: (rawShares: number) => number;
    toRaw: (inputNum: number) => number;
    label: string;
    showDecimals: boolean;
    setShowDecimals: (show: boolean) => Promise<void>;
    decimals: number;
    // NEW: Theme Context
    theme: Theme;
    setTheme: (t: Theme) => Promise<void>;
};

const UnitContext = createContext<UnitContextType | undefined>(undefined);

export function UnitProvider({
                                 children,
                                 initialUnit,
                                 initialShowDecimals,
                                 initialTheme // New Prop
                             }: {
    children: ReactNode;
    initialUnit: string;
    initialShowDecimals: boolean;
    initialTheme: string;
}) {
    const [unit, setUnitState] = useState<Unit>((initialUnit as Unit) || 'lots');
    const [showDecimals, setShowDecimalsState] = useState(initialShowDecimals);
    // NEW: Theme State
    const [theme, setThemeState] = useState<Theme>((initialTheme as Theme) || 'dark');

    const router = useRouter();

    // NEW: Apply theme class to html element immediately
    useEffect(() => {
        const root = window.document.documentElement;
        root.classList.remove('light', 'dark');
        root.classList.add(theme);
    }, [theme]);

    const toDisplay = (rawShares: number) => {
        return unit === 'lots' ? rawShares / 100 : rawShares;
    };

    const toRaw = (inputNum: number) => {
        return unit === 'lots' ? inputNum * 100 : inputNum;
    };

    const setUnit = async (newUnit: Unit) => {
        setUnitState(newUnit);
        try {
            await fetch('/api/settings/preferences', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ unit: newUnit }),
            });
            router.refresh();
        } catch (err) {
            console.error('Failed to save preference', err);
        }
    };

    const setShowDecimals = async (show: boolean) => {
        setShowDecimalsState(show);
        try {
            await fetch('/api/settings/preferences', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ showDecimals: show }),
            });
            router.refresh();
        } catch (err) {
            console.error('Failed to save decimal preference', err);
        }
    };

    // NEW: Theme Setter
    const setTheme = async (newTheme: Theme) => {
        setThemeState(newTheme);
        try {
            const response = await fetch('/api/settings/preferences', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ theme: newTheme }),
            });
            let payload: { ok?: boolean; error?: string } | undefined;
            try {
                payload = await response.json();
            } catch {
                payload = undefined;
            }
            if (!response.ok || payload?.ok === false) {
                const errorMessage = payload?.error
                    ?? (response.status === 401
                        ? 'Unauthorized to save theme preference.'
                        : 'Failed to save theme preference.');
                console.error(errorMessage);
                return;
            }
            router.refresh();
        } catch (err) {
            console.error('Failed to save theme', err);
        }
    };

    return (
        <UnitContext.Provider value={{
            unit,
            setUnit,
            toDisplay,
            toRaw,
            label: unit === 'lots' ? 'Lots' : 'Shares',
            showDecimals,
            setShowDecimals,
            decimals: showDecimals ? 2 : 0,
            theme,
            setTheme
        }}>
            {children}
        </UnitContext.Provider>
    );
}

export function useUnit() {
    const context = useContext(UnitContext);
    if (!context) {
        throw new Error('useUnit must be used within a UnitProvider');
    }
    return context;
}
