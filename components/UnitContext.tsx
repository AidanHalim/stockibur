'use client';

import { createContext, useContext, useState, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

type Unit = 'lots' | 'shares';

type UnitContextType = {
  unit: Unit;
  setUnit: (u: Unit) => Promise<void>;
  toDisplay: (rawShares: number) => number;
  toRaw: (inputNum: number) => number;
  label: string;
  // NEW: Decimal settings
  showDecimals: boolean;
  setShowDecimals: (show: boolean) => Promise<void>;
  decimals: number; // 0 or 2, helper for formatNumber
};

const UnitContext = createContext<UnitContextType | undefined>(undefined);

export function UnitProvider({
                               children,
                               initialUnit,
                               initialShowDecimals
                             }: {
  children: ReactNode;
  initialUnit: string;
  initialShowDecimals: boolean;
}) {
  const [unit, setUnitState] = useState<Unit>((initialUnit as Unit) || 'lots');
  const [showDecimals, setShowDecimalsState] = useState(initialShowDecimals);

  const router = useRouter();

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

  return (
      <UnitContext.Provider value={{
        unit,
        setUnit,
        toDisplay,
        toRaw,
        label: unit === 'lots' ? 'Lots' : 'Shares',
        showDecimals,
        setShowDecimals,
        decimals: showDecimals ? 2 : 0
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