'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import EditTradeModal from './EditTradeModal';
import { useUnit } from '@/components/UnitContext'; // Import global context

export type RealizedRow = {
  sellTradeId: string;
  ticker: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  buyDatetime: Date;
  sellDatetime: Date;
  pnl: number;
  broker?: string;
};

type Props = {
  rows: RealizedRow[];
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
type SummarySortKey = 'ticker' | 'totalPnL' | 'count';
type DetailSortKey = 'buyDatetime' | 'broker' | 'sellDatetime' | 'buyPrice' | 'sellPrice' | 'quantity' | 'pnl';

type SortState<T> = { key: T; dir: SortDir }[];

export default function RealizedTable({ rows }: Props) {
  const router = useRouter();

  // Use Global Unit Preference
  const { toDisplay, label, decimals } = useUnit();

  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);

  // Sorting State for Main Table
  const [summarySortHistory, setSummarySortHistory] = useState<SortState<SummarySortKey>>([
    { key: 'ticker', dir: 'asc' }
  ]);

  // Sorting State for Detail Table
  const [detailSortHistory, setDetailSortHistory] = useState<SortState<DetailSortKey>>([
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

  const handleSummarySort = (key: SummarySortKey) => handleSort(key, summarySortHistory, setSummarySortHistory);
  const handleDetailSort = (key: DetailSortKey) => handleSort(key, detailSortHistory, setDetailSortHistory);

  const renderSortIndicator = <T extends string>(history: SortState<T>, targetKey: T) => {
    const index = history.findIndex(h => h.key === targetKey);
    if (index === -1) return null;
    const dirArrow = history[index].dir === 'asc' ? '▲' : '▼';

    return (
        <span className={`ml-1 inline-block w-4 text-center text-[10px] ${index === 0 ? 'text-foreground' : 'text-muted'}`}>
        {dirArrow}{index > 0 && <sup className="ml-0.5">{index + 1}</sup>}
      </span>
    );
  };

  const HeaderCell = ({ label, sortKey, align = 'right', onClick }: { label: string, sortKey: string, align?: 'left'|'right', onClick: () => void }) => (
      <th className={`py-2 px-3 font-medium cursor-pointer hover:bg-muted/10 select-none ${align === 'left' ? 'text-left' : 'text-right'}`} onClick={onClick}>
        <div className={`flex items-center gap-1 ${align === 'left' ? 'justify-start' : 'justify-end'}`}>
          {label}
          {/* Type assertion needed because HeaderCell is generic */}
          {renderSortIndicator(
              ['ticker', 'totalPnL', 'count'].includes(sortKey) ? summarySortHistory as any : detailSortHistory as any,
              sortKey
          )}
        </div>
      </th>
  );

  const tickerSummaries = useMemo(() => {
    const groups: Record<string, { totalPnL: number; count: number }> = {};

    for (const row of rows) {
      if (!groups[row.ticker]) {
        groups[row.ticker] = { totalPnL: 0, count: 0 };
      }
      groups[row.ticker].totalPnL += row.pnl;
      groups[row.ticker].count += 1;
    }

    const result = Object.entries(groups)
        .map(([ticker, data]) => ({
          ticker,
          totalPnL: data.totalPnL,
          count: data.count,
        }));

    return result.sort((a, b) => {
      for (const { key, dir } of summarySortHistory) {
        let cmp = 0;
        if (key === 'ticker') cmp = a.ticker.localeCompare(b.ticker);
        else if (key === 'totalPnL') cmp = a.totalPnL - b.totalPnL;
        else if (key === 'count') cmp = a.count - b.count;
        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [rows, summarySortHistory]);

  // Calculate Grand Total PnL
  const grandTotalPnL = useMemo(() => {
    return rows.reduce((sum, row) => sum + row.pnl, 0);
  }, [rows]);

  const detailRows = useMemo(() => {
    if (!selectedTicker) return [];

    const filtered = rows.filter((r) => r.ticker === selectedTicker);

    return filtered.sort((a, b) => {
      for (const { key, dir } of detailSortHistory) {
        let valA: any = a[key];
        let valB: any = b[key];
        let cmp = 0;

        if (key === 'broker') {
          valA = valA || '';
          valB = valB || '';
          cmp = valA.localeCompare(valB);
        } else if (key === 'buyDatetime' || key === 'sellDatetime') {
          cmp = valA.getTime() - valB.getTime();
        } else {
          cmp = Number(valA) - Number(valB);
        }

        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [rows, selectedTicker, detailSortHistory]);

  // Compute Totals for Detail Modal
  const detailTotals = useMemo(() => {
    let totalQty = 0;
    let totalInvested = 0; // for avg buy price
    let totalProceeds = 0; // for avg sell price
    let totalPnL = 0;

    for (const r of detailRows) {
      totalQty += r.quantity;
      totalInvested += r.quantity * r.buyPrice;
      totalProceeds += r.quantity * r.sellPrice;
      totalPnL += r.pnl;
    }

    const avgBuyPrice = totalQty > 0 ? totalInvested / totalQty : 0;
    const avgSellPrice = totalQty > 0 ? totalProceeds / totalQty : 0;

    let totalRoiText = null;
    if (totalInvested > 0) {
      const roi = (totalPnL / totalInvested) * 100;
      totalRoiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
    }

    let className = 'text-muted';
    if (totalPnL > 0) className = 'text-green-500 font-semibold';
    else if (totalPnL < 0) className = 'text-red-500 font-semibold';

    return {
      totalQty,
      avgBuyPrice,
      avgSellPrice,
      totalPnL,
      totalPnLText: formatNumber(totalPnL, decimals),
      totalRoiText,
      className
    };
  }, [detailRows, decimals]);

  async function handleEdit(tradeId: string) {
    try {
      const res = await fetch(`/api/trades/${tradeId}`);
      const data = await res.json();
      if (data.ok) {
        const trade = {
          ...data.trade,
          datetime: new Date(data.trade.datetime),
        };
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
        {rows.length === 0 ? (
            <p className="text-sm text-muted">
              No realized PnL yet. When you sell and allocate lots, closed
              portions will appear here.
            </p>
        ) : (
            <div className="overflow-x-auto text-sm border border-border rounded-lg">
              <table className="min-w-full border-collapse">
                <thead>
                <tr className="border-b border-border bg-card text-muted">
                  <HeaderCell label="Ticker" sortKey="ticker" align="left" onClick={() => handleSummarySort('ticker')} />
                  <HeaderCell label="Trades Closed" sortKey="count" onClick={() => handleSummarySort('count')} />
                  <HeaderCell label="Total Realized PnL" sortKey="totalPnL" onClick={() => handleSummarySort('totalPnL')} />
                </tr>
                </thead>
                <tbody>
                {tickerSummaries.map((summary) => (
                    <tr
                        key={summary.ticker}
                        onClick={() => setSelectedTicker(summary.ticker)}
                        className="border-b border-border last:border-0 hover:bg-muted/5 cursor-pointer transition-colors"
                        title={`View details for ${summary.ticker}`}
                    >
                      <td className="py-2 px-3 font-mono text-foreground font-medium">
                        {summary.ticker}
                      </td>
                      <td className="py-2 px-3 text-right text-muted">
                        {summary.count}
                      </td>
                      <td className="py-2 px-3 text-right">
                    <span
                        className={
                          summary.totalPnL > 0
                              ? 'text-green-500 font-medium'
                              : summary.totalPnL < 0
                                  ? 'text-red-500 font-medium'
                                  : 'text-muted'
                        }
                    >
                      {formatNumber(summary.totalPnL, decimals)}
                    </span>
                      </td>
                    </tr>
                ))}
                {/* Grand Totals Row */}
                <tr className="bg-card/80 border-t-2 border-border font-bold text-foreground">
                  <td className="py-2 px-3 text-left">Totals</td>
                  <td className="py-2 px-3 text-right text-muted">—</td>
                  <td className="py-2 px-3 text-right">
                  <span className={grandTotalPnL >= 0 ? 'text-green-500' : 'text-red-500'}>
                    {formatNumber(grandTotalPnL, decimals)}
                  </span>
                  </td>
                </tr>
                </tbody>
              </table>
            </div>
        )}

        {selectedTicker && (
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
                onClick={() => setSelectedTicker(null)}
            >
              <div
                  className="bg-card border border-border rounded-lg shadow-2xl w-full max-w-4xl mx-4 p-6 text-sm flex flex-col max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-foreground">
                    {selectedTicker} – Closed Lots
                  </h3>
                  <button
                      type="button"
                      onClick={() => setSelectedTicker(null)}
                      className="text-xs px-2 py-1 rounded border border-border text-muted hover:text-foreground hover:bg-border transition-colors"
                  >
                    Close
                  </button>
                </div>

                <div className="overflow-x-auto border border-border rounded flex-1">
                  <table className="min-w-full border-collapse text-xs sm:text-sm">
                    <thead className="sticky top-0 bg-card z-10 shadow-sm">
                    <tr className="border-b border-border text-muted">
                      <HeaderCell label="Buy Date" sortKey="buyDatetime" align="left" onClick={() => handleDetailSort('buyDatetime')} />
                      <HeaderCell label="Broker" sortKey="broker" align="left" onClick={() => handleDetailSort('broker')} />
                      <HeaderCell label="Sell Date" sortKey="sellDatetime" align="left" onClick={() => handleDetailSort('sellDatetime')} />
                      <HeaderCell label="Buy Price" sortKey="buyPrice" onClick={() => handleDetailSort('buyPrice')} />
                      <HeaderCell label="Sell Price" sortKey="sellPrice" onClick={() => handleDetailSort('sellPrice')} />
                      <HeaderCell label={`Quantity (${label})`} sortKey="quantity" onClick={() => handleDetailSort('quantity')} />
                      <HeaderCell label="Realized PnL" sortKey="pnl" onClick={() => handleDetailSort('pnl')} />
                    </tr>
                    </thead>
                    <tbody>
                    {detailRows.map((r, idx) => (
                        <tr
                            key={idx}
                            onClick={() => handleEdit(r.sellTradeId)}
                            className="border-b border-border last:border-0 hover:bg-muted/5 cursor-pointer transition-colors"
                            title="Click to edit this Sell trade"
                        >
                          <td className="py-2 px-3 text-muted">
                            {r.buyDatetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                          </td>
                          <td className="py-2 px-3 text-muted italic">
                            {r.broker || '—'}
                          </td>
                          <td className="py-2 px-3 text-muted">
                            {r.sellDatetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                          </td>
                          <td className="py-2 px-3 text-right text-muted">
                            {formatNumber(r.buyPrice, decimals)}
                          </td>
                          <td className="py-2 px-3 text-right text-muted">
                            {formatNumber(r.sellPrice, decimals)}
                          </td>
                          <td className="py-2 px-3 text-right text-muted">
                            {formatQuantity(toDisplay(r.quantity))}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className={`flex flex-col items-end`}>
                           <span className={
                             r.pnl > 0 ? 'text-green-500 font-medium' : r.pnl < 0 ? 'text-red-500 font-medium' : 'text-muted'
                           }>
                             {formatNumber(r.pnl, decimals)}
                           </span>
                              {(() => {
                                let roiText: string | null = null;
                                if (r.buyPrice > 0) {
                                  const roi = ((r.sellPrice - r.buyPrice) / r.buyPrice) * 100;
                                  roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
                                }
                                if (!roiText) return null;
                                return (
                                    <span className={`text-[10px] opacity-80 font-normal ${
                                        r.pnl > 0 ? 'text-green-500' : r.pnl < 0 ? 'text-red-500' : 'text-muted'
                                    }`}>
                                  ({roiText})
                                </span>
                                );
                              })()}
                            </div>
                          </td>
                        </tr>
                    ))}
                    {/* Summary Row */}
                    <tr className="bg-card/80 border-t-2 border-border font-bold text-foreground">
                      <td className="py-2 px-3 text-left" colSpan={3}>Total</td>
                      <td className="py-2 px-3 text-right">{formatNumber(detailTotals.avgBuyPrice, decimals)}</td>
                      <td className="py-2 px-3 text-right">{formatNumber(detailTotals.avgSellPrice, decimals)}</td>
                      <td className="py-2 px-3 text-right">{formatQuantity(toDisplay(detailTotals.totalQty))}</td>
                      <td className="py-2 px-3 text-right">
                        <div className={`flex flex-col items-end ${detailTotals.className}`}>
                          <span>{detailTotals.totalPnLText}</span>
                          {detailTotals.totalRoiText && (
                              <span className="text-[10px] opacity-80 font-normal">
                                ({detailTotals.totalRoiText})
                              </span>
                          )}
                        </div>
                      </td>
                    </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
        )}

        {/* Edit Modal (Triggered from detail rows) */}
        {editingTrade && (
            <EditTradeModal
                trade={editingTrade}
                onClose={() => {
                  setEditingTrade(null);
                  router.refresh();
                }}
                onSwitch={handleEdit}
            />
        )}
      </>
  );
}