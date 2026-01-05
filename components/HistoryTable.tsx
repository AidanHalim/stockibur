'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import EditTradeModal from './EditTradeModal';
import { useUnit } from '@/components/UnitContext'; // Import global context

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

type Props = {
  trades: Trade[];
};

// Sort Types
type SortDir = 'asc' | 'desc';
type SortKey = 'datetime' | 'ticker' | 'side' | 'broker' | 'quantity' | 'price' | 'fees';
type SortState = { key: SortKey; dir: SortDir }[];

export default function HistoryTable({ trades }: Props) {
  const router = useRouter();

  // Use Global Unit Preference
  const { toDisplay, label } = useUnit();

  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

  const [tradeToDelete, setTradeToDelete] = useState<Trade | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Sorting State
  const [sortHistory, setSortHistory] = useState<SortState>([
    { key: 'datetime', dir: 'desc' }
  ]);

  // Simplified handler that uses state directly
  const handleSort = (key: SortKey) => {
    const currentPrimary = sortHistory[0];
    if (currentPrimary && currentPrimary.key === key) {
      if (currentPrimary.dir === 'asc') {
        // Toggle direction to desc
        setSortHistory([{ ...currentPrimary, dir: 'desc' }, ...sortHistory.slice(1)]);
      } else {
        // Remove sort (back to default)
        setSortHistory(sortHistory.filter(h => h.key !== key));
      }
    } else {
      // Add new primary (asc)
      const newHistory = [{ key, dir: 'asc' as SortDir }, ...sortHistory.filter(h => h.key !== key)];
      setSortHistory(newHistory.slice(0, 2));
    }
  };

  const renderSortIndicator = (targetKey: SortKey) => {
    const index = sortHistory.findIndex(h => h.key === targetKey);
    const isActive = index !== -1;
    const direction = isActive ? sortHistory[index].dir : 'asc';

    // Always render space for the indicator to prevent layout shift
    return (
        <span className={`ml-1 inline-block w-4 text-center text-[10px] ${isActive ? (index === 0 ? 'text-foreground' : 'text-muted') : 'invisible'}`}>
        {direction === 'asc' ? '▲' : '▼'}
          {index > 0 && <sup className="ml-0.5">{index + 1}</sup>}
      </span>
    );
  };

  const HeaderCell = ({ label, sortKey, align = 'right' }: { label: string, sortKey: SortKey, align?: 'left'|'center'|'right' }) => (
      <th
          className={`py-3 px-4 font-medium cursor-pointer hover:bg-muted/10 select-none ${align === 'left' ? 'text-left' : align === 'center' ? 'text-center' : 'text-right'}`}
          onClick={() => handleSort(sortKey)}
      >
        <div className={`flex items-center gap-1 ${align === 'left' ? 'justify-start' : align === 'center' ? 'justify-center' : 'justify-end'}`}>
          {label}
          {renderSortIndicator(sortKey)}
        </div>
      </th>
  );

  // Sorted Data
  const sortedTrades = useMemo(() => {
    const data = [...trades];
    if (sortHistory.length === 0) return data;

    return data.sort((a, b) => {
      for (const { key, dir } of sortHistory) {
        let valA: any = a[key];
        let valB: any = b[key];
        let cmp = 0;

        if (key === 'ticker' || key === 'side' || key === 'broker') {
          valA = valA || '';
          valB = valB || '';
          cmp = valA.localeCompare(valB);
        } else if (key === 'datetime') {
          cmp = valA.getTime() - valB.getTime();
        } else {
          // Numbers (quantity, price, fees)
          cmp = (valA || 0) - (valB || 0);
        }

        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
  }, [trades, sortHistory]);

  async function confirmDelete() {
    if (!tradeToDelete) return;

    setIsDeleting(true);

    try {
      const res = await fetch(`/api/trades/${tradeToDelete.id}`, {
        method: 'DELETE',
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to delete trade');
      }

      router.refresh();
      setTradeToDelete(null);
    } catch (err: any) {
      setTradeToDelete(null);
      setDeleteError(err.message);
    } finally {
      setIsDeleting(false);
    }
  }

  function handleSwitch(targetId: string) {
    const target = trades.find(t => t.id === targetId);
    if (target) {
      setEditingTrade(target);
    } else {
      alert("Could not find the related trade in the current history view.");
    }
  }

  return (
      <>
        <div className="overflow-x-auto border border-border rounded-lg">
          <table className="min-w-full border-collapse text-sm">
            <thead>
            <tr className="border-b border-border bg-card text-muted">
              <HeaderCell label="Date" sortKey="datetime" align="left" />
              <HeaderCell label="Ticker" sortKey="ticker" align="left" />
              <HeaderCell label="Side" sortKey="side" align="center" />
              <HeaderCell label="Broker" sortKey="broker" align="left" />
              {/* Updated Header with Unit Label */}
              <HeaderCell label={`Quantity (${label})`} sortKey="quantity" />
              <HeaderCell label="Price" sortKey="price" />
              <HeaderCell label="Fees" sortKey="fees" />
              <th className="text-left py-3 px-4 font-medium">Notes</th>
              <th className="text-right py-3 px-4 font-medium">Actions</th>
            </tr>
            </thead>
            <tbody>
            {sortedTrades.map((trade) => (
                <tr
                    key={trade.id}
                    className="border-b border-border last:border-0 hover:bg-muted/5 transition-colors group"
                >
                  <td className="py-3 px-4 text-muted whitespace-nowrap">
                    {trade.datetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                  </td>
                  <td className="py-3 px-4 text-foreground font-mono font-medium">
                    {trade.ticker}
                  </td>
                  <td className="py-3 px-4 text-center">
                  <span
                      className={`px-2 py-0.5 rounded text-xs font-medium border ${
                          trade.side === 'BUY'
                              ? 'bg-green-500/10 text-green-500 border-green-500/20'
                              : 'bg-red-500/10 text-red-500 border-red-500/20'
                      }`}
                  >
                    {trade.side}
                  </span>
                  </td>
                  <td className="py-3 px-4 text-muted italic">
                    {trade.broker || '—'}
                  </td>
                  {/* Updated Cell with Unit Conversion */}
                  <td className="py-3 px-4 text-right text-foreground">
                    {formatQuantity(toDisplay(trade.quantity))}
                  </td>
                  <td className="py-3 px-4 text-right text-foreground">
                    {formatNumber(trade.price, 2)}
                  </td>
                  <td className="py-3 px-4 text-right text-muted">
                    {trade.fees ? formatNumber(trade.fees, 2) : '—'}
                  </td>
                  <td className="py-3 px-4 text-muted italic max-w-xs truncate">
                    {trade.notes || '—'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                          onClick={() => setEditingTrade(trade)}
                          className="text-xs text-blue-500 hover:text-blue-400"
                      >
                        Edit
                      </button>
                      <span className="text-muted">|</span>
                      <button
                          onClick={() => setTradeToDelete(trade)}
                          className="text-xs text-red-500 hover:text-red-400 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
            ))}
            {trades.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-muted">
                    No trades recorded yet.
                  </td>
                </tr>
            )}
            </tbody>
          </table>
        </div>

        {/* Edit Modal */}
        {editingTrade && (
            <EditTradeModal
                trade={editingTrade}
                onClose={() => setEditingTrade(null)}
                onSwitch={handleSwitch}
            />
        )}

        {/* Delete Confirmation Modal */}
        {tradeToDelete && (
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
                onClick={() => setTradeToDelete(null)}
            >
              <div
                  className="bg-card border border-border rounded-lg shadow-2xl w-full max-w-sm p-6"
                  onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-lg font-semibold text-foreground mb-2">Confirm Deletion</h3>
                <p className="text-muted text-sm mb-6 leading-relaxed">
                  Are you sure you want to delete this
                  <span className={tradeToDelete.side === 'BUY' ? 'text-green-500 mx-1 font-medium' : 'text-red-500 mx-1 font-medium'}>
                {tradeToDelete.side}
              </span>
                  trade for <span className="text-foreground font-mono mx-1">{tradeToDelete.ticker}</span>?
                  <br />
                  <span className="text-red-500 text-xs mt-2 block">This action cannot be undone.</span>
                </p>

                <div className="flex justify-end gap-3">
                  <button
                      onClick={() => setTradeToDelete(null)}
                      className="px-4 py-2 rounded text-sm font-medium text-muted hover:text-foreground hover:bg-muted/10 transition-colors border border-transparent hover:border-border"
                  >
                    Cancel
                  </button>
                  <button
                      onClick={confirmDelete}
                      disabled={isDeleting}
                      className="px-4 py-2 rounded text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {isDeleting ? 'Deleting...' : 'Delete'}
                  </button>
                </div>
              </div>
            </div>
        )}

        {/* Error Modal */}
        {deleteError && (
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
                onClick={() => setDeleteError(null)}
            >
              <div
                  className="bg-card border border-red-500/30 rounded-lg shadow-2xl w-full max-w-sm p-6"
                  onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start gap-3 mb-4">
                  <div className="p-2 bg-red-500/10 rounded-full shrink-0">
                    <svg className="w-5 h-5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-foreground leading-tight">Deletion Failed</h3>
                    <p className="text-muted text-sm mt-2 leading-relaxed">
                      {deleteError}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                      onClick={() => setDeleteError(null)}
                      className="px-4 py-2 rounded text-sm font-medium bg-muted/10 text-foreground hover:bg-muted/20 transition-colors border border-border"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
        )}
      </>
  );
}