'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

type Unit = 'lots' | 'shares';

type UnitContextType = {
  unit: Unit;
  setUnit: (u: Unit) => Promise<void>;
  // Helper to convert raw database shares -> display number
  toDisplay: (rawShares: number) => number;
  // Helper to convert input number -> raw database shares
  toRaw: (inputNum: number) => number;
  label: string; // "Lots" or "Shares"
};

const UnitContext = createContext<UnitContextType | undefined>(undefined);

export function UnitProvider({ 
  children, 
  initialUnit 
}: { 
  children: ReactNode; 
  initialUnit: string 
}) {
  // Default to lots if unknown
  const [unit, setUnitState] = useState<Unit>((initialUnit as Unit) || 'lots');
  const router = useRouter();

  const toDisplay = (rawShares: number) => {
    return unit === 'lots' ? rawShares / 100 : rawShares;
  };

  const toRaw = (inputNum: number) => {
    return unit === 'lots' ? inputNum * 100 : inputNum;
  };

  const setUnit = async (newUnit: Unit) => {
    // Optimistic update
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

  return (
    <UnitContext.Provider value={{ 
      unit, 
      setUnit, 
      toDisplay, 
      toRaw,
      label: unit === 'lots' ? 'Lots' : 'Shares' 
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