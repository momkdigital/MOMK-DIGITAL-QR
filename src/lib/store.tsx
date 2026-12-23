import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AppState,
  AttendanceRecord,
  AttendanceStatus,
  Bill,
  Dish,
  Ingredient,
  Kot,
  KotLineItem,
  LeaveEntry,
  PaymentMode,
  PublicMenuPayload,
  RestaurantSettings,
  SalaryAdvance,
  StaffMember,
  UsageLog,
} from '../types';
import { baseToStock, stockToBase } from './calculations';
import {
  decryptPayload,
  encryptPayload,
  isEncryptedEnvelope,
  type EncryptedEnvelope,
} from './crypto';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './firebase';
import { createEmptyState, createSampleState } from './sampleData';
import {
  cleanAttendance,
  cleanDateKey,
  cleanGstRate,
  cleanId,
  cleanMonthKey,
  cleanNumber,
  cleanPaymentMode,
  cleanPhone,
  cleanRole,
  cleanText,
  cleanUnit,
  generateId,
  getDateKey,
  getMonthKey,
} from './sanitize';

const LOCAL_PLAIN_KEY = 'restrodesk_local_data_v1';
const LOCAL_VAULT_KEY = 'restrodesk_encrypted_vault_v1';
const LOCAL_MODE_FLAG = 'restrodesk_mode';

