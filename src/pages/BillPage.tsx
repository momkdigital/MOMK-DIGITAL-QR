import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, MessageCircle, Printer } from 'lucide-react';
import type { AppRoute, Bill, KotLineItem, PaymentMode } from '../types';
import {
  ALLOWED_PAYMENT_MODES,
  formatINR,
  formatReadableDate,
  openWhatsapp,
} from '../lib/sanitize';
import { useStore } from '../lib/store';

interface BillPageProps {
  table: string;
  isTakeaway: boolean;
  onNavigate: (route: AppRoute) => void;
}

export const BillPage: React.FC<BillPageProps> = ({ table, isTakeaway, onNavigate }) => {
  const { state, settleBill } = useStore();
  const [discountPct, setDiscountPct] = useState(0);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [settledBill, setSettledBill] = useState<Bill | null>(null);
  const [saving, setSaving] = useState(false);

  const activeKots = useMemo(
    () =>
      state.kots.filter(
        (k) => k.table === table && k.isTakeaway === isTakeaway && k.status !== 'billed',
      ),
    [state.kots, table, isTakeaway],
  );

  const previewItems = useMemo<KotLineItem[]>(() => {
    const map = new Map<string, KotLineItem>();
    for (const k of activeKots) {
      for (const li of k.items) {
        const prev = map.get(li.dishId);
        if (prev) prev.qty += li.qty;
        else map.set(li.dishId, { ...li });
      }
    }
    return Array.from(map.values());
  }, [activeKots]);

  const subtotal = useMemo(
    () => previewItems.reduce((s, i) => s + i.price * i.qty, 0),
    [previewItems],
  );
  const discountAmt = Math.round(subtotal * (Math.max(0, Math.min(100, discountPct)) / 100) * 100) / 100;
  const taxableAmt = Math.max(0, Math.round((subtotal - discountAmt) * 100) / 100);
  const gstRate = state.settings.gstRate;
  const cgst = Math.round(taxableAmt * (gstRate / 200) * 100) / 100;
  const sgst = cgst;
  const grandTotal = Math.round((taxableAmt + cgst + sgst) * 100) / 100;

  const billToShow = settledBill;

  const handleSettle = async () => {
    if (previewItems.length === 0 || saving) return;
    setSaving(true);
    try {
      const saved = await settleBill(table, isTakeaway, discountPct, paymentMode);
      setSettledBill(saved);
    } finally {
      setSaving(false);
    }
  };

  const handleWhatsappBill = (bill: Bill | null) => {
    const items = bill ? bill.items : previewItems;
    const sub = bill ? bill.subtotal : subtotal;
    const disc = bill ? bill.discountAmt : discountAmt;
    const c = bill ? bill.cgst : cgst;
    const s = bill ? bill.sgst : sgst;
    const tot = bill ? bill.total : grandTotal;
    const rate = bill ? bill.gstRate : gstRate;

    const lines = [
      state.settings.name,
      bill ? `Bill #${bill.billNo} · ${bill.table}` : `Estimate · ${table}`,
      state.settings.gstin ? `GSTIN: ${state.settings.gstin}` : '',
      '',
      ...items.map((i) => `${i.qty}× ${i.name} — ${formatINR(i.price * i.qty)}`),
      '',
      `Subtotal: ${formatINR(sub)}`,
      disc > 0 ? `Discount: -${formatINR(disc)}` : '',
      rate > 0 ? `CGST (${rate / 2}%): ${formatINR(c)}` : '',
      rate > 0 ? `SGST (${rate / 2}%): ${formatINR(s)}` : '',
      `TOTAL: ${formatINR(tot)}`,
      bill ? `Paid via ${bill.paymentMode}` : '',
      'Thank you for dining with us!',
    ].filter((l, idx, arr) => l !== '' || arr[idx - 1] !== '');

    openWhatsapp('', lines.join('\n'));
  };

  const receiptItems = billToShow ? billToShow.items : previewItems;
  const receiptSubtotal = billToShow ? billToShow.subtotal : subtotal;
  const receiptDiscount = billToShow ? billToShow.discountAmt : discountAmt;
  const receiptRate = billToShow ? billToShow.gstRate : gstRate;
  const receiptCgst = billToShow ? billToShow.cgst : cgst;
  const receiptSgst = billToShow ? billToShow.sgst : sgst;
  const receiptTotal = billToShow ? billToShow.total : grandTotal;

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="no-print flex items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'tables' })}
          aria-label="Back to tables"
          className="min-h-[44px] min-w-[44px] rounded-xl glass-surface flex items-center justify-center text-zinc-300 hover:text-white"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <p className="text-xs text-zinc-400">GST bill</p>
          <h1 className="text-2xl font-bold text-zinc-100">
            {billToShow ? `Bill #${billToShow.billNo}` : table}
          </h1>
        </div>
      </div>

      {previewItems.length === 0 && !billToShow ? (
        <div className="glass-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
          No open KOTs found for {table}.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 72mm Thermal Print Receipt Preview */}
          <div className="lg:col-span-7">
            <div className="print-receipt glass-surface rounded-3xl p-6 max-w-md mx-auto lg:mx-0">
              <div className="text-center border-b border-dashed border-white/20 pb-4">
                <h2 className="text-lg font-bold">{state.settings.name}</h2>
                {state.settings.address && (
                  <p className="text-xs opacity-75 mt-0.5">{state.settings.address}</p>
                )}
                {state.settings.gstin && (
                  <p className="text-xs font-mono mt-1">GSTIN: {state.settings.gstin}</p>
                )}
                <p className="text-xs opacity-75 mt-1 font-mono tabular-nums">
                  {billToShow ? `Bill #${billToShow.billNo}` : 'Draft Bill'} · {table} ·{' '}
                  {formatReadableDate(billToShow?.dateKey ?? new Date().toISOString().slice(0, 10))}
                </p>
              </div>

              <div className="py-4 space-y-2 border-b border-dashed border-white/20 text-sm">
                {receiptItems.map((item, idx) => (
                  <div key={`${item.dishId}_${idx}`} className="flex justify-between gap-2">
                    <span className="truncate">
                      {item.qty}× {item.name}
                    </span>
                    <span className="font-mono tabular-nums shrink-0">
                      {formatINR(item.price * item.qty)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="py-4 space-y-1.5 text-sm font-mono tabular-nums">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatINR(receiptSubtotal)}</span>
                </div>
                {receiptDiscount > 0 && (
                  <div className="flex justify-between text-rose-300">
                    <span>Discount</span>
                    <span>-{formatINR(receiptDiscount)}</span>
                  </div>
                )}
                {receiptRate > 0 && (
                  <>
                    <div className="flex justify-between opacity-80">
                      <span>CGST ({receiptRate / 2}%)</span>
                      <span>{formatINR(receiptCgst)}</span>
                    </div>
                    <div className="flex justify-between opacity-80">
                      <span>SGST ({receiptRate / 2}%)</span>
                      <span>{formatINR(receiptSgst)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-lg font-bold pt-2 border-t border-dashed border-white/20">
                  <span>Total</span>
                  <span>{formatINR(receiptTotal)}</span>
                </div>
              </div>

              {billToShow && (
                <p className="text-center text-xs font-medium opacity-80 pt-2">
                  Paid via {billToShow.paymentMode} · Thank you!
                </p>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="no-print lg:col-span-5 space-y-4">
            {!billToShow ? (
              <div className="glass-surface rounded-3xl p-6 space-y-5">
                <div>
                  <label htmlFor="disc-input" className="text-xs font-medium text-zinc-300 block mb-1.5">
                    Discount (%)
                  </label>
                  <input
                    id="disc-input"
                    type="number"
                    min="0"
                    max="100"
                    value={discountPct}
                    onChange={(e) => setDiscountPct(Number(e.target.value) || 0)}
                    className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm font-mono tabular-nums text-zinc-100"
                  />
                </div>

                <div>
                  <p className="text-xs font-medium text-zinc-300 mb-2">Payment mode</p>
                  <div className="grid grid-cols-3 gap-2">
                    {ALLOWED_PAYMENT_MODES.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMode(m)}
                        className={`min-h-[44px] rounded-xl text-sm font-semibold transition ${
                          paymentMode === m
                            ? 'bg-lime-400 text-zinc-950'
                            : 'bg-white/[0.05] text-zinc-300 border border-white/10 hover:bg-white/10'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSettle()}
                  className="w-full min-h-[50px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-lime-300 disabled:opacity-50 transition"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {saving ? 'Saving bill...' : `Payment received (${formatINR(grandTotal)})`}
                </button>
              </div>
            ) : (
              <div className="glass-surface rounded-3xl p-6 space-y-4">
                <div className="flex items-center gap-2 text-emerald-300">
                  <CheckCircle2 className="w-5 h-5" />
                  <p className="font-semibold text-sm">Bill settled and table freed</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'tables' })}
                  className="w-full min-h-[46px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
                >
                  Back to tables
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="min-h-[46px] rounded-xl glass-surface text-zinc-100 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-white/10 transition"
              >
                <Printer className="w-4 h-4" />
                Print 72mm
              </button>
              <button
                type="button"
                onClick={() => handleWhatsappBill(billToShow)}
                className="min-h-[46px] rounded-xl glass-surface text-lime-300 text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-white/10 transition"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp bill
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
