'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import EditTradeModal from './EditTradeModal';

export type InventoryLotForClient = {
  id: string;
  buyDatetime: string; 
  buyPrice: number;
  originalQuantity: number;
  remainingQuantity: number;
  broker?: string; 
};

export type InventorySummary = {
  ticker: string;
  totalRemaining: number;
  avgBuyPrice: number;
  lots: InventoryLotForClient[];
  initialCurrentPrice?: number | null;
  initialUpdatedAt?: string | null;
};

type Props = {
  summaries: InventorySummary[];
};

type RowPriceState = {
  value: string;
  updatedAt: string | null;
  saving: boolean;
  error: string | null;
};

type Trade = {
  id: string;
  ticker: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  datetime: Date; 
  fees: number | null;
  notes: string | null;
  broker: string | null;
};

// Types for Sorting
type SortKey = 'ticker' | 'pnl';
type SortDir = 'asc' | 'desc';

type LotSortKey = 'buyDatetime' | 'broker' | 'buyPrice' | 'originalQuantity' | 'remainingQuantity';

export default function InventoryTable({ summaries }: Props) {
  const router = useRouter();
  const [selected, setSelected] = useState<InventorySummary | null>(null);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

  // Sorting State for Main Table
  const [sortKey, setSortKey] = useState<SortKey>('ticker');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  // Sorting State for Lot Details
  const [lotSortKey, setLotSortKey] = useState<LotSortKey>('buyDatetime');
  const [lotSortDir, setLotSortDir] = useState<SortDir>('desc');

  const [priceState, setPriceState] = useState<Record<string, RowPriceState>>(
    () => {
      const initial: Record<string, RowPriceState> = {};
      for (const s of summaries) {
        initial[s.ticker] = {
          value: s.initialCurrentPrice != null ? String(s.initialCurrentPrice) : '',
          updatedAt: s.initialUpdatedAt ?? null,
          saving: false,
          error: null,
        };
      }
      return initial;
    },
  );

  useEffect(() => {
    setPriceState((prev) => {
      const next: Record<string, RowPriceState> = { ...prev };
      for (const s of summaries) {
        if (!next[s.ticker]) {
          next[s.ticker] = {
            value: s.initialCurrentPrice != null ? String(s.initialCurrentPrice) : '',
            updatedAt: s.initialUpdatedAt ?? null,
            saving: false,
            error: null,
          };
        }
      }
      const tickers = new Set(summaries.map((s) => s.ticker));
      for (const key of Object.keys(next)) {
        if (!tickers.has(key)) delete next[key];
      }
      return next;
    });
  }, [summaries]);

  const hasData = summaries && summaries.length > 0;

  // Helper to calculate PnL value for sorting
  const getUnrealizedPnLValue = (summary: InventorySummary) => {
    const ps = priceState[summary.ticker];
    if (!ps || !ps.value) return -Infinity; // Treat missing price as lowest
    const curr = Number(ps.value);
    if (!Number.isFinite(curr) || summary.avgBuyPrice <= 0) return -Infinity;
    return (curr - summary.avgBuyPrice) * summary.totalRemaining;
  };

  // Sort Logic for Main Table
  const sortedSummaries = useMemo(() => {
    const data = [...summaries];
    return data.sort((a, b) => {
      if (sortKey === 'ticker') {
        return sortDir === 'asc' 
          ? a.ticker.localeCompare(b.ticker) 
          : b.ticker.localeCompare(a.ticker);
      } else { // 'pnl'
        const valA = getUnrealizedPnLValue(a);
        const valB = getUnrealizedPnLValue(b);
        return sortDir === 'asc' ? valA - valB : valB - valA;
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaries, sortKey, sortDir, priceState]); 
  // Dependency on priceState ensures re-sort when user types new price

  // Sort Logic for Lot Details
  const sortedLots = useMemo(() => {
    if (!selected) return [];
    const lots = [...selected.lots];
    return lots.sort((a, b) => {
      let valA: any = a[lotSortKey];
      let valB: any = b[lotSortKey];

      if (lotSortKey === 'broker') {
        valA = valA || ''; // Handle undefined broker
        valB = valB || '';
        return lotSortDir === 'asc' 
          ? valA.localeCompare(valB) 
          : valB.localeCompare(valA);
      }
      
      // Dates string comparison works for ISO, but safer to use timestamps
      if (lotSortKey === 'buyDatetime') {
        return lotSortDir === 'asc' 
          ? new Date(valA).getTime() - new Date(valB).getTime() 
          : new Date(valB).getTime() - new Date(valA).getTime();
      }

      // Numbers
      return lotSortDir === 'asc' ? valA - valB : valB - valA;
    });
  }, [selected, lotSortKey, lotSortDir]);

  const handleHeaderClick = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc'); // Default to asc for new column
    }
  };

  const handleLotHeaderClick = (key: LotSortKey) => {
    if (lotSortKey === key) {
      setLotSortDir(lotSortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setLotSortKey(key);
      setLotSortDir('asc');
    }
  };

  const renderSortIndicator = (currentKey: string, targetKey: string, dir: SortDir) => {
    if (currentKey !== targetKey) return null;
    return <span className="ml-1 text-[10px] text-zinc-500">{dir === 'asc' ? '▲' : '▼'}</span>;
  };

  function handlePriceChange(ticker: string, value: string) {
    setPriceState((prev) => ({
      ...prev,
      [ticker]: {
        ...(prev[ticker] ?? { value: '', updatedAt: null, saving: false, error: null }),
        value,
        error: null,
      },
    }));
  }

  async function handleSavePrice(ticker: string) {
    const state = priceState[ticker];
    if (!state) return;
    const num = Number(state.value);
    if (!Number.isFinite(num) || num <= 0) {
      setPriceState((prev) => ({ ...prev, [ticker]: { ...state, error: 'Price must be a positive number.' } }));
      return;
    }
    try {
      setPriceState((prev) => ({ ...prev, [ticker]: { ...state, saving: true, error: null } }));
      const res = await fetch('/api/positions/current-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker, price: num }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to save price');
      const record = data.tickerPrice;
      if (!record) throw new Error('Missing tickerPrice in response');
      setPriceState((prev) => ({
        ...prev,
        [ticker]: {
          value: String(record.price),
          updatedAt: record.updatedAt ?? new Date().toISOString(),
          saving: false,
          error: null,
        },
      }));
    } catch (err: any) {
      setPriceState((prev) => ({ ...prev, [ticker]: { ...state, saving: false, error: err.message || 'Error saving price.' } }));
    }
  }

  async function handleEdit(tradeId: string) {
    try {
      const res = await fetch(`/api/trades/${tradeId}`);
      const data = await res.json();
      if (data.ok) {
        const trade = { ...data.trade, datetime: new Date(data.trade.datetime) };
        setEditingTrade(trade);
      } else {
        alert('Failed to load trade details');
      }
    } catch (err) {
      console.error(err);
      alert('Error loading trade details');
    }
  }

  function formatUpdatedAt(updatedAt: string | null) {
    if (!updatedAt) return 'Not set';
    const d = new Date(updatedAt);
    return `Last updated: ${d.toLocaleDateString(undefined, { timeZone: 'UTC' })}`; 
  }

  function computePnl(row: InventorySummary) {
    const ps = priceState[row.ticker];
    if (!ps || !ps.value) return { text: '—', roiText: null, className: 'text-zinc-500' };
    const curr = Number(ps.value);
    if (!Number.isFinite(curr) || row.avgBuyPrice <= 0) return { text: '—', roiText: null, className: 'text-zinc-500' };
    const pnl = (curr - row.avgBuyPrice) * row.totalRemaining;
    const roi = ((curr - row.avgBuyPrice) / row.avgBuyPrice) * 100;
    const text = formatNumber(pnl, 2);
    const roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
    let className = '';
    if (pnl > 0) className = 'text-green-500 font-semibold';
    else if (pnl < 0) className = 'text-red-500 font-semibold';
    return { text, roiText, className };
  }

  function computeLotPnl(lot: InventoryLotForClient, ticker: string) {
    const ps = priceState[ticker];
    if (!ps || !ps.value) return { text: '—', roiText: null, className: 'text-zinc-500' };
    const curr = Number(ps.value);
    if (!Number.isFinite(curr) || lot.buyPrice <= 0) return { text: '—', roiText: null, className: 'text-zinc-500' };
    const pnl = (curr - lot.buyPrice) * lot.remainingQuantity;
    const roi = ((curr - lot.buyPrice) / lot.buyPrice) * 100;
    const text = formatNumber(pnl, 2);
    const roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
    let className = '';
    if (pnl > 0) className = 'text-green-500 font-semibold';
    else if (pnl < 0) className = 'text-red-500 font-semibold';
    return { text, roiText, className };
  }

  return (
    <>
      {!hasData ? (
        <p className="text-sm text-zinc-500">
          No open inventory. Add some BUY trades to see positions here.
        </p>
      ) : (
        <div className="overflow-x-auto text-sm border border-zinc-800 rounded-lg">
          <table className="min-w-full border-collapse">
            <thead>
              <tr className="border-b border-zinc-700 bg-zinc-900 text-zinc-300">
                <th 
                  className="text-left py-2 px-3 font-medium cursor-pointer hover:bg-zinc-800 select-none"
                  onClick={() => handleHeaderClick('ticker')}
                >
                  Ticker {renderSortIndicator(sortKey, 'ticker', sortDir)}
                </th>
                <th className="text-right py-2 px-3 font-medium">Total Remaining Qty</th>
                <th className="text-right py-2 px-3 font-medium">Avg Buy Price</th>
                <th className="text-right py-2 px-3 font-medium">Current Price</th>
                <th 
                  className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-800 select-none"
                  onClick={() => handleHeaderClick('pnl')}
                >
                  Unrealized PnL {renderSortIndicator(sortKey, 'pnl', sortDir)}
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedSummaries.map((row) => {
                const ps = priceState[row.ticker];
                const pnlInfo = computePnl(row);
                return (
                  <tr key={row.ticker} className="border-b border-zinc-800 last:border-0 hover:bg-zinc-900/50 transition-colors">
                    <td className="py-2 px-3 font-mono">
                      <button type="button" onClick={() => setSelected(row)} className="underline text-zinc-200 hover:text-green-500 decoration-zinc-600 hover:decoration-green-500 underline-offset-2">
                        {row.ticker}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-right text-zinc-300">{formatQuantity(row.totalRemaining)}</td>
                    <td className="py-2 px-3 text-right text-zinc-300">{formatNumber(row.avgBuyPrice, 2)}</td>
                    <td className="py-2 px-3 text-right align-top">
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-2">
                          <input type="number" step="any" min="0" value={ps?.value ?? ''} onChange={(e) => handlePriceChange(row.ticker, e.target.value)} className="w-24 border border-zinc-600 rounded px-1 py-0.5 text-xs text-right bg-transparent text-white focus:outline-none focus:border-green-500" placeholder="Price" />
                          <button type="button" onClick={() => handleSavePrice(row.ticker)} disabled={ps?.saving} className="px-2 py-0.5 text-xs rounded border border-zinc-700 bg-zinc-800 text-zinc-300 hover:bg-zinc-700 disabled:opacity-60 transition-colors">
                            {ps?.saving ? '...' : 'Save'}
                          </button>
                        </div>
                        <div className="text-[10px] text-zinc-500">{formatUpdatedAt(ps?.updatedAt ?? null)}</div>
                        {ps?.error && <div className="text-[10px] text-red-500">{ps.error}</div>}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <span className={pnlInfo.className}>
                        {pnlInfo.text}
                        {pnlInfo.roiText && pnlInfo.text !== '—' && ` (${pnlInfo.roiText})`}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl max-w-xl w-full mx-4 p-5 text-sm" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-white">{selected.ticker} – Lot Details</h3>
              <button type="button" onClick={() => setSelected(null)} className="text-xs px-2 py-1 rounded border border-zinc-700 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors">Close</button>
            </div>
            <div className="overflow-x-auto border border-zinc-700 rounded">
              <table className="min-w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-zinc-700 bg-zinc-800 text-zinc-300">
                    <th 
                      className="text-left py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleLotHeaderClick('buyDatetime')}
                    >
                      Buy Date {renderSortIndicator(lotSortKey, 'buyDatetime', lotSortDir)}
                    </th>
                    <th 
                      className="text-left py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleLotHeaderClick('broker')}
                    >
                      Broker {renderSortIndicator(lotSortKey, 'broker', lotSortDir)}
                    </th>
                    <th 
                      className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleLotHeaderClick('buyPrice')}
                    >
                      Buy Price {renderSortIndicator(lotSortKey, 'buyPrice', lotSortDir)}
                    </th>
                    <th 
                      className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleLotHeaderClick('originalQuantity')}
                    >
                      Original Qty {renderSortIndicator(lotSortKey, 'originalQuantity', lotSortDir)}
                    </th>
                    <th 
                      className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleLotHeaderClick('remainingQuantity')}
                    >
                      Remaining Qty {renderSortIndicator(lotSortKey, 'remainingQuantity', lotSortDir)}
                    </th>
                    <th className="text-right py-2 px-3 font-medium">Unrealized PnL</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLots.map((lot, idx) => {
                    const pnlInfo = computeLotPnl(lot, selected.ticker);
                    return (
                      <tr key={idx} onClick={() => handleEdit(lot.id)} className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800 cursor-pointer transition-colors" title="Click to edit this Buy trade">
                        <td className="py-2 px-3 text-zinc-400">{new Date(lot.buyDatetime).toLocaleDateString(undefined, { timeZone: 'UTC' })}</td>
                        <td className="py-2 px-3 text-zinc-400 italic">{lot.broker || '—'}</td>
                        <td className="py-2 px-3 text-right text-zinc-400">{formatNumber(lot.buyPrice, 2)}</td>
                        <td className="py-2 px-3 text-right text-zinc-400">{formatQuantity(lot.originalQuantity)}</td>
                        <td className="py-2 px-3 text-right text-zinc-300 font-medium">{formatQuantity(lot.remainingQuantity)}</td>
                        <td className="py-2 px-3 text-right">
                          <span className={pnlInfo.className}>
                            {pnlInfo.text}
                            {pnlInfo.roiText && pnlInfo.text !== '—' && ` (${pnlInfo.roiText})`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {editingTrade && <EditTradeModal trade={editingTrade} onClose={() => { setEditingTrade(null); router.refresh(); }} onSwitch={handleEdit} />}
    </>
  );
}