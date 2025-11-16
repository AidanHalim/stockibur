// components/NewTradeForm.tsx
'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

type Side = 'BUY' | 'SELL';

type Lot = {
  buyTradeId: string;
  ticker: string;
  buyPrice: number;
  buyDatetime: string;
  originalQuantity: number;
  matchedQuantity: number;
  remainingQuantity: number;
};

type OpenLotsResponse = {
  ok: boolean;
  ticker?: string;
  lots?: Lot[];
  error?: string;
};

export default function NewTradeForm() {
  const router = useRouter();

  const [ticker, setTicker] = useState('');
  const [side, setSide] = useState<Side>('BUY');
  const [quantity, setQuantity] = useState<string>('');
  const [price, setPrice] = useState<string>('');
  const [datetime, setDatetime] = useState<string>('');
  const [fees, setFees] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // SELL-specific state
  const [openLots, setOpenLots] = useState<Lot[] | null>(null);
  const [maxSellQty, setMaxSellQty] = useState<number | null>(null);
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [allocationError, setAllocationError] = useState<string | null>(null);

  const isSell = side === 'SELL';

  // Helper: load open lots for current ticker
  async function loadOpenLots(currentTicker: string) {
    setAllocationError(null);
    setOpenLots(null);
    setMaxSellQty(null);
    setAllocations({});

    const trimmedTicker = currentTicker.trim().toUpperCase();
    if (!trimmedTicker) return;

    try {
      const res = await fetch(
        `/api/open-lots?ticker=${encodeURIComponent(trimmedTicker)}`,
      );
      const data: OpenLotsResponse = await res.json();

      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to load open lots');
      }

      const lots = data.lots ?? [];
      setOpenLots(lots);

      const totalRemaining = lots.reduce(
        (sum, lot) => sum + lot.remainingQuantity,
        0,
      );
      setMaxSellQty(totalRemaining);

      // If user-entered quantity is higher than max, flag it
      const qtyNum = Number(quantity || '0');
      if (qtyNum > 0 && qtyNum - totalRemaining > 1e-9) {
        setAllocationError(
          `Max sellable for ${trimmedTicker} is ${totalRemaining}.`,
        );
      }
    } catch (err: any) {
      setOpenLots([]);
      setMaxSellQty(0);
      setAllocationError(err.message || 'Error loading open lots.');
    }
  }

  // When side changes to SELL, try to load lots if ticker is present
  useEffect(() => {
    if (isSell && ticker.trim()) {
      loadOpenLots(ticker);
    } else {
      setOpenLots(null);
      setMaxSellQty(null);
      setAllocations({});
      setAllocationError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side]);

  // When ticker changes while SELL is selected, reload lots
  useEffect(() => {
    if (isSell && ticker.trim()) {
      loadOpenLots(ticker);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticker]);

  // Re-validate allocations when quantity changes
  useEffect(() => {
    if (!isSell) return;
    validateAllocations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantity, allocations, openLots]);

  function validateAllocations() {
    setAllocationError(null);
    if (!isSell) return;

    const qtyNum = Number(quantity || '0');
    if (!openLots || !openLots.length || qtyNum <= 0) {
      setAllocationError(null);
      return;
    }

    let totalAlloc = 0;
    for (const lot of openLots) {
      const val = allocations[lot.buyTradeId];
      if (!val) continue;
      const q = Number(val);
      if (Number.isNaN(q) || q < 0) {
        setAllocationError('Allocation quantities must be non-negative numbers.');
        return;
      }
      // per-lot remaining limit
      if (q - lot.remainingQuantity > 1e-9) {
        setAllocationError(
          `Allocation for lot at ${new Date(
            lot.buyDatetime,
          ).toLocaleString()} exceeds remaining quantity (${lot.remainingQuantity}).`,
        );
        return;
      }
      totalAlloc += q;
    }

    if (totalAlloc <= 0 && qtyNum > 0) {
      setAllocationError('You must allocate the entire sell quantity across lots.');
      return;
    }

    const diff = Math.abs(totalAlloc - qtyNum);
    if (diff > 1e-9) {
      setAllocationError(
        `Total allocated (${totalAlloc}) must equal sell quantity (${qtyNum}).`,
      );
      return;
    }

    // All good
    setAllocationError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const upperTicker = ticker.trim().toUpperCase();
    if (!upperTicker || !quantity || !price || !datetime) {
      setError('Ticker, quantity, price, and datetime are required.');
      return;
    }

    const qtyNum = Number(quantity);
    const priceNum = Number(price);
    const feesNum = fees ? Number(fees) : undefined;

    if (Number.isNaN(qtyNum) || qtyNum <= 0 || Number.isNaN(priceNum) || priceNum <= 0) {
      setError('Quantity and price must be positive numbers.');
      return;
    }

    // For SELL: enforce lots + max sell
    if (isSell) {
      if (maxSellQty != null && qtyNum - maxSellQty > 1e-9) {
        setError(
          `You can only sell up to ${maxSellQty} ${upperTicker} based on your open lots.`,
        );
        return;
      }

      // Validate allocations
      validateAllocations();
      if (allocationError) {
        setError(allocationError);
        return;
      }

      if (!openLots || !openLots.length) {
        setError('No open lots available to sell from.');
        return;
      }
    }

    try {
      setSubmitting(true);

      // 1) Create the trade (BUY or SELL)
      const tradeRes = await fetch('/api/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: upperTicker,
          side,
          quantity: qtyNum,
          price: priceNum,
          datetime: new Date(datetime).toISOString(),
          fees: feesNum,
          notes: notes || undefined,
        }),
      });

      const tradeData = await tradeRes.json();
      if (!tradeRes.ok || !tradeData.ok) {
        throw new Error(tradeData.error || 'Failed to create trade');
      }

      // 2) If SELL, immediately allocate across lots via /api/lot-matches
      if (isSell) {
        const sellTradeId = tradeData.trade.id as string;

        // Build allocations array from state
        const allocs = openLots!
          .map((lot) => {
            const val = allocations[lot.buyTradeId];
            if (!val) return null;
            const q = Number(val);
            if (!q || Number.isNaN(q) || q <= 0) return null;
            return { buyTradeId: lot.buyTradeId, quantity: q };
          })
          .filter(Boolean) as { buyTradeId: string; quantity: number }[];

        if (!allocs.length) {
          throw new Error('No valid allocations provided for this sell.');
        }

        const allocRes = await fetch('/api/lot-matches', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sellTradeId,
            allocations: allocs,
          }),
        });

        const allocData = await allocRes.json();
        if (!allocRes.ok || !allocData.ok) {
          throw new Error(
            allocData.error || 'Failed to allocate sell across lots.',
          );
        }
      }

      setSuccess('Trade added successfully.');
      // Clear form
      setTicker('');
      setSide('BUY');
      setQuantity('');
      setPrice('');
      setDatetime('');
      setFees('');
      setNotes('');
      setOpenLots(null);
      setMaxSellQty(null);
      setAllocations({});
      setAllocationError(null);

      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleAllocationChange(buyTradeId: string, value: string) {
    setAllocations((prev) => ({
      ...prev,
      [buyTradeId]: value,
    }));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {error && (
        <div className="text-sm text-red-600 border border-red-200 bg-red-50 px-3 py-2 rounded">
          {error}
        </div>
      )}
      {success && (
        <div className="text-sm text-green-700 border border-green-200 bg-green-50 px-3 py-2 rounded">
          {success}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium mb-1">Ticker</label>
          <input
            type="text"
            value={ticker}
            onChange={(e) => setTicker(e.target.value.toUpperCase())}
            className="w-full border rounded px-2 py-1 text-sm"
            placeholder="AAPL"
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Side</label>
          <select
            value={side}
            onChange={(e) => setSide(e.target.value as Side)}
            className="w-full border rounded px-2 py-1 text-sm"
          >
            <option value="BUY">BUY</option>
            <option value="SELL">SELL</option>
          </select>
          {isSell && maxSellQty != null && (
            <p className="mt-1 text-xs text-gray-500">
              Max sellable: <span className="font-semibold">{maxSellQty}</span>
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium mb-1">Quantity</label>
          <input
            type="number"
            step="any"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-full border rounded px-2 py-1 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Price</label>
          <input
            type="number"
            step="any"
            min="0"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full border rounded px-2 py-1 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium mb-1">Date &amp; Time</label>
        <input
          type="datetime-local"
          value={datetime}
          onChange={(e) => setDatetime(e.target.value)}
          className="w-full border rounded px-2 py-1 text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium mb-1">Fees (optional)</label>
          <input
            type="number"
            step="any"
            min="0"
            value={fees}
            onChange={(e) => setFees(e.target.value)}
            className="w-full border rounded px-2 py-1 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Notes (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full border rounded px-2 py-1 text-sm"
            placeholder="e.g. swing trade"
          />
        </div>
      </div>

      {isSell && (
        <div className="mt-3 border-t pt-3">
          <h3 className="text-xs font-semibold mb-2">
            Allocate sell quantity across open lots
          </h3>
          {allocationError && (
            <p className="text-xs text-red-600 mb-1">{allocationError}</p>
          )}
          {!openLots || openLots.length === 0 ? (
            <p className="text-xs text-gray-500">
              No open lots found for this ticker.
            </p>
          ) : (
            <div className="overflow-x-auto text-xs">
              <table className="min-w-full border-collapse">
                <thead>
                  <tr className="border-b bg-gray-50">
                    <th className="text-left py-1 px-2">Buy Date</th>
                    <th className="text-right py-1 px-2">Buy Price</th>
                    <th className="text-right py-1 px-2">Remaining Qty</th>
                    <th className="text-right py-1 px-2">Sell from this lot</th>
                  </tr>
                </thead>
                <tbody>
                  {openLots.map((lot) => (
                    <tr key={lot.buyTradeId} className="border-b last:border-0">
                      <td className="py-1 px-2">
                        {new Date(lot.buyDatetime).toLocaleString()}
                      </td>
                      <td className="py-1 px-2 text-right">{lot.buyPrice}</td>
                      <td className="py-1 px-2 text-right">
                        {lot.remainingQuantity}
                      </td>
                      <td className="py-1 px-2 text-right">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={allocations[lot.buyTradeId] ?? ''}
                          onChange={(e) =>
                            handleAllocationChange(lot.buyTradeId, e.target.value)
                          }
                          className="w-24 border rounded px-1 py-0.5 text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="px-4 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
      >
        {submitting ? 'Saving...' : 'Add Trade'}
      </button>
    </form>
  );
}
