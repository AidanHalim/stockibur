// components/AddTradePanel.tsx
'use client';

import { useState } from 'react';
import BuyTradeForm from '@/components/BuyTradeForm';
import SellTradeForm from '@/components/SellTradeForm';

type ActiveForm = 'BUY' | 'SELL';

export default function AddTradePanel() {
  const [active, setActive] = useState<ActiveForm>('BUY');
  const [isOpen, setIsOpen] = useState(false);

  function openModal(form: ActiveForm = 'BUY') {
    setActive(form);
    setIsOpen(true);
  }

  function closeModal() {
    setIsOpen(false);
    setActive('BUY'); // reset for next time
  }

  return (
    <>
      {/* This is what shows on the Dashboard card */}
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => openModal('BUY')}
            className="px-3 py-1.5 text-sm rounded-md bg-green-600 text-white hover:bg-green-700"
          >
            + Buy
          </button>
          <button
            type="button"
            onClick={() => openModal('SELL')}
            className="px-3 py-1.5 text-sm rounded-md bg-red-600 text-white hover:bg-red-700"
          >
            + Sell
          </button>
        </div>
      </div>

      {/* Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/40"
          onClick={closeModal}
        >
          <div
            className="bg-black rounded-lg shadow-lg w-full max-w-xl mx-4 p-4 text-sm"
            onClick={(e) => e.stopPropagation()} // don’t close when clicking inside
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-semibold">
                {active === 'BUY' ? 'Add Buy Trade' : 'Add Sell Trade'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="text-xs px-2 py-1 rounded border border-gray-300 hover:bg-black"
              >
                Close
              </button>
            </div>

            {/* Toggle */}
            <div className="mb-3">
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
            </div>

            {/* Form */}
            <div className="mt-2">
              {active === 'BUY' ? (
                <BuyTradeForm />
              ) : (
                <SellTradeForm />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