export function sanitizeAppState(raw: unknown, ownerId: string): AppState {
  const base = createEmptyState(ownerId);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  if (obj.settings && typeof obj.settings === 'object') {
    const s = obj.settings as Record<string, unknown>;
    const tables = Array.isArray(s.tables)
      ? s.tables
          .map((t) => cleanText(t, 24))
          .filter(Boolean)
          .slice(0, 60)
      : base.settings.tables;
    base.settings = {
      ownerId,
      name: cleanText(s.name, 80, 'Restro Desk'),
      address: cleanText(s.address, 220),
      gstin: cleanText(s.gstin, 20).toUpperCase(),
      gstRate: cleanGstRate(s.gstRate),
      ownerWhatsapp: cleanPhone(s.ownerWhatsapp),
      paidLeavePerMonth: cleanNumber(s.paidLeavePerMonth, 0, 15, 2),
      tables: tables.length > 0 ? tables : ['T1', 'T2', 'T3', 'T4'],
      nextKotNo: Math.round(cleanNumber(s.nextKotNo, 1, 9999999, 101)),
      nextBillNo: Math.round(cleanNumber(s.nextBillNo, 1, 9999999, 1001)),
      publicMenuPublished: Boolean(s.publicMenuPublished),
    };
  }

  if (Array.isArray(obj.ingredients)) {
    base.ingredients = obj.ingredients
      .slice(0, 400)
      .map((item) => {
        const i = item as Record<string, unknown>;
        return {
          id: cleanId(i.id, generateId('ing')),
          ownerId,
          name: cleanText(i.name, 80, 'Ingredient'),
          unit: cleanUnit(i.unit),
          stock: cleanNumber(i.stock, 0, 10000000, 0),
          minStock: cleanNumber(i.minStock, 0, 10000000, 0),
        };
      })
      .filter((i) => i.name.length > 0);
  }

  if (Array.isArray(obj.usageLogs)) {
    const today = getDateKey();
    base.usageLogs = obj.usageLogs.slice(0, 2000).map((item) => {
      const u = item as Record<string, unknown>;
      return {
        id: cleanId(u.id, generateId('use')),
        ownerId,
        ingredientId: cleanId(u.ingredientId, 'ing'),
        dateKey: cleanDateKey(u.dateKey, today),
        amountBase: cleanNumber(u.amountBase, 0, 100000000, 0),
      };
    });
  }

  if (Array.isArray(obj.dishes)) {
    base.dishes = obj.dishes.slice(0, 300).map((item) => {
      const d = item as Record<string, unknown>;
      const recipe = Array.isArray(d.recipe)
        ? d.recipe.slice(0, 30).map((r) => {
            const rr = r as Record<string, unknown>;
            return {
              ingredientId: cleanId(rr.ingredientId, 'ing'),
              qtyBase: cleanNumber(rr.qtyBase, 0, 1000000, 0),
            };
          })
        : [];
      return {
        id: cleanId(d.id, generateId('dish')),
        ownerId,
        name: cleanText(d.name, 80, 'Dish'),
        price: cleanNumber(d.price, 0, 1000000, 0),
        category: cleanText(d.category, 40, 'Mains'),
        available: typeof d.available === 'boolean' ? d.available : true,
        ...(typeof d.imageKey === 'string' && d.imageKey
          ? { imageKey: cleanText(d.imageKey, 60) }
          : {}),
        recipe,
      };
    });
  }

  if (Array.isArray(obj.kots)) {
    const today = getDateKey();
    base.kots = obj.kots.slice(0, 500).map((item) => {
      const k = item as Record<string, unknown>;
      const items = Array.isArray(k.items)
        ? k.items.slice(0, 40).map((li) => {
            const l = li as Record<string, unknown>;
            return {
              dishId: cleanId(l.dishId, 'dish'),
              name: cleanText(l.name, 80, 'Item'),
              price: cleanNumber(l.price, 0, 1000000, 0),
              qty: Math.round(cleanNumber(l.qty, 1, 999, 1)),
              ...(typeof l.note === 'string' && l.note ? { note: cleanText(l.note, 80) } : {}),
            };
          })
        : [];
      return {
        id: cleanId(k.id, generateId('kot')),
        ownerId,
        kotNo: Math.round(cleanNumber(k.kotNo, 1, 9999999, 1)),
        table: cleanText(k.table, 40, 'T1'),
        isTakeaway: Boolean(k.isTakeaway),
        status:
          k.status === 'ready' || k.status === 'billed' ? k.status : 'pending',
        items,
        subtotal: cleanNumber(k.subtotal, 0, 10000000, 0),
        createdAtMs: cleanNumber(k.createdAtMs, 1, 9999999999999, Date.now()),
        ...(typeof k.readyAtMs === 'number' ? { readyAtMs: cleanNumber(k.readyAtMs, 0, 9999999999999) } : {}),
        ...(typeof k.billId === 'string' && k.billId ? { billId: cleanId(k.billId) } : {}),
        dateKey: cleanDateKey(k.dateKey, today),
      };
    });
  }

  if (Array.isArray(obj.bills)) {
    const today = getDateKey();
    base.bills = obj.bills.slice(0, 1000).map((item) => {
      const b = item as Record<string, unknown>;
      const items = Array.isArray(b.items)
        ? b.items.slice(0, 60).map((li) => {
            const l = li as Record<string, unknown>;
            return {
              dishId: cleanId(l.dishId, 'dish'),
              name: cleanText(l.name, 80, 'Item'),
              price: cleanNumber(l.price, 0, 1000000, 0),
              qty: Math.round(cleanNumber(l.qty, 1, 999, 1)),
            };
          })
        : [];
      return {
        id: cleanId(b.id, generateId('bill')),
        ownerId,
        billNo: Math.round(cleanNumber(b.billNo, 1, 9999999, 1001)),
        table: cleanText(b.table, 40, 'T1'),
        isTakeaway: Boolean(b.isTakeaway),
        items,
        subtotal: cleanNumber(b.subtotal, 0, 10000000, 0),
        discountPct: cleanNumber(b.discountPct, 0, 100, 0),
        discountAmt: cleanNumber(b.discountAmt, 0, 10000000, 0),
        taxableAmt: cleanNumber(b.taxableAmt, 0, 10000000, 0),
        gstRate: cleanGstRate(b.gstRate),
        cgst: cleanNumber(b.cgst, 0, 5000000, 0),
        sgst: cleanNumber(b.sgst, 0, 5000000, 0),
        total: cleanNumber(b.total, 0, 20000000, 0),
        paymentMode: cleanPaymentMode(b.paymentMode),
        dateKey: cleanDateKey(b.dateKey, today),
        hour: Math.round(cleanNumber(b.hour, 0, 23, 12)),
        createdAtMs: cleanNumber(b.createdAtMs, 1, 9999999999999, Date.now()),
      };
    });
  }

  if (Array.isArray(obj.staff)) {
    base.staff = obj.staff.slice(0, 150).map((item) => {
      const s = item as Record<string, unknown>;
      return {
        id: cleanId(s.id, generateId('st')),
        ownerId,
        name: cleanText(s.name, 80, 'Staff'),
        role: cleanRole(s.role),
        monthlySalary: cleanNumber(s.monthlySalary, 0, 10000000, 0),
        whatsapp: cleanPhone(s.whatsapp),
        active: typeof s.active === 'boolean' ? s.active : true,
      };
    });
  }

  if (Array.isArray(obj.attendance)) {
    const today = getDateKey();
    const mk = getMonthKey();
    base.attendance = obj.attendance.slice(0, 2000).map((item) => {
      const a = item as Record<string, unknown>;
      const staffId = cleanId(a.staffId, 'st');
      const dateKey = cleanDateKey(a.dateKey, today);
      return {
        id: cleanId(a.id, `${dateKey}_${staffId}`),
        ownerId,
        staffId,
        dateKey,
        monthKey: cleanMonthKey(a.monthKey, dateKey.slice(0, 7) || mk),
        status: cleanAttendance(a.status),
      };
    });
  }

  if (Array.isArray(obj.leaves)) {
    const today = getDateKey();
    base.leaves = obj.leaves.slice(0, 500).map((item) => {
      const l = item as Record<string, unknown>;
      return {
        id: cleanId(l.id, generateId('lv')),
        ownerId,
        dateKey: cleanDateKey(l.dateKey, today),
        staffId: cleanId(l.staffId, 'st'),
        staffName: cleanText(l.staffName, 80, 'Staff'),
        coverName: cleanText(l.coverName, 80),
        reason: cleanText(l.reason, 160),
      };
    });
  }

  if (Array.isArray(obj.advances)) {
    const today = getDateKey();
    const mk = getMonthKey();
    base.advances = obj.advances.slice(0, 1000).map((item) => {
      const a = item as Record<string, unknown>;
      const dateKey = cleanDateKey(a.dateKey, today);
      return {
        id: cleanId(a.id, generateId('adv')),
        ownerId,
        staffId: cleanId(a.staffId, 'st'),
        monthKey: cleanMonthKey(a.monthKey, dateKey.slice(0, 7) || mk),
        amount: cleanNumber(a.amount, 1, 10000000, 1),
        dateKey,
        note: cleanText(a.note, 120),
      };
    });
  }

  return base;
}

