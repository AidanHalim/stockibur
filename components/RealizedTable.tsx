'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import EditTradeModal from './EditTradeModal';

export type RealizedRow = {
  sellTradeId: string;
  ticker: string;
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  buyDatetime: Date;
  sellDatetime: Date;
  pnl: number;
  broker?: string;
};

type Props = {
  rows: RealizedRow[];
};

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

export default function RealizedTable({ rows }: Props) {
  const router = useRouter();
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null);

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
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No realized PnL yet. When you sell and allocate lots, closed
          portions will appear here.
        </p>
      ) : (
        <div className="overflow-x-auto text-sm border border-zinc-800 rounded-lg">
          <table className="min-w-full border-collapse">
            <thead>
              <tr className="border-b border-zinc-700 bg-zinc-900 text-zinc-300">
                <th className="text-left py-2 px-3 font-medium">Ticker</th>
                <th className="text-left py-2 px-3 font-medium">Buy Date</th>
                {/* Removed comment to fix hydration error */}
                <th className="text-left py-2 px-3 font-medium">Broker</th> 
                <th className="text-right py-2 px-3 font-medium">Buy Price</th>
                <th className="text-left py-2 px-3 font-medium">Sell Date</th>
                <th className="text-right py-2 px-3 font-medium">Sell Price</th>
                <th className="text-right py-2 px-3 font-medium">Quantity</th>
                <th className="text-right py-2 px-3 font-medium">Realized PnL</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, idx) => (
                <tr
                  key={idx}
                  onClick={() => handleEdit(r.sellTradeId)}
                  className="border-b border-zinc-800 last:border-0 hover:bg-zinc-800 cursor-pointer transition-colors"
                  title="Click to edit this Sell trade"
                >
                  <td className="py-2 px-3 font-mono text-zinc-300">{r.ticker}</td>
                  <td className="py-2 px-3 text-zinc-400">
                    {r.buyDatetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                  </td>
                  <td className="py-2 px-3 text-zinc-400 italic">
                    {r.broker || '—'}
                  </td>
                  <td className="py-2 px-3 text-right text-zinc-400">
                    {formatNumber(r.buyPrice, 2)}
                  </td>
                  <td className="py-2 px-3 text-zinc-400">
                    {r.sellDatetime.toLocaleDateString(undefined, { timeZone: 'UTC' })}
                  </td>
                  <td className="py-2 px-3 text-right text-zinc-400">
                    {formatNumber(r.sellPrice, 2)}
                  </td>
                  <td className="py-2 px-3 text-right text-zinc-400">
                    {formatQuantity(r.quantity)}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {(() => {
                      let roiText: string | null = null;
                      if (r.buyPrice > 0) {
                        const roi = ((r.sellPrice - r.buyPrice) / r.buyPrice) * 100;
                        roiText = `${roi >= 0 ? '+' : ''}${formatNumber(roi, 2)}%`;
                      }

                      const pnlClass =
                        r.pnl > 0
                          ? 'text-green-500 font-medium'
                          : r.pnl < 0
                          ? 'text-red-500 font-medium'
                          : 'text-zinc-400';

                      return (
                        <span className={pnlClass}>
                          {formatNumber(r.pnl, 2)}
                          {roiText && ` (${roiText})`}
                        </span>
                      );
                    })()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editingTrade && (
        <EditTradeModal
          trade={editingTrade}
          onClose={() => {
            setEditingTrade(null);
            router.refresh(); 
          }}
          onSwitch={handleEdit} 
        />
      )}
    </>
  );
}