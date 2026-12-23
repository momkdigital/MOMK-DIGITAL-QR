import React, { useEffect, useMemo, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { MessageCircle, Minus, Plus, Search, ShoppingBag } from 'lucide-react';
import type { PublicMenuPayload } from '../types';
import { DishThumb } from '../components/DishThumb';
import { db } from '../lib/firebase';
import {
  cleanId,
  cleanText,
  formatINR,
  openWhatsapp,
  sanitizePublicMenu,
} from '../lib/sanitize';

interface GuestMenuPageProps {
  tableName: string;
  restaurantId?: string | null;
}

/**
 * STRICTLY ISOLATED GUEST QR MENU PAGE.
 * Never imports staff store, auth, localStorage business data, or navigation chrome.
 * Only reads sanitized public menu from Firestore publicMenus/{id} or same-origin /menu.json.
 */
export const GuestMenuPage: React.FC<GuestMenuPageProps> = ({ tableName, restaurantId }) => {
  const safeTable = cleanText(tableName, 32, 'Table 1');
  const [menu, setMenu] = useState<PublicMenuPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [guestName, setGuestName] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    let active = true;
    const loadMenu = async () => {
      setLoading(true);
      setError(null);

      // 1. Try public Firestore menu if owner ID is encoded in the QR URL
      if (restaurantId) {
        const cleanMenuId = cleanId(restaurantId, '');
        if (cleanMenuId) {
          try {
            const snap = await getDoc(doc(db, 'publicMenus', cleanMenuId));
            if (snap.exists() && active) {
              const sanitized = sanitizePublicMenu(snap.data());
              if (sanitized && sanitized.dishes.length > 0) {
                setMenu(sanitized);
                setLoading(false);
                return;
              }
            }
          } catch {
            // Fall through to same-origin menu.json
          }
        }
      }

      // 2. Fallback to static same-origin /menu.json
      try {
        const res = await fetch('/menu.json', { cache: 'no-store' });
        if (!res.ok) throw new Error('Menu unavailable');
        const json: unknown = await res.json();
        const sanitized = sanitizePublicMenu(json);
        if (!sanitized) throw new Error('Invalid menu format');
        if (active) setMenu(sanitized);
      } catch {
        if (active) setError('Menu is temporarily unavailable. Please ask your server for assistance.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadMenu();
    return () => {
      active = false;
    };
  }, [restaurantId]);

  const categories = useMemo(() => {
    if (!menu) return ['All'];
    const set = new Set<string>();
    for (const d of menu.dishes) set.add(d.category);
    return ['All', ...Array.from(set)];
  }, [menu]);

  const filteredDishes = useMemo(() => {
    if (!menu) return [];
    const q = searchQuery.trim().toLowerCase();
    return menu.dishes.filter((d) => {
      const catOk = activeCategory === 'All' || d.category === activeCategory;
      const searchOk = !q || d.name.toLowerCase().includes(q) || d.category.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [menu, activeCategory, searchQuery]);

  const cartSummary = useMemo(() => {
    if (!menu) return { lines: [], count: 0, total: 0 };
    const lines = menu.dishes
      .filter((d) => (cart[d.id] ?? 0) > 0)
      .map((d) => ({ dish: d, qty: cart[d.id] }));
    const count = lines.reduce((s, l) => s + l.qty, 0);
    const total = lines.reduce((s, l) => s + l.qty * l.dish.price, 0);
    return { lines, count, total };
  }, [menu, cart]);

  const updateQty = (id: string, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, Math.min(50, (prev[id] ?? 0) + delta));
      if (next === 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const handleSendOrder = () => {
    if (!menu || cartSummary.lines.length === 0) return;
    const cleanGuest = cleanText(guestName, 50);
    const cleanNote = cleanText(note, 140);
    const rows = cartSummary.lines.map(
      (l) => `• ${l.qty} × ${l.dish.name} (${formatINR(l.dish.price * l.qty)})`,
    );
    const parts = [
      `Order from ${safeTable}`,
      menu.restaurantName,
      cleanGuest ? `Name: ${cleanGuest}` : '',
      '',
      ...rows,
      '',
      `Estimated total: ${formatINR(cartSummary.total)}`,
      cleanNote ? `Note: ${cleanNote}` : '',
    ].filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '');

    openWhatsapp(menu.whatsapp, parts.join('\n'));
  };

  return (
    <div className="aurora-canvas pb-36">
      <div className="max-w-3xl mx-auto px-4 pt-6 sm:pt-10 animate-page-enter">
        {/* Clean isolated menu header — zero navigation links */}
        <header className="glass-surface rounded-3xl p-6 mb-6">
          <p className="text-xs font-medium text-lime-300">Table {safeTable} · Digital Menu</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-100 mt-1">
            {loading ? 'Loading menu...' : menu?.restaurantName ?? 'Menu'}
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5">
            Choose your dishes below and send your order directly on WhatsApp.
          </p>
        </header>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="glass-surface rounded-2xl p-4 h-56 animate-pulse" />
            ))}
          </div>
        ) : error ? (
          <div className="glass-surface rounded-2xl p-8 text-center">
            <p className="text-sm text-zinc-300">{error}</p>
          </div>
        ) : (
          <>
            {/* Search & Category Controls */}
            <div className="flex flex-col sm:flex-row gap-3 mb-5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search dishes..."
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.04] border border-white/10 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-lime-400 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`min-h-[44px] px-4 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition ${
                      activeCategory === cat
                        ? 'bg-lime-400 text-zinc-950 font-semibold'
                        : 'bg-white/[0.05] text-zinc-300 border border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Dish Grid */}
            {filteredDishes.length === 0 ? (
              <div className="glass-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
                No dishes match your filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredDishes.map((dish) => {
                  const qty = cart[dish.id] ?? 0;
                  return (
                    <article
                      key={dish.id}
                      className="glass-surface rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <DishThumb
                          imageKey={dish.imageKey}
                          name={dish.name}
                          category={dish.category}
                          className="w-full h-36 mb-3"
                        />
                        <p className="text-xs text-zinc-400">{dish.category}</p>
                        <div className="flex items-baseline justify-between gap-2 mt-0.5">
                          <h2 className="text-base font-semibold text-zinc-100">{dish.name}</h2>
                          <span className="font-mono tabular-nums text-sm font-semibold text-lime-300 shrink-0">
                            {formatINR(dish.price)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-end pt-1">
                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateQty(dish.id, 1)}
                            className="min-h-[42px] px-5 rounded-xl bg-white/10 border border-white/15 text-sm font-medium text-zinc-100 hover:bg-lime-400 hover:text-zinc-950 hover:border-lime-400 transition"
                          >
                            Add
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-2 rounded-xl bg-lime-400/15 border border-lime-400/35 p-1">
                            <button
                              type="button"
                              onClick={() => updateQty(dish.id, -1)}
                              aria-label={`Remove one ${dish.name}`}
                              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-lime-200 hover:bg-lime-400/20 transition"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <span className="font-mono tabular-nums text-sm font-semibold text-lime-200 min-w-[20px] text-center">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(dish.id, 1)}
                              aria-label={`Add one ${dish.name}`}
                              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-lime-200 hover:bg-lime-400/20 transition"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Optional Guest Name & Note */}
            {cartSummary.count > 0 && (
              <section className="glass-surface rounded-2xl p-5 mt-6 space-y-3">
                <h2 className="text-sm font-semibold text-zinc-100">Order details (optional)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    maxLength={50}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Your name"
                    className="min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-lime-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={140}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Spice level or note"
                    className="min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-lime-400 focus:outline-none"
                  />
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Sticky WhatsApp Order Bar */}
      {!loading && !error && cartSummary.count > 0 && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-[#090B0E] via-[#090B0E]/95 to-transparent">
          <div className="max-w-3xl mx-auto">
            <button
              type="button"
              onClick={handleSendOrder}
              className="w-full min-h-[54px] rounded-2xl bg-lime-400 text-zinc-950 font-semibold text-sm sm:text-base flex items-center justify-between px-5 shadow-2xl shadow-lime-400/20 hover:bg-lime-300 transition"
            >
              <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                <ShoppingBag className="w-4 h-4" />
                {cartSummary.count} {cartSummary.count === 1 ? 'item' : 'items'} · {formatINR(cartSummary.total)}
              </span>
              <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
                <MessageCircle className="w-4 h-4" />
                Send order on WhatsApp
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
