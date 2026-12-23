import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  ChefHat,
  LayoutGrid,
  Package,
  Settings,
  Users,
} from 'lucide-react';
import type { AppRoute } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { VaultLockScreen } from './components/VaultLockScreen';
import { cleanId, cleanText } from './lib/sanitize';
import { StoreProvider, useStore } from './lib/store';
import { BillPage } from './pages/BillPage';
import { EntryPage } from './pages/EntryPage';
import { GuestMenuPage } from './pages/GuestMenuPage';
import { KitchenPage } from './pages/KitchenPage';
import { OrderPage } from './pages/OrderPage';
import { ReportPage } from './pages/ReportPage';
import { SettingsPage } from './pages/SettingsPage';
import { StaffPage } from './pages/StaffPage';
import { StockPage } from './pages/StockPage';
import { TablesPage } from './pages/TablesPage';

function parseGuestQrParams(): { tableName: string; restaurantId: string | null } | null {
  if (typeof window === 'undefined') return null;

  // Check hash first (#t=T1&r=ownerUid)
  const rawHash = window.location.hash.replace(/^#/, '');
  if (rawHash && (rawHash.startsWith('t=') || rawHash.includes('&t=') || rawHash.includes('?t='))) {
    const queryPart = rawHash.includes('?') ? rawHash.slice(rawHash.indexOf('?') + 1) : rawHash;
    const params = new URLSearchParams(queryPart);
    const t = params.get('t');
    if (t) {
      const r = params.get('r');
      return {
        tableName: cleanText(t, 32, 'Table 1'),
        restaurantId: r ? cleanId(r, '') || null : null,
      };
    }
  }

  // Also check search query (?t=T1&r=ownerUid)
  const searchParams = new URLSearchParams(window.location.search);
  const qt = searchParams.get('t');
  if (qt) {
    const qr = searchParams.get('r');
    return {
      tableName: cleanText(qt, 32, 'Table 1'),
      restaurantId: qr ? cleanId(qr, '') || null : null,
    };
  }

  return null;
}

function parseAppRouteFromHash(): AppRoute {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash === 'kitchen') return { page: 'kitchen' };
  if (hash === 'stock') return { page: 'stock' };
  if (hash === 'staff') return { page: 'staff' };
  if (hash === 'report') return { page: 'report' };
  if (hash === 'settings') return { page: 'settings' };
  if (hash.startsWith('order/')) {
    const raw = decodeURIComponent(hash.slice(6));
    const isTakeaway = raw.startsWith('takeaway:');
    const table = cleanText(isTakeaway ? raw.slice(9) : raw, 32, 'T1');
    return { page: 'order', table, isTakeaway };
  }
  if (hash.startsWith('bill/')) {
    const raw = decodeURIComponent(hash.slice(5));
    const isTakeaway = raw.startsWith('takeaway:');
    const table = cleanText(isTakeaway ? raw.slice(9) : raw, 32, 'T1');
    return { page: 'bill', table, isTakeaway };
  }
  return { page: 'tables' };
}

function routeToHash(route: AppRoute): string {
  switch (route.page) {
    case 'tables':
      return '#/tables';
    case 'kitchen':
      return '#/kitchen';
    case 'stock':
      return '#/stock';
    case 'staff':
      return '#/staff';
    case 'report':
      return '#/report';
    case 'settings':
      return '#/settings';
    case 'order':
      return `#/order/${encodeURIComponent((route.isTakeaway ? 'takeaway:' : '') + route.table)}`;
    case 'bill':
      return `#/bill/${encodeURIComponent((route.isTakeaway ? 'takeaway:' : '') + route.table)}`;
  }
}

