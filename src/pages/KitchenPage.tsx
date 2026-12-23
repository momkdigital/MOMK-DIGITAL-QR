import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock } from 'lucide-react';
import { useStore } from '../lib/store';

export const KitchenPage: React.FC = () => {
  const { state, markKotReady } = useStore();
  const [filter, setFilter] = useState<'pending' | 'ready'>('pending');
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, []);

  const list = useMemo(
    () =>
      state.kots
        .filter((k) => k.status === filter)
        .sort((a, b) => a.createdAtMs - b.createdAtMs),
    [state.kots, filter],
  );

  const pendingCount = state.kots.filter((k) => k.status === 'pending').length;
  const readyCount = state.kots.filter((k) => k.status === 'ready').length;

  return (
    <div className="space-y-6 animate-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-zinc-100">Kitchen screen</h1>
          <p className="text-sm text-zinc-400 mt-1 tabular-nums">
            {pendingCount} pending · {readyCount} ready to serve
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-surface">
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              filter === 'pending'
                ? 'bg-lime-400 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Pending ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('ready')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              filter === 'ready'
                ? 'bg-emerald-400 text-zinc-950'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Ready ({readyCount})
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="glass-surface rounded-3xl p-10 text-center">
          <p className="text-base font-medium text-zinc-200">
            {filter === 'pending' ? 'All caught up in the kitchen' : 'No ready tickets waiting'}
          </p>
          <p className="text-sm text-zinc-400 mt-1">
            {filter === 'pending'
              ? 'New KOTs sent from Tables will appear here immediately.'
              : 'Mark pending tickets ready when dishes leave the pass.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((kot) => {
            const waitMins = Math.max(0, Math.floor((now - kot.createdAtMs) / 60000));
            const isUrgent = filter === 'pending' && waitMins >= 15;
            return (
              <article
                key={kot.id}
                className={`glass-surface rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                  isUrgent ? 'border-rose-400/50 bg-rose-500/[0.05]' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                    <div>
                      <p className="font-mono text-xs text-lime-300">KOT #{kot.kotNo}</p>
                      <h2 className="text-xl font-bold text-zinc-100 mt-0.5">{kot.table}</h2>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-medium ${
                        isUrgent
                          ? 'text-rose-300'
                          : filter === 'ready'
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {waitMins} min
                    </span>
                  </div>

                  <ul className="mt-4 space-y-2.5">
                    {kot.items.map((item, idx) => (
                      <li key={`${item.dishId}_${idx}`} className="flex items-start justify-between gap-3">
                        <span className="text-sm text-zinc-100 font-medium">{item.name}</span>
                        <span className="font-mono tabular-nums text-sm font-bold text-lime-300 shrink-0">
                          ×{item.qty}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {filter === 'pending' ? (
                  <button
                    type="button"
                    onClick={() => void markKotReady(kot.id)}
                    className="w-full min-h-[46px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-lime-300 transition"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Mark ready
                  </button>
                ) : (
                  <p className="text-xs font-medium text-emerald-300 text-center py-2">
                    Ready for pickup
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
