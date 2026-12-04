// Pure login-form helpers (no React Native imports, so they are unit-testable).
// Contract: backend POST /auth/login (Prompt 2A) — see docs/auth/PROMPT2_PIN_AUTH.md.

export type CredentialMode = 'pin' | 'password';

export const PIN_LENGTH = 6;

/** Keep digits only and cap at six. Used while typing in PIN mode. */
export function sanitizePin(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, PIN_LENGTH);
}

/** PINs are digits-only; administrator passwords must be preserved byte-for-byte. */
export function normalizeLoginSecret(mode: CredentialMode, raw: string): string {
  return mode === 'pin' ? sanitizePin(raw) : raw;
}

/**
 * Client-side shape check only. The server is the authority on PIN rules
 * (including trivial-PIN rejection) and on which role an account has.
 * Returns an error message, or null when the form may be submitted.
 */
export function validateLoginInput(mode: CredentialMode, username: string, secret: string, unified = false): string | null {
  if (!username.trim()) return mode === 'pin' ? 'Enter your username and six-digit PIN.' : 'Enter your username and password.';
  if (!secret) return mode === 'pin' ? 'Enter your username and six-digit PIN.' : 'Enter your username and password.';
  if (!unified && mode === 'pin' && !new RegExp(`^\\d{${PIN_LENGTH}}// Pure login-form helpers (no React Native imports, so they are unit-testable).
// Contract: backend POST /auth/login (Prompt 2A) — see docs/auth/PROMPT2_PIN_AUTH.md.

export type CredentialMode = 'pin' | 'password';

export const PIN_LENGTH = 6;

/** Keep digits only and cap at six. Used while typing in PIN mode. */
export function sanitizePin(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, PIN_LENGTH);
}

/** PINs are digits-only; administrator passwords must be preserved byte-for-byte. */
export function normalizeLoginSecret(mode: CredentialMode, raw: string): string {
  return mode === 'pin' ? sanitizePin(raw) : raw;
}

/**
 * Client-side shape check only. The server is the authority on PIN rules
 * (including trivial-PIN rejection) and on which role an account has.
 * Returns an error message, or null when the form may be submitted.
 */
export function validateLoginInput(mode: CredentialMode, username: string, secret: string, unified = false): string | null {
  if (!username.trim()) return mode === 'pin' ? 'Enter your username and six-digit PIN.' : 'Enter your username and password.';
  if (!secret) return mode === 'pin' ? 'Enter your username and six-digit PIN.' : 'Enter your username and password.';
).test(secret)) return 'Your PIN is exactly six digits.';
  return null;
}

export const GENERIC_LOGIN_FAILURE = 'Incorrect username or PIN.';
/** Backend reply code when a username is shared by teachers at several schools and no school was chosen. */
export const SCHOOL_REQUIRED_CODE = 'SCHOOL_REQUIRED';
export const SCHOOL_REQUIRED_FALLBACK =
  'More than one school uses this username. Select your school from the list and sign in again.';
export const SCHOOL_LIST_FAILURE =
  'Could not load the school list. Teachers need it to sign in; check your connection and tap Retry.';

export interface LoginSchool { code: string; name: string }

/**
 * Validate GET /auth/login-schools. Anything that is not a well-formed
 * { schools: [{ code, name }] } yields an empty list; the picker never invents schools.
 */
export function parseLoginSchools(data: unknown): LoginSchool[] {
  const list = (data as { schools?: unknown } | null | undefined)?.schools;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: LoginSchool[] = [];
  for (const item of list) {
    const code = typeof item?.code === 'string' ? item.code.trim() : '';
    if (!code || seen.has(code)) continue;
    seen.add(code);
    out.push({ code, name: typeof item?.name === 'string' && item.name.trim() ? item.name.trim() : code });
  }
  return out;
}
export const NETWORK_FAILURE =
  'Could not reach the server — check your connection, or it may just be starting back up after a period of inactivity (can take up to a minute). The first login on a device needs this to succeed; once signed in, you can keep working offline.';

/**
 * Turn a failed login into a message that never reveals whether a username
 * exists. The server already returns one generic 401 for unknown username and
 * wrong credential; for any other 401 we also force the generic text. 403
 * (pending, deactivated, access ended), 429 (throttled) and 503 messages come
 * from the server only after the credential was verified or because of
 * throttling, so they are shown as sent.
 */
export function loginErrorMessage(e: any): string {
  const res = e?.response;
  if (!res) return NETWORK_FAILURE;
  if (res.status === 401) return GENERIC_LOGIN_FAILURE;
  if (res.status === 409 && res.data?.code === SCHOOL_REQUIRED_CODE) {
    return typeof res.data?.error === 'string' && res.data.error ? res.data.error : SCHOOL_REQUIRED_FALLBACK;
  }
  const serverMessage = typeof res.data?.error === 'string' ? res.data.error : '';
  if (res.status === 403 || res.status === 429 || res.status === 503) {
    return serverMessage || GENERIC_LOGIN_FAILURE;
  }
  return GENERIC_LOGIN_FAILURE;
}

/** Device id format accepted by the backend: /^[A-Za-z0-9_-]{16,64}$/ */
export function isValidDeviceId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(value);
}

/** Random 32-char id. A risk signal for throttling only — never proof of identity. */
export function generateDeviceId(random: () => number = Math.random): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const cryptoObj: any = (globalThis as any).crypto;
  let out = '';
  if (cryptoObj?.getRandomValues) {
    const bytes = new Uint8Array(32);
    cryptoObj.getRandomValues(bytes);
    for (const b of bytes) out += alphabet[b % alphabet.length];
  } else {
    for (let i = 0; i < 32; i++) out += alphabet[Math.floor(random() * alphabet.length)];
  }
  return out;
}
