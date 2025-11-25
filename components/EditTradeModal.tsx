'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';

type Trade = {
  id: string;
  ticker: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  datetime: Date;
  fees: number | null;
  notes: string | null;
};

type RelatedTrade = {
  id: string;
  ticker: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  datetime: string; // API returns ISO string
};

type Props = {
  trade: Trade;
  onClose: () => void;
  onSwitch: (tradeId: string) => void; // New prop for switching
};

export default function EditTradeModal({ trade, onClose, onSwitch }: Props) {
  const router = useRouter();
  const [price, setPrice] = useState(trade.price.toString());
  const [quantity, setQuantity] = useState(trade.quantity.toString());
  const [fees, setFees] = useState(trade.fees?.toString() || '');
  const [notes, setNotes] = useState(trade.notes || '');
  
  // Format date for input value (YYYY-MM-DD)
  // Reset this whenever the `trade` prop changes (i.e. after a switch)
  const [date, setDate] = useState('');

  useEffect(() => {
    const dateObj = new Date(trade.datetime);
    const offset = dateObj.getTimezoneOffset(); 
    const localDate = new Date(dateObj.getTime() - (offset * 60 * 1000));
    setDate(localDate.toISOString().split('T')[0]);
    
    setPrice(trade.price.toString());
    setQuantity(trade.quantity.toString());
    setFees(trade.fees?.toString() || '');
    setNotes(trade.notes || '');
    setRelatedTrades([]); // Clear previous relations
    fetchRelations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [relatedTrades, setRelatedTrades] = useState<{ trade: RelatedTrade, matchQty: number }[]>([]);
  const [loadingRelations, setLoadingRelations] = useState(false);

  async function fetchRelations() {
    setLoadingRelations(true);
    try {
      const res = await fetch(`/api/trades/${trade.id}`);
      if (res.ok) {
        const data = await res.json();
        const t = data.trade;
        
        const related: { trade: RelatedTrade, matchQty: number }[] = [];
        
        if (trade.side === 'BUY' && t.buyMatches) {
          t.buyMatches.forEach((m: any) => {
            related.push({ trade: m.sellTrade, matchQty: m.quantity });
          });
        } else if (trade.side === 'SELL' && t.sellMatches) {
          t.sellMatches.forEach((m: any) => {
            related.push({ trade: m.buyTrade, matchQty: m.quantity });
          });
        }
        setRelatedTrades(related);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingRelations(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const res = await fetch(`/api/trades/${trade.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          price: Number(price),
          quantity: Number(quantity),
          fees: fees ? Number(fees) : 0,
          notes: notes || '',
          date: date, 
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to update trade');
      }

      router.refresh();
      onClose();
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-white">Edit Trade</h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-white">
            ✕
          </button>
        </div>

        <div className="mb-4 p-3 bg-zinc-800/50 rounded border border-zinc-700 text-sm text-zinc-300">
          <div className="flex justify-between">
            <span>Ticker: <span className="font-mono text-white ml-1">{trade.ticker}</span></span>
            <span>Side: <span className={trade.side === 'BUY' ? 'text-green-400' : 'text-red-400'}>{trade.side}</span></span>
          </div>
        </div>

        {/* Related Trades Section */}
        <div className="mb-6 space-y-2">
          <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">
            {trade.side === 'BUY' ? 'Sold In' : 'Allocated From'}
          </h4>
          
          {loadingRelations ? (
            <div className="text-xs text-zinc-600 italic">Loading connected trades...</div>
          ) : relatedTrades.length === 0 ? (
            <div className="text-xs text-zinc-600 italic">
              {trade.side === 'BUY' ? 'Not sold yet' : 'No allocation data found'}
            </div>
          ) : (
            <div className="space-y-1">
              {relatedTrades.map((r, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSwitch(r.trade.id)}
                  className="w-full flex items-center justify-between p-2 rounded bg-zinc-900 border border-zinc-800 hover:border-zinc-600 hover:bg-zinc-800 transition-all group text-left"
                >
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-bold ${r.trade.side === 'BUY' ? 'text-green-500' : 'text-red-500'}`}>
                      {r.trade.side}
                    </span>
                    <span className="text-xs text-zinc-300">
                      {new Date(r.trade.datetime).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-zinc-400">Qty: {formatQuantity(r.matchQty)}</span>
                    <span className="text-zinc-500 group-hover:text-zinc-200">→</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {error && (
          <div className="mb-4 text-sm text-red-400 border border-red-900/50 bg-red-900/20 p-2 rounded">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 border-t border-zinc-800 pt-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none [color-scheme:dark]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Quantity</label>
              <input
                type="number"
                step="any"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Price</label>
              <input
                type="number"
                step="any"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1">Fees</label>
              <input
                type="number"
                step="any"
                value={fees}
                onChange={(e) => setFees(e.target.value)}
                className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-400 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 rounded border border-zinc-700 text-zinc-300 hover:bg-zinc-800 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2 rounded bg-white text-black font-medium hover:bg-zinc-200 disabled:opacity-50 text-sm"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}