const StaffShell: React.FC = () => {
  const {
    authReady,
    mode,
    loadingData,
    syncError,
    state,
    isVaultLocked,
    toast,
    signInWithGoogle,
    enterLocalDemo,
    unlockVault,
  } = useStore();

  const [route, setRoute] = useState<AppRoute>(() => parseAppRouteFromHash());

  useEffect(() => {
    const onHashChange = () => setRoute(parseAppRouteFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = (next: AppRoute) => {
    window.location.hash = routeToHash(next);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (isVaultLocked) {
    return <VaultLockScreen onUnlock={unlockVault} />;
  }

  if (!authReady) {
    return (
      <div className="aurora-canvas flex items-center justify-center">
        <p className="text-sm text-zinc-400">Loading Restro Desk...</p>
      </div>
    );
  }

  if (mode === 'none') {
    return (
      <EntryPage
        onGoogleSignIn={signInWithGoogle}
        onLocalDemo={enterLocalDemo}
      />
    );
  }

  const pendingKotCount = state.kots.filter((k) => k.status === 'pending').length;

  const tabs: Array<{
    id: 'tables' | 'kitchen' | 'stock' | 'staff' | 'report';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'tables', label: 'Tables', icon: LayoutGrid },
    { id: 'kitchen', label: 'Kitchen', icon: ChefHat },
    { id: 'stock', label: 'Stock', icon: Package },
    { id: 'staff', label: 'Staff', icon: Users },
    { id: 'report', label: 'Report', icon: BarChart3 },
  ];

  const activeNavKey =
    route.page === 'order' || route.page === 'bill' ? 'tables' : route.page;

  return (
    <div className="aurora-canvas pb-24">
      {/* Clean 3-zone Top Bar */}
      <header className="no-print sticky top-0 z-30 glass-surface-strong border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => navigate({ page: 'tables' })}
            className="text-base sm:text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
          >
            {state.settings.name || 'Restro Desk'}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate({ page: tab.id })}
                className={`whitespace-nowrap shrink-0 transition py-1 border-b-2 ${
                  activeNavKey === tab.id
                    ? 'text-lime-300 border-lime-400'
                    : 'text-zinc-400 border-transparent hover:text-zinc-100'
                }`}
              >
                {tab.label}
                {tab.id === 'kitchen' && pendingKotCount > 0 ? ` (${pendingKotCount})` : ''}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={() => navigate({ page: 'settings' })}
            aria-label="Open settings"
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition ${
              route.page === 'settings'
                ? 'bg-lime-400 text-zinc-950 font-semibold'
                : 'bg-white/[0.06] border border-white/10 text-zinc-200 hover:bg-white/10'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Main Isolated Page Canvas */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {syncError && (
          <div className="mb-5 rounded-2xl bg-rose-500/10 border border-rose-400/30 px-4 py-3 text-sm text-rose-200">
            {syncError}
          </div>
        )}

        {loadingData ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="glass-surface rounded-2xl h-36 animate-pulse" />
            ))}
          </div>
        ) : route.page === 'tables' ? (
          <TablesPage onNavigate={navigate} />
        ) : route.page === 'order' ? (
          <OrderPage
            table={route.table}
            isTakeaway={route.isTakeaway}
            onNavigate={navigate}
          />
        ) : route.page === 'kitchen' ? (
          <KitchenPage />
        ) : route.page === 'stock' ? (
          <StockPage />
        ) : route.page === 'staff' ? (
          <StaffPage />
        ) : route.page === 'bill' ? (
          <BillPage
            table={route.table}
            isTakeaway={route.isTakeaway}
            onNavigate={navigate}
          />
        ) : route.page === 'report' ? (
          <ReportPage />
        ) : (
          <SettingsPage />
        )}
      </main>

      {/* Floating Glass Bottom Tab Bar (Mobile-first thumb zone, visible cleanly everywhere) */}
      <nav
        aria-label="Primary navigation"
        className="no-print md:hidden fixed bottom-3 left-3 right-3 z-40 glass-surface-strong rounded-2xl shadow-2xl border border-white/10"
      >
        <div className="grid grid-cols-5 items-center h-16 px-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeNavKey === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigate({ page: tab.id })}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition ${
                  active ? 'text-lime-300' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium whitespace-nowrap">{tab.label}</span>
                {tab.id === 'kitchen' && pendingKotCount > 0 && (
                  <span className="absolute top-1.5 right-3 font-mono text-[9px] font-bold bg-lime-400 text-zinc-950 rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                    {pendingKotCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast feedback */}
      {toast && (
        <div className="no-print fixed bottom-22 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl bg-zinc-900/95 border border-lime-400/35 text-sm font-medium text-lime-200 shadow-2xl whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
};

export default function App() {
  const [guestQr, setGuestQr] = useState<{ tableName: string; restaurantId: string | null } | null>(
    () => parseGuestQrParams(),
  );

  useEffect(() => {
    const syncQr = () => setGuestQr(parseGuestQrParams());
    window.addEventListener('hashchange', syncQr);
    return () => window.removeEventListener('hashchange', syncQr);
  }, []);

  // STRICT ISOLATION: If opened via QR (#t=TABLE or ?t=TABLE), render ONLY GuestMenuPage!
  if (guestQr) {
    return (
      <ErrorBoundary>
        <GuestMenuPage
          tableName={guestQr.tableName}
          restaurantId={guestQr.restaurantId}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <StoreProvider>
        <StaffShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
