'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import EditTradeModal from './EditTradeModal';
import { useUnit } from '@/components/UnitContext'; // Import global context

type RealizedTrade = {
  sellTradeId: string;
  ticker: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  buyDatetime: string;
  sellDatetime: string;
  pnl: number;
  broker?: string;
};

type Props = {
  data: RealizedTrade[];
};

type Timeframe = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'ytd';

type Bucket = {
  key: string;
  labelShort: string;
  labelLong: string;
  pnl: number;
  invested: number;
  sellValue: number; // Added for new column
  trades: RealizedTrade[];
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

// Sort Types
type SortDir = 'asc' | 'desc';
type BucketSortKey = 'labelLong' | 'pnl' | 'invested' | 'sellValue'; // Added new sort keys
type TradeSortKey = 'ticker' | 'buyDatetime' | 'broker' | 'sellDatetime' | 'quantity' | 'buyPrice' | 'sellPrice' | 'pnl';

type SortState<T> = { key: T; dir: SortDir }[];

export default function PnLAnalytics({ data }: Props) {
  const router = useRouter();

  // Use Global Unit Preference
  const { toDisplay, label, decimals } = useUnit();

  const [timeframe, setTimeframe] = useState<Timeframe>('monthly');
  const [selectedBucket, setSelectedBucket] = useState<Bucket | null>(null);
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

  // Sorting State for Buckets Table (Period vs PnL)
  const [bucketSortHistory, setBucketSortHistory] = useState<SortState<BucketSortKey>>([]);

  // Sorting State for Trade Detail Modal
  const [tradeSortHistory, setTradeSortHistory] = useState<SortState<TradeSortKey>>([
    { key: 'sellDatetime', dir: 'desc' }
  ]);

  // Generic Sort Handler
  const handleSort = <T extends string>(
      key: T,
      history: SortState<T>,
      setHistory: (val: SortState<T>) => void
  ) => {
    const currentPrimary = history[0];
    if (currentPrimary && currentPrimary.key === key) {
      if (currentPrimary.dir === 'asc') {
        setHistory([{ ...currentPrimary, dir: 'desc' }, ...history.slice(1)]);
      } else {
        setHistory(history.filter(h => h.key !== key));
      }
    } else {
      const newHistory = [{ key, dir: 'asc' as SortDir }, ...history.filter(h => h.key !== key)];
      setHistory(newHistory.slice(0, 2));
    }
  };

  const handleBucketSort = (key: BucketSortKey) => handleSort(key, bucketSortHistory, setBucketSortHistory);
  const handleTradeSort = (key: TradeSortKey) => handleSort(key, tradeSortHistory, setTradeSortHistory);

  const renderSortIndicator = <T extends string>(history: SortState<T>, targetKey: T) => {
    const index = history.findIndex(h => h.key === targetKey);
    if (index === -1) return null;
    const dirArrow = history[index].dir === 'asc' ? '▲' : '▼';
    return <span className={`ml-1 text-[10px] ${index === 0 ? 'text-foreground' : 'text-muted'}`}>{dirArrow}{index > 0 && <sup className="ml-0.5">{index + 1}</sup>}</span>;
  };

  const HeaderCell = ({ label, sortKey, align = 'right', onClick }: { label: string, sortKey: string, align?: 'left'|'right', onClick: () => void }) => (
      <th className={`py-2 px-3 font-medium cursor-pointer hover:bg-muted/10 select-none ${align === 'left' ? 'text-left' : 'text-right'}`} onClick={onClick}>
        <div className={`flex items-center gap-1 ${align === 'left' ? 'justify-start' : 'justify-end'}`}>
          {label}
          {renderSortIndicator(
              ['labelLong', 'pnl', 'invested', 'sellValue'].includes(sortKey) ? bucketSortHistory as any : tradeSortHistory as any,
              sortKey
          )}
        </div>
      </th>
  );

  const buckets = useMemo(() => buildBuckets(data, timeframe), [data, timeframe]);

  // Sorted Buckets for Table
  const tableBuckets = useMemo(() => {
    const base = [...buckets].sort((a, b) => b.key.localeCompare(a.key));
    if (bucketSortHistory.length === 0) return base;

    return base.sort((a, b) => {
      for (const { key, dir } of bucketSortHistory) {
        let cmp = 0;
        if (key === 'labelLong') {
          cmp = a.key.localeCompare(b.key);
        } else if (key === 'pnl') {
          cmp = a.pnl - b.pnl;
        } else if (key === 'invested') {
          cmp = a.invested - b.invested;
        } else if (key === 'sellValue') {
          cmp = a.sellValue - b.sellValue;
        }
        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [buckets, bucketSortHistory]);

  // Sorted Trades for Modal
  const sortedTrades = useMemo(() => {
    if (!selectedBucket) return [];
    return [...selectedBucket.trades].sort((a, b) => {
      for (const { key, dir } of tradeSortHistory) {
        let valA: any = a[key];
        let valB: any = b[key];
        let cmp = 0;

        if (key === 'broker' || key === 'ticker') {
          valA = valA || '';
          valB = valB || '';
          cmp = valA.localeCompare(valB);
        } else if (key === 'buyDatetime' || key === 'sellDatetime') {
          cmp = new Date(valA).getTime() - new Date(valB).getTime();
        } else {
          // Numbers
          cmp = Number(valA) - Number(valB);
        }

        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [selectedBucket, tradeSortHistory]);

  // Calculate totals for the modal
  const modalTotals = useMemo(() => {
    if (!sortedTrades || sortedTrades.length === 0) return null;

    let totalQty = 0;
    let totalInvested = 0;
    let totalProceeds = 0;
    let totalPnL = 0;

    for (const t of sortedTrades) {
      totalQty += t.quantity;
      totalInvested += t.quantity * t.buyPrice;
      totalProceeds += t.quantity * t.sellPrice;
      totalPnL += t.pnl;
    }

    // Averages are less meaningful across different tickers, but calculating for PnL ROI

    let totalRoiText = null;
    if (totalInvested > 0) {
      const roi = (totalPnL / totalInvested) * 100;
      totalRoiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
    }

    let className = 'text-zinc-400';
    if (totalPnL > 0) className = 'text-green-500 font-semibold';
    else if (totalPnL < 0) className = 'text-red-500 font-semibold';

    return {
      totalQty,
      avgBuyPrice: 0,
      avgSellPrice: 0,
      totalPnL,
      totalPnLText: formatNumber(totalPnL, decimals),
      totalRoiText,
      className
    };
  }, [sortedTrades, decimals]);

  const total = buckets.reduce((sum, b) => sum + b.pnl, 0);
  const maxAbs = buckets.reduce((max, b) => Math.max(max, Math.abs(b.pnl)), 0);
  const chartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chartRef.current) chartRef.current.scrollLeft = chartRef.current.scrollWidth;
  }, [buckets, timeframe]);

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

  return (
      <>
        <div className="space-y-4">
          {/* Timeframe selector */}
          <div className="flex flex-wrap items-center gap-2 justify-between">
            <div className="inline-flex rounded-md border border-border overflow-hidden text-xs sm:text-sm">
              {(['daily', 'weekly', 'monthly', 'yearly', 'ytd'] as Timeframe[]).map((tf) => (
                  <button key={tf} type="button" onClick={() => setTimeframe(tf)} className={`px-3 py-1 transition-colors ${timeframe === tf ? 'bg-foreground text-background font-medium' : 'bg-card text-muted hover:bg-muted/10 hover:text-foreground'} ${tf !== 'daily' ? 'border-l border-border' : ''}`}>{labelTimeframe(tf)}</button>
              ))}
            </div>
            <div className="text-xs sm:text-sm text-muted">Total PnL: <span className={total > 0 ? 'text-green-500 font-semibold' : total < 0 ? 'text-red-500 font-semibold' : 'font-semibold text-foreground'}>{formatNumber(total, decimals)}</span></div>
          </div>

          {/* Chart */}
          {buckets.length === 0 ? <p className="text-sm text-muted">No realized PnL yet. Close some positions to see analytics here.</p> : (
              <div className="border border-border rounded-md p-3 bg-card">
                <div ref={chartRef} className="h-48 flex items-end gap-2 overflow-x-auto overflow-y-visible pb-4 pt-3 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border">
                  {buckets.map((b) => {
                    const abs = Math.abs(b.pnl);
                    const maxBarHeight = 110;
                    const height = maxAbs > 0 ? Math.max((abs / maxAbs) * maxBarHeight, 4) : 4;
                    const positive = b.pnl >= 0;
                    const color = positive ? 'bg-green-600' : 'bg-red-600';
                    return (
                        <button key={b.key} type="button" className="flex flex-col items-center min-w-[48px] cursor-pointer focus:outline-none group" onClick={() => setSelectedBucket(b)}>
                          <div className="text-[10px] mb-1 text-muted group-hover:text-foreground transition-colors">{formatNumber(b.pnl, 0)}</div>
                          <div className={`w-6 rounded-t ${color} hover:opacity-80 transition-opacity`} style={{ height }} />
                          <div className="mt-1 text-[10px] text-center text-muted break-words group-hover:text-foreground group-hover:underline transition-colors">{b.labelShort}</div>
                        </button>
                    );
                  })}
                </div>
              </div>
          )}

          {/* Table view */}
          {buckets.length > 0 && (
              <div className="overflow-x-auto text-sm border border-border rounded-lg">
                <table className="min-w-full border-collapse">
                  <thead>
                  <tr className="border-b border-border bg-card text-muted">
                    <HeaderCell label="Period" sortKey="labelLong" align="left" onClick={() => handleBucketSort('labelLong')} />
                    <HeaderCell label="Invested" sortKey="invested" onClick={() => handleBucketSort('invested')} />
                    <HeaderCell label="Sell Value" sortKey="sellValue" onClick={() => handleBucketSort('sellValue')} />
                    <HeaderCell label="PnL" sortKey="pnl" onClick={() => handleBucketSort('pnl')} />
                  </tr>
                  </thead>
                  <tbody>{tableBuckets.map((b) => (
                      <tr key={b.key} className="border-b border-border last:border-0 hover:bg-muted/5 cursor-pointer transition-colors" onClick={() => setSelectedBucket(b)}>
                        <td className="py-2 px-3 text-muted">{b.labelLong}</td>
                        <td className="py-2 px-3 text-right text-muted">{formatNumber(b.invested, decimals)}</td>
                        <td className="py-2 px-3 text-right text-muted">{formatNumber(b.sellValue, decimals)}</td>
                        <td className="py-2 px-3 text-right">
                          <div className="flex flex-col items-end">
                            <span className={b.pnl > 0 ? 'text-green-500 font-medium' : b.pnl < 0 ? 'text-red-500 font-medium' : 'text-muted'}>
                                {formatNumber(b.pnl, decimals)}
                            </span>
                            {b.invested > 0 && (
                                <span className={`text-[10px] opacity-80 font-normal ${b.pnl > 0 ? 'text-green-500' : b.pnl < 0 ? 'text-red-500' : 'text-muted'}`}>
                                    ({b.pnl >= 0 ? '+' : ''}{formatNumber((b.pnl / b.invested) * 100, 2)}%)
                                </span>
                            )}
                          </div>
                        </td>
                      </tr>
                  ))}</tbody>
                </table>
              </div>
          )}
        </div>

        {/* Modal for trades */}
        {selectedBucket && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setSelectedBucket(null)}>
              <div className="bg-card border border-border rounded-lg shadow-2xl max-w-3xl w-full mx-4 p-6 text-sm flex flex-col max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-4"><h3 className="text-lg font-semibold text-foreground">Trades in {selectedBucket.labelLong}</h3><button type="button" onClick={() => setSelectedBucket(null)} className="text-xs px-2 py-1 rounded border border-border text-muted hover:text-foreground hover:bg-border transition-colors">Close</button></div>
                {selectedBucket.trades.length === 0 ? <p className="text-sm text-muted">No trades in this period.</p> : (
                    <div className="overflow-x-auto border border-border rounded flex-1">
                      <table className="min-w-full border-collapse text-xs sm:text-sm">
                        <thead className="sticky top-0 bg-card z-10 shadow-sm">
                        <tr className="border-b border-border text-muted">
                          <HeaderCell label="Ticker" sortKey="ticker" align="left" onClick={() => handleTradeSort('ticker')} />
                          <HeaderCell label="Buy Date" sortKey="buyDatetime" align="left" onClick={() => handleTradeSort('buyDatetime')} />
                          <HeaderCell label="Broker" sortKey="broker" align="left" onClick={() => handleTradeSort('broker')} />
                          <HeaderCell label="Sell Date" sortKey="sellDatetime" align="left" onClick={() => handleTradeSort('sellDatetime')} />
                          {/* UPDATED HEADER with Dynamic Label */}
                          <HeaderCell label={`Qty (${label})`} sortKey="quantity" onClick={() => handleTradeSort('quantity')} />
                          <HeaderCell label="Buy Price" sortKey="buyPrice" onClick={() => handleTradeSort('buyPrice')} />
                          <HeaderCell label="Sell Price" sortKey="sellPrice" onClick={() => handleTradeSort('sellPrice')} />
                          <HeaderCell label="PnL" sortKey="pnl" onClick={() => handleTradeSort('pnl')} />
                        </tr>
                        </thead>
                        <tbody>
                        {sortedTrades.map((t, idx) => (
                            <tr key={idx} className="border-b border-border last:border-0 hover:bg-muted/5 transition-colors" onClick={() => handleEdit(t.sellTradeId)}>
                              <td className="py-2 px-3 font-mono text-muted">{t.ticker}</td>
                              <td className="py-2 px-3 text-muted">{new Date(t.buyDatetime).toLocaleDateString('en-UK')}</td>
                              <td className="py-2 px-3 text-muted italic">{t.broker || '—'}</td>
                              <td className="py-2 px-3 text-muted">{new Date(t.sellDatetime).toLocaleDateString('en-UK')}</td>
                              {/* UPDATED CELL using toDisplay() */}
                              <td className="py-2 px-3 text-right text-muted">{formatQuantity(toDisplay(t.quantity))}</td>
                              <td className="py-2 px-3 text-right text-muted">{formatNumber(t.buyPrice, decimals)}</td>
                              <td className="py-2 px-3 text-right text-muted">{formatNumber(t.sellPrice, decimals)}</td>
                              <td className="py-2 px-3 text-right">
                                <div className={`flex flex-col items-end`}>
                                  <span className={t.pnl > 0 ? 'text-green-500 font-medium' : t.pnl < 0 ? 'text-red-500 font-medium' : 'text-muted'}>{formatNumber(t.pnl, decimals)}</span>
                                </div>
                              </td>
                            </tr>
                        ))}
                        {/* Summary Row */}
                        {modalTotals && (
                            <tr className="bg-card/80 border-t-2 border-border font-bold text-foreground">
                              <td className="py-2 px-3 text-left" colSpan={4}>Total</td>
                              <td className="py-2 px-3 text-right">{formatQuantity(toDisplay(modalTotals.totalQty))}</td>
                              <td className="py-2 px-3 text-right text-muted">—</td>
                              <td className="py-2 px-3 text-right text-muted">—</td>
                              <td className="py-2 px-3 text-right">
                                <div className={`flex flex-col items-end ${modalTotals.className}`}>
                                  <span>{modalTotals.totalPnLText}</span>
                                  {modalTotals.totalRoiText && (
                                      <span className="text-[10px] opacity-80 font-normal">
                                        ({modalTotals.totalRoiText})
                                        </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                        )}
                        </tbody>
                      </table>
                    </div>
                )}
              </div>
            </div>
        )}

        {editingTrade && <EditTradeModal trade={editingTrade} onClose={() => { setEditingTrade(null); router.refresh(); }} onSwitch={handleEdit} />}
      </>
  );
}

// ... helper functions
function labelTimeframe(tf: Timeframe): string { switch (tf) { case 'daily': return 'Daily'; case 'weekly': return 'Weekly'; case 'monthly': return 'Monthly'; case 'yearly': return 'Yearly'; case 'ytd': return 'YTD'; } }
function buildBuckets(data: RealizedTrade[], tf: Timeframe): Bucket[] { if (!data || data.length === 0) return []; const now = new Date(); const yearNow = now.getFullYear(); const sellDates: Date[] = []; for (const t of data) { const d = new Date(t.sellDatetime); if (!Number.isFinite(d.getTime())) continue; if (tf === 'ytd' && d.getFullYear() !== yearNow) continue; sellDates.push(d); } if (sellDates.length === 0) return []; let minDate = new Date(Math.min(...sellDates.map((d) => d.getTime()))); let maxDate = new Date(Math.max(...sellDates.map((d) => d.getTime()))); const intervals = generateIntervals(minDate, maxDate, tf, yearNow); if (intervals.length === 0) return []; const buckets: Bucket[] = intervals.map((iv) => ({ key: iv.key, labelShort: iv.labelShort, labelLong: iv.labelLong, pnl: 0, invested: 0, sellValue: 0, trades: [], })); const map = new Map<string, Bucket>(); for (const b of buckets) map.set(b.key, b); for (const t of data) { const d = new Date(t.sellDatetime); if (!Number.isFinite(d.getTime())) continue; if (tf === 'ytd' && d.getFullYear() !== yearNow) continue; const { key } = makeBucketKeyAndLabel(d, tf); const bucket = map.get(key); if (!bucket) continue; bucket.pnl += t.pnl; bucket.invested += (t.quantity * t.buyPrice); bucket.sellValue += (t.quantity * t.sellPrice); bucket.trades.push(t); } return buckets.sort((a, b) => a.key.localeCompare(b.key)); }
function generateIntervals(minDate: Date, maxDate: Date, tf: Timeframe, yearNow: number): { key: string; labelShort: string; labelLong: string }[] { const intervals: { key: string; labelShort: string; labelLong: string }[] = []; const min = new Date(minDate); min.setHours(0, 0, 0, 0); const max = new Date(maxDate); max.setHours(23, 59, 59, 999); if (tf === 'daily' || tf === 'ytd') { let start: Date; let end: Date; if (tf === 'ytd') { const jan1 = new Date(yearNow, 0, 1); const today = new Date(); start = jan1; start.setHours(0, 0, 0, 0); end = max < today ? max : today; end.setHours(23, 59, 59, 999); } else { start = min; end = max; } const current = new Date(start); while (current <= end) { const dayOfWeek = current.getDay(); if (dayOfWeek !== 0 && dayOfWeek !== 6) { const { key, labelShort, labelLong } = makeBucketKeyAndLabel(current, tf); intervals.push({ key, labelShort, labelLong }); } current.setDate(current.getDate() + 1); } return intervals; } if (tf === 'weekly') { let weekStart = getWeekRange(min).start; const lastWeekEnd = getWeekRange(max).end; while (weekStart <= lastWeekEnd) { const refDate = new Date(weekStart); const { key, labelShort, labelLong } = makeBucketKeyAndLabel(refDate, 'weekly'); intervals.push({ key, labelShort, labelLong }); weekStart.setDate(weekStart.getDate() + 7); } return intervals; } if (tf === 'monthly') { let y = min.getFullYear(); let m = min.getMonth(); const endY = max.getFullYear(); const endM = max.getMonth(); while (y < endY || (y === endY && m <= endM)) { const refDate = new Date(y, m, 1); const { key, labelShort, labelLong } = makeBucketKeyAndLabel(refDate, 'monthly'); intervals.push({ key, labelShort, labelLong }); m += 1; if (m > 11) { m = 0; y += 1; } } return intervals; } if (tf === 'yearly') { const startYear = min.getFullYear(); const endYear = max.getFullYear(); for (let y = startYear; y <= endYear; y += 1) { const refDate = new Date(y, 0, 1); const { key, labelShort, labelLong } = makeBucketKeyAndLabel(refDate, 'yearly'); intervals.push({ key, labelShort, labelLong }); } return intervals; } return intervals; }
function makeBucketKeyAndLabel(d: Date, tf: Timeframe): { key: string; labelShort: string; labelLong: string } { const y = d.getFullYear(); const m = d.getMonth(); const day = d.getDate(); if (tf === 'daily' || tf === 'ytd') { const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`; const label = d.toLocaleDateString('en-UK', { day: '2-digit', month: 'short', year: '2-digit' }); return { key, labelShort: label, labelLong: label }; } if (tf === 'weekly') { const { week, weekYear } = getISOWeek(d); const key = `${weekYear}-W${String(week).padStart(2, '0')}`; const labelShort = `W${week} ${weekYear}`; const { start, end } = getWeekRange(d); const startLabel = start.toLocaleDateString('en-UK', { day: '2-digit', month: 'short' }); const endLabel = end.toLocaleDateString('en-UK', { day: '2-digit', month: 'short', year: 'numeric' }); const labelLong = `${startLabel} – ${endLabel}`; return { key, labelShort, labelLong }; } if (tf === 'monthly') { const key = `${y}-${String(m + 1).padStart(2, '0')}`; const label = d.toLocaleDateString('en-UK', { month: 'short', year: 'numeric' }); return { key, labelShort: label, labelLong: label }; } const key = `${y}`; const label = String(y); return { key, labelShort: label, labelLong: label }; }
function getISOWeek(d: Date): { week: number; weekYear: number } { const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7)); const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1)); const weekNo = Math.ceil(((+date - +yearStart) / 86400000 + 1) / 7); return { week: weekNo, weekYear: date.getUTCFullYear() }; }
function getWeekRange(d: Date): { start: Date; end: Date } { const date = new Date(d); const day = date.getDay(); const diffToMonday = (day + 6) % 7; const start = new Date(date); start.setDate(date.getDate() - diffToMonday); start.setHours(0, 0, 0, 0); const end = new Date(start); end.setDate(start.getDate() + 6); end.setHours(23, 59, 59, 999); return { start, end }; }
