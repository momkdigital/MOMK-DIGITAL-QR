import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  MessageCircle,
  Plus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react';
import type { AppRoute } from '../types';
import { computeStockInsights } from '../lib/calculations';
import {
  formatINR,
  formatReadableDate,
  getDateKey,
  getTomorrowDateKey,
} from '../lib/sanitize';
import { useStore } from '../lib/store';
import { TeamNotifyModal } from '../components/TeamNotifyModal';

interface TablesPageProps {
  onNavigate: (route: AppRoute) => void;
}

export const TablesPage: React.FC<TablesPageProps> = ({ onNavigate }) => {
  const { state, loadSampleData } = useStore();
  const [notifyLeaveOpen, setNotifyLeaveOpen] = useState(false);

  const today = getDateKey();
  const tomorrow = getTomorrowDateKey();

  const todayBills = useMemo(
    () => state.bills.filter((b) => b.dateKey === today),
    [state.bills, today],
  );
  const todaySales = useMemo(
    () => todayBills.reduce((s, b) => s + b.total, 0),
    [todayBills],
  );

  const activeKots = useMemo(
    () => state.kots.filter((k) => k.status !== 'billed'),
    [state.kots],
  );

  const runningByTable = useMemo(() => {
    const map = new Map<string, { amount: number; count: number; readyCount: number }>();
    for (const k of activeKots) {
      if (k.isTakeaway) continue;
      const cur = map.get(k.table) ?? { amount: 0, count: 0, readyCount: 0 };
      cur.amount += k.subtotal;
      cur.count += 1;
      if (k.status === 'ready') cur.readyCount += 1;
      map.set(k.table, cur);
    }
    return map;
  }, [activeKots]);

  const takeawayOrders = useMemo(() => {
    const map = new Map<string, { amount: number; count: number }>();
    for (const k of activeKots) {
      if (!k.isTakeaway) continue;
      const cur = map.get(k.table) ?? { amount: 0, count: 0 };
      cur.amount += k.subtotal;
      cur.count += 1;
      map.set(k.table, cur);
    }
    return Array.from(map.entries());
  }, [activeKots]);

  const lowStockCount = useMemo(
    () => computeStockInsights(state.ingredients, state.usageLogs).filter((i) => i.isLow).length,
    [state.ingredients, state.usageLogs],
  );

  const leavesTomorrow = useMemo(
    () => state.leaves.filter((l) => l.dateKey === tomorrow),
    [state.leaves, tomorrow],
  );

  const tomorrowLeaveMessage = useMemo(() => {
    if (leavesTomorrow.length === 0) return '';
    const readable = formatReadableDate(tomorrow);
    return leavesTomorrow
      .map((l) =>
        l.coverName
          ? `${l.staffName} is on leave on ${readable}, ${l.coverName} covers the shift.`
          : `${l.staffName} is on leave on ${readable}.`,
      )
      .join('\n');
  }, [leavesTomorrow, tomorrow]);

  const nextTakeawayName = `Takeaway ${takeawayOrders.length + 1}`;
  const isEmptyWorkspace = state.dishes.length === 0 && state.ingredients.length === 0 && state.bills.length === 0;

  return (
    <div className="space-y-6 animate-page-enter">
      {/* Hero Sales Card */}
      <section className="glass-surface rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <p className="text-xs font-medium text-zinc-400">
            Today's sales · {formatReadableDate(today)}
          </p>
          <p className="font-mono tabular-nums text-4xl sm:text-6xl font-bold text-zinc-50 tracking-tight mt-2">
            {formatINR(todaySales)}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-zinc-400 mt-3 tabular-nums">
            <span>{todayBills.length} bills settled</span>
            <span aria-hidden="true">·</span>
            <span>{activeKots.filter((k) => k.status === 'pending').length} KOTs pending</span>
            <span aria-hidden="true">·</span>
            <span className={lowStockCount > 0 ? 'text-rose-300 font-medium' : ''}>
              {lowStockCount} low stock items
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {isEmptyWorkspace && (
            <button
              type="button"
              onClick={() => void loadSampleData()}
              className="min-h-[44px] px-5 rounded-xl bg-white/10 border border-white/15 text-zinc-100 text-sm font-medium inline-flex items-center gap-2 hover:bg-white/15 transition whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 text-lime-300" />
              Load sample menu
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate({ page: 'order', table: nextTakeawayName, isTakeaway: true })}
            className="min-h-[44px] px-5 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-lime-300 transition whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            New takeaway
          </button>
        </div>
      </section>

      {/* Alert Strip: On Leave Tomorrow + Low Stock shortcut */}
      {(leavesTomorrow.length > 0 || lowStockCount > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {leavesTomorrow.length > 0 && (
            <div className="glass-surface rounded-2xl p-5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-rose-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  On leave tomorrow
                </p>
                <p className="text-sm text-zinc-100 mt-1 truncate">
                  {leavesTomorrow.map((l) => l.staffName).join(', ')}
                </p>
                <p className="text-xs text-zinc-400 mt-0.5 truncate">
                  Cover: {leavesTomorrow.map((l) => l.coverName || 'Unassigned').join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNotifyLeaveOpen(true)}
                className="min-h-[42px] px-4 rounded-xl bg-lime-400/15 border border-lime-400/35 text-lime-200 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-lime-400/25 transition whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                Tell team
              </button>
            </div>
          )}

          {lowStockCount > 0 && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'stock' })}
              className="glass-surface rounded-2xl p-5 flex items-center justify-between gap-4 text-left hover:border-rose-400/40 transition"
            >
              <div>
                <p className="text-xs font-medium text-rose-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Stock alert
                </p>
                <p className="text-sm text-zinc-100 mt-1 tabular-nums">
                  {lowStockCount} {lowStockCount === 1 ? 'ingredient needs' : 'ingredients need'} restocking
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">Open purchase list</p>
              </div>
              <span className="text-xs font-medium text-rose-300 whitespace-nowrap shrink-0">
                Review
              </span>
            </button>
          )}
        </div>
      )}

      {/* Dining Tables Grid with slight 3D tilt */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-zinc-100">Dining tables</h2>
          <span className="text-xs text-zinc-400 tabular-nums">
            {runningByTable.size} occupied · {Math.max(0, state.settings.tables.length - runningByTable.size)} free
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {state.settings.tables.map((table) => {
            const info = runningByTable.get(table);
            const occupied = !!info && info.amount > 0;
            return (
              <div
                key={table}
                className={`table-tilt glass-surface rounded-2xl p-5 flex flex-col justify-between min-h-[144px] ${
                  occupied ? 'border-lime-400/35 bg-lime-400/[0.045]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'order', table, isTakeaway: false })}
                  className="text-left w-full flex-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-zinc-100">{table}</span>
                    <span
                      className={`text-xs font-medium ${
                        occupied ? 'text-lime-300' : 'text-emerald-300/90'
                      }`}
                    >
                      {occupied ? `${info.count} KOT` : 'Free'}
                    </span>
                  </div>
                  <p
                    className={`font-mono tabular-nums text-2xl font-bold mt-4 ${
                      occupied ? 'text-zinc-50' : 'text-zinc-500'
                    }`}
                  >
                    {occupied ? formatINR(info.amount) : '—'}
                  </p>
                  {occupied && info.readyCount > 0 && (
                    <p className="text-xs text-emerald-300 mt-1 tabular-nums">
                      {info.readyCount} ready to serve
                    </p>
                  )}
                </button>

                {occupied && (
                  <div className="pt-3 mt-3 border-t border-white/10 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'order', table, isTakeaway: false })}
                      className="text-xs font-medium text-zinc-300 hover:text-white transition"
                    >
                      Add items
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'bill', table, isTakeaway: false })}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-lime-300 hover:text-lime-200 transition"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      Bill
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Takeaway Orders */}
      {takeawayOrders.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-zinc-100 mb-3">Active takeaway</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {takeawayOrders.map(([name, info]) => (
              <div
                key={name}
                className="glass-surface rounded-2xl p-5 flex items-center justify-between gap-4 border-amber-400/25"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-zinc-100 flex items-center gap-1.5">
                    <ShoppingBag className="w-4 h-4 text-amber-300" />
                    {name}
                  </p>
                  <p className="font-mono tabular-nums text-xl font-bold text-zinc-50 mt-1">
                    {formatINR(info.amount)}
                  </p>
                  <p className="text-xs text-zinc-400 tabular-nums">{info.count} KOT</p>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'order', table: name, isTakeaway: true })}
                    className="min-h-[38px] px-3.5 rounded-xl bg-white/10 text-xs font-medium text-zinc-100 hover:bg-white/15 transition"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'bill', table: name, isTakeaway: true })}
                    className="min-h-[38px] px-3.5 rounded-xl bg-lime-400 text-zinc-950 text-xs font-semibold hover:bg-lime-300 transition"
                  >
                    Bill
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {notifyLeaveOpen && (
        <TeamNotifyModal
          title="Notify team about tomorrow's leave"
          message={tomorrowLeaveMessage}
          members={state.staff}
          onClose={() => setNotifyLeaveOpen(false)}
        />
      )}
    </div>
  );
};
