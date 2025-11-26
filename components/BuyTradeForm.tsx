'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber } from '@/lib/format';

export default function BuyTradeForm() {
  const router = useRouter();

  const [ticker, setTicker] = useState('');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [date, setDate] = useState('');
  const [fees, setFees] = useState('');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // State for autocomplete
  const [historyTickers, setHistoryTickers] = useState<string[]>([]);
  const [filteredTickers, setFilteredTickers] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Set default date to today (local time) on mount
  useEffect(() => {
    const now = new Date();
    // Create a date object adjusted to local timezone so toISOString() returns local YYYY-MM-DD
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    setDate(localDate.toISOString().split('T')[0]);
  }, []);

  // Load historical tickers on mount
  useEffect(() => {
    async function loadHistory() {
      try {
        const res = await fetch('/api/trades');
        if (res.ok) {
          const trades = await res.json();
          if (Array.isArray(trades)) {
            const unique = Array.from(new Set(trades.map((t: any) => t.ticker))).sort() as string[];
            setHistoryTickers(unique);
          }
        }
      } catch (err) {
        console.error('Failed to load ticker history', err);
      }
    }
    loadHistory();
  }, []);

  // Filter suggestions when ticker input changes
  useEffect(() => {
    if (!ticker) {
      setFilteredTickers(historyTickers);
    } else {
      const upper = ticker.toUpperCase();
      setFilteredTickers(historyTickers.filter((t) => t.includes(upper)));
    }
  }, [ticker, historyTickers]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch current price for a ticker and update the price field
  async function fetchAndSetPrice(selectedTicker: string) {
    try {
      const res = await fetch(`/api/positions/current-prices?ticker=${encodeURIComponent(selectedTicker)}`);
      if (res.ok) {
        const data = await res.json();
        const currentPrice = data.tickerPrice?.price ?? data.price;
        if (currentPrice !== undefined && currentPrice !== null) {
          setPrice(String(currentPrice));
        }
      }
    } catch (err) {
      console.error('Failed to fetch current price', err);
    }
  }

  function handleSelectTicker(selectedTicker: string) {
    setTicker(selectedTicker);
    setShowSuggestions(false);
    fetchAndSetPrice(selectedTicker);
  }

  // Derived values for summary
  const qtyNum = Number(quantity) || 0;
  const priceNum = Number(price) || 0;
  const feesNum = Number(fees) || 0;
  const totalValue = qtyNum * priceNum;
  const totalCost = totalValue + feesNum;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const upperTicker = ticker.trim().toUpperCase();
    if (!upperTicker || !quantity || !price || !date) {
      setError('Ticker, quantity, price, and date are required.');
      return;
    }

    if (Number.isNaN(qtyNum) || qtyNum <= 0 || Number.isNaN(priceNum) || priceNum <= 0) {
      setError('Quantity and price must be positive numbers.');
      return;
    }

    try {
      setSubmitting(true);

      const res = await fetch('/api/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: upperTicker,
          side: 'BUY',
          quantity: qtyNum,
          price: priceNum,
          date: date,
          fees: feesNum,
          notes: notes || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to create BUY trade');
      }

      setSuccess('Buy trade added.');
      setTicker('');
      setQuantity('');
      setPrice('');
      // Reset date to today again instead of clearing it
      const now = new Date();
      const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
      setDate(localDate.toISOString().split('T')[0]);
      
      setFees('');
      setNotes('');
      setHistoryTickers(prev => Array.from(new Set([...prev, upperTicker])).sort());

      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="text-sm text-red-400 border border-red-900 bg-red-900/20 px-3 py-2 rounded">
          {error}
        </div>
      )}
      {success && (
        <div className="text-sm text-green-400 border border-green-900 bg-green-900/20 px-3 py-2 rounded">
          {success}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1 relative" ref={wrapperRef}>
          <label className="block text-xs font-medium text-gray-400">Ticker</label>
          <input
            type="text"
            value={ticker}
            onFocus={() => setShowSuggestions(true)}
            onChange={(e) => {
              setTicker(e.target.value.toUpperCase());
              setShowSuggestions(true);
            }}
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
            placeholder="AAPL"
            autoComplete="off"
          />
          {showSuggestions && filteredTickers.length > 0 && (
            <ul className="absolute z-10 w-full mt-1 bg-zinc-900 border border-zinc-700 rounded shadow-lg max-h-48 overflow-auto">
              {filteredTickers.map((t) => (
                <li
                  key={t}
                  className="px-3 py-2 text-sm text-gray-300 hover:bg-zinc-800 hover:text-white cursor-pointer font-mono"
                  onClick={() => handleSelectTicker(t)}
                >
                  {t}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Quantity</label>
          <input
            type="number"
            step="any"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Price</label>
          <input
            type="number"
            step="any"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500 [color-scheme:dark]"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Fees (optional)</label>
          <input
            type="number"
            step="any"
            min="0"
            value={fees}
            onChange={(e) => setFees(e.target.value)}
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
          />
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Notes (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
            placeholder="e.g. swing trade"
          />
        </div>
      </div>

      <div className="bg-zinc-800/50 border border-zinc-700 rounded p-3 text-sm space-y-1">
        <div className="flex justify-between text-gray-400">
          <span>Total Value:</span>
          <span className="text-white font-medium">{formatNumber(totalValue, 2)}</span>
        </div>
        {feesNum > 0 && (
          <div className="flex justify-between text-gray-400 text-xs">
            <span>+ Fees:</span>
            <span className="text-white">{formatNumber(feesNum, 2)}</span>
          </div>
        )}
        <div className="flex justify-between text-gray-300 font-medium pt-2 border-t border-zinc-700">
          <span>Est. Total Cost:</span>
          <span className="text-green-400">{formatNumber(totalCost, 2)}</span>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full mt-2 px-4 py-2 text-sm rounded bg-green-600 text-white font-medium hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
      >
        {submitting ? 'Saving...' : 'Add Buy'}
      </button>
    </form>
  );
}