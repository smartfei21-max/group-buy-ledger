import type { LedgerAppState } from './types';

export const PRODUCTION_STORAGE_KEY = 'ledger_app_state';
export const E2E_SANDBOX_STORAGE_KEY = 'ledger_e2e_sandbox_state';

export function createEmptyState(): LedgerAppState {
  return {
    groupOrders: [],
    nutritionLogs: [],
  };
}

/**
 * Automatically switches to the isolated E2E sandbox key when pre-seeded by tests,
 * keeping production user data completely untouched.
 */
export function resolveStorageKey(): string {
  if (typeof window === 'undefined') return PRODUCTION_STORAGE_KEY;
  try {
    if (window.localStorage.getItem(E2E_SANDBOX_STORAGE_KEY) !== null) {
      return E2E_SANDBOX_STORAGE_KEY;
    }
  } catch {
    return PRODUCTION_STORAGE_KEY;
  }
  return PRODUCTION_STORAGE_KEY;
}

export function sanitizeState(raw: unknown): LedgerAppState {
  if (!raw || typeof raw !== 'object') {
    return createEmptyState();
  }
  const record = raw as Partial<LedgerAppState>;
  const groupOrders = Array.isArray(record.groupOrders)
    ? record.groupOrders.filter((o) => o && typeof o === 'object' && Array.isArray(o.items))
    : [];
  const nutritionLogs = Array.isArray(record.nutritionLogs)
    ? record.nutritionLogs.filter((l) => l && typeof l === 'object' && typeof l.date === 'string' && Array.isArray(l.entries))
    : [];
  return { groupOrders, nutritionLogs };
}

export function loadStateFromStorage(storageKey = resolveStorageKey()): LedgerAppState {
  if (typeof window === 'undefined') return createEmptyState();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return createEmptyState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    return createEmptyState();
  }
}

export function saveStateToStorage(state: LedgerAppState, storageKey = resolveStorageKey()): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
