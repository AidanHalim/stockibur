// components/PnLAnalytics.tsx
'use client';

import { useMemo, useState, useEffect, useRef } from 'react';
import { formatNumber, formatQuantity } from '@/lib/format';

type RealizedTrade = {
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

export default function PnLAnalytics({ data }: Props) {
  const [timeframe, setTimeframe] = useState<Timeframe>('monthly');
  const [selectedBucket, setSelectedBucket] = useState<Bucket | null>(
    null,
  );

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

  return (
    <>
      <div className="space-y-4">
        {/* Timeframe selector */}
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-xs sm:text-sm">
            {(['daily', 'weekly', 'monthly', 'yearly', 'ytd'] as Timeframe[]).map(
              (tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-3 py-1 ${
                    timeframe === tf
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-gray-700 hover:bg-gray-50'
                  } ${tf !== 'daily' ? 'border-l border-gray-300' : ''}`}
                >
                  {labelTimeframe(tf)}
                </button>
              ),
            )}
          </div>
          <div className="text-xs sm:text-sm text-white">
            Total PnL:{' '}
            <span
              className={
                total > 0
                  ? 'text-green-600 font-semibold'
                  : total < 0
                  ? 'text-red-600 font-semibold'
                  : 'font-semibold'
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
          <div className="border rounded-md p-3 bg-black">
            <div 
              ref={chartRef}
              className="h-48 flex items-end gap-2 overflow-x-auto pb-4"
            >
              {buckets.map((b) => {
                const abs = Math.abs(b.pnl);
                const height =
                  maxAbs > 0 ? Math.max((abs / maxAbs) * 140, 4) : 4;
                const positive = b.pnl >= 0;
                const color = positive ? 'bg-green-500' : 'bg-red-500';

                return (
                  <button
                    key={b.key}
                    type="button"
                    className="flex flex-col items-center min-w-[48px] cursor-pointer focus:outline-none"
                    onClick={() => setSelectedBucket(b)}
                  >
                    <div className="text-[10px] mb-1">
                      {formatNumber(b.pnl, 0)}
                    </div>
                    <div
                      className={`w-6 rounded-t ${color} hover:opacity-80`}
                      style={{ height }}
                    />
                    <div className="mt-1 text-[10px] text-center text-white break-words hover:underline">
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
          <div className="overflow-x-auto text-sm">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="border-b bg-black">
                  <th className="text-left py-2 px-2">Period</th>
                  <th className="text-right py-2 px-2">PnL</th>
                </tr>
              </thead>
              <tbody>
                {tableBuckets.map((b) => (
                  <tr
                    key={b.key}
                    className="border-b last:border-0 hover:bg-gray-800 cursor-pointer"
                    onClick={() => setSelectedBucket(b)}
                  >
                    <td className="py-2 px-2">{b.labelLong}</td>
                    <td className="py-2 px-2 text-right">
                      <span
                        className={
                          b.pnl > 0
                            ? 'text-green-600 font-semibold'
                            : b.pnl < 0
                            ? 'text-red-600 font-semibold'
                            : ''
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
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40"
          onClick={() => setSelectedBucket(null)}
        >
          <div
            className="bg-black rounded-lg shadow-lg max-w-3xl w-full mx-4 p-4 text-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-base font-semibold">
                Trades in {selectedBucket.labelLong}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedBucket(null)}
                className="text-xs px-2 py-1 rounded border border-gray-300 hover:bg-gray-50"
              >
                Close
              </button>
            </div>

            {selectedBucket.trades.length === 0 ? (
              <p className="text-sm text-gray-500">
                No trades in this period.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b bg-black">
                      <th className="text-left py-1 px-2">Ticker</th>
                      <th className="text-left py-1 px-2">Buy Date</th>
                      <th className="text-left py-1 px-2">Sell Date</th>
                      <th className="text-right py-1 px-2">Qty</th>
                      <th className="text-right py-1 px-2">Buy Price</th>
                      <th className="text-right py-1 px-2">Sell Price</th>
                      <th className="text-right py-1 px-2">PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedBucket.trades.map((t, idx) => (
                      <tr key={idx} className="border-b last:border-0">
                        <td className="py-1 px-2 font-mono">
                          {t.ticker}
                        </td>
                        <td className="py-1 px-2">
                          {new Date(
                            t.buyDatetime,
                          ).toLocaleDateString('en-UK')}
                        </td>
                        <td className="py-1 px-2">
                          {new Date(
                            t.sellDatetime,
                          ).toLocaleDateString('en-UK')}
                        </td>
                        <td className="py-1 px-2 text-right">
                          {formatQuantity(t.quantity)}
                        </td>
                        <td className="py-1 px-2 text-right">
                          {formatNumber(t.buyPrice, 2)}
                        </td>
                        <td className="py-1 px-2 text-right">
                          {formatNumber(t.sellPrice, 2)}
                        </td>
                        <td className="py-1 px-2 text-right">
                          <span
                            className={
                              t.pnl > 0
                                ? 'text-green-600 font-semibold'
                                : t.pnl < 0
                                ? 'text-red-600 font-semibold'
                                : ''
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
    // No trades in this timeframe (e.g. YTD but no trades this year)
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
 * - daily: every weekday between min & max
 * - weekly: every ISO week between min & max
 * - monthly: every month between min & max
 * - yearly: every year between min & max
 * - ytd: every weekday from Jan 1 this year to either maxDate or today (whichever is earlier)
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