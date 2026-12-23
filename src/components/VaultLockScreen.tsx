import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { clearLockout, getLockoutState, recordFailedUnlock } from '../lib/crypto';

interface VaultLockScreenProps {
  onUnlock: (password: string) => Promise<boolean>;
}

export const VaultLockScreen: React.FC<VaultLockScreenProps> = ({ onUnlock }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(0);

  useEffect(() => {
    const update = () => {
      const lo = getLockoutState();
      const rem = Math.max(0, Math.ceil((lo.lockedUntilMs - Date.now()) / 1000));
      setWaitSeconds(rem);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (waitSeconds > 0 || busy || !password) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await onUnlock(password);
      if (ok) {
        clearLockout();
        setPassword('');
      } else {
        const next = recordFailedUnlock();
        const rem = Math.max(0, Math.ceil((next.lockedUntilMs - Date.now()) / 1000));
        setWaitSeconds(rem);
        setError(
          rem > 0
            ? `Wrong password. Locked for ${rem}s.`
            : `Wrong password (${next.failedAttempts} of 5 attempts before lockout).`,
        );
      }
    } catch {
      const next = recordFailedUnlock();
      const rem = Math.max(0, Math.ceil((next.lockedUntilMs - Date.now()) / 1000));
      setWaitSeconds(rem);
      setError(
        rem > 0
          ? `Wrong password. Too many tries — wait ${rem}s.`
          : `Wrong password (${next.failedAttempts}/5 tries).`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="aurora-canvas flex items-center justify-center p-6">
      <form
        onSubmit={handleSubmit}
        className="glass-surface-strong rounded-3xl w-full max-w-sm p-7 shadow-2xl"
      >
        <div className="w-12 h-12 rounded-2xl bg-lime-400/15 text-lime-300 flex items-center justify-center mb-5">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="text-xl font-semibold text-zinc-100">Unlock Restro Desk</h1>
        <p className="text-sm text-zinc-400 mt-1.5">
          Enter your admin password to decrypt local restaurant data.
        </p>

        <div className="mt-5">
          <label htmlFor="vault-pw" className="block text-xs font-medium text-zinc-300 mb-1.5">
            Admin password
          </label>
          <input
            id="vault-pw"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={waitSeconds > 0 || busy}
            placeholder="Enter password"
            className="w-full min-h-[44px] rounded-xl bg-white/[0.05] border border-white/10 px-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-lime-400 focus:outline-none disabled:opacity-50"
          />
        </div>

        {error && <p className="text-xs text-rose-400 mt-3">{error}</p>}
        {waitSeconds > 0 && (
          <p className="text-xs text-amber-300 mt-2 tabular-nums">
            Retry available in {waitSeconds}s
          </p>
        )}

        <button
          type="submit"
          disabled={waitSeconds > 0 || busy || !password}
          className="mt-5 w-full min-h-[46px] rounded-xl bg-lime-400 text-zinc-950 font-semibold text-sm hover:bg-lime-300 disabled:opacity-40 transition"
        >
          {busy ? 'Decrypting...' : waitSeconds > 0 ? `Wait ${waitSeconds}s` : 'Unlock'}
        </button>
      </form>
    </div>
  );
};
