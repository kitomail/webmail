/**
 * kitomail: a way back from a settings page opened from a phone sheet (Rules ›
 * Manage rules) to the message and the sheet page it came from.
 */
const KEY = "kito-return";

export interface KitoReturn {
  path: string;
  emailId?: string;
  sub?: string;
  at?: number;
}

/** Only a fresh way back counts: one left over from an hour ago would reopen a sheet out of the blue. */
const MAX_AGE_MS = 10 * 60 * 1000;

export function setKitoReturn(value: KitoReturn): void {
  try { sessionStorage.setItem(KEY, JSON.stringify({ ...value, at: Date.now() })); } catch { /* private mode */ }
}

export function peekKitoReturn(): KitoReturn | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as KitoReturn;
    if (!value.at || Date.now() - value.at > MAX_AGE_MS) { sessionStorage.removeItem(KEY); return null; }
    return value;
  } catch { return null; }
}

export function clearKitoReturn(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* private mode */ }
}
