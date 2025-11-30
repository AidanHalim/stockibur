'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import EditTradeModal from './EditTradeModal';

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
type SummarySortKey = 'ticker' | 'totalPnL';
type DetailSortKey = 'buyDatetime' | 'broker' | 'sellDatetime' | 'buyPrice' | 'sellPrice' | 'quantity' | 'pnl';
type SortDir = 'asc' | 'desc';

export default function RealizedTable({ rows }: Props) {
  const router = useRouter();
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);
  
  // State for the "Detail" popup (showing lots for a specific ticker)
  const [selectedTicker, setSelectedTicker] = useState<string | null>(null);

  // Sorting State for Main Table
  const [summarySortKey, setSummarySortKey] = useState<SummarySortKey>('ticker');
  const [summarySortDir, setSummarySortDir] = useState<SortDir>('asc');

  // Sorting State for Detail Table
  const [detailSortKey, setDetailSortKey] = useState<DetailSortKey>('sellDatetime');
  const [detailSortDir, setDetailSortDir] = useState<SortDir>('desc');

  // Group rows by ticker for the main view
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

    // Apply Sort
    return result.sort((a, b) => {
      if (summarySortKey === 'ticker') {
        return summarySortDir === 'asc' 
          ? a.ticker.localeCompare(b.ticker) 
          : b.ticker.localeCompare(a.ticker);
      } else {
        // totalPnL
        return summarySortDir === 'asc' 
          ? a.totalPnL - b.totalPnL 
          : b.totalPnL - a.totalPnL;
      }
    });
  }, [rows, summarySortKey, summarySortDir]);

  // Filter rows for the selected ticker (for the detail modal)
  const detailRows = useMemo(() => {
    if (!selectedTicker) return [];
    
    const filtered = rows.filter((r) => r.ticker === selectedTicker);

    // Apply Sort
    return filtered.sort((a, b) => {
      let valA: any = a[detailSortKey];
      let valB: any = b[detailSortKey];

      // Handle strings
      if (detailSortKey === 'broker') {
        valA = valA || '';
        valB = valB || '';
        return detailSortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      // Handle Dates
      if (detailSortKey === 'buyDatetime' || detailSortKey === 'sellDatetime') {
        return detailSortDir === 'asc' 
          ? valA.getTime() - valB.getTime() 
          : valB.getTime() - valA.getTime();
      }

      // Handle numbers
      return detailSortDir === 'asc' ? valA - valB : valB - valA;
    });
  }, [rows, selectedTicker, detailSortKey, detailSortDir]);

  const handleSummarySort = (key: SummarySortKey) => {
    if (summarySortKey === key) {
      setSummarySortDir(summarySortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setSummarySortKey(key);
      setSummarySortDir('asc');
    }
  };

  const handleDetailSort = (key: DetailSortKey) => {
    if (detailSortKey === key) {
      setDetailSortDir(detailSortDir === 'asc' ? 'desc' : 'asc');
    } else {
      setDetailSortKey(key);
      setDetailSortDir('asc');
    }
  };

  const renderSortIndicator = (currentKey: string, targetKey: string, dir: SortDir) => {
    if (currentKey !== targetKey) return null;
    return <span className="ml-1 text-[10px] text-zinc-500">{dir === 'asc' ? '▲' : '▼'}</span>;
  };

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
        <p className="text-sm text-zinc-500">
          No realized PnL yet. When you sell and allocate lots, closed
          portions will appear here.
        </p>
      ) : (
        <div className="overflow-x-auto text-sm border border-zinc-800 rounded-lg">
          <table className="min-w-full border-collapse">
            <thead>
              <tr className="border-b border-zinc-700 bg-zinc-900 text-zinc-300">
                <th 
                  className="text-left py-2 px-3 font-medium cursor-pointer hover:bg-zinc-800 select-none"
                  onClick={() => handleSummarySort('ticker')}
                >
                  Ticker {renderSortIndicator(summarySortKey, 'ticker', summarySortDir)}
                </th>
                <th className="text-right py-2 px-3 font-medium">Trades Closed</th>
                <th 
                  className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-800 select-none"
                  onClick={() => handleSummarySort('totalPnL')}
                >
                  Total Realized PnL {renderSortIndicator(summarySortKey, 'totalPnL', summarySortDir)}
                </th>
              </tr>
            </thead>
            <tbody>
              {tickerSummaries.map((summary) => (
                <tr
                  key={summary.ticker}
                  onClick={() => setSelectedTicker(summary.ticker)}
                  className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800 cursor-pointer transition-colors"
                  title={`View details for ${summary.ticker}`}
                >
                  <td className="py-2 px-3 font-mono text-zinc-200 font-medium">
                    {summary.ticker}
                  </td>
                  <td className="py-2 px-3 text-right text-zinc-400">
                    {summary.count}
                  </td>
                  <td className="py-2 px-3 text-right">
                    <span
                      className={
                        summary.totalPnL > 0
                          ? 'text-green-500 font-medium'
                          : summary.totalPnL < 0
                          ? 'text-red-500 font-medium'
                          : 'text-zinc-400'
                      }
                    >
                      {formatNumber(summary.totalPnL, 2)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail Modal (List of closed lots for selected ticker) */}
      {selectedTicker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedTicker(null)}
        >
          <div
            className="bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl w-full max-w-4xl mx-4 p-6 text-sm flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">
                {selectedTicker} – Closed Lots
              </h3>
              <button
                type="button"
                onClick={() => setSelectedTicker(null)}
                className="text-xs px-2 py-1 rounded border border-zinc-700 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                Close
              </button>
            </div>

            <div className="overflow-x-auto border border-zinc-700 rounded flex-1">
              <table className="min-w-full border-collapse text-xs sm:text-sm">
                <thead className="sticky top-0 bg-zinc-800 z-10 shadow-sm">
                  <tr className="border-b border-zinc-700 text-zinc-300">
                    <th 
                      className="text-left py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleDetailSort('buyDatetime')}
                    >
                      Buy Date {renderSortIndicator(detailSortKey, 'buyDatetime', detailSortDir)}
                    </th>
                    <th 
                      className="text-left py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleDetailSort('broker')}
                    >
                      Broker {renderSortIndicator(detailSortKey, 'broker', detailSortDir)}
                    </th>
                    <th 
                      className="text-left py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleDetailSort('sellDatetime')}
                    >
                      Sell Date {renderSortIndicator(detailSortKey, 'sellDatetime', detailSortDir)}
                    </th>
                    <th 
                      className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleDetailSort('buyPrice')}
                    >
                      Buy Price {renderSortIndicator(detailSortKey, 'buyPrice', detailSortDir)}
                    </th>
                    <th 
                      className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleDetailSort('sellPrice')}
                    >
                      Sell Price {renderSortIndicator(detailSortKey, 'sellPrice', detailSortDir)}
                    </th>
                    <th 
                      className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleDetailSort('quantity')}
                    >
                      Quantity {renderSortIndicator(detailSortKey, 'quantity', detailSortDir)}
                    </th>
                    <th 
                      className="text-right py-2 px-3 font-medium cursor-pointer hover:bg-zinc-700 select-none"
                      onClick={() => handleDetailSort('pnl')}
                    >
                      Realized PnL {renderSortIndicator(detailSortKey, 'pnl', detailSortDir)}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {detailRows.map((r, idx) => (
                    <tr
                      key={idx}
                      onClick={() => handleEdit(r.sellTradeId)}
                      className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800/50 cursor-pointer transition-colors"
                      title="Click to edit this Sell trade"
                    >
                      <td className="py-2 px-3 text-zinc-400">
                        {r.buyDatetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                      </td>
                      <td className="py-2 px-3 text-zinc-400 italic">
                        {r.broker || '—'}
                      </td>
                      <td className="py-2 px-3 text-zinc-400">
                        {r.sellDatetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                      </td>
                      <td className="py-2 px-3 text-right text-zinc-400">
                        {formatNumber(r.buyPrice, 2)}
                      </td>
                      <td className="py-2 px-3 text-right text-zinc-400">
                        {formatNumber(r.sellPrice, 2)}
                      </td>
                      <td className="py-2 px-3 text-right text-zinc-400">
                        {formatQuantity(r.quantity)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {(() => {
                          let roiText: string | null = null;
                          if (r.buyPrice > 0) {
                            const roi = ((r.sellPrice - r.buyPrice) / r.buyPrice) * 100;
                            roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
                          }

                          const pnlClass =
                            r.pnl > 0
                              ? 'text-green-500 font-medium'
                              : r.pnl < 0
                              ? 'text-red-500 font-medium'
                              : 'text-zinc-400';

                          return (
                            <span className={pnlClass}>
                              {formatNumber(r.pnl, 2)}
                              {roiText && ` (${roiText})`}
                            </span>
                          );
                        })()}
                      </td>
                    </tr>
                  ))}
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