'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import EditTradeModal from './EditTradeModal';

type RealizedTrade = {
  sellTradeId: string; // Added
  ticker: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  buyDatetime: string;  // ISO
  sellDatetime: string; // ISO
  pnl: number;
};

type Props = {
  data: RealizedTrade[];
};

type Timeframe = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'ytd';

type Bucket = {
  key: string;
  labelShort: string;
  labelLong: string;
  pnl: number;
  trades: RealizedTrade[];
};

// Partial Trade type needed for the EditModal state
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

export default function PnLAnalytics({ data }: Props) {
  const router = useRouter();
  const [timeframe, setTimeframe] = useState<Timeframe>('monthly');
  const [selectedBucket, setSelectedBucket] = useState<Bucket | null>(null);
  
  // Editing state
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

  const buckets = useMemo(
    () => buildBuckets(data, timeframe),
    [data, timeframe],
  );

  const tableBuckets = useMemo(
    () => [...buckets].sort((a, b) => b.key.localeCompare(a.key)),
    [buckets],
  );

  const total = buckets.reduce((sum, b) => sum + b.pnl, 0);
  const maxAbs = buckets.reduce(
    (max, b) => Math.max(max, Math.abs(b.pnl)),
    0,
  );

  const chartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chartRef.current) {
      chartRef.current.scrollLeft = chartRef.current.scrollWidth;
    }
  }, [buckets, timeframe]);

  // Handle clicking a log row to edit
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
      <div className="space-y-4">
        {/* Timeframe selector */}
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="inline-flex rounded-md border border-zinc-700 overflow-hidden text-xs sm:text-sm">
            {(['daily', 'weekly', 'monthly', 'yearly', 'ytd'] as Timeframe[]).map(
              (tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-3 py-1 transition-colors ${
                    timeframe === tf
                      ? 'bg-zinc-800 text-white font-medium'
                      : 'bg-zinc-900 text-gray-400 hover:bg-zinc-800 hover:text-white'
                  } ${tf !== 'daily' ? 'border-l border-zinc-700' : ''}`}
                >
                  {labelTimeframe(tf)}
                </button>
              ),
            )}
          </div>
          <div className="text-xs sm:text-sm text-gray-300">
            Total PnL:{' '}
            <span
              className={
                total > 0
                  ? 'text-green-500 font-semibold'
                  : total < 0
                  ? 'text-red-500 font-semibold'
                  : 'font-semibold text-white'
              }
            >
              {formatNumber(total, 2)}
            </span>
          </div>
        </div>

        {/* Chart */}
        {buckets.length === 0 ? (
          <p className="text-sm text-gray-500">
            No realized PnL yet. Close some positions to see analytics here.
          </p>
        ) : (
          <div className="border border-zinc-800 rounded-md p-3 bg-zinc-900">
            <div 
              ref={chartRef}
              className="h-48 flex items-end gap-2 overflow-x-auto pb-4 scrollbar-thin scrollbar-track-zinc-900 scrollbar-thumb-zinc-700"
            >
              {buckets.map((b) => {
                const abs = Math.abs(b.pnl);
                const height =
                  maxAbs > 0 ? Math.max((abs / maxAbs) * 140, 4) : 4;
                const positive = b.pnl >= 0;
                const color = positive ? 'bg-green-600' : 'bg-red-600';

                return (
                  <button
                    key={b.key}
                    type="button"
                    className="flex flex-col items-center min-w-[48px] cursor-pointer focus:outline-none group"
                    onClick={() => setSelectedBucket(b)}
                  >
                    <div className="text-[10px] mb-1 text-gray-500 group-hover:text-white transition-colors">
                      {formatNumber(b.pnl, 0)}
                    </div>
                    <div
                      className={`w-6 rounded-t ${color} hover:opacity-80 transition-opacity`}
                      style={{ height }}
                    />
                    <div className="mt-1 text-[10px] text-center text-gray-500 break-words group-hover:text-white group-hover:underline transition-colors">
                      {b.labelShort}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Table view */}
        {buckets.length > 0 && (
          <div className="overflow-x-auto text-sm border border-zinc-800 rounded-lg">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="border-b border-zinc-700 bg-zinc-800 text-gray-300">
                  <th className="text-left py-2 px-3 font-medium">Period</th>
                  <th className="text-right py-2 px-3 font-medium">PnL</th>
                </tr>
              </thead>
              <tbody>
                {tableBuckets.map((b) => (
                  <tr
                    key={b.key}
                    className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800/50 cursor-pointer transition-colors"
                    onClick={() => setSelectedBucket(b)}
                  >
                    <td className="py-2 px-3 text-gray-300">{b.labelLong}</td>
                    <td className="py-2 px-3 text-right">
                      <span
                        className={
                          b.pnl > 0
                            ? 'text-green-500 font-medium'
                            : b.pnl < 0
                            ? 'text-red-500 font-medium'
                            : 'text-gray-400'
                        }
                      >
                        {formatNumber(b.pnl, 2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal for trades in selected bucket */}
      {selectedBucket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setSelectedBucket(null)}
        >
          <div
            className="bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl max-w-3xl w-full mx-4 p-6 text-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">
                Trades in {selectedBucket.labelLong}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedBucket(null)}
                className="text-xs px-2 py-1 rounded border border-zinc-700 text-gray-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                Close
              </button>
            </div>

            {selectedBucket.trades.length === 0 ? (
              <p className="text-sm text-gray-500">
                No trades in this period.
              </p>
            ) : (
              <div className="overflow-x-auto border border-zinc-700 rounded">
                <table className="min-w-full border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-zinc-700 bg-zinc-800 text-gray-300">
                      <th className="text-left py-2 px-3 font-medium">Ticker</th>
                      <th className="text-left py-2 px-3 font-medium">Buy Date</th>
                      <th className="text-left py-2 px-3 font-medium">Sell Date</th>
                      <th className="text-right py-2 px-3 font-medium">Qty</th>
                      <th className="text-right py-2 px-3 font-medium">Buy Price</th>
                      <th className="text-right py-2 px-3 font-medium">Sell Price</th>
                      <th className="text-right py-2 px-3 font-medium">PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedBucket.trades.map((t, idx) => (
                      <tr 
                        key={idx} 
                        onClick={() => handleEdit(t.sellTradeId)}
                        className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800/50 cursor-pointer transition-colors"
                        title="Click to edit sell trade"
                      >
                        <td className="py-2 px-3 font-mono text-gray-300">
                          {t.ticker}
                        </td>
                        <td className="py-2 px-3 text-gray-400">
                          {new Date(
                            t.buyDatetime,
                          ).toLocaleDateString('en-UK')}
                        </td>
                        <td className="py-2 px-3 text-gray-400">
                          {new Date(
                            t.sellDatetime,
                          ).toLocaleDateString('en-UK')}
                        </td>
                        <td className="py-2 px-3 text-right text-gray-300">
                          {formatQuantity(t.quantity)}
                        </td>
                        <td className="py-2 px-3 text-right text-gray-300">
                          {formatNumber(t.buyPrice, 2)}
                        </td>
                        <td className="py-2 px-3 text-right text-gray-300">
                          {formatNumber(t.sellPrice, 2)}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <span
                            className={
                              t.pnl > 0
                                ? 'text-green-500 font-medium'
                                : t.pnl < 0
                                ? 'text-red-500 font-medium'
                                : 'text-gray-400'
                            }
                          >
                            {formatNumber(t.pnl, 2)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingTrade && (
        <EditTradeModal
          trade={editingTrade}
          onClose={() => {
            setEditingTrade(null);
            // If needed, force a refresh or update context
            router.refresh();
          }}
          onSwitch={handleEdit} // Allow navigation between related trades
        />
      )}
    </>
  );
}

// ---- helpers ----

function labelTimeframe(tf: Timeframe): string {
  switch (tf) {
    case 'daily':
      return 'Daily';
    case 'weekly':
      return 'Weekly';
    case 'monthly':
      return 'Monthly';
    case 'yearly':
      return 'Yearly';
    case 'ytd':
      return 'YTD';
  }
}

function buildBuckets(data: RealizedTrade[], tf: Timeframe): Bucket[] {
  if (!data || data.length === 0) return [];

  const now = new Date();
  const yearNow = now.getFullYear();

  // Collect valid sell dates (and filter to this year for YTD)
  const sellDates: Date[] = [];
  for (const t of data) {
    const d = new Date(t.sellDatetime);
    if (!Number.isFinite(d.getTime())) continue;
    if (tf === 'ytd' && d.getFullYear() !== yearNow) continue;
    sellDates.push(d);
  }

  if (sellDates.length === 0) {
    return [];
  }

  let minDate = new Date(
    Math.min(...sellDates.map((d) => d.getTime())),
  );
  let maxDate = new Date(
    Math.max(...sellDates.map((d) => d.getTime())),
  );

  // Build continuous intervals (days/weeks/months/years)
  const intervals = generateIntervals(minDate, maxDate, tf, yearNow);
  if (intervals.length === 0) return [];

  // Turn intervals into buckets
  const buckets: Bucket[] = intervals.map((iv) => ({
    key: iv.key,
    labelShort: iv.labelShort,
    labelLong: iv.labelLong,
    pnl: 0,
    trades: [],
  }));

  const map = new Map<string, Bucket>();
  for (const b of buckets) {
    map.set(b.key, b);
  }

  // Assign each trade to its bucket (by sell date)
  for (const t of data) {
    const d = new Date(t.sellDatetime);
    if (!Number.isFinite(d.getTime())) continue;
    if (tf === 'ytd' && d.getFullYear() !== yearNow) continue;

    const { key } = makeBucketKeyAndLabel(d, tf);
    const bucket = map.get(key);
    if (!bucket) continue;

    bucket.pnl += t.pnl;
    bucket.trades.push(t);
  }

  return buckets.sort((a, b) => a.key.localeCompare(b.key));
}

/**
 * Generate continuous intervals between minDate and maxDate for the given timeframe.
 */
function generateIntervals(
  minDate: Date,
  maxDate: Date,
  tf: Timeframe,
  yearNow: number,
): { key: string; labelShort: string; labelLong: string }[] {
  const intervals: {
    key: string;
    labelShort: string;
    labelLong: string;
  }[] = [];

  // Normalize min/max to midnight-ish for safety
  const min = new Date(minDate);
  min.setHours(0, 0, 0, 0);
  const max = new Date(maxDate);
  max.setHours(23, 59, 59, 999);

  if (tf === 'daily' || tf === 'ytd') {
    let start: Date;
    let end: Date;

    if (tf === 'ytd') {
      const jan1 = new Date(yearNow, 0, 1);
      const today = new Date();
      start = jan1;
      start.setHours(0, 0, 0, 0);
      end = max < today ? max : today;
      end.setHours(23, 59, 59, 999);
    } else {
      start = min;
      end = max;
    }

    const current = new Date(start);
    while (current <= end) {
      const dayOfWeek = current.getDay(); // 0 Sun, 6 Sat
      // Skip weekends
      if (dayOfWeek !== 0 && dayOfWeek !== 6) {
        const { key, labelShort, labelLong } = makeBucketKeyAndLabel(
          current,
          tf,
        );
        intervals.push({ key, labelShort, labelLong });
      }
      current.setDate(current.getDate() + 1);
    }

    return intervals;
  }

  if (tf === 'weekly') {
    let weekStart = getWeekRange(min).start;
    const lastWeekEnd = getWeekRange(max).end;

    while (weekStart <= lastWeekEnd) {
      const refDate = new Date(weekStart);
      const { key, labelShort, labelLong } = makeBucketKeyAndLabel(
        refDate,
        'weekly',
      );
      intervals.push({ key, labelShort, labelLong });
      weekStart.setDate(weekStart.getDate() + 7);
    }

    return intervals;
  }

  if (tf === 'monthly') {
    let y = min.getFullYear();
    let m = min.getMonth(); // 0-11
    const endY = max.getFullYear();
    const endM = max.getMonth();

    while (y < endY || (y === endY && m <= endM)) {
      const refDate = new Date(y, m, 1);
      const { key, labelShort, labelLong } = makeBucketKeyAndLabel(
        refDate,
        'monthly',
      );
      intervals.push({ key, labelShort, labelLong });

      m += 1;
      if (m > 11) {
        m = 0;
        y += 1;
      }
    }

    return intervals;
  }

  // yearly
  if (tf === 'yearly') {
    const startYear = min.getFullYear();
    const endYear = max.getFullYear();

    for (let y = startYear; y <= endYear; y += 1) {
      const refDate = new Date(y, 0, 1);
      const { key, labelShort, labelLong } = makeBucketKeyAndLabel(
        refDate,
        'yearly',
      );
      intervals.push({ key, labelShort, labelLong });
    }

    return intervals;
  }

  return intervals;
}

function makeBucketKeyAndLabel(
  d: Date,
  tf: Timeframe,
): {
  key: string;
  labelShort: string;
  labelLong: string;
} {
  const y = d.getFullYear();
  const m = d.getMonth(); // 0-11
  const day = d.getDate();

  if (tf === 'daily' || tf === 'ytd') {
    const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(
      day,
    ).padStart(2, '0')}`;

    const label = d.toLocaleDateString('en-UK', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
    });

    return {
      key,
      labelShort: label,
      labelLong: label,
    };
  }

  if (tf === 'weekly') {
    const { week, weekYear } = getISOWeek(d);
    const key = `${weekYear}-W${String(week).padStart(2, '0')}`;

    // Short label: "W3 2025"
    const labelShort = `W${week} ${weekYear}`;

    // Long label: date range "04 Nov – 10 Nov 2025"
    const { start, end } = getWeekRange(d);

    const startLabel = start.toLocaleDateString('en-UK', {
      day: '2-digit',
      month: 'short',
    });

    const endLabel = end.toLocaleDateString('en-UK', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const labelLong = `${startLabel} – ${endLabel}`;

    return { key, labelShort, labelLong };
  }

  if (tf === 'monthly') {
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-UK', {
      month: 'short',
      year: 'numeric',
    });
    return { key, labelShort: label, labelLong: label };
  }

  // yearly
  const key = `${y}`;
  const label = String(y);
  return { key, labelShort: label, labelLong: label };
}

// Simple ISO week calculation
function getISOWeek(d: Date): { week: number; weekYear: number } {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  // Thursday in current week decides the year
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((+date - +yearStart) / 86400000 + 1) / 7,
  );
  return { week: weekNo, weekYear: date.getUTCFullYear() };
}

/**
 * Monday–Sunday range for the week containing `d`
 */
function getWeekRange(d: Date): { start: Date; end: Date } {
  const date = new Date(d);
  const day = date.getDay(); // 0 (Sun) - 6 (Sat)
  const diffToMonday = (day + 6) % 7; // 0 if Mon, 1 if Tue, ..., 6 if Sun

  const start = new Date(date);
  start.setDate(date.getDate() - diffToMonday);
  start.setHours(0, 0, 0, 0);

  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);

  return { start, end };
}