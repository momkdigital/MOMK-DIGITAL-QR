import type {
  AttendanceStatus,
  GstRate,
  PaymentMode,
  PublicMenuDish,
  PublicMenuPayload,
  StaffRole,
  Unit,
} from '../types';

export const ALLOWED_UNITS: Unit[] = ['kg', 'g', 'L', 'ml', 'pc'];
export const ALLOWED_GST_RATES: GstRate[] = [0, 5, 12, 18];
export const ALLOWED_PAYMENT_MODES: PaymentMode[] = ['UPI', 'Cash', 'Card'];
export const ALLOWED_ROLES: StaffRole[] = [
  'Chef',
  'Helper',
  'Waiter',
  'Cashier',
  'Cleaner',
  'Manager',
  'Delivery',
];
export const ALLOWED_ATTENDANCE: AttendanceStatus[] = ['present', 'half', 'absent', 'leave'];

export function cleanText(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  // Strip control characters and trim safely
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return cleaned.slice(0, maxLen);
}

export function cleanId(value: unknown, fallback = 'item'): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function cleanNumber(value: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function cleanPhone(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[^0-9]/g, '').slice(0, 15);
}

export function cleanDateKey(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return fallback;
}

export function cleanMonthKey(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}$/.test(value)) return value;
  return fallback;
}

export function cleanGstRate(value: unknown): GstRate {
  const n = Number(value);
  if (n === 5 || n === 12 || n === 18) return n;
  return 0;
}

export function cleanUnit(value: unknown): Unit {
  return ALLOWED_UNITS.includes(value as Unit) ? (value as Unit) : 'g';
}

export function cleanRole(value: unknown): StaffRole {
  return ALLOWED_ROLES.includes(value as StaffRole) ? (value as StaffRole) : 'Helper';
}

export function cleanPaymentMode(value: unknown): PaymentMode {
  return ALLOWED_PAYMENT_MODES.includes(value as PaymentMode) ? (value as PaymentMode) : 'UPI';
}

export function cleanAttendance(value: unknown): AttendanceStatus {
  return ALLOWED_ATTENDANCE.includes(value as AttendanceStatus)
    ? (value as AttendanceStatus)
    : 'present';
}

export function buildWhatsappUrl(rawNumber: string, text: string): string {
  const digits = cleanPhone(rawNumber);
  const encoded = encodeURIComponent(text.slice(0, 3500));
  if (!digits) return `https://wa.me/?text=${encoded}`;
  return `https://wa.me/${digits}?text=${encoded}`;
}

export function openWhatsapp(rawNumber: string, text: string): void {
  const url = buildWhatsappUrl(rawNumber, text);
  if (!url.startsWith('https://wa.me/')) return;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.click();
}

export function sanitizePublicMenu(raw: unknown): PublicMenuPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const restaurantName = cleanText(obj.restaurantName, 80, '');
  if (!restaurantName) return null;
  const whatsapp = cleanPhone(obj.whatsapp);
  const rawDishes = Array.isArray(obj.dishes) ? obj.dishes : [];
  const dishes: PublicMenuDish[] = [];
  for (const item of rawDishes.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue;
    const d = item as Record<string, unknown>;
    const name = cleanText(d.name, 80, '');
    const category = cleanText(d.category, 40, 'Menu');
    const price = cleanNumber(d.price, 0, 1000000, 0);
    if (!name) continue;
    dishes.push({
      id: cleanId(d.id, `dish_${dishes.length + 1}`),
      name,
      price,
      category,
      ...(typeof d.imageKey === 'string' && d.imageKey ? { imageKey: cleanText(d.imageKey, 60) } : {}),
    });
  }
  return { restaurantName, whatsapp, dishes };
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${safe.toLocaleString('en-IN', { maximumFractionDigits: safe % 1 === 0 ? 0 : 2 })}`;
}

export function getDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKey(date = new Date()): string {
  return getDateKey(date).slice(0, 7);
}

export function getTomorrowDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return getDateKey(d);
}

export function formatReadableDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((p) => !Number.isFinite(p))) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function isValidAdminPassword(password: string): boolean {
  return password.length >= 8 && /[a-zA-Z]/.test(password) && /[0-9]/.test(password);
}
