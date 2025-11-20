'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type OpenTicker = {
  ticker: string;
  openQuantity: number;
};

type Lot = {
  buyTradeId: string;
  ticker: string;
  buyPrice: number;
  buyDatetime: string;
  originalQuantity: number;
  matchedQuantity: number;
  remainingQuantity: number;
};

type OpenTickersResponse = {
  ok: boolean;
  tickers?: OpenTicker[];
  error?: string;
};

type OpenLotsResponse = {
  ok: boolean;
  ticker?: string;
  lots?: Lot[];
  error?: string;
};

export default function SellTradeForm() {
  const router = useRouter();

  const [tickers, setTickers] = useState<OpenTicker[]>([]);
  const [selectedTicker, setSelectedTicker] = useState('');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  // CHANGE: Rename datetime -> date
  const [date, setDate] = useState('');
  const [fees, setFees] = useState('');
  const [notes, setNotes] = useState('');

  const [openLots, setOpenLots] = useState<Lot[] | null>(null);
  const [maxSellQty, setMaxSellQty] = useState<number | null>(null);
  const [allocations, setAllocations] = useState<Record<string, string>>({});

  const [loadingTickers, setLoadingTickers] = useState(false);
  const [loadingLots, setLoadingLots] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allocationError, setAllocationError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // load open tickers once
  useEffect(() => {
    async function load() {
      setLoadingTickers(true);
      setError(null);
      try {
        const res = await fetch('/api/positions/open-tickers');
        const data: OpenTickersResponse = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Failed to load tickers');
        }
        setTickers(data.tickers ?? []);
      } catch (err: any) {
        setError(err.message || 'Failed to load tickers.');
      } finally {
        setLoadingTickers(false);
      }
    }
    load();
  }, []);

  // when ticker changes, load its open lots
  useEffect(() => {
    async function loadLots() {
      setOpenLots(null);
      setMaxSellQty(null);
      setAllocations({});
      setAllocationError(null);
      if (!selectedTicker) return;

      setLoadingLots(true);
      try {
        const res = await fetch(
          `/api/open-lots?ticker=${encodeURIComponent(selectedTicker)}`,
        );
        const data: OpenLotsResponse = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Failed to load open lots');
        }
        const lots = data.lots ?? [];
        setOpenLots(lots);
        const total = lots.reduce(
          (sum, lot) => sum + lot.remainingQuantity,
          0,
        );
        setMaxSellQty(total);
      } catch (err: any) {
        setError(err.message || 'Failed to load open lots.');
      } finally {
        setLoadingLots(false);
      }
    }
    loadLots();
  }, [selectedTicker]);

  // revalidate allocations when quantity, lots, or allocations change
  useEffect(() => {
    validateAllocations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantity, allocations, openLots]);

  function handleAllocationChange(buyTradeId: string, value: string) {
    setAllocations((prev) => ({
      ...prev,
      [buyTradeId]: value,
    }));
  }

  function validateAllocations() {
    setAllocationError(null);
    if (!selectedTicker) return;
    if (!openLots || !openLots.length) return;

    const qtyNum = Number(quantity || '0');
    if (qtyNum <= 0) {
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
      if (q - lot.remainingQuantity > 1e-9) {
        setAllocationError(
          // CHANGE: .toLocaleDateString()
          `Allocation for lot at ${new Date(
            lot.buyDatetime,
          ).toLocaleDateString()} exceeds remaining quantity (${lot.remainingQuantity}).`,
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

    setAllocationError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    // CHANGE: Validate date
    if (!selectedTicker || !quantity || !price || !date) {
      setError('Ticker, quantity, price, and date are required.');
      return;
    }

    const qtyNum = Number(quantity);
    const priceNum = Number(price);
    const feesNum = fees ? Number(fees) : undefined;

    if (Number.isNaN(qtyNum) || qtyNum <= 0 || Number.isNaN(priceNum) || priceNum <= 0) {
      setError('Quantity and price must be positive numbers.');
      return;
    }

    if (maxSellQty != null && qtyNum - maxSellQty > 1e-9) {
      setError(
        `Max sellable for ${selectedTicker} is ${maxSellQty}.`,
      );
      return;
    }

    validateAllocations();
    if (allocationError) {
      setError(allocationError);
      return;
    }

    if (!openLots || !openLots.length) {
      setError('No open lots to sell from.');
      return;
    }

    try {
      setSubmitting(true);

      // 1) create SELL trade
      const tradeRes = await fetch('/api/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticker: selectedTicker,
          side: 'SELL',
          quantity: qtyNum,
          price: priceNum,
          // CHANGE: Send date directly
          date: date,
          fees: feesNum,
          notes: notes || undefined,
        }),
      });
      const tradeData = await tradeRes.json();
      if (!tradeRes.ok || !tradeData.ok) {
        throw new Error(tradeData.error || 'Failed to create SELL trade');
      }

      const sellTradeId = tradeData.trade.id as string;

      // 2) build allocations
      const allocs = openLots
        .map((lot) => {
          const val = allocations[lot.buyTradeId];
          if (!val) return null;
          const q = Number(val);
          if (!q || Number.isNaN(q) || q <= 0) return null;
          return { buyTradeId: lot.buyTradeId, quantity: q };
        })
        .filter(Boolean) as { buyTradeId: string; quantity: number }[];

      if (!allocs.length) {
        throw new Error('No valid allocations provided.');
      }

      // 3) send allocations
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
        throw new Error(allocData.error || 'Failed to allocate sell across lots.');
      }

      setSuccess('Sell trade added and allocated.');
      setSelectedTicker('');
      setQuantity('');
      setPrice('');
      setDate('');
      setFees('');
      setNotes('');
      setOpenLots(null);
      setMaxSellQty(null);
      setAllocations({});
      setAllocationError(null);

      // refresh open tickers + tables
      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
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
          <select
            value={selectedTicker}
            onChange={(e) => setSelectedTicker(e.target.value)}
            className="w-full border rounded px-2 py-1 text-sm bg-black"
            disabled={loadingTickers}
          >
            <option value="">{loadingTickers ? 'Loading...' : 'Select ticker'}</option>
            {tickers.map((t) => (
              <option key={t.ticker} value={t.ticker}>
                {t.ticker} (open: {t.openQuantity})
              </option>
            ))}
          </select>
        </div>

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
          {maxSellQty != null && selectedTicker && (
            <p className="mt-1 text-xs text-gray-500">
              Max sellable for {selectedTicker}: <span className="font-semibold">{maxSellQty}</span>
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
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

        <div>
          {/* CHANGE: Label and input type */}
          <label className="block text-xs font-medium mb-1">Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full border rounded px-2 py-1 text-sm"
          />
        </div>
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
            placeholder="e.g. partial exit"
          />
        </div>
      </div>

      <div className="mt-3 border-t pt-3">
        <h3 className="text-xs font-semibold mb-2">
          Allocate sell quantity across open lots
        </h3>
        {allocationError && (
          <p className="text-xs text-red-600 mb-1">{allocationError}</p>
        )}

        {loadingLots ? (
          <p className="text-xs text-gray-500">Loading lots…</p>
        ) : !openLots || !openLots.length ? (
          <p className="text-xs text-gray-500">
            {selectedTicker
              ? 'No open lots for this ticker.'
              : 'Select a ticker to see lots.'}
          </p>
        ) : (
          <div className="overflow-x-auto text-xs">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="border-b bg-black">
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
                      {/* CHANGE: .toLocaleDateString() */}
                      {new Date(lot.buyDatetime).toLocaleDateString()}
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

      <button
        type="submit"
        disabled={submitting}
        className="px-4 py-1.5 text-sm rounded bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
      >
        {submitting ? 'Saving...' : 'Add Sell'}
      </button>
    </form>
  );
}