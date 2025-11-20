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
            className="px-3 py-1.5 text-sm rounded-md bg-green-600 text-white hover:bg-green-700 font-medium"
          >
            + Buy
          </button>
          <button
            type="button"
            onClick={() => openModal('SELL')}
            className="px-3 py-1.5 text-sm rounded-md bg-red-600 text-white hover:bg-red-700 font-medium"
          >
            + Sell
          </button>
        </div>
      </div>

      {/* Modal */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={closeModal}
        >
          <div
            className="bg-zinc-900 border border-zinc-800 rounded-lg shadow-2xl w-full max-w-xl mx-4 p-6 text-sm"
            onClick={(e) => e.stopPropagation()} // don’t close when clicking inside
          >
            {/* Header */}
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold text-white">
                {active === 'BUY' ? 'Add Buy Trade' : 'Add Sell Trade'}
              </h3>
              <button
                type="button"
                onClick={closeModal}
                className="text-xs px-2 py-1 rounded border border-zinc-700 text-gray-400 hover:text-white hover:bg-zinc-800 transition-colors"
              >
                Close
              </button>
            </div>

            {/* Toggle */}
            <div className="mb-5">
              <div className="inline-flex rounded-md border border-zinc-700 overflow-hidden text-sm">
                <button
                  type="button"
                  onClick={() => setActive('BUY')}
                  className={`px-4 py-1.5 font-medium transition-colors ${
                    active === 'BUY'
                      ? 'bg-green-600 text-white'
                      : 'bg-zinc-800 text-gray-400 hover:bg-zinc-700 hover:text-white'
                  }`}
                >
                  Buy
                </button>
                <button
                  type="button"
                  onClick={() => setActive('SELL')}
                  className={`px-4 py-1.5 font-medium transition-colors border-l border-zinc-700 ${
                    active === 'SELL'
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-800 text-gray-400 hover:bg-zinc-700 hover:text-white'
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