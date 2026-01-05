'use client';

import { useState } from 'react';
import BuyTradeForm from '@/components/BuyTradeForm';
import SellTradeForm from '@/components/SellTradeForm';
import InventoryTable, { InventorySummary } from '@/components/InventoryTable';
import RealizedTable, { RealizedRow } from '@/components/RealizedTable';

type Props = {
    inventorySummaries: InventorySummary[];
    realizedRows: RealizedRow[];
};

type ActiveForm = 'BUY' | 'SELL';

export default function DashboardClient({ inventorySummaries, realizedRows }: Props) {
    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeForm, setActiveForm] = useState<ActiveForm>('BUY');
    const [preSelectedTicker, setPreSelectedTicker] = useState('');

    // Handlers
    function openBuyModal() {
        setActiveForm('BUY');
        setPreSelectedTicker(''); // Reset ticker for fresh buy
        setIsModalOpen(true);
    }

    function openSellModal(ticker: string = '') {
        setActiveForm('SELL');
        setPreSelectedTicker(ticker);
        setIsModalOpen(true);
    }

    function closeModal() {
        setIsModalOpen(false);
    }

    return (
        <div className="w-full max-w-4xl mx-auto px-4 py-8 space-y-8">
            <div className="flex flex-col gap-2">
                {/* CHANGE: text-white -> text-foreground */}
                <h1 className="text-2xl font-semibold text-foreground">Dashboard</h1>
            </div>

            {/* Action Buttons (Replaces AddTradePanel) */}
            <section className="flex justify-center my-6">
                <div className="flex items-center justify-between">
                    <div className="flex gap-4">
                        <button
                            type="button"
                            onClick={openBuyModal}
                            // Keep semantic colors (green/red) for actions
                            className="px-8 py-3 text-lg rounded-lg bg-green-600 text-white hover:bg-green-700 font-semibold shadow-lg transition-transform active:scale-95"
                        >
                            + Buy
                        </button>
                        <button
                            type="button"
                            onClick={() => openSellModal()}
                            className="px-8 py-3 text-lg rounded-lg bg-red-600 text-white hover:bg-red-700 font-semibold shadow-lg transition-transform active:scale-95"
                        >
                            + Sell
                        </button>
                    </div>
                </div>
            </section>

            {/* Inventory Table */}
            <section>
                <div className="flex items-center justify-between mb-2">
                    {/* CHANGE: text-white -> text-foreground */}
                    <h2 className="text-lg font-medium text-foreground">Inventory (Unrealized)</h2>
                </div>
                <InventoryTable
                    summaries={inventorySummaries}
                    onSellClick={openSellModal} // Pass the handler
                />
            </section>

            {/* Realized Table */}
            <section>
                <div className="flex items-center justify-between mb-2">
                    {/* CHANGE: text-white -> text-foreground */}
                    <h2 className="text-lg font-medium text-foreground">Realized (Closed Lots)</h2>
                </div>
                <RealizedTable rows={realizedRows} />
            </section>

            {/* Shared Trade Modal */}
            {isModalOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
                    onClick={closeModal}
                >
                    <div
                        // CHANGE: bg-zinc-900 -> bg-card, border-zinc-800 -> border-border
                        className="bg-card border border-border rounded-lg shadow-2xl w-full max-w-xl p-6 text-sm flex flex-col max-h-[90vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Header */}
                        <div className="flex items-center justify-between mb-5 shrink-0">
                            {/* CHANGE: text-white -> text-foreground */}
                            <h3 className="text-lg font-semibold text-foreground">
                                {activeForm === 'BUY' ? 'Add Buy Trade' : 'Add Sell Trade'}
                            </h3>
                            <button
                                type="button"
                                onClick={closeModal}
                                // CHANGE: border-zinc-700 -> border-border, text-gray-400 -> text-muted, hover effects updated
                                className="text-xs px-2 py-1 rounded border border-border text-muted hover:text-foreground hover:bg-border transition-colors"
                            >
                                Close
                            </button>
                        </div>

                        {/* Toggle */}
                        <div className="mb-5 shrink-0">
                            {/* CHANGE: border-zinc-700 -> border-border */}
                            <div className="inline-flex rounded-md border border-border overflow-hidden text-sm">
                                <button
                                    type="button"
                                    onClick={() => setActiveForm('BUY')}
                                    className={`px-4 py-1.5 font-medium transition-colors ${
                                        activeForm === 'BUY'
                                            ? 'bg-green-600 text-white'
                                            // CHANGE: Inactive state uses theme vars
                                            : 'bg-transparent text-muted hover:bg-border hover:text-foreground'
                                    }`}
                                >
                                    Buy
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveForm('SELL')}
                                    // CHANGE: border-l border-zinc-700 -> border-l border-border
                                    className={`px-4 py-1.5 font-medium transition-colors border-l border-border ${
                                        activeForm === 'SELL'
                                            ? 'bg-red-600 text-white'
                                            // CHANGE: Inactive state uses theme vars
                                            : 'bg-transparent text-muted hover:bg-border hover:text-foreground'
                                    }`}
                                >
                                    Sell
                                </button>
                            </div>
                        </div>

                        {/* Forms */}
                        <div className="overflow-y-auto custom-scrollbar pr-1">
                            {activeForm === 'BUY' ? (
                                // Force remount when switching types to clear state
                                <BuyTradeForm key="buy" />
                            ) : (
                                <SellTradeForm key="sell" initialTicker={preSelectedTicker} />
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}