'use client';

import { useState, useEffect, useRef } from 'react';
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
  broker: string | null;
};

type RelatedTrade = {
  id: string;
  ticker: string;
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  datetime: string;
};

type Props = {
  trade: Trade;
  onClose: () => void;
  onSwitch: (tradeId: string) => void;
};

export default function EditTradeModal({ trade, onClose, onSwitch }: Props) {
  const router = useRouter();
  
  // Helpers
  const formatInput = (val: string) => {
    const clean = val.replace(/[^0-9.]/g, '');
    const parts = clean.split('.');
    if (parts.length > 2) return val;
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  };

  const getRawValue = (val: string) => Number(val.replace(/,/g, ''));

  const [price, setPrice] = useState(formatInput(trade.price.toString()));
  // Initialize with formatted string
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'lots' | 'shares'>('lots'); 
  const [fees, setFees] = useState(formatInput(trade.fees?.toString() || ''));
  const [notes, setNotes] = useState(trade.notes || '');
  const [date, setDate] = useState('');
  const [broker, setBroker] = useState(trade.broker || '');

  // ... (Other states unchanged)
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'EDIT' | 'DELETE_CONFIRM'>('EDIT');
  const [relatedTrades, setRelatedTrades] = useState<{ trade: RelatedTrade, matchQty: number }[]>([]);
  const [loadingRelations, setLoadingRelations] = useState(false);
  const [historyBrokers, setHistoryBrokers] = useState<string[]>([]);
  const [filteredBrokers, setFilteredBrokers] = useState<string[]>([]);
  const [showBrokerSuggestions, setShowBrokerSuggestions] = useState(false);
  const brokerWrapperRef = useRef<HTMLDivElement>(null);

  // ... (Broker history load effect same as before) ...
  useEffect(() => {
    async function loadHistory() {
      try {
        const res = await fetch('/api/trades');
        if (res.ok) {
          const trades = await res.json();
          if (Array.isArray(trades)) {
            const uniqueBrokers = Array.from(new Set(trades.map((t: any) => t.broker).filter((b) => b && typeof b === 'string'))).sort() as string[];
            setHistoryBrokers(uniqueBrokers);
          }
        }
      } catch (err) { console.error(err); }
    }
    loadHistory();
  }, []);

  useEffect(() => {
    if (!broker) setFilteredBrokers(historyBrokers);
    else { const upper = broker.toUpperCase(); setFilteredBrokers(historyBrokers.filter((b) => b.toUpperCase().includes(upper))); }
  }, [broker, historyBrokers]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (brokerWrapperRef.current && !brokerWrapperRef.current.contains(event.target as Node)) {
        setShowBrokerSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function handleSelectBroker(selectedBroker: string) {
    setBroker(selectedBroker);
    setShowBrokerSuggestions(false);
  }

  // Initialization Effect
  useEffect(() => {
    const dateObj = new Date(trade.datetime);
    const offset = dateObj.getTimezoneOffset(); 
    const localDate = new Date(dateObj.getTime() - (offset * 60 * 1000));
    setDate(localDate.toISOString().split('T')[0]);
    
    setPrice(formatInput(trade.price.toString()));
    setFees(formatInput(trade.fees?.toString() || ''));
    setNotes(trade.notes || '');
    setBroker(trade.broker || '');
    
    // Default unit lots, display quantity
    setUnit('lots');
    setQuantity(formatInput((trade.quantity / 100).toString()));
    
    setError(null);
    setView('EDIT');
    setRelatedTrades([]); 
    fetchRelations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trade]);

  // Handle switching units
  const handleUnitChange = (newUnit: 'lots' | 'shares') => {
    const currentVal = getRawValue(quantity);
    if (!Number.isNaN(currentVal)) {
      if (newUnit === 'shares' && unit === 'lots') {
        setQuantity(formatInput((currentVal * 100).toString()));
      } else if (newUnit === 'lots' && unit === 'shares') {
        setQuantity(formatInput((currentVal / 100).toString()));
      }
    }
    setUnit(newUnit);
  };

  async function fetchRelations() {
    setLoadingRelations(true);
    try {
      const res = await fetch(`/api/trades/${trade.id}`);
      if (res.ok) {
        const data = await res.json();
        const t = data.trade;
        const related: { trade: RelatedTrade, matchQty: number }[] = [];
        if (trade.side === 'BUY' && t.buyMatches) {
          t.buyMatches.forEach((m: any) => { related.push({ trade: m.sellTrade, matchQty: m.quantity }); });
        } else if (trade.side === 'SELL' && t.sellMatches) {
          t.sellMatches.forEach((m: any) => { related.push({ trade: m.buyTrade, matchQty: m.quantity }); });
        }
        setRelatedTrades(related);
      }
    } catch (err) { console.error(err); } finally { setLoadingRelations(false); }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);

    const rawQty = getRawValue(quantity);
    const finalQty = unit === 'lots' ? rawQty * 100 : rawQty;

    try {
      const res = await fetch(`/api/trades/${trade.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          price: getRawValue(price),
          quantity: finalQty,
          fees: getRawValue(fees),
          notes: notes || '',
          broker: broker || '',
          date: date, 
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to update trade');

      router.refresh();
      onClose();
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true); setError(null);
    try {
      const res = await fetch(`/api/trades/${trade.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to delete trade');
      router.refresh(); onClose();
    } catch (err: any) { setError(err.message); setDeleting(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        
        {view === 'DELETE_CONFIRM' ? (
          <div>
            <h3 className="text-lg font-semibold text-white mb-2">Confirm Deletion</h3>
            <p className="text-zinc-400 text-sm mb-6 leading-relaxed">
              Are you sure you want to delete this <span className={trade.side === 'BUY' ? 'text-green-400 mx-1 font-medium' : 'text-red-400 mx-1 font-medium'}>{trade.side}</span> trade for <span className="text-white font-mono mx-1">{trade.ticker}</span>?
              <br />
              <span className="text-red-400 text-xs mt-2 block">This action cannot be undone.</span>
            </p>
            {error && <div className="mb-4 p-3 bg-red-900/20 border border-red-900/50 rounded-md flex items-start gap-3"><div className="shrink-0 text-red-500 mt-0.5">⚠️</div><div className="text-xs text-zinc-300">{error}</div></div>}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => { setView('EDIT'); setError(null); }} className="px-4 py-2 rounded text-sm font-medium text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors border border-transparent hover:border-zinc-700">Back</button>
              <button type="button" onClick={handleDelete} disabled={deleting} className="px-4 py-2 rounded text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">{deleting ? 'Deleting...' : 'Confirm Delete'}</button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-white">Edit Trade</h3>
              <button onClick={onClose} className="text-zinc-400 hover:text-white">✕</button>
            </div>

            <div className="mb-4 p-3 bg-zinc-800/50 rounded border border-zinc-700 text-sm text-zinc-300">
              <div className="flex justify-between">
                <span>Ticker: <span className="font-mono text-white ml-1">{trade.ticker}</span></span>
                <span>Side: <span className={trade.side === 'BUY' ? 'text-green-400' : 'text-red-400'}>{trade.side}</span></span>
              </div>
            </div>

            {/* Related Trades */}
            <div className="mb-6 space-y-2">
              <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">{trade.side === 'BUY' ? 'Sold In' : 'Allocated From'}</h4>
              {loadingRelations ? <div className="text-xs text-zinc-600 italic">Loading connected trades...</div> : relatedTrades.length === 0 ? <div className="text-xs text-zinc-600 italic">{trade.side === 'BUY' ? 'Not sold yet' : 'No allocation data found'}</div> : (
                <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                  {relatedTrades.map((r, idx) => (
                    <button key={idx} type="button" onClick={() => onSwitch(r.trade.id)} className="w-full flex items-center justify-between p-2 rounded bg-zinc-900 border border-zinc-800 hover:border-zinc-600 hover:bg-zinc-800 transition-all group text-left">
                      <div className="flex items-center gap-2"><span className={`text-xs font-bold ${r.trade.side === 'BUY' ? 'text-green-500' : 'text-red-500'}`}>{r.trade.side}</span><span className="text-xs text-zinc-300">{new Date(r.trade.datetime).toLocaleDateString()}</span></div>
                      <div className="flex items-center gap-2 text-xs"><span className="text-zinc-400">Qty: {formatQuantity(r.matchQty)}</span><span className="text-zinc-500 group-hover:text-zinc-200">→</span></div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {error && <div className="mb-4 text-sm text-red-400 border border-red-900/50 bg-red-900/20 p-2 rounded">{error}</div>}

            <form onSubmit={handleSubmit} className="space-y-4 border-t border-zinc-800 pt-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Date</label>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none [color-scheme:dark]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Quantity</label>
                  <div className="flex">
                    <input 
                      type="text" 
                      inputMode="decimal"
                      value={quantity} 
                      onChange={(e) => setQuantity(formatInput(e.target.value))} 
                      className="w-full bg-transparent border border-r-0 border-zinc-700 rounded-l px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none" 
                    />
                    <select
                      value={unit}
                      onChange={(e) => handleUnitChange(e.target.value as 'lots' | 'shares')}
                      className="bg-zinc-800 border border-zinc-700 text-white text-xs rounded-r px-2 focus:outline-none focus:border-zinc-500 cursor-pointer"
                    >
                      <option value="lots">Lots</option>
                      <option value="shares">Shares</option>
                    </select>
                  </div>
                  {unit === 'lots' && getRawValue(quantity) > 0 && (
                    <div className="text-[10px] text-zinc-500 text-right mt-1">
                      = {formatQuantity(getRawValue(quantity) * 100)} shares
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Price</label>
                  <input 
                    type="text" 
                    inputMode="decimal"
                    value={price} 
                    onChange={(e) => setPrice(formatInput(e.target.value))} 
                    className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Fees</label>
                  <input 
                    type="text" 
                    inputMode="decimal"
                    value={fees} 
                    onChange={(e) => setFees(formatInput(e.target.value))} 
                    className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none" 
                  />
                </div>
              </div>

              {trade.side === 'BUY' && (
                <div className="space-y-1 relative" ref={brokerWrapperRef}>
                  <label className="block text-xs font-medium text-zinc-400 mb-1">Broker</label>
                  <input
                    type="text"
                    value={broker}
                    onFocus={() => setShowBrokerSuggestions(true)}
                    onChange={(e) => {
                      setBroker(e.target.value);
                      setShowBrokerSuggestions(true);
                    }}
                    className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none"
                    placeholder="e.g. Robinhood"
                    autoComplete="off"
                  />
                  {showBrokerSuggestions && filteredBrokers.length > 0 && (
                    <ul className="absolute z-10 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded shadow-lg max-h-48 overflow-auto">
                      {filteredBrokers.map((b) => (
                        <li key={b} className="px-3 py-2 text-sm text-gray-300 hover:bg-zinc-800 hover:text-white cursor-pointer" onClick={() => handleSelectBroker(b)}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1">Notes</label>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full bg-transparent border border-zinc-700 rounded px-3 py-2 text-sm text-white focus:border-zinc-500 focus:outline-none" />
              </div>

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setView('DELETE_CONFIRM')} className="px-4 py-2 rounded border border-red-900/30 text-red-500 hover:bg-red-900/10 text-sm hover:border-red-800 transition-colors">Delete</button>
                <div className="flex gap-3">
                  <button type="button" onClick={onClose} className="px-4 py-2 rounded border border-zinc-700 text-zinc-300 hover:bg-zinc-800 text-sm">Cancel</button>
                  <button type="submit" disabled={saving} className="px-4 py-2 rounded bg-white text-black font-medium hover:bg-zinc-200 disabled:opacity-50 text-sm">{saving ? 'Saving...' : 'Save Changes'}</button>
                </div>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}