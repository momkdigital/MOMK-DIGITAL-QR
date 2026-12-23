import type {
  AttendanceRecord,
  BaseUnit,
  Dish,
  Ingredient,
  SalaryAdvance,
  StaffMember,
  Unit,
  UsageLog,
} from '../types';
import { getDateKey } from './sanitize';

export function toBaseUnit(unit: Unit): BaseUnit {
  if (unit === 'kg' || unit === 'g') return 'g';
  if (unit === 'L' || unit === 'ml') return 'ml';
  return 'pc';
}

export function unitMultiplier(unit: Unit): number {
  if (unit === 'kg' || unit === 'L') return 1000;
  return 1;
}

export function stockToBase(amount: number, unit: Unit): number {
  return amount * unitMultiplier(unit);
}

export function baseToStock(baseAmount: number, unit: Unit): number {
  return baseAmount / unitMultiplier(unit);
}

export function formatQty(val: number, unit: string): string {
  const rounded = val >= 100 ? Math.round(val) : Math.round(val * 100) / 100;
  return `${rounded} ${unit}`;
}

export function getLast7DateKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    keys.push(getDateKey(d));
  }
  return keys;
}

export interface StockInsight {
  ingredient: Ingredient;
  stockBase: number;
  minBase: number;
  avgDailyUseBase: number;
  daysLeft: number | null; // null if zero usage
  isLow: boolean;
  pctRemaining: number; // 0..100 for progress bar
  toBuyInUnit: number; // max(2 * min, 3 days use) - stock
}

export function computeStockInsights(
  ingredients: Ingredient[],
  usageLogs: UsageLog[],
): StockInsight[] {
  const last7 = new Set(getLast7DateKeys());
  const usageMap = new Map<string, number>();

  for (const log of usageLogs) {
    if (!last7.has(log.dateKey)) continue;
    usageMap.set(log.ingredientId, (usageMap.get(log.ingredientId) ?? 0) + log.amountBase);
  }

  return ingredients.map((ing) => {
    const stockBase = stockToBase(ing.stock, ing.unit);
    const minBase = stockToBase(ing.minStock, ing.unit);
    const used7 = usageMap.get(ing.id) ?? 0;
    const avgDailyUseBase = used7 / 7;
    const daysLeft = avgDailyUseBase > 0 ? stockBase / avgDailyUseBase : null;
    const isLow = stockBase <= minBase || (daysLeft !== null && daysLeft <= 2);

    const targetBase = Math.max(2 * minBase, 3 * avgDailyUseBase);
    const toBuyBase = Math.max(0, targetBase - stockBase);
    const toBuyInUnit = Math.ceil(baseToStock(toBuyBase, ing.unit) * 100) / 100;

    const denom = Math.max(minBase * 2, stockBase, 1);
    const pctRemaining = Math.min(100, Math.max(0, Math.round((stockBase / denom) * 100)));

    return {
      ingredient: ing,
      stockBase,
      minBase,
      avgDailyUseBase,
      daysLeft,
      isLow,
      pctRemaining,
      toBuyInUnit,
    };
  });
}

/**
 * Returns max portions of a dish that can be prepared given current stock (Infinity if no recipe).
 */
export function computeDishPortions(dish: Dish, ingredients: Ingredient[]): number {
  if (!dish.available) return 0;
  if (dish.recipe.length === 0) return 999;
  const ingById = new Map(ingredients.map((i) => [i.id, i]));
  let maxPortions = Infinity;
  for (const item of dish.recipe) {
    if (item.qtyBase <= 0) continue;
    const ing = ingById.get(item.ingredientId);
    if (!ing) return 0;
    const availableBase = stockToBase(ing.stock, ing.unit);
    const possible = Math.floor(availableBase / item.qtyBase);
    maxPortions = Math.min(maxPortions, possible);
  }
  return maxPortions === Infinity ? 999 : Math.max(0, maxPortions);
}

export function isDishOutOfStock(dish: Dish, ingredients: Ingredient[]): boolean {
  return !dish.available || computeDishPortions(dish, ingredients) <= 0;
}

export interface PayslipSummary {
  staff: StaffMember;
  monthKey: string;
  daysInMonth: number;
  daysCounted: number;
  perDayPay: number;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  leaveDays: number;
  paidLeavesUsed: number;
  unpaidLeaves: number;
  absentCut: number;
  halfDayCut: number;
  unpaidLeaveCut: number;
  advancesTotal: number;
  advances: SalaryAdvance[];
  totalDeductions: number;
  netPay: number;
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function computePayslip(
  staff: StaffMember,
  monthKey: string,
  paidLeaveAllowance: number,
  attendance: AttendanceRecord[],
  advances: SalaryAdvance[],
): PayslipSummary {
  const daysInMonth = getDaysInMonth(monthKey);
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  // Current month counts only up to today; past months count full month; future months count 0
  let daysCounted = daysInMonth;
  if (monthKey === currentMonthKey) {
    daysCounted = now.getDate();
  } else if (monthKey > currentMonthKey) {
    daysCounted = 0;
  }

  const perDayPay = daysInMonth > 0 ? staff.monthlySalary / daysInMonth : 0;

  const statusByDate = new Map<string, string>();
  for (const rec of attendance) {
    if (rec.staffId === staff.id && rec.monthKey === monthKey) {
      statusByDate.set(rec.dateKey, rec.status);
    }
  }

  let presentDays = 0;
  let halfDays = 0;
  let absentDays = 0;
  let leaveDays = 0;

  for (let day = 1; day <= daysCounted; day++) {
    const dk = `${monthKey}-${String(day).padStart(2, '0')}`;
    const st = statusByDate.get(dk) ?? 'present'; // Unmarked counts as present
    if (st === 'half') halfDays++;
    else if (st === 'absent') absentDays++;
    else if (st === 'leave') leaveDays++;
    else presentDays++;
  }

  const paidLeavesUsed = Math.min(leaveDays, paidLeaveAllowance);
  const unpaidLeaves = Math.max(0, leaveDays - paidLeaveAllowance);

  const absentCut = absentDays * perDayPay;
  const halfDayCut = halfDays * 0.5 * perDayPay;
  const unpaidLeaveCut = unpaidLeaves * perDayPay;

  const staffAdvances = advances.filter(
    (a) => a.staffId === staff.id && a.monthKey === monthKey,
  );
  const advancesTotal = staffAdvances.reduce((sum, a) => sum + a.amount, 0);

  // Gross earned for counted days (for current month prorates accurately up to today)
  const grossEarned = daysCounted * perDayPay;
  const totalDeductions = absentCut + halfDayCut + unpaidLeaveCut + advancesTotal;
  const netPay = Math.max(0, Math.round(grossEarned - totalDeductions));

  return {
    staff,
    monthKey,
    daysInMonth,
    daysCounted,
    perDayPay,
    presentDays,
    halfDays,
    absentDays,
    leaveDays,
    paidLeavesUsed,
    unpaidLeaves,
    absentCut: Math.round(absentCut),
    halfDayCut: Math.round(halfDayCut),
    unpaidLeaveCut: Math.round(unpaidLeaveCut),
    advancesTotal: Math.round(advancesTotal),
    advances: staffAdvances,
    totalDeductions: Math.round(totalDeductions),
    netPay,
  };
}
