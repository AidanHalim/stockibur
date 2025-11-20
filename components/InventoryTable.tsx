'use client';

import { useEffect, useState } from 'react';
import { formatNumber, formatQuantity } from '@/lib/format';

export type InventoryLotForClient = {
  buyDatetime: string; // ISO string
  buyPrice: number;
  originalQuantity: number;
  remainingQuantity: number;
};

export type InventorySummary = {
  ticker: string;
  totalRemaining: number;
  avgBuyPrice: number;
  lots: InventoryLotForClient[];
  initialCurrentPrice?: number | null;
  initialUpdatedAt?: string | null;
};

type Props = {
  summaries: InventorySummary[];
};

type RowPriceState = {
  value: string;
  updatedAt: string | null;
  saving: boolean;
  error: string | null;
};

export default function InventoryTable({ summaries }: Props) {
  const [selected, setSelected] = useState<InventorySummary | null>(null);

  const [priceState, setPriceState] = useState<Record<string, RowPriceState>>(
    () => {
      const initial: Record<string, RowPriceState> = {};
      for (const s of summaries) {
        initial[s.ticker] = {
          value:
            s.initialCurrentPrice != null
              ? String(s.initialCurrentPrice)
              : '',
          updatedAt: s.initialUpdatedAt ?? null,
          saving: false,
          error: null,
        };
      }
      return initial;
    },
  );

  // Sync if summaries change (e.g. new ticker appears)
  useEffect(() => {
    setPriceState((prev) => {
      const next: Record<string, RowPriceState> = { ...prev };
      for (const s of summaries) {
        if (!next[s.ticker]) {
          next[s.ticker] = {
            value:
              s.initialCurrentPrice != null
                ? String(s.initialCurrentPrice)
                : '',
            updatedAt: s.initialUpdatedAt ?? null,
            saving: false,
            error: null,
          };
        }
      }
      // Remove rows that disappeared
      const tickers = new Set(summaries.map((s) => s.ticker));
      for (const key of Object.keys(next)) {
        if (!tickers.has(key)) {
          delete next[key];
        }
      }
      return next;
    });
  }, [summaries]);

  const hasData = summaries && summaries.length > 0;

  function handlePriceChange(ticker: string, value: string) {
    setPriceState((prev) => ({
      ...prev,
      [ticker]: {
        ...(prev[ticker] ?? {
          value: '',
          updatedAt: null,
          saving: false,
          error: null,
        }),
        value,
        error: null,
      },
    }));
  }

  async function handleSavePrice(ticker: string) {
    const state = priceState[ticker];
    if (!state) return;

    const num = Number(state.value);
    if (!Number.isFinite(num) || num <= 0) {
      setPriceState((prev) => ({
        ...prev,
        [ticker]: {
          ...state,
          error: 'Price must be a positive number.',
        },
      }));
      return;
    }

    try {
      setPriceState((prev) => ({
        ...prev,
        [ticker]: { ...state, saving: true, error: null },
      }));

      const res = await fetch('/api/positions/current-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticker, price: num }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to save price');
      }

      const record = data.tickerPrice;
      if (!record) {
        throw new Error('Missing tickerPrice in response');
      }

      setPriceState((prev) => ({
        ...prev,
        [ticker]: {
          value: String(record.price),
          updatedAt: record.updatedAt ?? new Date().toISOString(),
          saving: false,
          error: null,
        },
      }));
    } catch (err: any) {
      setPriceState((prev) => ({
        ...prev,
        [ticker]: {
          ...state,
          saving: false,
          error: err.message || 'Error saving price.',
        },
      }));
    }
  }

  function formatUpdatedAt(updatedAt: string | null) {
    if (!updatedAt) return 'Not set';
    const d = new Date(updatedAt);
    // Keep timestamp here for price updates? Or just date? 
    // Assuming price updates usually need time context, keeping default.
    return `Last updated: ${d.toLocaleString()}`; 
  }

  function computePnl(
    row: InventorySummary,
  ): { text: string; roiText: string | null; className: string } {
    const ps = priceState[row.ticker];
    if (!ps || !ps.value) {
      return { text: '—', roiText: null, className: '' };
    }
    const curr = Number(ps.value);
    if (!Number.isFinite(curr) || row.avgBuyPrice <= 0) {
      return { text: '—', roiText: null, className: '' };
    }

    const pnl = (curr - row.avgBuyPrice) * row.totalRemaining;
    const roi = ((curr - row.avgBuyPrice) / row.avgBuyPrice) * 100;

    const text = formatNumber(pnl, 2);
    const roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;

    let className = '';
    if (pnl > 0) className = 'text-green-600 font-semibold';
    else if (pnl < 0) className = 'text-red-600 font-semibold';

    return { text, roiText, className };
  }

  function computeLotPnl(
    lot: InventoryLotForClient,
    ticker: string,
  ): { text: string; roiText: string | null; className: string } {
    const ps = priceState[ticker];
    if (!ps || !ps.value) {
      return { text: '—', roiText: null, className: '' };
    }
    const curr = Number(ps.value);
    if (!Number.isFinite(curr) || lot.buyPrice <= 0) {
      return { text: '—', roiText: null, className: '' };
    }

    const pnl = (curr - lot.buyPrice) * lot.remainingQuantity;
    const roi = ((curr - lot.buyPrice) / lot.buyPrice) * 100;

    const text = formatNumber(pnl, 2);
    const roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;

    let className = '';
    if (pnl > 0) className = 'text-green-600 font-semibold';
    else if (pnl < 0) className = 'text-red-600 font-semibold';

    return { text, roiText, className };
  }

  return (
    <>
      {!hasData ? (
        <p className="text-sm text-white">
          No open inventory. Add some BUY trades to see positions here.
        </p>
      ) : (
        <div className="overflow-x-auto text-sm">
          <table className="min-w-full border-collapse">
            <thead>
              <tr className="border-b bg-black">
                <th className="text-left py-2 px-2">Ticker</th>
                <th className="text-right py-2 px-2">Total Remaining Qty</th>
                <th className="text-right py-2 px-2">Avg Buy Price</th>
                <th className="text-right py-2 px-2">Current Price</th>
                <th className="text-right py-2 px-2">Unrealized PnL</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map((row) => {
                const ps = priceState[row.ticker];
                const pnlInfo = computePnl(row);

                return (
                  <tr key={row.ticker} className="border-b last:border-0">
                    <td className="py-2 px-2 font-mono">
                      <button
                        type="button"
                        onClick={() => setSelected(row)}
                        className="underline hover:text-blue-600"
                      >
                        {row.ticker}
                      </button>
                    </td>
                    <td className="py-2 px-2 text-right">
                      {formatQuantity(row.totalRemaining)}
                    </td>
                    <td className="py-2 px-2 text-right">
                      {formatNumber(row.avgBuyPrice, 2)}
                    </td>
                    <td className="py-2 px-2 text-right align-top">
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={ps?.value ?? ''}
                            onChange={(e) =>
                              handlePriceChange(row.ticker, e.target.value)
                            }
                            className="w-24 border rounded px-1 py-0.5 text-xs text-right bg-gray-800 text-white border-gray-600"
                            placeholder="Price"
                          />
                          <button
                            type="button"
                            onClick={() => handleSavePrice(row.ticker)}
                            disabled={ps?.saving}
                            className="px-2 py-0.5 text-xs rounded border border-gray-300 bg-gray hover:bg-black disabled:opacity-60"
                          >
                            {ps?.saving ? 'Saving…' : 'Save'}
                          </button>
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {formatUpdatedAt(ps?.updatedAt ?? null)}
                        </div>
                        {ps?.error && (
                          <div className="text-[10px] text-red-600">
                            {ps.error}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right">
                      <span className={pnlInfo.className}>
                        {pnlInfo.text}
                        {pnlInfo.roiText && pnlInfo.text !== '—' && ` (${pnlInfo.roiText})`}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal for detailed lots */}
      {selected && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-zinc-900 rounded-lg shadow-lg max-w-xl w-full mx-4 p-4 text-sm border border-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-base font-semibold text-white">
                {selected.ticker} – Lot Details
              </h3>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs px-2 py-1 rounded border border-gray-600 text-gray-300 hover:bg-black"
              >
                Close
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gray-700">
                    <th className="text-left py-1 px-2 text-gray-300">Buy Date</th>
                    <th className="text-right py-1 px-2 text-gray-300">Buy Price</th>
                    <th className="text-right py-1 px-2 text-gray-300">Original Qty</th>
                    <th className="text-right py-1 px-2 text-gray-300">Remaining Qty</th>
                    <th className="text-right py-1 px-2 text-gray-300">Unrealized PnL</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.lots.map((lot, idx) => {
                    const pnlInfo = computeLotPnl(lot, selected.ticker);

                    return (
                      <tr key={idx} className="border-b border-gray-800 last:border-0 hover:bg-zinc-800">
                        <td className="py-1 px-2 text-gray-200">
                           {/* CHANGE: toLocaleDateString with UTC */}
                          {new Date(lot.buyDatetime).toLocaleDateString(undefined, { timeZone: 'UTC' })}
                        </td>
                        <td className="py-1 px-2 text-right text-gray-200">
                          {formatNumber(lot.buyPrice, 2)}
                        </td>
                        <td className="py-1 px-2 text-right text-gray-200">
                          {formatQuantity(lot.originalQuantity)}
                        </td>
                        <td className="py-1 px-2 text-right text-gray-200">
                          {formatQuantity(lot.remainingQuantity)}
                        </td>
                        <td className="py-1 px-2 text-right">
                          <span className={pnlInfo.className}>
                            {pnlInfo.text}
                            {pnlInfo.roiText && pnlInfo.text !== '—' && ` (${pnlInfo.roiText})`}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}