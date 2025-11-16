// components/AddTradePanel.tsx
'use client';

import { useState } from 'react';
import BuyTradeForm from '@/components/BuyTradeForm';
import SellTradeForm from '@/components/SellTradeForm';

type ActiveForm = 'BUY' | 'SELL';

export default function AddTradePanel() {
  const [active, setActive] = useState<ActiveForm>('BUY');

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-sm">
        <button
          type="button"
          onClick={() => setActive('BUY')}
          className={`px-4 py-1.5 ${
            active === 'BUY'
              ? 'bg-green-600 text-white'
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          Buy
        </button>
        <button
          type="button"
          onClick={() => setActive('SELL')}
          className={`px-4 py-1.5 border-l border-gray-300 ${
            active === 'SELL'
              ? 'bg-red-600 text-white'
              : 'bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          Sell
        </button>
      </div>

      {active === 'BUY' ? <BuyTradeForm /> : <SellTradeForm />}
    </div>
  );
}
