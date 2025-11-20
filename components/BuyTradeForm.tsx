'use client';

import { useState } from 'react';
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
      setDate('');
      setFees('');
      setNotes('');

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
        <div className="space-y-1">
          <label className="block text-xs font-medium text-gray-400">Ticker</label>
          <input
            type="text"
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            className="w-full border border-zinc-700 rounded px-3 py-2 text-sm bg-transparent text-white placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
          />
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
          />
        </div>
      </div>

      {/* Summary Block */}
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