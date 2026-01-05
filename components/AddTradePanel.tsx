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
  }

  return (
      <>
        {/* Dashboard Trigger Buttons */}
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

        {/* Modal Overlay */}
        {isOpen && (
            <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
                onClick={closeModal}
            >
              {/* Modal Content */}
              <div
                  className="bg-card border border-border rounded-lg shadow-2xl w-full max-w-xl p-6 text-sm flex flex-col max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-center justify-between mb-5 shrink-0">
                  <h3 className="text-lg font-semibold text-foreground">
                    {active === 'BUY' ? 'Add Buy Trade' : 'Add Sell Trade'}
                  </h3>
                  <button
                      type="button"
                      onClick={closeModal}
                      className="text-xs px-2 py-1 rounded border border-border text-muted hover:text-foreground hover:bg-border transition-colors"
                  >
                    Close
                  </button>
                </div>

                {/* Form Container - Scrollable area */}
                <div className="overflow-y-auto custom-scrollbar pr-1">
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