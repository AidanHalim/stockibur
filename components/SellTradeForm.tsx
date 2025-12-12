'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber } from '@/lib/format';
import { useUnit } from '@/components/UnitContext';

type OpenTicker = {
  ticker: string;
  openQuantity: number;
};

type Lot = {
  buyTradeId: string;
  ticker: string;
  buyPrice: number;
  buyDatetime: string;
  originalQuantity: number;
  matchedQuantity: number;
  remainingQuantity: number;
  broker?: string;
};

type OpenTickersResponse = { ok: boolean; tickers?: OpenTicker[]; error?: string; };
type OpenLotsResponse = { ok: boolean; ticker?: string; lots?: Lot[]; error?: string; };

// Types for Sorting
type SortDir = 'asc' | 'desc';
type SortKey = 'buyDatetime' | 'buyPrice';
type SortState = { key: SortKey; dir: SortDir }[];

export default function SellTradeForm() {
  const router = useRouter();
  
  // Use Global Unit Preference
  const { unit, toRaw, toDisplay, label, decimals } = useUnit();

  const [tickers, setTickers] = useState<OpenTicker[]>([]);
  const [selectedTicker, setSelectedTicker] = useState('');
  
  // Inputs
  const [price, setPrice] = useState('');
  const [date, setDate] = useState('');
  const [fees, setFees] = useState('');
  const [notes, setNotes] = useState('');

  const [openLots, setOpenLots] = useState<Lot[] | null>(null);
  const [maxSellQty, setMaxSellQty] = useState<number | null>(null);
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [allocationPrices, setAllocationPrices] = useState<Record<string, string>>({});

  const [loadingTickers, setLoadingTickers] = useState(false);
  const [loadingLots, setLoadingLots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allocationError, setAllocationError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Sorting State
  const [sortHistory, setSortHistory] = useState<SortState>([]);

  // Sort Handler
  const handleSort = (key: SortKey) => {
    const currentPrimary = sortHistory[0];
    if (currentPrimary && currentPrimary.key === key) {
      if (currentPrimary.dir === 'asc') {
        // Toggle to desc
        setSortHistory([{ key, dir: 'desc' }]);
      } else {
        // Remove sort (back to none/default)
        setSortHistory([]);
      }
    } else {
      // Set new primary (asc)
      setSortHistory([{ key, dir: 'asc' }]);
    }
  };

  const renderSortIndicator = (targetKey: SortKey) => {
    const index = sortHistory.findIndex(h => h.key === targetKey);
    const isActive = index !== -1;
    const direction = isActive ? sortHistory[index].dir : 'asc';
    
    return (
      <span className={`ml-1 inline-block w-3 text-center text-[10px] ${isActive ? 'text-zinc-200' : 'invisible'}`}>
        {direction === 'asc' ? '▲' : '▼'}
      </span>
    );
  };

  // Helper helpers
  const formatInput = (val: string) => {
    const clean = val.replace(/[^0-9.]/g, '');
    const parts = clean.split('.');
    if (parts.length > 2) return val;
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  };

  // Handle undefined/null inputs safely
  const getRawValue = (val: string | undefined | null) => {
    if (!val) return 0;
    return Number(val.replace(/,/g, ''));
  };

  useEffect(() => {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    setDate(localDate.toISOString().split('T')[0]);
  }, []);

  // Sync allocation prices with main price
  useEffect(() => {
    if (openLots) {
      const newPrices: Record<string, string> = {};
      openLots.forEach(lot => {
        newPrices[lot.buyTradeId] = price;
      });
      setAllocationPrices(newPrices);
    }
  }, [price, openLots]);

  // Derived values
  const rawSellQty = Object.values(allocations).reduce((sum, val) => {
    return sum + (getRawValue(val) || 0);
  }, 0);

  const sellShares = toRaw(rawSellQty);
  
  // Calculate Totals & PnL
  let totalProjectedPnL = 0;
  let totalCostBasis = 0;
  let calculatedTotalSaleValue = 0;

  if (openLots) {
    for (const lot of openLots) {
      const rawAlloc = getRawValue(allocations[lot.buyTradeId]);
      const allocQty = Number(rawAlloc) || 0;
      const allocShares = toRaw(allocQty);

      // Determine price to use for this lot: 
      const lotPriceRaw = price ? price : allocationPrices[lot.buyTradeId];
      const lotPrice = getRawValue(lotPriceRaw);

      if (allocShares > 0 && lotPrice > 0) {
        totalProjectedPnL += (lotPrice - lot.buyPrice) * allocShares;
        totalCostBasis += lot.buyPrice * allocShares;
        calculatedTotalSaleValue += lotPrice * allocShares;
      }
    }
  }

  let totalRoi = 0;
  if (totalCostBasis > 0) {
    totalRoi = (totalProjectedPnL / totalCostBasis) * 100;
  }

  // Sorted Lots Logic
  const sortedOpenLots = useMemo(() => {
    if (!openLots) return [];
    if (sortHistory.length === 0) return openLots; // Default order

    return [...openLots].sort((a, b) => {
      const { key, dir } = sortHistory[0];
      let valA: any = a[key];
      let valB: any = b[key];
      let cmp = 0;

      if (key === 'buyDatetime') {
        cmp = new Date(valA).getTime() - new Date(valB).getTime();
      } else {
        // Buy Price
        cmp = Number(valA) - Number(valB);
      }

      return dir === 'asc' ? cmp : -cmp;
    });
  }, [openLots, sortHistory]);

  async function fetchAndSetPrice(ticker: string) {
    try {
      const res = await fetch(`/api/positions/current-prices?ticker=${encodeURIComponent(ticker)}`);
      if (res.ok) {
        const data = await res.json();
        const currentPrice = data.tickerPrice?.price ?? data.price;
        if (currentPrice !== undefined && currentPrice !== null) {
          setPrice(formatInput(String(currentPrice)));
        }
      }
    } catch (err) { console.error(err); }
  }

  useEffect(() => {
    async function load() {
      setLoadingTickers(true); setError(null);
      try {
        const res = await fetch('/api/positions/open-tickers');
        const data: OpenTickersResponse = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to load tickers');
        setTickers(data.tickers ?? []);
      } catch (err: any) { setError(err.message); } finally { setLoadingTickers(false); }
    }
    load();
  }, []);

  useEffect(() => {
    async function loadLots() {
      setOpenLots(null); setMaxSellQty(null); setAllocations({}); setAllocationError(null); setAllocationPrices({}); setSortHistory([]);
      if (!selectedTicker) return;
      setLoadingLots(true);
      try {
        const res = await fetch(`/api/open-lots?ticker=${encodeURIComponent(selectedTicker)}`);
        const data: OpenLotsResponse = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error);
        const lots = data.lots ?? [];
        setOpenLots(lots);
        const total = lots.reduce((sum, lot) => sum + lot.remainingQuantity, 0);
        setMaxSellQty(total);
      } catch (err: any) { setError(err.message); } finally { setLoadingLots(false); }
    }
    loadLots();
  }, [selectedTicker]);

  useEffect(() => { validateAllocations(); }, [allocations, openLots, unit, price, allocationPrices]);

  function handleAllocationChange(buyTradeId: string, value: string) {
    setAllocations((prev) => ({ ...prev, [buyTradeId]: formatInput(value) }));
  }

  function handleAllocationPriceChange(buyTradeId: string, value: string) {
    setAllocationPrices((prev) => ({ ...prev, [buyTradeId]: formatInput(value) }));
  }

  function validateAllocations() {
    setAllocationError(null);
    if (!selectedTicker || !openLots || !openLots.length) return;

    if (sellShares <= 0) return;

    for (const lot of openLots) {
      const rawVal = allocations[lot.buyTradeId];
      if (!rawVal) continue; // Skip unallocated rows
      
      const rawNum = getRawValue(rawVal);
      if (Number.isNaN(rawNum) || rawNum < 0) {
        setAllocationError('Allocation quantities must be non-negative numbers.');
        return;
      }
      
      const allocShares = toRaw(rawNum);
      
      if (allocShares - lot.remainingQuantity > 0.000001) {
        const remainingDisplay = toDisplay(lot.remainingQuantity);
        setAllocationError(
          `Allocation for lot at ${new Date(lot.buyDatetime).toLocaleDateString(undefined, { timeZone: 'UTC' })} exceeds remaining (${formatNumber(remainingDisplay, unit === 'lots' ? 2 : 0)} ${label}).`
        );
        return;
      }

      // Validate Price for this lot if allocated
      if (allocShares > 0) {
        const lotPriceVal = price ? price : allocationPrices[lot.buyTradeId];
        const lotPriceNum = getRawValue(lotPriceVal);
        if (Number.isNaN(lotPriceNum) || lotPriceNum <= 0) {
           setAllocationError('Every allocated lot must have a valid sell price.');
           return;
        }
      }
    }

    setAllocationError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); 
    setSuccess(null);

    if (!selectedTicker || !date) {
      setError('Ticker and date are required.');
      return;
    }

    if (sellShares <= 0) {
      setError(`Please allocate at least one lot.`);
      return;
    }

    if (maxSellQty != null && sellShares - maxSellQty > 0.000001) {
      const displayMax = toDisplay(maxSellQty);
      setError(`Max sellable for ${selectedTicker} is ${formatNumber(displayMax, unit === 'lots' ? 2 : 0)} ${label}.`);
      return;
    }

    validateAllocations();
    if (allocationError) { setError(allocationError); return; }

    if (!openLots || !openLots.length) { setError('No open lots to sell from.'); return; }

    const groups: Record<number, { 
      allocations: { buyTradeId: string; quantity: number }[],
      totalQty: number
    }> = {};

    for (const lot of openLots) {
       const rawAlloc = getRawValue(allocations[lot.buyTradeId]);
       const allocQty = Number(rawAlloc) || 0;
       const allocShares = toRaw(allocQty);

       if (allocShares > 0) {
         const lotPriceRaw = price ? price : allocationPrices[lot.buyTradeId];
         const lotPrice = getRawValue(lotPriceRaw);

         if (!groups[lotPrice]) {
           groups[lotPrice] = { allocations: [], totalQty: 0 };
         }
         
         groups[lotPrice].allocations.push({
           buyTradeId: lot.buyTradeId,
           quantity: allocShares
         });
         groups[lotPrice].totalQty += allocShares;
       }
    }

    const totalFees = getRawValue(fees) || 0;
    const totalSellShares = sellShares;

    setSubmitting(true);

    try {
      for (const [priceKey, group] of Object.entries(groups)) {
        const groupPrice = Number(priceKey);
        
        let groupFees = 0;
        if (totalFees > 0 && totalSellShares > 0) {
          groupFees = (group.totalQty / totalSellShares) * totalFees;
        }

        const tradeRes = await fetch('/api/trades', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ticker: selectedTicker,
            side: 'SELL',
            quantity: group.totalQty,
            price: groupPrice,
            date: date,
            fees: groupFees, 
            notes: notes || undefined,
          }),
        });
        const tradeData = await tradeRes.json();
        if (!tradeRes.ok || !tradeData.ok) {
           throw new Error(tradeData.error || `Failed to create SELL trade for price ${groupPrice}`);
        }

        const sellTradeId = tradeData.trade.id as string;

        const allocRes = await fetch('/api/lot-matches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sellTradeId,
            allocations: group.allocations,
          }),
        });
        const allocData = await allocRes.json();
        if (!allocRes.ok || !allocData.ok) {
           throw new Error(allocData.error || `Failed to allocate lots for trade ${sellTradeId}`);
        }
      }

      setSuccess('Sell trades added and allocated successfully.');
      
      setSelectedTicker('');
      setPrice('');
      const now = new Date();
      const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
      setDate(localDate.toISOString().split('T')[0]);
      setFees('');
      setNotes('');
      setOpenLots(null);
      setMaxSellQty(null);
      setAllocations({});
      setAllocationPrices({});
      setAllocationError(null);

      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Submit Button */}
      <button
        type="submit"
        disabled={submitting}
        className="w-full mb-2 px-4 py-2 text-sm rounded bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
      >
        {submitting ? 'Saving...' : 'Add Sell'}
      </button>

      {error && <div className="text-sm text-red-400 border border-red-900 bg-red-900/20 px-3 py-2 rounded">{error}</div>}
      {success && <div className="text-sm text-green-400 border border-green-900 bg-green-900/20 px-3 py-2 rounded">{success}</div>}

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Ticker</label>
          <select value={selectedTicker} onChange={(e) => { setSelectedTicker(e.target.value); }} className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-zinc-900 text-white focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500" disabled={loadingTickers}>
            <option value="">{loadingTickers ? 'Loading...' : 'Select ticker'}</option>
            {tickers.map((t) => <option key={t.ticker} value={t.ticker}>{t.ticker}</option>)}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Total Quantity ({label})</label>
          <input 
            type="text" 
            readOnly
            value={formatInput(rawSellQty.toString())} 
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-zinc-800 text-zinc-300 cursor-not-allowed focus:outline-none"
            placeholder="0"
          />
          {maxSellQty != null && selectedTicker && (
            <p className="mt-1 text-xs text-gray-500">
              Max: <span className="font-semibold text-gray-300">
                {formatNumber(toDisplay(maxSellQty), decimals)} {label}
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Price (per share)</label>
          <input 
            type="text" 
            inputMode="decimal"
            value={price} 
            onChange={(e) => setPrice(formatInput(e.target.value))} 
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500" 
            placeholder="Leave empty to set per-lot"
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Date</label>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500 [color-scheme:dark]" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Fees (optional)</label>
          <input 
            type="text" 
            inputMode="decimal"
            value={fees} 
            onChange={(e) => setFees(formatInput(e.target.value))} 
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500" 
          />
        </div>
        <div className="space-y-1"><label className="block text-xs font-medium text-gray-400">Notes (optional)</label><input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500" placeholder="e.g. partial exit" /></div>
      </div>

      <div className="mt-4 border-t border-zinc-800 pt-4">
        <h3 className="text-xs font-semibold mb-2 text-gray-300">
          Allocate sell quantity ({label})
        </h3>
        {allocationError && <p className="text-xs text-red-400 mb-2">{allocationError}</p>}

        {loadingLots ? <p className="text-xs text-gray-500">Loading lots…</p> : !openLots || !openLots.length ? <p className="text-xs text-gray-500">{selectedTicker ? 'No open lots.' : 'Select a ticker.'}</p> : (
          <div className="overflow-x-auto text-xs border border-zinc-700 rounded">
            <table className="min-w-full border-collapse">
              <thead className="bg-zinc-800 text-gray-300">
                <tr className="border-b border-zinc-700">
                  <th 
                    className="text-left py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                    onClick={() => handleSort('buyDatetime')}
                  >
                    Buy Date {renderSortIndicator('buyDatetime')}
                  </th>
                  <th className="text-left py-2 px-3 font-medium">Broker</th> 
                  <th 
                    className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                    onClick={() => handleSort('buyPrice')}
                  >
                    Buy Price {renderSortIndicator('buyPrice')}
                  </th>
                  <th className="text-right py-2 px-3 font-medium">Remaining ({label})</th>
                  <th className="text-right py-2 px-3 font-medium">Sell from this lot</th>
                  <th className="text-right py-2 px-3 font-medium">Sell Price</th>
                  <th className="text-right py-2 px-3 font-medium">Est. PnL (ROI)</th>
                </tr>
              </thead>
              <tbody>
                {sortedOpenLots.map((lot) => {
                   const rawAlloc = getRawValue(allocations[lot.buyTradeId]);
                   const allocShares = toRaw(rawAlloc);
                   
                   const lotPriceVal = price ? price : allocationPrices[lot.buyTradeId];
                   const lotPrice = getRawValue(lotPriceVal);

                   let estPnl = null;
                   let estRoi = null;

                   if (allocShares > 0 && lotPrice > 0) {
                     estPnl = (lotPrice - lot.buyPrice) * allocShares;
                     if (lot.buyPrice > 0) {
                       estRoi = ((lotPrice - lot.buyPrice) / lot.buyPrice) * 100;
                     }
                   }

                   const displayRemaining = toDisplay(lot.remainingQuantity);

                   return (
                    <tr key={lot.buyTradeId} className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800/50 transition-colors">
                      <td className="py-2 px-3 text-gray-300">{new Date(lot.buyDatetime).toLocaleDateString(undefined, { timeZone: 'UTC' })}</td>
                      <td className="py-2 px-3 text-gray-400 italic">{lot.broker || '—'}</td>
                      <td className="py-2 px-3 text-right text-gray-300">{formatNumber(lot.buyPrice, decimals)}</td>
                      <td className="py-2 px-3 text-right text-gray-300">{formatNumber(displayRemaining, 0)}</td>
                      
                      <td className="py-2 px-3 text-right">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={allocations[lot.buyTradeId] ?? ''}
                          onChange={(e) => handleAllocationChange(lot.buyTradeId, e.target.value)}
                          className="w-20 border border-zinc-600 rounded px-1 py-0.5 text-xs bg-transparent text-white focus:outline-none focus:border-red-500 text-right"
                        />
                      </td>

                      <td className="py-2 px-3 text-right">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={price ? price : (allocationPrices[lot.buyTradeId] ?? '')}
                          onChange={(e) => handleAllocationPriceChange(lot.buyTradeId, e.target.value)}
                          disabled={!!price} 
                          className={`w-20 border border-zinc-600 rounded px-1 py-0.5 text-xs bg-transparent text-white focus:outline-none focus:border-red-500 text-right ${!!price ? 'opacity-50 cursor-not-allowed' : ''}`}
                          placeholder="Price"
                        />
                      </td>

                      <td className="py-2 px-3 text-right font-medium">
                        {estPnl !== null ? (
                          <span className={estPnl >= 0 ? 'text-green-500' : 'text-red-500'}>
                            {formatNumber(estPnl, decimals)}
                            {estRoi !== null && (
                                <span className="text-[10px] opacity-80 ml-1">
                                    ({estRoi >= 0 ? '+' : ''}{formatNumber(estRoi, 2)}%)
                                </span>
                            )}
                          </span>
                        ) : <span className="text-gray-600">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-zinc-800/50 border border-zinc-700 rounded p-3 text-sm space-y-1 mt-4">
        <div className="flex justify-between text-gray-400">
          <span>Total Proceeds:</span>
          <span className="text-white font-medium">{formatNumber(calculatedTotalSaleValue, decimals)}</span>
        </div>
        <div className="flex justify-between text-gray-300 font-medium pt-2 border-t border-zinc-700">
          <span>Est. Realized PnL:</span>
          <span className={totalProjectedPnL >= 0 ? 'text-green-500' : 'text-red-500'}>
            {formatNumber(totalProjectedPnL, decimals)}
            <span className="text-xs opacity-80 ml-1">({totalRoi >= 0 ? '+' : ''}{formatNumber(totalRoi, 2)}%)</span>
          </span>
        </div>
      </div>
    </form>
  );
}