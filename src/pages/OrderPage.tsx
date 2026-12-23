import React, { useMemo, useState } from 'react';
import { ArrowLeft, ChefHat, Minus, Plus, Receipt } from 'lucide-react';
import type { AppRoute } from '../types';
import { computeDishPortions, isDishOutOfStock } from '../lib/calculations';
import { formatINR } from '../lib/sanitize';
import { useStore } from '../lib/store';
import { DishThumb } from '../components/DishThumb';

interface OrderPageProps {
  table: string;
  isTakeaway: boolean;
  onNavigate: (route: AppRoute) => void;
}

export const OrderPage: React.FC<OrderPageProps> = ({ table, isTakeaway, onNavigate }) => {
  const { state, sendKot } = useStore();
  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [sending, setSending] = useState(false);

  const categories = useMemo(() => {
    const s = new Set<string>();
    for (const d of state.dishes) s.add(d.category);
    return ['All', ...Array.from(s)];
  }, [state.dishes]);

  const visibleDishes = useMemo(
    () =>
      state.dishes.filter((d) => category === 'All' || d.category === category),
    [state.dishes, category],
  );

  const activeKotsForTable = useMemo(
    () =>
      state.kots.filter(
        (k) => k.table === table && k.isTakeaway === isTakeaway && k.status !== 'billed',
      ),
    [state.kots, table, isTakeaway],
  );

  const cartLines = useMemo(
    () =>
      state.dishes
        .filter((d) => (cart[d.id] ?? 0) > 0)
        .map((d) => ({
          dishId: d.id,
          name: d.name,
          price: d.price,
          qty: cart[d.id],
        })),
    [state.dishes, cart],
  );

  const cartTotal = useMemo(
    () => cartLines.reduce((s, l) => s + l.price * l.qty, 0),
    [cartLines],
  );

  const adjustQty = (dishId: string, delta: number, maxPortions: number) => {
    setCart((prev) => {
      const next = Math.max(0, Math.min(maxPortions, (prev[dishId] ?? 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[dishId];
        return copy;
      }
      return { ...prev, [dishId]: next };
    });
  };

  const handleSendKot = async () => {
    if (cartLines.length === 0 || sending) return;
    setSending(true);
    try {
      await sendKot(table, isTakeaway, cartLines);
      setCart({});
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 pb-24 animate-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'tables' })}
            aria-label="Back to tables"
            className="min-h-[44px] min-w-[44px] rounded-xl glass-surface flex items-center justify-center text-zinc-300 hover:text-white transition"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <p className="text-xs text-zinc-400">{isTakeaway ? 'Takeaway order' : 'Dining table'}</p>
            <h1 className="text-2xl font-bold text-zinc-100">{table}</h1>
          </div>
        </div>

        {activeKotsForTable.length > 0 && (
          <button
            type="button"
            onClick={() => onNavigate({ page: 'bill', table, isTakeaway })}
            className="min-h-[44px] px-5 rounded-xl bg-white/10 border border-white/15 text-sm font-semibold text-lime-300 inline-flex items-center gap-2 hover:bg-white/15 transition whitespace-nowrap shrink-0"
          >
            <Receipt className="w-4 h-4" />
            Generate GST bill ({activeKotsForTable.length} KOT)
          </button>
        )}
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition ${
              category === c
                ? 'bg-lime-400 text-zinc-950 font-semibold'
                : 'glass-surface text-zinc-300 hover:text-white'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {state.dishes.length === 0 ? (
        <div className="glass-surface rounded-2xl p-8 text-center">
          <p className="text-sm text-zinc-300">No menu dishes added yet.</p>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'stock' })}
            className="mt-4 min-h-[44px] px-5 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 transition"
          >
            Add dishes in Stock
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleDishes.map((dish) => {
            const outOfStock = isDishOutOfStock(dish, state.ingredients);
            const maxPortions = computeDishPortions(dish, state.ingredients);
            const qty = cart[dish.id] ?? 0;

            return (
              <div
                key={dish.id}
                className={`glass-surface rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                  outOfStock ? 'opacity-55' : ''
                }`}
              >
                <div>
                  <DishThumb
                    imageKey={dish.imageKey}
                    name={dish.name}
                    category={dish.category}
                    className="w-full h-32 mb-3"
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-400">{dish.category}</p>
                      <h2 className="text-base font-semibold text-zinc-100 truncate">
                        {dish.name}
                      </h2>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-semibold text-lime-300 shrink-0">
                      {formatINR(dish.price)}
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-1.5 tabular-nums ${
                      outOfStock ? 'text-rose-400 font-medium' : 'text-zinc-400'
                    }`}
                  >
                    {!dish.available
                      ? 'Marked unavailable'
                      : outOfStock
                        ? 'Out of stock'
                        : maxPortions < 20
                          ? `Can make ${maxPortions} left`
                          : 'Available'}
                  </p>
                </div>

                <div className="flex items-center justify-end">
                  {outOfStock ? (
                    <span className="text-xs font-medium text-rose-400 px-3 py-2">
                      Cannot add
                    </span>
                  ) : qty === 0 ? (
                    <button
                      type="button"
                      onClick={() => adjustQty(dish.id, 1, maxPortions)}
                      className="min-h-[42px] px-5 rounded-xl bg-white/10 border border-white/15 text-sm font-medium text-zinc-100 hover:bg-lime-400 hover:text-zinc-950 transition"
                    >
                      Add
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-2 rounded-xl bg-lime-400/15 border border-lime-400/35 p-1">
                      <button
                        type="button"
                        onClick={() => adjustQty(dish.id, -1, maxPortions)}
                        aria-label={`Decrease ${dish.name}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-lime-200 hover:bg-lime-400/20"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="font-mono tabular-nums text-sm font-semibold text-lime-200 min-w-[20px] text-center">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustQty(dish.id, 1, maxPortions)}
                        aria-label={`Increase ${dish.name}`}
                        disabled={qty >= maxPortions}
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-lime-200 hover:bg-lime-400/20 disabled:opacity-40"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Existing Active KOT Summary for this table */}
      {activeKotsForTable.length > 0 && (
        <section className="glass-surface rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-zinc-200 mb-3">Open KOTs on {table}</h2>
          <div className="space-y-3">
            {activeKotsForTable.map((kot) => (
              <div
                key={kot.id}
                className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10 last:border-0 last:pb-0 text-sm"
              >
                <div>
                  <span className="font-mono font-semibold text-zinc-100">KOT #{kot.kotNo}</span>
                  <span className="text-zinc-400 ml-2 text-xs">
                    {kot.status === 'ready' ? 'Ready' : 'Preparing'}
                  </span>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {kot.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                  </p>
                </div>
                <span className="font-mono tabular-nums font-medium text-zinc-100">
                  {formatINR(kot.subtotal)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Send KOT Action Bar */}
      {cartLines.length > 0 && (
        <div className="fixed bottom-20 left-4 right-4 z-30 max-w-4xl mx-auto">
          <button
            type="button"
            disabled={sending}
            onClick={() => void handleSendKot()}
            className="w-full min-h-[54px] rounded-2xl bg-lime-400 text-zinc-950 font-semibold text-sm sm:text-base flex items-center justify-between px-5 shadow-2xl shadow-lime-400/20 hover:bg-lime-300 disabled:opacity-60 transition"
          >
            <span className="font-mono tabular-nums">
              {cartLines.reduce((s, l) => s + l.qty, 0)} items · {formatINR(cartTotal)}
            </span>
            <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
              <ChefHat className="w-4 h-4" />
              {sending ? 'Sending...' : 'Send to kitchen (KOT)'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
