import React, { useMemo, useState } from 'react';
import { MessageCircle, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { Dish, Ingredient, RecipeItem, Unit } from '../types';
import {
  computeDishPortions,
  computeStockInsights,
  formatQty,
  toBaseUnit,
} from '../lib/calculations';
import {
  ALLOWED_UNITS,
  cleanText,
  formatINR,
  generateId,
  openWhatsapp,
} from '../lib/sanitize';
import { useStore } from '../lib/store';

type StockSection = 'ingredients' | 'recipes' | 'purchase';

export const StockPage: React.FC = () => {
  const { state, saveIngredient, deleteIngredient, saveDish, deleteDish } = useStore();
  const [section, setSection] = useState<StockSection>('ingredients');

  // Ingredient form state
  const [ingModal, setIngModal] = useState<Ingredient | null | 'new'>(null);
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState<Unit>('kg');
  const [ingStock, setIngStock] = useState('');
  const [ingMin, setIngMin] = useState('');

  // Dish form state
  const [dishModal, setDishModal] = useState<Dish | null | 'new'>(null);
  const [dishName, setDishName] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [dishCategory, setDishCategory] = useState('Mains');
  const [dishAvailable, setDishAvailable] = useState(true);
  const [dishImageKey, setDishImageKey] = useState('');
  const [dishRecipe, setDishRecipe] = useState<RecipeItem[]>([]);

  const insights = useMemo(
    () => computeStockInsights(state.ingredients, state.usageLogs),
    [state.ingredients, state.usageLogs],
  );
  const lowItems = useMemo(() => insights.filter((i) => i.isLow), [insights]);

  const openIngEditor = (ing: Ingredient | 'new') => {
    setIngModal(ing);
    if (ing === 'new') {
      setIngName('');
      setIngUnit('kg');
      setIngStock('');
      setIngMin('');
    } else {
      setIngName(ing.name);
      setIngUnit(ing.unit);
      setIngStock(String(ing.stock));
      setIngMin(String(ing.minStock));
    }
  };

  const handleSaveIng = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = cleanText(ingName, 80);
    if (!name) return;
    await saveIngredient({
      id: ingModal && ingModal !== 'new' ? ingModal.id : generateId('ing'),
      name,
      unit: ingUnit,
      stock: Number(ingStock) || 0,
      minStock: Number(ingMin) || 0,
    });
    setIngModal(null);
  };

  const openDishEditor = (dish: Dish | 'new') => {
    setDishModal(dish);
    if (dish === 'new') {
      setDishName('');
      setDishPrice('');
      setDishCategory('Mains');
      setDishAvailable(true);
      setDishImageKey('');
      setDishRecipe([]);
    } else {
      setDishName(dish.name);
      setDishPrice(String(dish.price));
      setDishCategory(dish.category);
      setDishAvailable(dish.available);
      setDishImageKey(dish.imageKey ?? '');
      setDishRecipe(dish.recipe.map((r) => ({ ...r })));
    }
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = cleanText(dishName, 80);
    if (!name) return;
    await saveDish({
      id: dishModal && dishModal !== 'new' ? dishModal.id : generateId('dish'),
      name,
      price: Number(dishPrice) || 0,
      category: cleanText(dishCategory, 40, 'Mains'),
      available: dishAvailable,
      ...(dishImageKey ? { imageKey: dishImageKey } : {}),
      recipe: dishRecipe.filter((r) => r.ingredientId && r.qtyBase > 0),
    });
    setDishModal(null);
  };

  const addRecipeRow = () => {
    const first = state.ingredients[0];
    if (!first) return;
    setDishRecipe((prev) => [...prev, { ingredientId: first.id, qtyBase: 50 }]);
  };

  const handleSendPurchaseWhatsapp = () => {
    if (lowItems.length === 0) return;
    const lines = [
      `Purchase list — ${state.settings.name}`,
      '',
      ...lowItems.map(
        (item) =>
          `• ${item.ingredient.name}: Buy ${formatQty(item.toBuyInUnit, item.ingredient.unit)} (Current: ${formatQty(item.ingredient.stock, item.ingredient.unit)})`,
      ),
    ];
    openWhatsapp('', lines.join('\n'));
  };

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-100">Stock & recipes</h1>
          <p className="text-sm text-zinc-400 mt-1 tabular-nums">
            {state.ingredients.length} ingredients · {lowItems.length} low stock
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-surface">
          {(
            [
              { id: 'ingredients', label: 'Ingredients' },
              { id: 'recipes', label: 'Menu & recipes' },
              { id: 'purchase', label: `Purchase (${lowItems.length})` },
            ] as Array<{ id: StockSection; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                section === t.id
                  ? 'bg-lime-400 text-zinc-950'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: INGREDIENTS */}
      {section === 'ingredients' && (
        <section className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => openIngEditor('new')}
              className="min-h-[44px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-lime-300 transition"
            >
              <Plus className="w-4 h-4" />
              Add ingredient
            </button>
          </div>

          {insights.length === 0 ? (
            <div className="glass-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
              No ingredients added yet. Add raw items like chicken, paneer, or rice to track recipe stock automatically.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {insights.map((ins) => {
                const { ingredient, daysLeft, isLow, pctRemaining } = ins;
                return (
                  <div
                    key={ingredient.id}
                    className={`glass-surface rounded-2xl p-5 ${
                      isLow ? 'border-rose-400/45 bg-rose-500/[0.04]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold text-zinc-100 truncate">
                          {ingredient.name}
                        </h2>
                        <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                          Stock: {formatQty(ingredient.stock, ingredient.unit)} · Min:{' '}
                          {formatQty(ingredient.minStock, ingredient.unit)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openIngEditor(ingredient)}
                          aria-label={`Edit ${ingredient.name}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteIngredient(ingredient.id)}
                          aria-label={`Delete ${ingredient.name}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
                        <span className={isLow ? 'text-rose-300 font-semibold' : 'text-zinc-400'}>
                          {isLow ? 'Low stock' : 'Healthy'}
                        </span>
                        <span className={isLow ? 'text-rose-300' : 'text-zinc-300'}>
                          {daysLeft === null
                            ? 'No 7-day use'
                            : `${daysLeft < 0.1 ? '<0.1' : daysLeft.toFixed(1)} days left`}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isLow ? 'bg-rose-500' : 'bg-lime-400'
                          }`}
                          style={{ width: `${Math.max(4, pctRemaining)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 2: MENU & RECIPES */}
      {section === 'recipes' && (
        <section className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => openDishEditor('new')}
              className="min-h-[44px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-lime-300 transition"
            >
              <Plus className="w-4 h-4" />
              Add dish
            </button>
          </div>

          {state.dishes.length === 0 ? (
            <div className="glass-surface rounded-2xl p-8 text-center text-sm text-zinc-400">
              No dishes added yet. Link recipes to deduct ingredient stock automatically on every KOT.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {state.dishes.map((dish) => {
                const portions = computeDishPortions(dish, state.ingredients);
                const ingMap = new Map(state.ingredients.map((i) => [i.id, i]));
                return (
                  <div key={dish.id} className="glass-surface rounded-2xl p-5 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs text-zinc-400">{dish.category}</p>
                        <h2 className="text-base font-semibold text-zinc-100 truncate">
                          {dish.name}
                        </h2>
                        <p className="font-mono tabular-nums text-sm font-semibold text-lime-300 mt-0.5">
                          {formatINR(dish.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void saveDish({ ...dish, available: !dish.available })
                          }
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition ${
                            dish.available
                              ? 'bg-emerald-400/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {dish.available ? 'Available' : 'Unavailable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openDishEditor(dish)}
                          aria-label={`Edit ${dish.name}`}
                          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteDish(dish.id)}
                          aria-label={`Delete ${dish.name}`}
                          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-zinc-400 space-y-1 pt-2 border-t border-white/10">
                      <p className={portions <= 0 ? 'text-rose-300 font-medium' : 'text-zinc-300'}>
                        {!dish.available
                          ? 'Hidden from ordering'
                          : dish.recipe.length === 0
                            ? 'No recipe linked (unlimited stock)'
                            : portions <= 0
                              ? 'Out of stock based on recipe'
                              : `Can make ${portions} plates now`}
                      </p>
                      {dish.recipe.length > 0 && (
                        <p className="text-zinc-400 leading-relaxed">
                          {dish.recipe
                            .map((r) => {
                              const ing = ingMap.get(r.ingredientId);
                              if (!ing) return null;
                              return `${ing.name}: ${r.qtyBase} ${toBaseUnit(ing.unit)}`;
                            })
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: PURCHASE LIST */}
      {section === 'purchase' && (
        <section className="glass-surface rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-zinc-100">Purchase list</h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Quantity to buy = max(2 × minimum, 3 days average use) − current stock
              </p>
            </div>
            <button
              type="button"
              disabled={lowItems.length === 0}
              onClick={handleSendPurchaseWhatsapp}
              className="min-h-[44px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-lime-300 disabled:opacity-40 transition whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              Send on WhatsApp
            </button>
          </div>

          {lowItems.length === 0 ? (
            <p className="text-sm text-emerald-300 py-6 text-center">
              Everything is stocked above minimum and 2-day run rate.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-zinc-400 border-b border-white/10">
                    <th className="py-2.5 pr-4 font-medium">Ingredient</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Stock now</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Days left</th>
                    <th className="py-2.5 font-medium text-right">Buy qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.07]">
                  {lowItems.map((item) => (
                    <tr key={item.ingredient.id}>
                      <td className="py-3 pr-4 font-medium text-zinc-100">
                        {item.ingredient.name}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-rose-300">
                        {formatQty(item.ingredient.stock, item.ingredient.unit)}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono tabular-nums text-zinc-300">
                        {item.daysLeft === null ? '—' : `${item.daysLeft.toFixed(1)}d`}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-lime-300">
                        {formatQty(item.toBuyInUnit, item.ingredient.unit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* INGREDIENT MODAL */}
      {ingModal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveIng(e)}
            className="glass-surface-strong rounded-3xl w-full max-w-md p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-100">
                {ingModal === 'new' ? 'Add ingredient' : 'Edit ingredient'}
              </h3>
              <button
                type="button"
                onClick={() => setIngModal(null)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Name</label>
                <input
                  required
                  maxLength={80}
                  value={ingName}
                  onChange={(e) => setIngName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Unit</label>
                  <select
                    value={ingUnit}
                    onChange={(e) => setIngUnit(e.target.value as Unit)}
                    className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-3 text-sm text-zinc-100"
                  >
                    {ALLOWED_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Stock now</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="any"
                    value={ingStock}
                    onChange={(e) => setIngStock(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3 text-sm text-zinc-100 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Minimum</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="any"
                    value={ingMin}
                    onChange={(e) => setIngMin(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3 text-sm text-zinc-100 font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
            >
              Save ingredient
            </button>
          </form>
        </div>
      )}

      {/* DISH & RECIPE MODAL */}
      {dishModal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
          <form
            onSubmit={(e) => void handleSaveDish(e)}
            className="glass-surface-strong rounded-3xl w-full max-w-lg p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-zinc-100">
                {dishModal === 'new' ? 'Add dish' : 'Edit dish & recipe'}
              </h3>
              <button
                type="button"
                onClick={() => setDishModal(null)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs text-zinc-400 block mb-1">Dish name</label>
                <input
                  required
                  maxLength={80}
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Price (₹)</label>
                <input
                  required
                  type="number"
                  min="0"
                  step="any"
                  value={dishPrice}
                  onChange={(e) => setDishPrice(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Category</label>
                <input
                  required
                  maxLength={40}
                  value={dishCategory}
                  onChange={(e) => setDishCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-between py-2 border-y border-white/10">
              <span className="text-sm text-zinc-200">Available for ordering</span>
              <button
                type="button"
                onClick={() => setDishAvailable((v) => !v)}
                className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold transition ${
                  dishAvailable
                    ? 'bg-lime-400 text-zinc-950'
                    : 'bg-rose-500/20 text-rose-300'
                }`}
              >
                {dishAvailable ? 'Yes' : 'Unavailable'}
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">
                  Recipe per plate (g / ml / pc)
                </span>
                <button
                  type="button"
                  disabled={state.ingredients.length === 0}
                  onClick={addRecipeRow}
                  className="text-xs font-semibold text-lime-300 hover:text-lime-200 disabled:opacity-40"
                >
                  + Add ingredient
                </button>
              </div>
              {dishRecipe.length === 0 && (
                <p className="text-xs text-zinc-500">No ingredients linked yet.</p>
              )}
              {dishRecipe.map((row, idx) => {
                const ing = state.ingredients.find((i) => i.id === row.ingredientId);
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={row.ingredientId}
                      onChange={(e) =>
                        setDishRecipe((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, ingredientId: e.target.value } : r,
                          ),
                        )
                      }
                      className="flex-1 min-h-[42px] rounded-xl bg-zinc-900 border border-white/10 px-3 text-xs text-zinc-100"
                    >
                      {state.ingredients.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name} ({toBaseUnit(opt.unit)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={row.qtyBase}
                      onChange={(e) =>
                        setDishRecipe((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, qtyBase: Number(e.target.value) || 0 } : r,
                          ),
                        )
                      }
                      className="w-24 min-h-[42px] rounded-xl bg-white/[0.05] border border-white/10 px-2.5 text-xs text-zinc-100 font-mono tabular-nums"
                    />
                    <span className="text-xs text-zinc-400 w-6">
                      {ing ? toBaseUnit(ing.unit) : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDishRecipe((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove recipe row"
                      className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
            >
              Save dish
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
