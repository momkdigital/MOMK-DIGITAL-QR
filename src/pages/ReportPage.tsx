import React, { useMemo, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { computeStockInsights, formatQty } from '../lib/calculations';
import {
  formatINR,
  formatReadableDate,
  getDateKey,
  openWhatsapp,
} from '../lib/sanitize';
import { useStore } from '../lib/store';

export const ReportPage: React.FC = () => {
  const { state } = useStore();
  const [dateKey, setDateKey] = useState(getDateKey());

  const billsForDate = useMemo(
    () => state.bills.filter((b) => b.dateKey === dateKey),
    [state.bills, dateKey],
  );

  const summary = useMemo(() => {
    const totalSales = billsForDate.reduce((s, b) => s + b.total, 0);
    const gstCollected = billsForDate.reduce((s, b) => s + b.cgst + b.sgst, 0);
    const hourly = Array<number>(24).fill(0);
    const dishCounts = new Map<string, { name: string; qty: number; revenue: number }>();
    const payments: Record<string, number> = { UPI: 0, Cash: 0, Card: 0 };

    for (const b of billsForDate) {
      hourly[Math.max(0, Math.min(23, b.hour))] += b.total;
      payments[b.paymentMode] = (payments[b.paymentMode] ?? 0) + b.total;
      for (const item of b.items) {
        const cur = dishCounts.get(item.dishId) ?? { name: item.name, qty: 0, revenue: 0 };
        cur.qty += item.qty;
        cur.revenue += item.price * item.qty;
        dishCounts.set(item.dishId, cur);
      }
    }

    const bestDishes = Array.from(dishCounts.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);
    const peakHourVal = Math.max(...hourly, 1);

    return { totalSales, gstCollected, hourly, peakHourVal, bestDishes, payments };
  }, [billsForDate]);

  const buyTomorrow = useMemo(
    () => computeStockInsights(state.ingredients, state.usageLogs).filter((i) => i.isLow),
    [state.ingredients, state.usageLogs],
  );

  // Show active restaurant window 9 AM .. 11 PM (or all hours if sales outside)
  const displayHours = useMemo(() => {
    const hrs: number[] = [];
    for (let h = 9; h <= 23; h++) hrs.push(h);
    return hrs;
  }, []);

  const handleSendReport = () => {
    const lines = [
      `Night Report — ${state.settings.name}`,
      formatReadableDate(dateKey),
      '',
      `Total sales: ${formatINR(summary.totalSales)}`,
      `Bills: ${billsForDate.length}`,
      `GST collected: ${formatINR(summary.gstCollected)}`,
      `Split: UPI ${formatINR(summary.payments.UPI)} · Cash ${formatINR(summary.payments.Cash)} · Card ${formatINR(summary.payments.Card)}`,
      summary.bestDishes.length > 0
        ? `Top dish: ${summary.bestDishes[0].name} (${summary.bestDishes[0].qty} sold)`
        : '',
      buyTomorrow.length > 0
        ? `Buy tomorrow: ${buyTomorrow.map((b) => `${b.ingredient.name} (${formatQty(b.toBuyInUnit, b.ingredient.unit)})`).join(', ')}`
        : 'Stock OK for tomorrow.',
    ].filter(Boolean);
    openWhatsapp(state.settings.ownerWhatsapp, lines.join('\n'));
  };

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-100">Night report</h1>
          <p className="text-sm text-zinc-400 mt-1">{formatReadableDate(dateKey)}</p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={dateKey}
            onChange={(e) => setDateKey(e.target.value)}
            className="min-h-[44px] rounded-xl glass-surface px-3.5 text-sm text-zinc-100 font-mono"
          />
          <button
            type="button"
            onClick={handleSendReport}
            className="min-h-[44px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-lime-300 transition whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-4 h-4" />
            Send to owner
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs text-zinc-400">Total sales</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-zinc-50 mt-2">
            {formatINR(summary.totalSales)}
          </p>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs text-zinc-400">Bills settled</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-lime-300 mt-2">
            {billsForDate.length}
          </p>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs text-zinc-400">GST collected</p>
          <p className="font-mono tabular-nums text-3xl font-bold text-zinc-50 mt-2">
            {formatINR(summary.gstCollected)}
          </p>
        </div>
      </div>

      {/* Sales by Hour Bar Chart */}
      <section className="glass-surface rounded-2xl p-6">
        <h2 className="text-base font-semibold text-zinc-100 mb-5">Sales by hour</h2>
        <div className="h-44 flex items-end gap-1.5 sm:gap-2">
          {displayHours.map((h) => {
            const val = summary.hourly[h];
            const pct = val > 0 ? Math.max(8, Math.round((val / summary.peakHourVal) * 100)) : 2;
            const label = h > 12 ? `${h - 12}p` : h === 12 ? '12p' : `${h}a`;
            return (
              <div key={h} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <div
                  title={`${label}: ${formatINR(val)}`}
                  className={`w-full rounded-t-md transition-all ${
                    val > 0 ? 'bg-lime-400' : 'bg-white/10'
                  }`}
                  style={{ height: `${pct}%` }}
                />
                <span className="text-[10px] font-mono text-zinc-500">{label}</span>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Best-selling dishes */}
        <section className="glass-surface rounded-2xl p-6">
          <h2 className="text-base font-semibold text-zinc-100 mb-4">Best-selling dishes</h2>
          {summary.bestDishes.length === 0 ? (
            <p className="text-sm text-zinc-400">No bills recorded for this date.</p>
          ) : (
            <ul className="divide-y divide-white/[0.08]">
              {summary.bestDishes.map((d) => (
                <li key={d.name} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                  <span className="text-zinc-200 truncate">{d.name}</span>
                  <span className="font-mono tabular-nums text-zinc-400 shrink-0">
                    {d.qty} sold · <strong className="text-lime-300">{formatINR(d.revenue)}</strong>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Payment Split + Buy Tomorrow */}
        <div className="space-y-4">
          <section className="glass-surface rounded-2xl p-6">
            <h2 className="text-base font-semibold text-zinc-100 mb-4">Payment split</h2>
            <div className="space-y-3 text-sm tabular-nums">
              {(['UPI', 'Cash', 'Card'] as const).map((mode) => {
                const amt = summary.payments[mode] ?? 0;
                const pct = summary.totalSales > 0 ? Math.round((amt / summary.totalSales) * 100) : 0;
                return (
                  <div key={mode}>
                    <div className="flex justify-between mb-1">
                      <span className="text-zinc-300">{mode}</span>
                      <span className="font-mono text-zinc-100">
                        {formatINR(amt)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-lime-400 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="glass-surface rounded-2xl p-6">
            <h2 className="text-base font-semibold text-zinc-100 mb-3">Buy tomorrow</h2>
            {buyTomorrow.length === 0 ? (
              <p className="text-sm text-emerald-300">All ingredients stocked.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {buyTomorrow.map((b) => (
                  <li key={b.ingredient.id} className="flex justify-between gap-2">
                    <span className="text-zinc-200">{b.ingredient.name}</span>
                    <span className="font-mono tabular-nums text-rose-300 font-medium">
                      {formatQty(b.toBuyInUnit, b.ingredient.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
