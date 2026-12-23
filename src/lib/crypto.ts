// Web Crypto Vault: PBKDF2 (SHA-256, 310,000 iterations, random 16-byte salt)
// -> AES-GCM 256-bit encryption with a fresh random 12-byte IV on every save.
// Never stores the plaintext password anywhere.

const PBKDF2_ITERATIONS = 310000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string; // base64
  iv: string; // base64
  ct: string; // base64
}

export interface LockoutState {
  failedAttempts: number;
  lockedUntilMs: number;
}

const LOCKOUT_KEY = 'restrodesk_vault_lockout';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptPayload(payload: unknown, password: string): Promise<EncryptedEnvelope> {
  const saltBuf = new ArrayBuffer(SALT_BYTES);
  const salt = new Uint8Array(saltBuf);
  crypto.getRandomValues(salt);

  const ivBuf = new ArrayBuffer(IV_BYTES);
  const iv = new Uint8Array(ivBuf);
  crypto.getRandomValues(iv);

  const key = await deriveKey(password, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

  return {
    v: 1,
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ctBuf)),
  };
}

export async function decryptPayload<T>(envelope: EncryptedEnvelope, password: string): Promise<T> {
  if (
    !envelope ||
    envelope.v !== 1 ||
    envelope.alg !== 'AES-GCM' ||
    typeof envelope.salt !== 'string' ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.ct !== 'string'
  ) {
    throw new Error('Invalid encrypted vault format');
  }
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const key = await deriveKey(password, salt);
  const ptBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
  const decoded = new TextDecoder().decode(ptBuf);
  return JSON.parse(decoded) as T;
}

export function isEncryptedEnvelope(val: unknown): val is EncryptedEnvelope {
  if (!val || typeof val !== 'object') return false;
  const o = val as Record<string, unknown>;
  return (
    o.v === 1 &&
    o.alg === 'AES-GCM' &&
    typeof o.salt === 'string' &&
    typeof o.iv === 'string' &&
    typeof o.ct === 'string'
  );
}

export function getLockoutState(): LockoutState {
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      failedAttempts: typeof parsed.failedAttempts === 'number' ? parsed.failedAttempts : 0,
      lockedUntilMs: typeof parsed.lockedUntilMs === 'number' ? parsed.lockedUntilMs : 0,
    };
  } catch {
    return { failedAttempts: 0, lockedUntilMs: 0 };
  }
}

export function recordFailedUnlock(): LockoutState {
  const prev = getLockoutState();
  const nextAttempts = prev.failedAttempts + 1;
  let lockedUntilMs = prev.lockedUntilMs;
  if (nextAttempts >= 5) {
    // 30s on 5th try, doubling for every additional failure (30, 60, 120, ...)
    const power = Math.min(nextAttempts - 5, 6);
    const delaySec = 30 * Math.pow(2, power);
    lockedUntilMs = Date.now() + delaySec * 1000;
  }
  const next = { failedAttempts: nextAttempts, lockedUntilMs };
  localStorage.setItem(LOCKOUT_KEY, JSON.stringify(next));
  return next;
}

export function clearLockout(): void {
  localStorage.removeItem(LOCKOUT_KEY);
}
