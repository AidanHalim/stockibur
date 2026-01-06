'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { formatNumber, formatQuantity } from '@/lib/format';
import { useUnit } from '@/components/UnitContext';
import { usePortfolio } from '@/components/PortfolioContext';

export default function BuyTradeForm() {
  const router = useRouter();
  const { unit, toRaw, label } = useUnit();
  const { activePortfolioId } = usePortfolio();

  const [ticker, setTicker] = useState('');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [date, setDate] = useState('');
  const [fees, setFees] = useState('');
  const [notes, setNotes] = useState('');
  const [broker, setBroker] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [historyTickers, setHistoryTickers] = useState<string[]>([]);
  const [filteredTickers, setFilteredTickers] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const [historyBrokers, setHistoryBrokers] = useState<string[]>([]);
  const [filteredBrokers, setFilteredBrokers] = useState<string[]>([]);
  const [showBrokerSuggestions, setShowBrokerSuggestions] = useState(false);
  const brokerWrapperRef = useRef<HTMLDivElement>(null);

  // Formatting helpers
  const formatInput = (val: string) => {
    const clean = val.replace(/[^0-9.]/g, '');
    const parts = clean.split('.');
    if (parts.length > 2) return val;
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return parts.join('.');
  };

  const getRawValue = (val: string) => {
    const clean = val.replace(/,/g, '');
    return Number(clean);
  };

  useEffect(() => {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    setDate(localDate.toISOString().split('T')[0]);
  }, []);

  useEffect(() => {
    async function loadHistory() {
      try {
        const portfolioQuery = activePortfolioId
          ? `?portfolioId=${encodeURIComponent(activePortfolioId)}`
          : '';
        const res = await fetch(`/api/trades${portfolioQuery}`);
        if (res.ok) {
          const trades = await res.json();
          if (Array.isArray(trades)) {
            const unique = Array.from(new Set(trades.map((t: any) => t.ticker))).sort() as string[];
            setHistoryTickers(unique);
            const uniqueBrokers = Array.from(
                new Set(trades.map((t: any) => t.broker).filter((b) => b && typeof b === 'string'))
            ).sort() as string[];
            setHistoryBrokers(uniqueBrokers);
          }
        }
      } catch (err) {
        console.error('Failed to load history', err);
      }
    }
    loadHistory();
  }, [activePortfolioId]);

  useEffect(() => {
    if (!ticker) {
      setFilteredTickers(historyTickers);
    } else {
      const upper = ticker.toUpperCase();
      setFilteredTickers(historyTickers.filter((t) => t.includes(upper)));
    }
  }, [ticker, historyTickers]);

  useEffect(() => {
    if (!broker) {
      setFilteredBrokers(historyBrokers);
    } else {
      const upper = broker.toUpperCase();
      setFilteredBrokers(historyBrokers.filter((b) => b.toUpperCase().includes(upper)));
    }
  }, [broker, historyBrokers]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
      if (brokerWrapperRef.current && !brokerWrapperRef.current.contains(event.target as Node)) {
        setShowBrokerSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function fetchAndSetPrice(selectedTicker: string) {
    try {
      const res = await fetch(`/api/positions/current-prices?ticker=${encodeURIComponent(selectedTicker)}`);
      if (res.ok) {
        const data = await res.json();
        const currentPrice = data.tickerPrice?.price ?? data.price;
        if (currentPrice !== undefined && currentPrice !== null) {
          setPrice(formatInput(String(currentPrice)));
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

  function handleSelectBroker(selectedBroker: string) {
    setBroker(selectedBroker);
    setShowBrokerSuggestions(false);
  }

  const rawQty = getRawValue(quantity) || 0;
  const actualShares = toRaw(rawQty);

  const priceNum = getRawValue(price) || 0;
  const feesNum = getRawValue(fees) || 0;
  const totalValue = actualShares * priceNum;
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

    if (actualShares <= 0 || Number.isNaN(priceNum) || priceNum <= 0) {
      setError('Quantity and price must be positive numbers.');
      return;
    }

    try {
      setSubmitting(true);

      const payload: Record<string, any> = {
        ticker: upperTicker,
        side: 'BUY',
        quantity: actualShares,
        price: priceNum,
        date: date,
        fees: feesNum,
        notes: notes || undefined,
        broker: broker || undefined,
      };

      if (activePortfolioId) {
        payload.portfolioId = activePortfolioId;
      }

      const res = await fetch('/api/trades', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to create BUY trade');
      }

      setSuccess(`Buy trade added (${formatQuantity(actualShares)} shares).`);
      setTicker('');
      setQuantity('');
      setPrice('');
      const now = new Date();
      const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
      setDate(localDate.toISOString().split('T')[0]);
      setFees('');
      setNotes('');
      setBroker('');
      setHistoryTickers(prev => Array.from(new Set([...prev, upperTicker])).sort());
      if (broker) setHistoryBrokers(prev => Array.from(new Set([...prev, broker])).sort());

      router.refresh();
    } catch (err: any) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Submit Button Moved to Top */}
        <button
            type="submit"
            disabled={submitting}
            className="w-full mb-2 px-4 py-2 text-sm rounded bg-green-600 text-white font-medium hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
        >
          {submitting ? 'Saving...' : 'Add Buy'}
        </button>

        {error && (
            <div className="text-sm text-red-500 border border-red-500/30 bg-red-500/10 px-3 py-2 rounded">
              {error}
            </div>
        )}
        {success && (
            <div className="text-sm text-green-500 border border-green-500/30 bg-green-500/10 px-3 py-2 rounded">
              {success}
            </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1 relative" ref={wrapperRef}>
            <label className="block text-xs font-medium text-muted">Ticker</label>
            <input
                type="text"
                value={ticker}
                onFocus={() => setShowSuggestions(true)}
                onChange={(e) => {
                  setTicker(e.target.value.toUpperCase());
                  setShowSuggestions(true);
                }}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
                placeholder="AAPL"
                autoComplete="off"
            />
            {showSuggestions && filteredTickers.length > 0 && (
                <ul className="absolute z-10 w-full mt-1 bg-card border border-border rounded shadow-lg max-h-48 overflow-auto">
                  {filteredTickers.map((t) => (
                      <li
                          key={t}
                          className="px-3 py-2 text-sm text-muted hover:bg-muted/10 hover:text-foreground cursor-pointer font-mono"
                          onClick={() => handleSelectTicker(t)}
                      >
                        {t}
                      </li>
                  ))}
                </ul>
            )}
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Quantity ({label})</label>
            <input
                type="text"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(formatInput(e.target.value))}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
            />
            {unit === 'lots' && rawQty > 0 && (
                <div className="text-[10px] text-muted text-right mt-1">
                  = {formatQuantity(actualShares)} shares
                </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Price (per share)</label>
            <input
                type="text"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(formatInput(e.target.value))}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Date</label>
            <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500 [color-scheme:dark] dark:[color-scheme:dark] light:[color-scheme:light]"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1 relative" ref={brokerWrapperRef}>
            <label className="block text-xs font-medium text-muted">Broker (optional)</label>
            <input
                type="text"
                value={broker}
                onFocus={() => setShowBrokerSuggestions(true)}
                onChange={(e) => {
                  setBroker(e.target.value);
                  setShowBrokerSuggestions(true);
                }}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
                placeholder="e.g. Robinhood"
                autoComplete="off"
            />
            {showBrokerSuggestions && filteredBrokers.length > 0 && (
                <ul className="absolute z-10 w-full mt-1 bg-card border border-border rounded shadow-lg max-h-48 overflow-auto">
                  {filteredBrokers.map((b) => (
                      <li
                          key={b}
                          className="px-3 py-2 text-sm text-muted hover:bg-muted/10 hover:text-foreground cursor-pointer"
                          onClick={() => handleSelectBroker(b)}
                      >
                        {b}
                      </li>
                  ))}
                </ul>
            )}
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-muted">Fees (optional)</label>
            <input
                type="text"
                inputMode="decimal"
                value={fees}
                onChange={(e) => setFees(formatInput(e.target.value))}
                className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-muted">Notes (optional)</label>
          <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full border border-border rounded px-3 py-2 text-sm bg-input text-foreground placeholder-muted focus:outline-none focus:ring-1 focus:ring-green-500 focus:border-green-500"
              placeholder="e.g. swing trade"
          />
        </div>

        {/* Summary Block */}
        <div className="bg-card border border-border rounded p-3 text-sm space-y-1">
          <div className="flex justify-between text-muted">
            <span>Total Value:</span>
            <span className="text-foreground font-medium">{formatNumber(totalValue, 2)}</span>
          </div>
          {feesNum > 0 && (
              <div className="flex justify-between text-muted text-xs">
                <span>+ Fees:</span>
                <span className="text-foreground">{formatNumber(feesNum, 2)}</span>
              </div>
          )}
          <div className="flex justify-between text-muted font-medium pt-2 border-t border-border">
            <span>Est. Total Cost:</span>
            <span className="text-green-500">{formatNumber(totalCost, 2)}</span>
          </div>
        </div>
      </form>
  );
}
