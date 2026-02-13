'use client';

import { useEffect, useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import EditTradeModal from './EditTradeModal';
import { useUnit } from '@/components/UnitContext';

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
  onSellClick?: (ticker: string) => void;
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

type SortDir = 'asc' | 'desc';
type SortKey = 'ticker' | 'pnl' | 'invested' | 'marketValue';
type LotSortKey = 'buyDatetime' | 'broker' | 'buyPrice' | 'originalQuantity' | 'remainingQuantity';
type SortState<T> = { key: T; dir: SortDir }[];

export default function InventoryTable({ summaries, onSellClick }: Props) {
  const router = useRouter();
  const { unit, toDisplay, label, decimals } = useUnit();

  const [selected, setSelected] = useState<InventorySummary | null>(null);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

  const [sortHistory, setSortHistory] = useState<SortState<SortKey>>([{ key: 'ticker', dir: 'asc' }]);
  const [lotSortHistory, setLotSortHistory] = useState<SortState<LotSortKey>>([{ key: 'buyPrice', dir: 'desc' }]);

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

  const [priceState, setPriceState] = useState<Record<string, RowPriceState>>(() => {
    const initial: Record<string, RowPriceState> = {};
    for (const s of summaries) {
      initial[s.ticker] = {
        value: s.initialCurrentPrice != null ? formatInput(String(s.initialCurrentPrice)) : '',
        updatedAt: s.initialUpdatedAt ?? null,
        saving: false,
        error: null,
      };
    }
    return initial;
  });

  useEffect(() => {
    setPriceState((prev) => {
      const next: Record<string, RowPriceState> = { ...prev };
      for (const s of summaries) {
        if (!next[s.ticker]) {
          next[s.ticker] = {
            value: s.initialCurrentPrice != null ? formatInput(String(s.initialCurrentPrice)) : '',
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

  const grandTotals = useMemo(() => {
    let invested = 0;
    let marketValue = 0;
    let pnl = 0;

    for (const s of summaries) {
      const ps = priceState[s.ticker];
      const rowInvested = s.totalRemaining * s.avgBuyPrice;
      invested += rowInvested;

      if (ps && ps.value) {
        const curr = getRawValue(ps.value);
        if (Number.isFinite(curr)) {
          const rowMarketValue = s.totalRemaining * curr;
          marketValue += rowMarketValue;
          if (s.avgBuyPrice > 0) {
            pnl += (rowMarketValue - rowInvested);
          }
        }
      }
    }
    return { invested, marketValue, pnl };
  }, [summaries, priceState]);

  const handleSort = <T extends string>(key: T, history: SortState<T>, setHistory: (val: SortState<T>) => void) => {
    const currentPrimary = history[0];
    if (currentPrimary && currentPrimary.key === key) {
      if (currentPrimary.dir === 'asc') setHistory([{ ...currentPrimary, dir: 'desc' }, ...history.slice(1)]);
      else setHistory(history.filter(h => h.key !== key));
    } else {
      setHistory([{ key, dir: 'asc' as SortDir }, ...history.filter(h => h.key !== key)].slice(0, 2));
    }
  };

  const handleHeaderClick = (key: SortKey) => handleSort(key, sortHistory, setSortHistory);
  const handleLotHeaderClick = (key: LotSortKey) => handleSort(key, lotSortHistory, setLotSortHistory);

  const renderSortIndicator = <T extends string>(history: SortState<T>, targetKey: T) => {
    const index = history.findIndex(h => h.key === targetKey);
    const isActive = index !== -1;
    const direction = isActive ? history[index].dir : 'asc';
    return <span className={`ml-1 inline-block w-4 text-center text-[10px] ${isActive ? (index === 0 ? 'text-foreground' : 'text-muted') : 'invisible'}`}>{direction === 'asc' ? '▲' : '▼'}{index > 0 && <sup className="ml-0.5">{index + 1}</sup>}</span>;
  };

  const getValues = (summary: InventorySummary) => {
    const ps = priceState[summary.ticker];
    const currentPrice = (ps && ps.value) ? getRawValue(ps.value) : 0;
    const hasPrice = (ps && ps.value && Number.isFinite(currentPrice));
    const invested = summary.totalRemaining * summary.avgBuyPrice;
    const marketValue = hasPrice ? (summary.totalRemaining * currentPrice) : -Infinity;
    const pnl = hasPrice ? (marketValue - invested) : -Infinity;
    return { invested, marketValue, pnl };
  };

  const sortedSummaries = useMemo(() => {
    const data = [...summaries];
    return data.sort((a, b) => {
      for (const { key, dir } of sortHistory) {
        let valA, valB;
        const valuesA = getValues(a);
        const valuesB = getValues(b);
        if (key === 'ticker') {
          valA = a.ticker; valB = b.ticker;
          const cmp = valA.localeCompare(valB);
          if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
        } else if (key === 'invested') {
          valA = valuesA.invested; valB = valuesB.invested;
          if (valA !== valB) return dir === 'asc' ? valA - valB : valB - valA;
        } else if (key === 'marketValue') {
          valA = valuesA.marketValue; valB = valuesB.marketValue;
          if (valA !== valB) return dir === 'asc' ? valA - valB : valB - valA;
        } else {
          valA = valuesA.pnl; valB = valuesB.pnl;
          if (valA !== valB) return dir === 'asc' ? valA - valB : valB - valA;
        }
      }
      return 0;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summaries, sortHistory, priceState]);

  const sortedLots = useMemo(() => {
    if (!selected) return [];
    const lots = [...selected.lots];
    return lots.sort((a, b) => {
      for (const { key, dir } of lotSortHistory) {
        let valA: any = a[key];
        let valB: any = b[key];
        let cmp = 0;
        if (key === 'broker') {
          valA = valA || ''; valB = valB || '';
          cmp = valA.localeCompare(valB);
        } else if (key === 'buyDatetime') {
          cmp = new Date(valA).getTime() - new Date(valB).getTime();
        } else {
          cmp = Number(valA) - Number(valB);
        }
        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [selected, lotSortHistory]);

  function handlePriceChange(ticker: string, value: string) {
    setPriceState((prev) => ({ ...prev, [ticker]: { ...(prev[ticker] ?? { value: '', updatedAt: null, saving: false, error: null }), value: formatInput(value), error: null, }, }));
  }

  async function handleSavePrice(ticker: string) {
    const state = priceState[ticker];
    if (!state) return;
    const num = getRawValue(state.value);
    if (!Number.isFinite(num) || num <= 0) {
      setPriceState((prev) => ({ ...prev, [ticker]: { ...state, error: 'Price must be a positive number.' } }));
      return;
    }
    try {
      setPriceState((prev) => ({ ...prev, [ticker]: { ...state, saving: true, error: null } }));
      const res = await fetch('/api/positions/current-prices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticker, price: num }) });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to save price');
      const record = data.tickerPrice;
      if (!record) throw new Error('Missing tickerPrice in response');
      setPriceState((prev) => ({ ...prev, [ticker]: { value: formatInput(String(record.price)), updatedAt: record.updatedAt ?? new Date().toISOString(), saving: false, error: null } }));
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
      } else { alert('Failed to load trade details'); }
    } catch (err) { console.error(err); alert('Error loading trade details'); }
  }

  function formatUpdatedAt(updatedAt: string | null) {
    if (!updatedAt) return 'Not set';
    const d = new Date(updatedAt);
    return `Last updated: ${d.toLocaleDateString(undefined, { timeZone: 'UTC' })}`;
  }

  function computeRowValues(row: InventorySummary) {
    const ps = priceState[row.ticker];
    const invested = row.totalRemaining * row.avgBuyPrice;
    let marketValueText = '—';
    let pnlText = '—';
    let roiText: string | null = null;
    let className = 'text-muted';

    if (ps && ps.value) {
      const curr = getRawValue(ps.value);
      if (Number.isFinite(curr)) {
        const marketVal = row.totalRemaining * curr;
        marketValueText = formatNumber(marketVal, decimals);
        if (row.avgBuyPrice > 0) {
          const pnl = marketVal - invested;
          pnlText = formatNumber(pnl, decimals);
          const roi = ((curr - row.avgBuyPrice) / row.avgBuyPrice) * 100;
          roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
          if (pnl > 0) className = 'text-green-600 font-semibold';
          else if (pnl < 0) className = 'text-red-600 font-semibold';
        }
      }
    }
    return { investedText: formatNumber(invested, decimals), marketValueText, pnlText, roiText, className };
  }

  function computeLotPnl(lot: InventoryLotForClient, ticker: string) {
    const ps = priceState[ticker];
    if (!ps || !ps.value) return { text: '—', roiText: null, className: 'text-muted' };
    const curr = getRawValue(ps.value);
    if (!Number.isFinite(curr) || lot.buyPrice <= 0) return { text: '—', roiText: null, className: 'text-muted' };
    const pnl = (curr - lot.buyPrice) * lot.remainingQuantity;
    const roi = ((curr - lot.buyPrice) / lot.buyPrice) * 100;
    const text = formatNumber(pnl, decimals);
    const roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
    let className = '';
    if (pnl > 0) className = 'text-green-600 font-semibold';
    else if (pnl < 0) className = 'text-red-600 font-semibold';
    return { text, roiText, className };
  }

  const HeaderCell = ({ label, sortKey, align = 'right', onClick }: { label: string, sortKey: SortKey | LotSortKey, align?: 'left'|'right', onClick: () => void }) => (
      <th className={`py-2 px-3 font-medium cursor-pointer hover:bg-muted/10 select-none ${align === 'left' ? 'text-left' : 'text-right'}`} onClick={onClick}>
        <div className={`flex items-center gap-1 ${align === 'left' ? 'justify-start' : 'justify-end'}`}>
          {label}
          {['ticker', 'pnl', 'invested', 'marketValue'].includes(sortKey as string) ? renderSortIndicator(sortHistory as SortState<string>, sortKey as string) : renderSortIndicator(lotSortHistory as SortState<string>, sortKey as string)}
        </div>
      </th>
  );

  return (
      <>
        {!hasData ? (
            <p className="text-sm text-muted">
              No open inventory. Add some BUY trades to see positions here.
            </p>
        ) : (
            <div className="overflow-x-auto text-sm border border-border rounded-lg">
              <table className="min-w-full border-collapse">
                <thead>
                <tr className="border-b border-border bg-card text-muted">
                  <HeaderCell label="Ticker" sortKey="ticker" align="left" onClick={() => handleHeaderClick('ticker')} />
                  <th className="text-right py-2 px-3 font-medium">Avg Buy Price</th>
                  <HeaderCell label="Invested" sortKey="invested" onClick={() => handleHeaderClick('invested')} />
                  <th className="text-right py-2 px-3 font-medium">Current Price</th>
                  <HeaderCell label="Market Value" sortKey="marketValue" onClick={() => handleHeaderClick('marketValue')} />
                  <HeaderCell label="Unrealized PnL" sortKey="pnl" onClick={() => handleHeaderClick('pnl')} />
                </tr>
                </thead>
                <tbody>
                {sortedSummaries.map((row) => {
                  const ps = priceState[row.ticker];
                  const vals = computeRowValues(row);
                  const displayQty = unit === 'lots' ? row.totalRemaining / 100 : row.totalRemaining;

                  return (
                      <tr
                          key={row.ticker}
                          className="border-b border-border last:border-0 hover:bg-muted/5 transition-colors cursor-pointer"
                          onClick={() => setSelected(row)}
                      >
                        <td className="py-2 px-3">
                          <div className="flex flex-col items-start">
                            <button
                                type="button"
                                className="font-mono text-foreground font-medium hover:text-green-600 decoration-muted hover:decoration-green-600 underline-offset-2 underline mb-0.5"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelected(row);
                                }}
                            >
                              {row.ticker}
                            </button>
                            <span className="text-xs text-muted">
                          {formatQuantity(displayQty)} {label}
                        </span>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right text-foreground">{formatNumber(row.avgBuyPrice, decimals)}</td>
                        <td className="py-2 px-3 text-right text-foreground">{vals.investedText}</td>
                        <td className="py-2 px-3 text-right align-top" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-col items-end gap-1">
                            <div className="flex items-center gap-2">
                              <input type="text" inputMode="decimal" value={ps?.value ?? ''} onChange={(e) => handlePriceChange(row.ticker, e.target.value)} className="w-24 border border-border rounded px-1 py-0.5 text-xs text-right bg-transparent text-foreground focus:outline-none focus:border-green-500" placeholder="Price" />
                              <button type="button" onClick={() => handleSavePrice(row.ticker)} disabled={ps?.saving} className="px-2 py-0.5 text-xs rounded border border-border bg-card text-muted hover:bg-border disabled:opacity-60 transition-colors">
                                {ps?.saving ? '...' : 'Save'}
                              </button>
                            </div>
                            <div className="text-[10px] text-muted">{formatUpdatedAt(ps?.updatedAt ?? null)}</div>
                            {ps?.error && <div className="text-[10px] text-red-500">{ps.error}</div>}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right text-foreground">{vals.marketValueText}</td>
                        <td className="py-2 px-3 text-right">
                          <div className={`flex flex-col items-end ${vals.className}`}>
                            <span>{vals.pnlText}</span>
                            {vals.roiText && vals.pnlText !== '—' && (
                                <span className="text-[10px] opacity-80 font-normal">
                            ({vals.roiText})
                          </span>
                            )}
                          </div>
                        </td>
                      </tr>
                  );
                })}
                {/* Grand Totals Row */}
                <tr className="bg-card/80 border-t-2 border-border font-bold text-foreground">
                  <td className="py-3 px-3 text-left">Totals</td>
                  <td className="py-3 px-3 text-right">—</td>
                  <td className="py-3 px-3 text-right">{formatNumber(grandTotals.invested, decimals)}</td>
                  <td className="py-3 px-3 text-right">—</td>
                  <td className="py-3 px-3 text-right">{formatNumber(grandTotals.marketValue, decimals)}</td>
                  <td className={`py-3 px-3 text-right ${grandTotals.pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatNumber(grandTotals.pnl, decimals)}
                  </td>
                </tr>
                </tbody>
              </table>
            </div>
        )}

        {selected && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setSelected(null)}>
              <div
                  className="bg-card border border-border rounded-lg shadow-2xl max-w-xl w-full mx-4 p-5 text-sm flex flex-col max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-4 shrink-0">
                  <h3 className="text-base font-semibold text-foreground">{selected.ticker} – Lot Details</h3>
                  <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => {
                          setSelected(null);
                          if (onSellClick) onSellClick(selected.ticker);
                        }}
                        className="text-xs px-3 py-1 rounded bg-red-600 text-white hover:bg-red-700 transition-colors font-medium"
                    >
                      Sell
                    </button>
                    <button type="button" onClick={() => setSelected(null)} className="text-xs px-2 py-1 rounded border border-border text-muted hover:text-foreground hover:bg-border transition-colors">Close</button>
                  </div>
                </div>

                <div className="overflow-auto border border-border rounded min-h-0">
                  <table className="min-w-full border-collapse text-xs">
                    <thead className="sticky top-0 bg-card z-10">
                    <tr className="border-b border-border bg-card text-muted">
                      <HeaderCell label="Buy Date" sortKey="buyDatetime" align="left" onClick={() => handleLotHeaderClick('buyDatetime')} />
                      <HeaderCell label="Broker" sortKey="broker" align="left" onClick={() => handleLotHeaderClick('broker')} />
                      <HeaderCell label="Buy Price" sortKey="buyPrice" onClick={() => handleLotHeaderClick('buyPrice')} />
                      <HeaderCell label={`Original ${label}`} sortKey="originalQuantity" onClick={() => handleLotHeaderClick('originalQuantity')} />
                      <HeaderCell label={`Remaining ${label}`} sortKey="remainingQuantity" onClick={() => handleLotHeaderClick('remainingQuantity')} />
                      <th className="text-right py-2 px-3 font-medium">Unrealized PnL</th>
                    </tr>
                    </thead>
                    <tbody>
                    {sortedLots.map((lot, idx) => {
                      const pnlInfo = computeLotPnl(lot, selected.ticker);
                      const displayOriginal = unit === 'lots' ? lot.originalQuantity / 100 : lot.originalQuantity;
                      const displayRemaining = unit === 'lots' ? lot.remainingQuantity / 100 : lot.remainingQuantity;

                      return (
                          <tr key={idx} onClick={() => handleEdit(lot.id)} className="border-b border-border last:border-0 hover:bg-muted/5 cursor-pointer transition-colors" title="Click to edit this Buy trade">
                            <td className="py-2 px-3 text-muted">{new Date(lot.buyDatetime).toLocaleDateString(undefined, { timeZone: 'UTC' })}</td>
                            <td className="py-2 px-3 text-muted italic">{lot.broker || '—'}</td>
                            <td className="py-2 px-3 text-right text-muted">{formatNumber(lot.buyPrice, decimals)}</td>
                            <td className="py-2 px-3 text-right text-muted">{formatQuantity(displayOriginal)}</td>
                            <td className="py-2 px-3 text-right text-foreground font-medium">{formatQuantity(displayRemaining)}</td>
                            <td className="py-2 px-3 text-right">
                              <div className={`flex flex-col items-end ${pnlInfo.className}`}>
                                <span>{pnlInfo.text}</span>
                                {pnlInfo.roiText && pnlInfo.text !== '—' && (
                                    <span className="text-[10px] opacity-80 font-normal">
                                ({pnlInfo.roiText})
                              </span>
                                )}
                              </div>
                            </td>
                          </tr>
                      );
                    })}
                    {/* Summary Row for Lot Details */}
                    {(() => {
                      const vals = computeRowValues(selected);
                      const totalOriginal = selected.lots.reduce((sum, lot) => sum + lot.originalQuantity, 0);
                      const displayOriginalQty = unit === 'lots' ? totalOriginal / 100 : totalOriginal;
                      const displayQty = unit === 'lots' ? selected.totalRemaining / 100 : selected.totalRemaining;

                      return (
                          <tr className="bg-card/80 border-t-2 border-border font-bold text-foreground">
                            <td className="py-2 px-3 text-left" colSpan={2}>Total</td>
                            <td className="py-2 px-3 text-right">{formatNumber(selected.avgBuyPrice, decimals)}</td>
                            <td className="py-2 px-3 text-right text-muted">{formatQuantity(displayOriginalQty)}</td>
                            <td className="py-2 px-3 text-right">{formatQuantity(displayQty)}</td>
                            <td className="py-2 px-3 text-right">
                              <div className={`flex flex-col items-end ${vals.className}`}>
                                <span>{vals.pnlText}</span>
                                {vals.roiText && vals.pnlText !== '—' && (
                                    <span className="text-[10px] opacity-80 font-normal">
                                 ({vals.roiText})
                               </span>
                                )}
                              </div>
                            </td>
                          </tr>
                      );
                    })()}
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