interface StoreContextValue {
  authReady: boolean;
  user: User | null;
  mode: 'none' | 'cloud' | 'local';
  loadingData: boolean;
  syncError: string | null;
  state: AppState;
  hasVaultLock: boolean;
  isVaultLocked: boolean;
  toast: string | null;
  showToast: (msg: string) => void;
  // Auth / Mode
  signInWithGoogle: () => Promise<void>;
  enterLocalDemo: () => void;
  signOutUser: () => Promise<void>;
  // Security Vault
  unlockVault: (password: string) => Promise<boolean>;
  enableVaultPassword: (password: string) => Promise<void>;
  disableVaultPassword: () => Promise<void>;
  // Actions
  updateSettings: (patch: Partial<RestaurantSettings>) => Promise<void>;
  sendKot: (table: string, isTakeaway: boolean, items: KotLineItem[]) => Promise<Kot>;
  markKotReady: (kotId: string) => Promise<void>;
  settleBill: (
    table: string,
    isTakeaway: boolean,
    discountPct: number,
    paymentMode: PaymentMode,
  ) => Promise<Bill>;
  saveIngredient: (ing: Omit<Ingredient, 'ownerId'>) => Promise<void>;
  deleteIngredient: (id: string) => Promise<void>;
  saveDish: (dish: Omit<Dish, 'ownerId'>) => Promise<void>;
  deleteDish: (id: string) => Promise<void>;
  saveStaff: (member: Omit<StaffMember, 'ownerId'>) => Promise<void>;
  deleteStaff: (id: string) => Promise<void>;
  setAttendance: (staffId: string, dateKey: string, status: AttendanceStatus) => Promise<void>;
  addLeave: (leave: Omit<LeaveEntry, 'id' | 'ownerId'>) => Promise<void>;
  deleteLeave: (id: string) => Promise<void>;
  addAdvance: (adv: Omit<SalaryAdvance, 'id' | 'ownerId'>) => Promise<void>;
  deleteAdvance: (id: string) => Promise<void>;
  // QR Public Menu
  buildPublicMenuPayload: () => PublicMenuPayload;
  publishPublicMenu: () => Promise<void>;
  // Data management
  loadSampleData: () => Promise<void>;
  exportBackupJson: () => string;
  restoreBackupState: (next: AppState) => Promise<void>;
  wipeAllData: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<'none' | 'cloud' | 'local'>(() => {
    try {
      return localStorage.getItem(LOCAL_MODE_FLAG) === 'local' ? 'local' : 'none';
    } catch {
      return 'none';
    }
  });
  const [loadingData, setLoadingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [state, setState] = useState<AppState>(() => createEmptyState('local'));
  const [toast, setToast] = useState<string | null>(null);

  // Admin password stays strictly in memory — never persisted!
  const vaultPasswordRef = useRef<string | null>(null);
  const [hasVaultLock, setHasVaultLock] = useState<boolean>(() => {
    try {
      return !!localStorage.getItem(LOCAL_VAULT_KEY);
    } catch {
      return false;
    }
  });
  const [isVaultLocked, setIsVaultLocked] = useState<boolean>(() => {
    try {
      return !!localStorage.getItem(LOCAL_VAULT_KEY);
    } catch {
      return false;
    }
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Persist local state (encrypted if vault password set!)
  const persistLocal = useCallback(async (nextState: AppState) => {
    try {
      if (vaultPasswordRef.current) {
        const envelope = await encryptPayload(nextState, vaultPasswordRef.current);
        localStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(envelope));
        localStorage.removeItem(LOCAL_PLAIN_KEY);
      } else if (!localStorage.getItem(LOCAL_VAULT_KEY)) {
        localStorage.setItem(LOCAL_PLAIN_KEY, JSON.stringify(nextState));
      }
    } catch (err) {
      console.error('Local save failed', err);
    }
  }, []);

  const loadCloudData = useCallback(async (uid: string) => {
    setLoadingData(true);
    setSyncError(null);
    try {
      const restRef = doc(db, 'restaurants', uid);
      const restSnap = await getDoc(restRef);

      let next = createEmptyState(uid);
      if (restSnap.exists()) {
        const s = restSnap.data();
        next.settings = sanitizeAppState({ settings: s }, uid).settings;
      } else {
        // Initialize starter restaurant profile document (no demo seeding on mount)
        const starter = createEmptyState(uid).settings;
        await setDoc(restRef, {
          ...starter,
          updatedAt: serverTimestamp(),
        });
        next.settings = starter;
      }

      const fetchSub = async <T,>(subName: string, cap: number): Promise<T[]> => {
        const path = `restaurants/${uid}/${subName}`;
        const q = query(collection(db, path), where('ownerId', '==', uid), limit(cap));
        try {
          const snap = await getDocs(q);
          return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, path);
        }
      };

      const [
        ingredients,
        usageLogs,
        dishes,
        kots,
        bills,
        staff,
        attendance,
        leaves,
        advances,
      ] = await Promise.all([
        fetchSub<Ingredient>('ingredients', 200),
        fetchSub<UsageLog>('usageLogs', 400),
        fetchSub<Dish>('dishes', 200),
        fetchSub<Kot>('kots', 200),
        fetchSub<Bill>('bills', 300),
        fetchSub<StaffMember>('staff', 100),
        fetchSub<AttendanceRecord>('attendance', 500),
        fetchSub<LeaveEntry>('leaves', 200),
        fetchSub<SalaryAdvance>('advances', 300),
      ]);

      next = sanitizeAppState(
        {
          settings: next.settings,
          ingredients,
          usageLogs,
          dishes,
          kots,
          bills,
          staff,
          attendance,
          leaves,
          advances,
        },
        uid,
      );
      setState(next);
      if (vaultPasswordRef.current) {
        await persistLocal(next);
      }
    } catch (err) {
      console.error('Failed to load Firestore workspace', err);
      setSyncError('Could not load your cloud workspace. Please check your connection and try again.');
    } finally {
      setLoadingData(false);
    }
  }, [persistLocal]);

  // Boot connection check + Auth listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      if (fbUser) {
        setMode('cloud');
        localStorage.removeItem(LOCAL_MODE_FLAG);
        if (!localStorage.getItem(LOCAL_VAULT_KEY)) {
          void loadCloudData(fbUser.uid);
        }
      } else {
        const storedMode = localStorage.getItem(LOCAL_MODE_FLAG);
        if (storedMode === 'local') {
          setMode('local');
          if (!localStorage.getItem(LOCAL_VAULT_KEY)) {
            const raw = localStorage.getItem(LOCAL_PLAIN_KEY);
            if (raw) {
              try {
                setState(sanitizeAppState(JSON.parse(raw), 'local'));
              } catch {
                setState(createSampleState('local'));
              }
            } else {
              const sample = createSampleState('local');
              setState(sample);
              localStorage.setItem(LOCAL_PLAIN_KEY, JSON.stringify(sample));
            }
          }
        } else {
          setMode('none');
        }
      }
    });
    return unsub;
  }, [loadCloudData]);

  const ownerId = user?.uid ?? 'local';
  const isCloud = mode === 'cloud' && !!user;

  const commitState = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setState((prev) => {
        const next = updater(prev);
        if (!isCloud || vaultPasswordRef.current) {
          void persistLocal(next);
        }
        return next;
      });
    },
    [isCloud, persistLocal],
  );

  // ---------- Auth & Mode ----------
  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to Restro Desk Cloud');
    } catch (err) {
      console.error('Google sign-in failed', err);
      showToast('Sign-in cancelled or blocked by browser');
    }
  }, [showToast]);

  const enterLocalDemo = useCallback(() => {
    localStorage.setItem(LOCAL_MODE_FLAG, 'local');
    setMode('local');
    if (localStorage.getItem(LOCAL_VAULT_KEY)) {
      setIsVaultLocked(true);
      return;
    }
    const existingRaw = localStorage.getItem(LOCAL_PLAIN_KEY);
    if (existingRaw) {
      try {
        setState(sanitizeAppState(JSON.parse(existingRaw), 'local'));
        return;
      } catch {
        // fall through to sample
      }
    }
    const sample = createSampleState('local');
    setState(sample);
    localStorage.setItem(LOCAL_PLAIN_KEY, JSON.stringify(sample));
  }, []);

  const signOutUser = useCallback(async () => {
    vaultPasswordRef.current = null;
    localStorage.removeItem(LOCAL_MODE_FLAG);
    if (user) {
      await signOut(auth);
    }
    setMode('none');
    setState(createEmptyState('local'));
    if (localStorage.getItem(LOCAL_VAULT_KEY)) {
      setIsVaultLocked(true);
    }
  }, [user]);

  // ---------- Encrypted Vault ----------
  const unlockVault = useCallback(
    async (password: string): Promise<boolean> => {
      const raw = localStorage.getItem(LOCAL_VAULT_KEY);
      if (!raw) {
        setIsVaultLocked(false);
        return true;
      }
      const parsed = JSON.parse(raw) as unknown;
      if (!isEncryptedEnvelope(parsed)) return false;
      const decrypted = await decryptPayload<AppState>(parsed, password);
      vaultPasswordRef.current = password;
      setIsVaultLocked(false);
      if (isCloud && user) {
        await loadCloudData(user.uid);
      } else {
        setState(sanitizeAppState(decrypted, ownerId));
      }
      showToast('Vault unlocked');
      return true;
    },
    [isCloud, loadCloudData, ownerId, showToast, user],
  );

  const enableVaultPassword = useCallback(
    async (password: string) => {
      const envelope: EncryptedEnvelope = await encryptPayload(state, password);
      vaultPasswordRef.current = password;
      localStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(envelope));
      localStorage.removeItem(LOCAL_PLAIN_KEY);
      setHasVaultLock(true);
      setIsVaultLocked(false);
      showToast('AES-256 vault password enabled');
    },
    [showToast, state],
  );

  const disableVaultPassword = useCallback(async () => {
    vaultPasswordRef.current = null;
    localStorage.removeItem(LOCAL_VAULT_KEY);
    if (!isCloud) {
      localStorage.setItem(LOCAL_PLAIN_KEY, JSON.stringify(state));
    }
    setHasVaultLock(false);
    setIsVaultLocked(false);
    showToast('Admin password lock removed');
  }, [isCloud, showToast, state]);

  // ---------- Firestore Helpers ----------
  const saveRestaurantDoc = useCallback(
    async (nextSettings: RestaurantSettings) => {
      if (!isCloud) return;
      const path = `restaurants/${ownerId}`;
      try {
        await setDoc(
          doc(db, 'restaurants', ownerId),
          {
            ownerId,
            name: cleanText(nextSettings.name, 80, 'Restro Desk'),
            address: cleanText(nextSettings.address, 220),
            gstin: cleanText(nextSettings.gstin, 20),
            gstRate: cleanGstRate(nextSettings.gstRate),
            ownerWhatsapp: cleanPhone(nextSettings.ownerWhatsapp),
            paidLeavePerMonth: cleanNumber(nextSettings.paidLeavePerMonth, 0, 15, 2),
            tables: nextSettings.tables.slice(0, 60),
            nextKotNo: nextSettings.nextKotNo,
            nextBillNo: nextSettings.nextBillNo,
            publicMenuPublished: Boolean(nextSettings.publicMenuPublished),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [isCloud, ownerId],
  );

  // ---------- Domain Mutations ----------
  const updateSettings = useCallback(
    async (patch: Partial<RestaurantSettings>) => {
      const merged: RestaurantSettings = {
        ...state.settings,
        ...patch,
        ownerId,
        name: cleanText(patch.name ?? state.settings.name, 80, 'Restro Desk'),
        address: cleanText(patch.address ?? state.settings.address, 220),
        gstin: cleanText(patch.gstin ?? state.settings.gstin, 20).toUpperCase(),
        gstRate: cleanGstRate(patch.gstRate ?? state.settings.gstRate),
        ownerWhatsapp: cleanPhone(patch.ownerWhatsapp ?? state.settings.ownerWhatsapp),
        paidLeavePerMonth: cleanNumber(
          patch.paidLeavePerMonth ?? state.settings.paidLeavePerMonth,
          0,
          15,
          2,
        ),
        tables: (patch.tables ?? state.settings.tables)
          .map((t) => cleanText(t, 24))
          .filter(Boolean)
          .slice(0, 60),
      };
      commitState((prev) => ({ ...prev, settings: merged }));
      await saveRestaurantDoc(merged);
      showToast('Settings saved');
    },
    [commitState, ownerId, saveRestaurantDoc, showToast, state.settings],
  );

  const sendKot = useCallback(
    async (table: string, isTakeaway: boolean, rawItems: KotLineItem[]): Promise<Kot> => {
      const items = rawItems
        .filter((i) => i.qty > 0)
        .slice(0, 40)
        .map((i) => ({
          dishId: cleanId(i.dishId),
          name: cleanText(i.name, 80),
          price: cleanNumber(i.price, 0, 1000000),
          qty: Math.round(cleanNumber(i.qty, 1, 999, 1)),
          ...(i.note ? { note: cleanText(i.note, 80) } : {}),
        }));

      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
      const kotNo = state.settings.nextKotNo;
      const dateKey = getDateKey();
      const kot: Kot = {
        id: generateId('kot'),
        ownerId,
        kotNo,
        table: cleanText(table, 40, 'T1'),
        isTakeaway,
        status: 'pending',
        items,
        subtotal,
        createdAtMs: Date.now(),
        dateKey,
      };

      // Deduct recipe ingredients + accumulate daily usage logs
      const dishMap = new Map(state.dishes.map((d) => [d.id, d]));
      const usageDelta = new Map<string, number>();
      for (const li of items) {
        const dish = dishMap.get(li.dishId);
        if (!dish) continue;
        for (const r of dish.recipe) {
          usageDelta.set(
            r.ingredientId,
            (usageDelta.get(r.ingredientId) ?? 0) + r.qtyBase * li.qty,
          );
        }
      }

      const nextIngredients = state.ingredients.map((ing) => {
        const deltaBase = usageDelta.get(ing.id);
        if (!deltaBase) return ing;
        const remainBase = Math.max(0, stockToBase(ing.stock, ing.unit) - deltaBase);
        const nextStock = Math.round(baseToStock(remainBase, ing.unit) * 1000) / 1000;
        return { ...ing, stock: nextStock };
      });

      const nextUsageLogs = [...state.usageLogs];
      const updatedUsageDocs: UsageLog[] = [];
      usageDelta.forEach((deltaBase, ingredientId) => {
        if (deltaBase <= 0) return;
        const docId = `${dateKey}_${ingredientId}`;
        const existingIdx = nextUsageLogs.findIndex((u) => u.id === docId);
        if (existingIdx >= 0) {
          const updated = {
            ...nextUsageLogs[existingIdx],
            amountBase: nextUsageLogs[existingIdx].amountBase + deltaBase,
          };
          nextUsageLogs[existingIdx] = updated;
          updatedUsageDocs.push(updated);
        } else {
          const created: UsageLog = {
            id: docId,
            ownerId,
            ingredientId,
            dateKey,
            amountBase: deltaBase,
          };
          nextUsageLogs.push(created);
          updatedUsageDocs.push(created);
        }
      });

      const nextSettings: RestaurantSettings = {
        ...state.settings,
        nextKotNo: kotNo + 1,
      };

      commitState((prev) => ({
        ...prev,
        settings: nextSettings,
        kots: [kot, ...prev.kots],
        ingredients: nextIngredients,
        usageLogs: nextUsageLogs,
      }));

      if (isCloud) {
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'restaurants', ownerId, 'kots', kot.id), {
            ...kot,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'restaurants', ownerId), {
            nextKotNo: nextSettings.nextKotNo,
            updatedAt: serverTimestamp(),
          });
          for (const ing of nextIngredients) {
            if (!usageDelta.has(ing.id)) continue;
            batch.update(doc(db, 'restaurants', ownerId, 'ingredients', ing.id), {
              stock: ing.stock,
              updatedAt: serverTimestamp(),
            });
          }
          for (const ul of updatedUsageDocs) {
            batch.set(doc(db, 'restaurants', ownerId, 'usageLogs', ul.id), {
              ...ul,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `restaurants/${ownerId}/kots/${kot.id}`);
        }
      }

      showToast(`KOT #${kotNo} sent to kitchen`);
      return kot;
    },
    [commitState, isCloud, ownerId, showToast, state.dishes, state.ingredients, state.settings, state.usageLogs],
  );

  const markKotReady = useCallback(
    async (kotId: string) => {
      const readyAtMs = Date.now();
      commitState((prev) => ({
        ...prev,
        kots: prev.kots.map((k) =>
          k.id === kotId ? { ...k, status: 'ready', readyAtMs } : k,
        ),
      }));
      if (isCloud) {
        const path = `restaurants/${ownerId}/kots/${kotId}`;
        try {
          await updateDoc(doc(db, 'restaurants', ownerId, 'kots', kotId), {
            status: 'ready',
            readyAtMs,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      }
      showToast('Order marked ready');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const settleBill = useCallback(
    async (
      table: string,
      isTakeaway: boolean,
      discountPctRaw: number,
      paymentMode: PaymentMode,
    ): Promise<Bill> => {
      const activeKots = state.kots.filter(
        (k) => k.table === table && k.isTakeaway === isTakeaway && k.status !== 'billed',
      );
      const mergedMap = new Map<string, KotLineItem>();
      for (const k of activeKots) {
        for (const li of k.items) {
          const prev = mergedMap.get(li.dishId);
          if (prev) prev.qty += li.qty;
          else mergedMap.set(li.dishId, { ...li });
        }
      }
      const items = Array.from(mergedMap.values()).slice(0, 60);
      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
      const discountPct = cleanNumber(discountPctRaw, 0, 100, 0);
      const discountAmt = Math.round(subtotal * (discountPct / 100) * 100) / 100;
      const taxableAmt = Math.max(0, Math.round((subtotal - discountAmt) * 100) / 100);
      const gstRate = state.settings.gstRate;
      const halfTax = Math.round(taxableAmt * (gstRate / 200) * 100) / 100;
      const total = Math.round((taxableAmt + halfTax * 2) * 100) / 100;

      const now = new Date();
      const billNo = state.settings.nextBillNo;
      const bill: Bill = {
        id: generateId('bill'),
        ownerId,
        billNo,
        table: cleanText(table, 40),
        isTakeaway,
        items,
        subtotal,
        discountPct,
        discountAmt,
        taxableAmt,
        gstRate,
        cgst: halfTax,
        sgst: halfTax,
        total,
        paymentMode: cleanPaymentMode(paymentMode),
        dateKey: getDateKey(now),
        hour: now.getHours(),
        createdAtMs: now.getTime(),
      };

      const nextSettings = { ...state.settings, nextBillNo: billNo + 1 };
      const kotIds = new Set(activeKots.map((k) => k.id));

      commitState((prev) => ({
        ...prev,
        settings: nextSettings,
        bills: [bill, ...prev.bills],
        kots: prev.kots.map((k) =>
          kotIds.has(k.id) ? { ...k, status: 'billed', billId: bill.id } : k,
        ),
      }));

      if (isCloud) {
        try {
          const batch = writeBatch(db);
          batch.set(doc(db, 'restaurants', ownerId, 'bills', bill.id), {
            ...bill,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'restaurants', ownerId), {
            nextBillNo: nextSettings.nextBillNo,
            updatedAt: serverTimestamp(),
          });
          for (const k of activeKots) {
            batch.update(doc(db, 'restaurants', ownerId, 'kots', k.id), {
              status: 'billed',
              billId: bill.id,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `restaurants/${ownerId}/bills/${bill.id}`);
        }
      }

      showToast(`Bill #${billNo} saved · Table freed`);
      return bill;
    },
    [commitState, isCloud, ownerId, showToast, state.kots, state.settings],
  );

  const saveIngredient = useCallback(
    async (raw: Omit<Ingredient, 'ownerId'>) => {
      const ing: Ingredient = {
        id: cleanId(raw.id, generateId('ing')),
        ownerId,
        name: cleanText(raw.name, 80, 'Ingredient'),
        unit: cleanUnit(raw.unit),
        stock: cleanNumber(raw.stock, 0, 10000000, 0),
        minStock: cleanNumber(raw.minStock, 0, 10000000, 0),
      };
      commitState((prev) => {
        const exists = prev.ingredients.some((i) => i.id === ing.id);
        return {
          ...prev,
          ingredients: exists
            ? prev.ingredients.map((i) => (i.id === ing.id ? ing : i))
            : [...prev.ingredients, ing],
        };
      });
      if (isCloud) {
        const path = `restaurants/${ownerId}/ingredients/${ing.id}`;
        try {
          await setDoc(doc(db, 'restaurants', ownerId, 'ingredients', ing.id), {
            ...ing,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
      showToast('Ingredient saved');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const deleteIngredient = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        ingredients: prev.ingredients.filter((i) => i.id !== id),
      }));
      if (isCloud) {
        const path = `restaurants/${ownerId}/ingredients/${id}`;
        try {
          await deleteDoc(doc(db, 'restaurants', ownerId, 'ingredients', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
      showToast('Ingredient deleted');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const saveDish = useCallback(
    async (raw: Omit<Dish, 'ownerId'>) => {
      const dish: Dish = {
        id: cleanId(raw.id, generateId('dish')),
        ownerId,
        name: cleanText(raw.name, 80, 'Dish'),
        price: cleanNumber(raw.price, 0, 1000000, 0),
        category: cleanText(raw.category, 40, 'Mains'),
        available: Boolean(raw.available),
        ...(raw.imageKey ? { imageKey: cleanText(raw.imageKey, 60) } : {}),
        recipe: raw.recipe.slice(0, 30).map((r) => ({
          ingredientId: cleanId(r.ingredientId),
          qtyBase: cleanNumber(r.qtyBase, 0, 1000000, 0),
        })),
      };
      commitState((prev) => {
        const exists = prev.dishes.some((d) => d.id === dish.id);
        return {
          ...prev,
          dishes: exists
            ? prev.dishes.map((d) => (d.id === dish.id ? dish : d))
            : [...prev.dishes, dish],
        };
      });
      if (isCloud) {
        const path = `restaurants/${ownerId}/dishes/${dish.id}`;
        try {
          await setDoc(doc(db, 'restaurants', ownerId, 'dishes', dish.id), {
            ...dish,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
      showToast('Dish saved');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const deleteDish = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        dishes: prev.dishes.filter((d) => d.id !== id),
      }));
      if (isCloud) {
        const path = `restaurants/${ownerId}/dishes/${id}`;
        try {
          await deleteDoc(doc(db, 'restaurants', ownerId, 'dishes', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
      showToast('Dish deleted');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const saveStaff = useCallback(
    async (raw: Omit<StaffMember, 'ownerId'>) => {
      const member: StaffMember = {
        id: cleanId(raw.id, generateId('st')),
        ownerId,
        name: cleanText(raw.name, 80, 'Staff'),
        role: cleanRole(raw.role),
        monthlySalary: cleanNumber(raw.monthlySalary, 0, 10000000, 0),
        whatsapp: cleanPhone(raw.whatsapp),
        active: Boolean(raw.active),
      };
      commitState((prev) => {
        const exists = prev.staff.some((s) => s.id === member.id);
        return {
          ...prev,
          staff: exists
            ? prev.staff.map((s) => (s.id === member.id ? member : s))
            : [...prev.staff, member],
        };
      });
      if (isCloud) {
        const path = `restaurants/${ownerId}/staff/${member.id}`;
        try {
          await setDoc(doc(db, 'restaurants', ownerId, 'staff', member.id), {
            ...member,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
      showToast('Team member saved');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const deleteStaff = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        staff: prev.staff.filter((s) => s.id !== id),
      }));
      if (isCloud) {
        const path = `restaurants/${ownerId}/staff/${id}`;
        try {
          await deleteDoc(doc(db, 'restaurants', ownerId, 'staff', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
      showToast('Team member removed');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const setAttendance = useCallback(
    async (staffId: string, dateKey: string, status: AttendanceStatus) => {
      const safeDate = cleanDateKey(dateKey, getDateKey());
      const monthKey = safeDate.slice(0, 7);
      const id = `${safeDate}_${cleanId(staffId)}`;
      const rec: AttendanceRecord = {
        id,
        ownerId,
        staffId: cleanId(staffId),
        dateKey: safeDate,
        monthKey,
        status: cleanAttendance(status),
      };
      commitState((prev) => {
        const exists = prev.attendance.some((a) => a.id === id);
        return {
          ...prev,
          attendance: exists
            ? prev.attendance.map((a) => (a.id === id ? rec : a))
            : [...prev.attendance, rec],
        };
      });
      if (isCloud) {
        const path = `restaurants/${ownerId}/attendance/${id}`;
        try {
          await setDoc(doc(db, 'restaurants', ownerId, 'attendance', id), {
            ...rec,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
    },
    [commitState, isCloud, ownerId],
  );

  const addLeave = useCallback(
    async (raw: Omit<LeaveEntry, 'id' | 'ownerId'>) => {
      const entry: LeaveEntry = {
        id: generateId('lv'),
        ownerId,
        dateKey: cleanDateKey(raw.dateKey, getDateKey()),
        staffId: cleanId(raw.staffId),
        staffName: cleanText(raw.staffName, 80, 'Staff'),
        coverName: cleanText(raw.coverName, 80),
        reason: cleanText(raw.reason, 160),
      };
      commitState((prev) => ({
        ...prev,
        leaves: [...prev.leaves, entry],
      }));
      // Also mirror as 'leave' attendance for that date so payroll calculates it cleanly
      await setAttendance(entry.staffId, entry.dateKey, 'leave');
      if (isCloud) {
        const path = `restaurants/${ownerId}/leaves/${entry.id}`;
        try {
          await setDoc(doc(db, 'restaurants', ownerId, 'leaves', entry.id), {
            ...entry,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
      showToast('Leave added to calendar');
    },
    [commitState, isCloud, ownerId, setAttendance, showToast],
  );

  const deleteLeave = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        leaves: prev.leaves.filter((l) => l.id !== id),
      }));
      if (isCloud) {
        const path = `restaurants/${ownerId}/leaves/${id}`;
        try {
          await deleteDoc(doc(db, 'restaurants', ownerId, 'leaves', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
      showToast('Leave removed');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const addAdvance = useCallback(
    async (raw: Omit<SalaryAdvance, 'id' | 'ownerId'>) => {
      const dateKey = cleanDateKey(raw.dateKey, getDateKey());
      const adv: SalaryAdvance = {
        id: generateId('adv'),
        ownerId,
        staffId: cleanId(raw.staffId),
        monthKey: cleanMonthKey(raw.monthKey, dateKey.slice(0, 7)),
        amount: cleanNumber(raw.amount, 1, 10000000, 1),
        dateKey,
        note: cleanText(raw.note, 120),
      };
      commitState((prev) => ({
        ...prev,
        advances: [...prev.advances, adv],
      }));
      if (isCloud) {
        const path = `restaurants/${ownerId}/advances/${adv.id}`;
        try {
          await setDoc(doc(db, 'restaurants', ownerId, 'advances', adv.id), {
            ...adv,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      }
      showToast('Salary advance recorded');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  const deleteAdvance = useCallback(
    async (id: string) => {
      commitState((prev) => ({
        ...prev,
        advances: prev.advances.filter((a) => a.id !== id),
      }));
      if (isCloud) {
        const path = `restaurants/${ownerId}/advances/${id}`;
        try {
          await deleteDoc(doc(db, 'restaurants', ownerId, 'advances', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
      }
      showToast('Advance deleted');
    },
    [commitState, isCloud, ownerId, showToast],
  );

  // ---------- Strictly Sanitized Public QR Menu ----------
  const buildPublicMenuPayload = useCallback((): PublicMenuPayload => {
    return {
      restaurantName: cleanText(state.settings.name, 80, 'Restro Desk'),
      whatsapp: cleanPhone(state.settings.ownerWhatsapp),
      dishes: state.dishes
        .filter((d) => d.available)
        .slice(0, 200)
        .map((d) => ({
          id: cleanId(d.id),
          name: cleanText(d.name, 80),
          price: cleanNumber(d.price, 0, 1000000),
          category: cleanText(d.category, 40, 'Menu'),
          ...(d.imageKey ? { imageKey: cleanText(d.imageKey, 60) } : {}),
        })),
    };
  }, [state.dishes, state.settings.name, state.settings.ownerWhatsapp]);

  const publishPublicMenu = useCallback(async () => {
    if (!isCloud) {
      showToast('Sign in with Google to publish live QR menus');
      return;
    }
    const payload = buildPublicMenuPayload();
    const path = `publicMenus/${ownerId}`;
    try {
      await setDoc(doc(db, 'publicMenus', ownerId), {
        restaurantName: payload.restaurantName,
        whatsapp: payload.whatsapp,
        dishes: payload.dishes,
        updatedAt: serverTimestamp(),
      });
      await updateSettings({ publicMenuPublished: true });
      showToast('Live QR menu published');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }, [buildPublicMenuPayload, isCloud, ownerId, showToast, updateSettings]);

  // ---------- Sample, Backup, Restore, Wipe ----------
  const syncFullStateToCloud = useCallback(
    async (next: AppState) => {
      if (!isCloud) return;
      const batch = writeBatch(db);
      batch.set(doc(db, 'restaurants', ownerId), {
        ...next.settings,
        ownerId,
        updatedAt: serverTimestamp(),
      });
      const pushCol = <T extends { id: string }>(name: string, list: T[]) => {
        for (const item of list.slice(0, 40)) {
          batch.set(doc(db, 'restaurants', ownerId, name, item.id), {
            ...item,
            ownerId,
            updatedAt: serverTimestamp(),
          });
        }
      };
      pushCol('ingredients', next.ingredients);
      pushCol('usageLogs', next.usageLogs);
      pushCol('dishes', next.dishes);
      pushCol('kots', next.kots);
      pushCol('bills', next.bills);
      pushCol('staff', next.staff);
      pushCol('attendance', next.attendance);
      pushCol('leaves', next.leaves);
      pushCol('advances', next.advances);
      await batch.commit();
    },
    [isCloud, ownerId],
  );

  const loadSampleData = useCallback(async () => {
    const sample = createSampleState(ownerId);
    commitState(() => sample);
    if (isCloud) {
      await syncFullStateToCloud(sample);
    }
    showToast('Sample restaurant data loaded');
  }, [commitState, isCloud, ownerId, showToast, syncFullStateToCloud]);

  const exportBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        app: 'Restro Desk',
        exportedAt: new Date().toISOString(),
        data: state,
      },
      null,
      2,
    );
  }, [state]);

  const restoreBackupState = useCallback(
    async (nextRaw: AppState) => {
      const cleaned = sanitizeAppState(nextRaw, ownerId);
      commitState(() => cleaned);
      if (isCloud) {
        await syncFullStateToCloud(cleaned);
      }
      showToast('Backup restored successfully');
    },
    [commitState, isCloud, ownerId, showToast, syncFullStateToCloud],
  );

  const wipeAllData = useCallback(async () => {
    const fresh = createEmptyState(ownerId);
    commitState(() => fresh);
    if (isCloud) {
      const subNames = [
        'ingredients',
        'usageLogs',
        'dishes',
        'kots',
        'bills',
        'staff',
        'attendance',
        'leaves',
        'advances',
      ];
      const batch = writeBatch(db);
      for (const s of subNames) {
        const list = (state as unknown as Record<string, Array<{ id: string }>>)[s] ?? [];
        for (const item of list.slice(0, 45)) {
          batch.delete(doc(db, 'restaurants', ownerId, s, item.id));
        }
      }
      batch.set(doc(db, 'restaurants', ownerId), {
        ...fresh.settings,
        ownerId,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      localStorage.removeItem(LOCAL_PLAIN_KEY);
      localStorage.removeItem(LOCAL_VAULT_KEY);
      vaultPasswordRef.current = null;
      setHasVaultLock(false);
      setIsVaultLocked(false);
    }
    showToast('All restaurant data deleted');
  }, [commitState, isCloud, ownerId, showToast, state]);

  const value = useMemo<StoreContextValue>(
    () => ({
      authReady,
      user,
      mode,
      loadingData,
      syncError,
      state,
      hasVaultLock,
      isVaultLocked,
      toast,
      showToast,
      signInWithGoogle,
      enterLocalDemo,
      signOutUser,
      unlockVault,
      enableVaultPassword,
      disableVaultPassword,
      updateSettings,
      sendKot,
      markKotReady,
      settleBill,
      saveIngredient,
      deleteIngredient,
      saveDish,
      deleteDish,
      saveStaff,
      deleteStaff,
      setAttendance,
      addLeave,
      deleteLeave,
      addAdvance,
      deleteAdvance,
      buildPublicMenuPayload,
      publishPublicMenu,
      loadSampleData,
      exportBackupJson,
      restoreBackupState,
      wipeAllData,
    }),
    [
      authReady,
      user,
      mode,
      loadingData,
      syncError,
      state,
      hasVaultLock,
      isVaultLocked,
      toast,
      showToast,
      signInWithGoogle,
      enterLocalDemo,
      signOutUser,
      unlockVault,
      enableVaultPassword,
      disableVaultPassword,
      updateSettings,
      sendKot,
      markKotReady,
      settleBill,
      saveIngredient,
      deleteIngredient,
      saveDish,
      deleteDish,
      saveStaff,
      deleteStaff,
      setAttendance,
      addLeave,
      deleteLeave,
      addAdvance,
      deleteAdvance,
      buildPublicMenuPayload,
      publishPublicMenu,
      loadSampleData,
      exportBackupJson,
      restoreBackupState,
      wipeAllData,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
