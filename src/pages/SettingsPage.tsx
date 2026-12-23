import React, { useMemo, useRef, useState } from 'react';
import {
  Cloud,
  Download,
  Lock,
  LogOut,
  Printer,
  QrCode,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppState, GstRate } from '../types';
import {
  ALLOWED_GST_RATES,
  isValidAdminPassword,
} from '../lib/sanitize';
import { sanitizeAppState, useStore } from '../lib/store';
import { QrCodeSvg } from '../components/QrCodeSvg';
import { PWAInstallButton } from '../components/PWAInstallButton';

const MAX_BACKUP_BYTES = 15 * 1024 * 1024; // 15 MB strict cap

export const SettingsPage: React.FC = () => {
  const {
    user,
    mode,
    state,
    hasVaultLock,
    updateSettings,
    buildPublicMenuPayload,
    publishPublicMenu,
    enableVaultPassword,
    disableVaultPassword,
    exportBackupJson,
    restoreBackupState,
    wipeAllData,
    signOutUser,
    signInWithGoogle,
    showToast,
  } = useStore();

  const [name, setName] = useState(state.settings.name);
  const [address, setAddress] = useState(state.settings.address);
  const [gstin, setGstin] = useState(state.settings.gstin);
  const [gstRate, setGstRate] = useState<GstRate>(state.settings.gstRate);
  const [ownerWhatsapp, setOwnerWhatsapp] = useState(state.settings.ownerWhatsapp);
  const [paidLeave, setPaidLeave] = useState(String(state.settings.paidLeavePerMonth));
  const [tablesCsv, setTablesCsv] = useState(state.settings.tables.join(', '));

  const [showQrModal, setShowQrModal] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);

  const [pendingRestore, setPendingRestore] = useState<AppState | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const qrOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const qrUrls = useMemo(() => {
    return state.settings.tables.map((t) => {
      const params = new URLSearchParams();
      params.set('t', t);
      if (mode === 'cloud' && user?.uid) params.set('r', user.uid);
      return { table: t, url: `${qrOrigin}/#${params.toString()}` };
    });
  }, [mode, qrOrigin, state.settings.tables, user?.uid]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const tables = tablesCsv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 60);
    await updateSettings({
      name,
      address,
      gstin,
      gstRate,
      ownerWhatsapp,
      paidLeavePerMonth: Number(paidLeave) || 2,
      tables: tables.length > 0 ? tables : ['T1', 'T2', 'T3', 'T4'],
    });
  };

  const handleDownloadMenuJson = () => {
    const payload = buildPublicMenuPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'menu.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('menu.json downloaded');
  };

  const handleDownloadBackup = () => {
    const json = exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `restro-desk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Backup downloaded — keep it private!');
  };

  const handlePickRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      showToast('Backup refused: file exceeds 15 MB limit');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: unknown };
      const rawData = parsed.data ?? parsed;
      const cleaned = sanitizeAppState(rawData, user?.uid ?? 'local');
      setPendingRestore(cleaned);
    } catch {
      showToast('Could not read backup JSON file');
    }
  };

  const handleEnableVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (!isValidAdminPassword(pwInput)) {
      setPwError('Use at least 8 characters with both letters and numbers.');
      return;
    }
    await enableVaultPassword(pwInput);
    setPwInput('');
  };

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-100">Settings</h1>
          <p className="text-sm text-zinc-400 mt-1">
            {mode === 'cloud' && user
              ? `Cloud sync active · ${user.email}`
              : 'Local workspace mode (browser storage)'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton />
          {mode !== 'cloud' ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="min-h-[42px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold inline-flex items-center gap-2 hover:bg-lime-300 transition whitespace-nowrap shrink-0"
            >
              <Cloud className="w-4 h-4" />
              Connect Firebase
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="min-h-[42px] px-4 rounded-xl glass-surface text-zinc-300 text-sm font-medium inline-flex items-center gap-2 hover:text-white transition whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          )}
        </div>
      </div>

      {/* Restaurant Profile */}
      <form onSubmit={(e) => void handleSaveProfile(e)} className="no-print glass-surface rounded-3xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-zinc-100">Restaurant details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Restaurant name</label>
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Owner WhatsApp</label>
            <input
              maxLength={20}
              value={ownerWhatsapp}
              onChange={(e) => setOwnerWhatsapp(e.target.value)}
              placeholder="919876543210"
              className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 font-mono"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs text-zinc-400 block mb-1">Address</label>
            <input
              maxLength={220}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400 block mb-1">GSTIN</label>
            <input
              maxLength={20}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-zinc-400 block mb-1">GST rate</label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value) as GstRate)}
                className="w-full min-h-[44px] rounded-xl bg-zinc-900 border border-white/10 px-3 text-sm text-zinc-100 font-mono"
              >
                {ALLOWED_GST_RATES.map((r) => (
                  <option key={r} value={r}>
                    {r}%
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1">Paid leaves/mo</label>
              <input
                type="number"
                min="0"
                max="15"
                value={paidLeave}
                onChange={(e) => setPaidLeave(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3 text-sm text-zinc-100 font-mono tabular-nums"
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs text-zinc-400 block mb-1">Tables (comma separated)</label>
            <input
              value={tablesCsv}
              onChange={(e) => setTablesCsv(e.target.value)}
              placeholder="T1, T2, T3, T4"
              className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 font-mono"
            />
          </div>
        </div>

        <button
          type="submit"
          className="min-h-[44px] px-6 rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 transition"
        >
          Save settings
        </button>
      </form>

      {/* Isolated Table QR Menu */}
      <section className="no-print glass-surface rounded-3xl p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-lime-300" />
              Table QR menu
            </h2>
            <p className="text-xs text-zinc-400 mt-1 max-w-xl">
              Scanning a table QR code opens ONLY the isolated guest menu page — guests never see bills, stock, staff, or admin controls.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {mode === 'cloud' && (
            <button
              type="button"
              onClick={() => void publishPublicMenu()}
              className="min-h-[44px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 transition"
            >
              Publish live QR menu
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowQrModal((v) => !v)}
            className="min-h-[44px] px-4 rounded-xl bg-white/10 border border-white/15 text-zinc-100 text-sm font-medium hover:bg-white/15 transition"
          >
            {showQrModal ? 'Hide table QR codes' : 'Create / print table QR codes'}
          </button>
          <button
            type="button"
            onClick={handleDownloadMenuJson}
            className="min-h-[44px] px-4 rounded-xl glass-surface text-zinc-200 text-sm font-medium inline-flex items-center gap-2 hover:bg-white/10 transition"
          >
            <Download className="w-4 h-4" />
            Download menu.json
          </button>
        </div>
      </section>

      {showQrModal && (
        <section className="glass-surface rounded-3xl p-6 space-y-4">
          <div className="no-print flex items-center justify-between">
            <h3 className="text-base font-semibold text-zinc-100">Printable table QR cards</h3>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[40px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-lime-300 transition"
            >
              <Printer className="w-4 h-4" />
              Print all QR codes
            </button>
          </div>
          <div className="print-qr-sheet grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {qrUrls.map(({ table, url }) => (
              <div
                key={table}
                className="print-qr-card rounded-2xl bg-white text-zinc-950 p-4 flex flex-col items-center text-center"
              >
                <p className="text-xs font-medium text-zinc-600">{state.settings.name}</p>
                <p className="text-lg font-bold mt-0.5 mb-3">Table {table}</p>
                <QrCodeSvg value={url} size={156} className="w-36 h-36" />
                <p className="text-[10px] text-zinc-500 mt-2">Scan to view menu</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Security Vault Password */}
      <section className="no-print glass-surface rounded-3xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-zinc-100 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-lime-300" />
          Admin password lock
        </h2>
        <p className="text-xs text-zinc-400 max-w-xl leading-relaxed">
          Encrypts local restaurant data with Web Crypto PBKDF2 (SHA-256, 310,000 iterations) and AES-GCM 256-bit encryption using a fresh IV on every save. Your password is never stored anywhere.
        </p>

        {hasVaultLock ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-300">
              <Lock className="w-4 h-4" />
              Vault encryption enabled
            </span>
            <button
              type="button"
              onClick={() => void disableVaultPassword()}
              className="min-h-[40px] px-4 rounded-xl bg-white/10 text-xs font-medium text-zinc-200 hover:bg-white/15"
            >
              Remove password lock
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleEnableVault(e)} className="flex flex-col sm:flex-row gap-3 max-w-md">
            <input
              type="password"
              autoComplete="new-password"
              value={pwInput}
              onChange={(e) => setPwInput(e.target.value)}
              placeholder="Min 8 chars (letters + numbers)"
              className="flex-1 min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-lime-400 text-zinc-950 text-sm font-semibold hover:bg-lime-300 whitespace-nowrap shrink-0"
            >
              Enable lock
            </button>
          </form>
        )}
        {pwError && <p className="text-xs text-rose-400">{pwError}</p>}
      </section>

      {/* Backup & Restore */}
      <section className="no-print glass-surface rounded-3xl p-6 space-y-4">
        <h2 className="text-lg font-semibold text-zinc-100">Backup & restore</h2>
        <p className="text-xs text-amber-300/90">
          Warning: backups contain private staff salaries, phone numbers, and sales records. Store them safely.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="min-h-[44px] px-4 rounded-xl glass-surface text-zinc-100 text-sm font-medium inline-flex items-center gap-2 hover:bg-white/10 transition"
          >
            <Download className="w-4 h-4" />
            Download backup JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl glass-surface text-zinc-100 text-sm font-medium inline-flex items-center gap-2 hover:bg-white/10 transition"
          >
            <Upload className="w-4 h-4" />
            Restore backup
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handlePickRestoreFile(e)}
            className="hidden"
          />
        </div>

        {pendingRestore && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-4 space-y-3">
            <p className="text-sm font-semibold text-amber-200">Confirm restore</p>
            <p className="text-xs text-zinc-300 tabular-nums">
              {pendingRestore.dishes.length} dishes · {pendingRestore.ingredients.length} ingredients ·{' '}
              {pendingRestore.bills.length} bills · {pendingRestore.staff.length} staff members.
              This will replace your current workspace.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await restoreBackupState(pendingRestore);
                  setPendingRestore(null);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-lime-400 text-zinc-950 text-xs font-semibold"
              >
                Confirm replace
              </button>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="min-h-[40px] px-4 rounded-xl bg-white/10 text-zinc-200 text-xs font-medium"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Danger Zone: Delete All Data */}
      <section className="no-print glass-surface rounded-3xl p-6 space-y-3 border-rose-500/25">
        <h2 className="text-base font-semibold text-rose-300 flex items-center gap-2">
          <Trash2 className="w-4 h-4" />
          Delete all data
        </h2>
        {deleteStep === 0 && (
          <button
            type="button"
            onClick={() => setDeleteStep(1)}
            className="min-h-[42px] px-4 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-300 text-xs font-semibold hover:bg-rose-500/25 transition"
          >
            Delete all restaurant data
          </button>
        )}
        {deleteStep === 1 && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-300">
              Are you sure? This permanently erases bills, KOTs, ingredients, dishes, and staff records.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteStep(2)}
                className="min-h-[40px] px-4 rounded-xl bg-rose-500 text-white text-xs font-semibold"
              >
                Yes, continue
              </button>
              <button
                type="button"
                onClick={() => setDeleteStep(0)}
                className="min-h-[40px] px-4 rounded-xl bg-white/10 text-zinc-200 text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {deleteStep === 2 && (
          <div className="space-y-3 max-w-sm">
            <p className="text-xs text-rose-300">Type DELETE to confirm permanent erasure:</p>
            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full min-h-[42px] rounded-xl bg-white/[0.05] border border-rose-400/40 px-3 text-sm font-mono text-zinc-100"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={deleteConfirmText !== 'DELETE'}
                onClick={async () => {
                  await wipeAllData();
                  setDeleteConfirmText('');
                  setDeleteStep(0);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-rose-500 text-white text-xs font-semibold disabled:opacity-40"
              >
                Permanently delete
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteConfirmText('');
                  setDeleteStep(0);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-white/10 text-zinc-200 text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
