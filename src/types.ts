export type Unit = 'kg' | 'g' | 'L' | 'ml' | 'pc';
export type BaseUnit = 'g' | 'ml' | 'pc';
export type GstRate = 0 | 5 | 12 | 18;
export type PaymentMode = 'UPI' | 'Cash' | 'Card';
export type KotStatus = 'pending' | 'ready' | 'billed';
export type StaffRole = 'Chef' | 'Helper' | 'Waiter' | 'Cashier' | 'Cleaner' | 'Manager' | 'Delivery';
export type AttendanceStatus = 'present' | 'half' | 'absent' | 'leave';

export interface RestaurantSettings {
  ownerId: string;
  name: string;
  address: string;
  gstin: string;
  gstRate: GstRate;
  ownerWhatsapp: string;
  paidLeavePerMonth: number;
  tables: string[];
  nextKotNo: number;
  nextBillNo: number;
  publicMenuPublished?: boolean;
}

export interface RecipeItem {
  ingredientId: string;
  qtyBase: number; // stored in g, ml, or pc
}

export interface Ingredient {
  id: string;
  ownerId: string;
  name: string;
  unit: Unit;
  stock: number; // stored in ingredient's unit (kg, g, L, ml, pc)
  minStock: number; // stored in ingredient's unit
}

export interface UsageLog {
  id: string;
  ownerId: string;
  ingredientId: string;
  dateKey: string; // YYYY-MM-DD
  amountBase: number; // in g, ml, or pc
}

export interface Dish {
  id: string;
  ownerId: string;
  name: string;
  price: number;
  category: string;
  available: boolean;
  imageKey?: string;
  recipe: RecipeItem[];
}

export interface KotLineItem {
  dishId: string;
  name: string;
  price: number;
  qty: number;
  note?: string;
}

export interface Kot {
  id: string;
  ownerId: string;
  kotNo: number;
  table: string;
  isTakeaway: boolean;
  status: KotStatus;
  items: KotLineItem[];
  subtotal: number;
  createdAtMs: number;
  readyAtMs?: number;
  billId?: string;
  dateKey: string;
}

export interface Bill {
  id: string;
  ownerId: string;
  billNo: number;
  table: string;
  isTakeaway: boolean;
  items: KotLineItem[];
  subtotal: number;
  discountPct: number;
  discountAmt: number;
  taxableAmt: number;
  gstRate: GstRate;
  cgst: number;
  sgst: number;
  total: number;
  paymentMode: PaymentMode;
  dateKey: string;
  hour: number;
  createdAtMs: number;
}

export interface StaffMember {
  id: string;
  ownerId: string;
  name: string;
  role: StaffRole;
  monthlySalary: number;
  whatsapp: string;
  active: boolean;
}

export interface AttendanceRecord {
  id: string; // `${dateKey}_${staffId}`
  ownerId: string;
  staffId: string;
  dateKey: string;
  monthKey: string; // YYYY-MM
  status: AttendanceStatus;
}

export interface LeaveEntry {
  id: string;
  ownerId: string;
  dateKey: string;
  staffId: string;
  staffName: string;
  coverName: string;
  reason: string;
}

export interface SalaryAdvance {
  id: string;
  ownerId: string;
  staffId: string;
  monthKey: string;
  amount: number;
  dateKey: string;
  note: string;
}

export interface PublicMenuDish {
  id: string;
  name: string;
  price: number;
  category: string;
  imageKey?: string;
}

export interface PublicMenuPayload {
  restaurantName: string;
  whatsapp: string;
  dishes: PublicMenuDish[];
}

export interface AppState {
  settings: RestaurantSettings;
  ingredients: Ingredient[];
  usageLogs: UsageLog[];
  dishes: Dish[];
  kots: Kot[];
  bills: Bill[];
  staff: StaffMember[];
  attendance: AttendanceRecord[];
  leaves: LeaveEntry[];
  advances: SalaryAdvance[];
}

export type AppRoute =
  | { page: 'tables' }
  | { page: 'order'; table: string; isTakeaway: boolean }
  | { page: 'kitchen' }
  | { page: 'stock' }
  | { page: 'staff' }
  | { page: 'bill'; table: string; isTakeaway: boolean }
  | { page: 'report' }
  | { page: 'settings' };
