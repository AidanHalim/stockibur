'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber } from '@/lib/format';
import { useUnit } from '@/components/UnitContext';
import { usePortfolio } from '@/components/PortfolioContext';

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

// Sorting types
type SortDir = 'asc' | 'desc';
type LotSortKey = 'buyDatetime' | 'broker' | 'buyPrice' | 'remainingQuantity';
type SortState<T> = { key: T; dir: SortDir }[];

// NEW: Accept initialTicker prop
type Props = {
  initialTicker?: string;
};

export default function SellTradeForm({ initialTicker = '' }: Props) {
  const router = useRouter();

  const { unit, toRaw, toDisplay, label, decimals } = useUnit();
  const { activePortfolioId } = usePortfolio();

  const [tickers, setTickers] = useState<OpenTicker[]>([]);
  const [selectedTicker, setSelectedTicker] = useState(initialTicker);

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
  const [lotsReloadToken, setLotsReloadToken] = useState(0);

  // Sorting state
  const [lotSortHistory, setLotSortHistory] = useState<SortState<LotSortKey>>([
    { key: 'buyPrice', dir: 'desc' }
  ]);

  const formatInput = (val: string) => {
    const clean = val.replace(/[^0-9.]/g, '');
    const parts = clean.split('.');
    if (parts.length > 2) return val;
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  };

  const getRawValue = (val: string | undefined | null) => {
    if (!val) return 0;
    return Number(val.replace(/,/g, ''));
  };

  useEffect(() => {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    setDate(localDate.toISOString().split('T')[0]);
  }, []);

  useEffect(() => {
    if (openLots) {
      const newPrices: Record<string, string> = {};
      openLots.forEach(lot => {
        newPrices[lot.buyTradeId] = price;
      });
      setAllocationPrices(newPrices);
    }
  }, [price, openLots]);

  const rawSellQty = Object.values(allocations).reduce((sum, val) => {
    return sum + (getRawValue(val) || 0);
  }, 0);

  const sellShares = toRaw(rawSellQty);

  let totalProjectedPnL = 0;
  let totalCostBasis = 0;
  let calculatedTotalSaleValue = 0;

  if (openLots) {
    for (const lot of openLots) {
      const rawAlloc = getRawValue(allocations[lot.buyTradeId]);
      const allocQty = Number(rawAlloc) || 0;
      const allocShares = toRaw(allocQty);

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

  // --- Sorting Logic ---
  const handleSort = (key: LotSortKey) => {
    setLotSortHistory(prev => {
      const currentPrimary = prev[0];
      if (currentPrimary && currentPrimary.key === key) {
        if (currentPrimary.dir === 'asc') {
          // FIX: Explicit cast to SortDir to satisfy TypeScript
          return [{ ...currentPrimary, dir: 'desc' as SortDir }, ...prev.slice(1)];
        } else {
          return prev.filter(h => h.key !== key);
        }
      } else {
        // FIX: Explicit cast to SortDir
        return [{ key, dir: 'asc' as SortDir }, ...prev.filter(h => h.key !== key)].slice(0, 2);
      }
    });
  };

  const sortedLots = useMemo(() => {
    if (!openLots) return [];
    const lots = [...openLots];

    return lots.sort((a, b) => {
      for (const { key, dir } of lotSortHistory) {
        let valA: any = a[key];
        let valB: any = b[key];
        let cmp = 0;

        if (key === 'broker') {
          valA = valA || '';
          valB = valB || '';
          cmp = valA.localeCompare(valB);
        } else if (key === 'buyDatetime') {
          cmp = new Date(valA).getTime() - new Date(valB).getTime();
        } else {
          // Numbers
          cmp = Number(valA) - Number(valB);
        }

        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [openLots, lotSortHistory]);

  const lotSummary = useMemo(() => {
    if (!openLots || openLots.length === 0) {
      return { totalRemaining: 0, avgBuyPrice: 0 };
    }

    const totalRemaining = openLots.reduce((sum, lot) => sum + lot.remainingQuantity, 0);
    const totalCostBasis = openLots.reduce((sum, lot) => sum + (lot.buyPrice * lot.remainingQuantity), 0);
    const avgBuyPrice = totalRemaining > 0 ? totalCostBasis / totalRemaining : 0;

    return { totalRemaining, avgBuyPrice };
  }, [openLots]);

  const renderSortIndicator = (targetKey: LotSortKey) => {
    const index = lotSortHistory.findIndex(h => h.key === targetKey);
    const isActive = index !== -1;
    const direction = isActive ? lotSortHistory[index].dir : 'asc';

    return (
        <span className={`ml-1 inline-block w-4 text-center text-[10px] ${isActive ? (index === 0 ? 'text-foreground' : 'text-muted') : 'invisible'}`}>
        {direction === 'asc' ? '▲' : '▼'}
          {index > 0 && <sup className="ml-0.5">{index + 1}</sup>}
      </span>
    );
  };

  const HeaderCell = ({ label, sortKey, align = 'right', onClick }: { label: string, sortKey: LotSortKey, align?: 'left'|'right', onClick: () => void }) => (
      <th
          className={`py-2 px-3 font-medium cursor-pointer hover:bg-muted/10 select-none ${align === 'left' ? 'text-left' : 'text-right'}`}
          onClick={onClick}
      >
        <div className={`flex items-center gap-1 ${align === 'left' ? 'justify-start' : 'justify-end'}`}>
          {label}
          {renderSortIndicator(sortKey)}
        </div>
      </th>
  );
  // --- End Sorting Logic ---

  useEffect(() => {
    async function load() {
      setLoadingTickers(true); setError(null);
      try {
        const portfolioQuery = activePortfolioId
          ? `?portfolioId=${encodeURIComponent(activePortfolioId)}`
          : '';
        const res = await fetch(`/api/open-tickers${portfolioQuery}`);
        const data: OpenTickersResponse = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to load tickers');
        setTickers(data.tickers ?? []);
      } catch (err: any) { setError(err.message); } finally { setLoadingTickers(false); }
    }
    load();
  }, [activePortfolioId]);

  useEffect(() => {
    async function loadLots() {
      setOpenLots(null); setMaxSellQty(null); setAllocations({}); setAllocationError(null); setAllocationPrices({});
      // Removed reset to keep user preference if they re-open for same ticker, or just clear.
      // Clearing is safer to avoid confusion on new ticker load.
      setLotSortHistory([{ key: 'buyPrice', dir: 'desc' }]);

      if (!selectedTicker) return;
      setLoadingLots(true);
      try {
        const portfolioQuery = activePortfolioId
          ? `&portfolioId=${encodeURIComponent(activePortfolioId)}`
          : '';
        const res = await fetch(`/api/open-lots?ticker=${encodeURIComponent(selectedTicker)}${portfolioQuery}`);
        const data: OpenLotsResponse = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error);
        const lots = data.lots ?? [];
        setOpenLots(lots);
        const total = lots.reduce((sum, lot) => sum + lot.remainingQuantity, 0);
        setMaxSellQty(total);
      } catch (err: any) { setError(err.message); } finally { setLoadingLots(false); }
    }
    loadLots();
  }, [selectedTicker, activePortfolioId, lotsReloadToken]);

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

        const payload: Record<string, any> = {
          ticker: selectedTicker,
          side: 'SELL',
          quantity: group.totalQty,
          price: groupPrice,
          date: date,
          fees: groupFees,
          notes: notes || undefined,
        };

        if (activePortfolioId) {
          payload.portfolioId = activePortfolioId;
        }

        const tradeRes = await fetch('/api/trades', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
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

      setPrice('');
      const now = new Date();
      const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
      setDate(localDate.toISOString().split('T')[0]);
      setFees('');
      setNotes('');
      setAllocations({});
      setAllocationPrices({});
      setAllocationError(null);
      setLotsReloadToken((prev) => prev + 1);

      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Submit Button Moved to Top */}
        <button
            type="submit"
            disabled={submitting}
            className="w-full mb-2 px-4 py-2 text-sm rounded bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {submitting ? 'Saving...' : 'Add Sell'}
        </button>

        {error && <div className="text-sm text-red-500 border border-red-500/30 bg-red-500/10 px-3 py-2 rounded">{error}</div>}
        {success && <div className="text-sm text-green-500 border border-green-500/30 bg-green-500/10 px-3 py-2 rounded">{success}</div>}

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Ticker</label>
            <select value={selectedTicker} onChange={(e) => { setSelectedTicker(e.target.value); }} className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500" disabled={loadingTickers}>
              <option value="">{loadingTickers ? 'Loading...' : 'Select ticker'}</option>
              {tickers.map((t) => <option key={t.ticker} value={t.ticker}>{t.ticker}</option>)}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Total Quantity ({label})</label>
            <input
                type="text"
                readOnly
                value={formatInput(rawSellQty.toString())}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-muted text-muted-foreground cursor-not-allowed focus:outline-none"
                placeholder="0"
            />
            {maxSellQty != null && selectedTicker && (
                <p className="mt-1 text-xs text-muted">
                  Max: <span className="font-semibold text-foreground">
                {formatNumber(toDisplay(maxSellQty), decimals)} {label}
              </span>
                </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Price (per share)</label>
            <input
                type="text"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(formatInput(e.target.value))}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
                placeholder="Leave empty to set per-lot"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500 [color-scheme:dark] dark:[color-scheme:dark] light:[color-scheme:light]" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Fees (optional)</label>
            <input
                type="text"
                inputMode="decimal"
                value={fees}
                onChange={(e) => setFees(formatInput(e.target.value))}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500"
            />
          </div>
          <div className="space-y-1"><label className="block text-xs font-medium text-muted">Notes (optional)</label><input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-red-500 focus:border-red-500" placeholder="e.g. partial exit" /></div>
        </div>

        <div className="mt-4 border-t border-border pt-4">
          <h3 className="text-xs font-semibold mb-2 text-foreground">
            Allocate sell quantity ({label})
          </h3>
          {allocationError && <p className="text-xs text-red-500 mb-2">{allocationError}</p>}

          {loadingLots ? <p className="text-xs text-muted">Loading lots…</p> : !openLots || !openLots.length ? <p className="text-xs text-muted">{selectedTicker ? 'No open lots.' : 'Select a ticker.'}</p> : (
              <div className="overflow-x-auto text-xs border border-border rounded">
                <table className="min-w-full border-collapse">
                  <thead className="bg-muted/50 text-muted">
                  <tr className="border-b border-border">
                    <HeaderCell label="Buy Date" sortKey="buyDatetime" align="left" onClick={() => handleSort('buyDatetime')} />
                    <HeaderCell label="Broker" sortKey="broker" align="left" onClick={() => handleSort('broker')} />
                    <HeaderCell label="Buy Price" sortKey="buyPrice" onClick={() => handleSort('buyPrice')} />
                    <HeaderCell label={`Remaining (${label})`} sortKey="remainingQuantity" onClick={() => handleSort('remainingQuantity')} />
                    <th className="text-right py-2 px-3 font-medium">Sell from this lot</th>
                    <th className="text-right py-2 px-3 font-medium">Sell Price</th>
                    <th className="text-right py-2 px-3 font-medium">Est. PnL (ROI)</th>
                  </tr>
                  </thead>
                  <tbody>
                  {sortedLots.map((lot) => {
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
                        <tr key={lot.buyTradeId} className="border-b border-border last:border-0 hover:bg-muted/10 transition-colors">
                          <td className="py-2 px-3 text-muted">{new Date(lot.buyDatetime).toLocaleDateString(undefined, { timeZone: 'UTC' })}</td>
                          <td className="py-2 px-3 text-muted italic">{lot.broker || '—'}</td>
                          <td className="py-2 px-3 text-right text-muted">{formatNumber(lot.buyPrice, decimals)}</td>
                          <td className="py-2 px-3 text-right text-muted">{formatNumber(displayRemaining, 0)}</td>

                          <td className="py-2 px-3 text-right">
                            <input
                                type="text"
                                inputMode="decimal"
                                value={allocations[lot.buyTradeId] ?? ''}
                                onChange={(e) => handleAllocationChange(lot.buyTradeId, e.target.value)}
                                className="w-20 border border-border rounded px-1 py-0.5 text-xs bg-input text-foreground focus:outline-none focus:border-green-500 text-right"
                            />
                          </td>

                          <td className="py-2 px-3 text-right">
                            <input
                                type="text"
                                inputMode="decimal"
                                value={price ? price : (allocationPrices[lot.buyTradeId] ?? '')}
                                onChange={(e) => handleAllocationPriceChange(lot.buyTradeId, e.target.value)}
                                disabled={!!price}
                                className={`w-20 border border-border rounded px-1 py-0.5 text-xs bg-input text-foreground focus:outline-none focus:border-green-500 text-right ${!!price ? 'opacity-50 cursor-not-allowed' : ''}`}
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
                            ) : <span className="text-muted">—</span>}
                          </td>
                        </tr>
                    );
                  })}
                  <tr className="bg-card/80 border-t-2 border-border font-semibold text-foreground">
                    <td className="py-2 px-3 text-left" colSpan={2}>Total remaining</td>
                    <td className="py-2 px-3 text-right">{formatNumber(lotSummary.avgBuyPrice, decimals)}</td>
                    <td className="py-2 px-3 text-right">{formatNumber(toDisplay(lotSummary.totalRemaining), 0)}</td>
                    <td className="py-2 px-3 text-right text-muted">—</td>
                    <td className="py-2 px-3 text-right text-muted">—</td>
                    <td className="py-2 px-3 text-right text-muted">—</td>
                  </tr>
                  </tbody>
                </table>
              </div>
          )}
        </div>

        <div className="bg-card border border-border rounded p-3 text-sm space-y-1 mt-4">
          <div className="flex justify-between text-muted">
            <span>Total Proceeds:</span>
            <span className="text-foreground font-medium">{formatNumber(calculatedTotalSaleValue, decimals)}</span>
          </div>
          <div className="flex justify-between text-muted font-medium pt-2 border-t border-border">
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
