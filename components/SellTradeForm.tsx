'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber } from '@/lib/format';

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

export default function SellTradeForm() {
  const router = useRouter();

  const [tickers, setTickers] = useState<OpenTicker[]>([]);
  const [selectedTicker, setSelectedTicker] = useState('');
  
  // String state for inputs
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'lots' | 'shares'>('lots'); 

  const [price, setPrice] = useState('');
  const [date, setDate] = useState('');
  const [fees, setFees] = useState('');
  const [notes, setNotes] = useState('');

  const [openLots, setOpenLots] = useState<Lot[] | null>(null);
  const [maxSellQty, setMaxSellQty] = useState<number | null>(null);
  const [allocations, setAllocations] = useState<Record<string, string>>({});

  const [loadingTickers, setLoadingTickers] = useState(false);
  const [loadingLots, setLoadingLots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allocationError, setAllocationError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Helper helpers
  const formatInput = (val: string) => {
    const clean = val.replace(/[^0-9.]/g, '');
    const parts = clean.split('.');
    if (parts.length > 2) return val;
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  };

  // CHANGE: Updated to handle undefined/null inputs safely
  const getRawValue = (val: string | undefined | null) => {
    if (!val) return 0;
    return Number(val.replace(/,/g, ''));
  };

  useEffect(() => {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    setDate(localDate.toISOString().split('T')[0]);
  }, []);

  // Derived values
  const rawSellQty = getRawValue(quantity) || 0;
  const sellShares = unit === 'lots' ? rawSellQty * 100 : rawSellQty;
  const sellPriceNum = getRawValue(price) || 0;
  const totalSaleValue = sellShares * sellPriceNum;
  
  let totalProjectedPnL = 0;
  let totalCostBasis = 0;

  if (openLots) {
    for (const lot of openLots) {
      const rawAlloc = getRawValue(allocations[lot.buyTradeId]);
      const allocQty = Number(rawAlloc) || 0;
      // Convert allocation input to shares based on unit
      const allocShares = unit === 'lots' ? allocQty * 100 : allocQty;

      if (allocShares > 0 && sellPriceNum > 0) {
        totalProjectedPnL += (sellPriceNum - lot.buyPrice) * allocShares;
        totalCostBasis += lot.buyPrice * allocShares;
      }
    }
  }

  let totalRoi = 0;
  if (totalCostBasis > 0) {
    totalRoi = (totalProjectedPnL / totalCostBasis) * 100;
  }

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

  // ... (Load Tickers & Lots logic unchanged)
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
      setOpenLots(null); setMaxSellQty(null); setAllocations({}); setAllocationError(null);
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

  useEffect(() => { validateAllocations(); }, [quantity, allocations, openLots, unit]);

  function handleAllocationChange(buyTradeId: string, value: string) {
    // Format allocation input as well
    setAllocations((prev) => ({ ...prev, [buyTradeId]: formatInput(value) }));
  }

  function validateAllocations() {
    setAllocationError(null);
    if (!selectedTicker || !openLots || !openLots.length) return;

    if (sellShares <= 0) return;

    let totalAllocShares = 0;

    for (const lot of openLots) {
      const rawVal = allocations[lot.buyTradeId];
      if (!rawVal) continue;
      const rawNum = getRawValue(rawVal);
      if (Number.isNaN(rawNum) || rawNum < 0) {
        setAllocationError('Allocation quantities must be non-negative numbers.');
        return;
      }
      
      const allocShares = unit === 'lots' ? rawNum * 100 : rawNum;
      
      if (allocShares - lot.remainingQuantity > 0.000001) {
        const remainingDisplay = unit === 'lots' ? lot.remainingQuantity / 100 : lot.remainingQuantity;
        setAllocationError(
          `Allocation for lot at ${new Date(lot.buyDatetime).toLocaleDateString(undefined, { timeZone: 'UTC' })} exceeds remaining (${remainingDisplay} ${unit}).`
        );
        return;
      }
      totalAllocShares += allocShares;
    }

    if (totalAllocShares <= 0) {
      setAllocationError('You must allocate the entire sell quantity across lots.');
      return;
    }

    const diff = Math.abs(totalAllocShares - sellShares);
    if (diff > 0.000001) {
      const displayTotal = unit === 'lots' ? totalAllocShares / 100 : totalAllocShares;
      const displayTarget = unit === 'lots' ? sellShares / 100 : sellShares;
      setAllocationError(`Total allocated (${displayTotal}) must equal sell quantity (${displayTarget}).`);
      return;
    }

    setAllocationError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setSuccess(null);

    if (!selectedTicker || !quantity || !price || !date) {
      setError('Ticker, quantity, price, and date are required.');
      return;
    }

    if (sellShares <= 0 || Number.isNaN(sellPriceNum) || sellPriceNum <= 0) {
      setError('Quantity and price must be positive numbers.');
      return;
    }

    if (maxSellQty != null && sellShares - maxSellQty > 0.000001) {
      const displayMax = unit === 'lots' ? maxSellQty / 100 : maxSellQty;
      setError(`Max sellable for ${selectedTicker} is ${displayMax} ${unit}.`);
      return;
    }

    validateAllocations();
    if (allocationError) { setError(allocationError); return; }

    if (!openLots || !openLots.length) { setError('No open lots to sell from.'); return; }

    try {
      setSubmitting(true);

      const tradeRes = await fetch('/api/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: selectedTicker,
          side: 'SELL',
          quantity: sellShares,
          price: sellPriceNum,
          date: date,
          fees: getRawValue(fees) || undefined,
          notes: notes || undefined,
        }),
      });
      const tradeData = await tradeRes.json();
      if (!tradeRes.ok || !tradeData.ok) throw new Error(tradeData.error || 'Failed to create SELL trade');

      const sellTradeId = tradeData.trade.id as string;

      const allocs = openLots
        .map((lot) => {
          const rawVal = getRawValue(allocations[lot.buyTradeId]);
          if (!rawVal || rawVal <= 0) return null;
          const allocShares = unit === 'lots' ? rawVal * 100 : rawVal;
          return { buyTradeId: lot.buyTradeId, quantity: allocShares };
        })
        .filter(Boolean);

      if (!allocs.length) throw new Error('No valid allocations provided.');

      const allocRes = await fetch('/api/lot-matches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sellTradeId, allocations: allocs }),
      });
      const allocData = await allocRes.json();
      if (!allocRes.ok || !allocData.ok) throw new Error(allocData.error || 'Failed to allocate.');

      setSuccess('Sell trade added and allocated.');
      setSelectedTicker('');
      setQuantity('');
      setPrice('');
      const now = new Date();
      const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
      setDate(localDate.toISOString().split('T')[0]);
      setFees('');
      setNotes('');
      setOpenLots(null);
      setMaxSellQty(null);
      setAllocations({});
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
      {error && <div className="text-sm text-red-400 border border-red-900 bg-red-900/20 px-3 py-2 rounded">{error}</div>}
      {success && <div className="text-sm text-green-400 border border-green-900 bg-green-900/20 px-3 py-2 rounded">{success}</div>}

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Ticker</label>
          <select value={selectedTicker} onChange={(e) => { setSelectedTicker(e.target.value); if(e.target.value) fetchAndSetPrice(e.target.value); }} className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-zinc-900 text-white focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500" disabled={loadingTickers}>
            <option value="">{loadingTickers ? 'Loading...' : 'Select ticker'}</option>
            {tickers.map((t) => <option key={t.ticker} value={t.ticker}>{t.ticker}</option>)}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Quantity</label>
          <div className="flex">
            <input 
              type="text" 
              inputMode="decimal"
              value={quantity} 
              onChange={(e) => setQuantity(formatInput(e.target.value))} 
              className="w-full border border-r-0 border-zinc-700 rounded-l px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500" 
            />
            <select value={unit} onChange={(e) => setUnit(e.target.value as 'lots'|'shares')} className="bg-zinc-800 border border-zinc-700 text-white text-xs rounded-r px-2 focus:outline-none focus:border-red-500 cursor-pointer">
              <option value="lots">Lots</option>
              <option value="shares">Shares</option>
            </select>
          </div>
          {maxSellQty != null && selectedTicker && (
            <p className="mt-1 text-xs text-gray-500">
              Max: <span className="font-semibold text-gray-300">
                {unit === 'lots' ? formatNumber(maxSellQty / 100, 2) : formatNumber(maxSellQty, 0)} {unit}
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
          Allocate sell quantity ({unit})
        </h3>
        {allocationError && <p className="text-xs text-red-400 mb-2">{allocationError}</p>}

        {loadingLots ? <p className="text-xs text-gray-500">Loading lots…</p> : !openLots || !openLots.length ? <p className="text-xs text-gray-500">{selectedTicker ? 'No open lots.' : 'Select a ticker.'}</p> : (
          <div className="overflow-x-auto text-xs border border-zinc-700 rounded">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="border-b border-zinc-700 bg-zinc-800 text-gray-300">
                  <th className="text-left py-2 px-3 font-medium">Buy Date</th>
                  <th className="text-left py-2 px-3 font-medium">Broker</th> 
                  <th className="text-right py-2 px-3 font-medium">Buy Price</th>
                  <th className="text-right py-2 px-3 font-medium">Remaining ({unit})</th>
                  <th className="text-right py-2 px-3 font-medium">Sell from this lot</th>
                  <th className="text-right py-2 px-3 font-medium">Est. PnL (ROI)</th>
                </tr>
              </thead>
              <tbody>
                {openLots.map((lot) => {
                   const rawAlloc = getRawValue(allocations[lot.buyTradeId]);
                   const allocShares = unit === 'lots' ? rawAlloc * 100 : rawAlloc;
                   
                   let estPnl = null;
                   let estRoi = null;

                   if (allocShares > 0 && sellPriceNum > 0) {
                     estPnl = (sellPriceNum - lot.buyPrice) * allocShares;
                     if (lot.buyPrice > 0) {
                       estRoi = ((sellPriceNum - lot.buyPrice) / lot.buyPrice) * 100;
                     }
                   }

                   const displayRemaining = unit === 'lots' ? lot.remainingQuantity / 100 : lot.remainingQuantity;

                   return (
                    <tr key={lot.buyTradeId} className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800/50 transition-colors">
                      <td className="py-2 px-3 text-gray-300">{new Date(lot.buyDatetime).toLocaleDateString(undefined, { timeZone: 'UTC' })}</td>
                      <td className="py-2 px-3 text-gray-400 italic">{lot.broker || '—'}</td>
                      <td className="py-2 px-3 text-right text-gray-300">{lot.buyPrice}</td>
                      <td className="py-2 px-3 text-right text-gray-300">{formatNumber(displayRemaining, unit === 'lots' ? 2 : 0)}</td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={allocations[lot.buyTradeId] ?? ''}
                          onChange={(e) => handleAllocationChange(lot.buyTradeId, e.target.value)}
                          className="w-20 border border-zinc-600 rounded px-1 py-0.5 text-xs bg-transparent text-white focus:outline-none focus:border-red-500 text-right"
                        />
                      </td>
                      <td className="py-2 px-3 text-right font-medium">
                        {estPnl !== null ? (
                          <span className={estPnl >= 0 ? 'text-green-500' : 'text-red-500'}>
                            {formatNumber(estPnl, 2)}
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

      {/* Summary Block */}
      <div className="bg-zinc-800/50 border border-zinc-700 rounded p-3 text-sm space-y-1 mt-4">
        <div className="flex justify-between text-gray-400">
          <span>Total Proceeds:</span>
          <span className="text-white font-medium">{formatNumber(totalSaleValue, 2)}</span>
        </div>
        <div className="flex justify-between text-gray-300 font-medium pt-2 border-t border-zinc-700">
          <span>Est. Realized PnL:</span>
          <span className={totalProjectedPnL >= 0 ? 'text-green-500' : 'text-red-500'}>
            {formatNumber(totalProjectedPnL, 2)}
            <span className="text-xs opacity-80 ml-1">({totalRoi >= 0 ? '+' : ''}{formatNumber(totalRoi, 2)}%)</span>
          </span>
        </div>
      </div>

      <button type="submit" disabled={submitting} className="w-full mt-2 px-4 py-2 text-sm rounded bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors">
        {submitting ? 'Saving...' : 'Add Sell'}
      </button>
    </form>
  );
}