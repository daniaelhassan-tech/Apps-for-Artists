/*
 * Shared MMKV-backed sync key-value store. Used by `persistence.ts` (per-mode
 * game state) and `activePalette.ts` (player-state active palette). One
 * backend instance per process, lazily instantiated on first access.
 *
 * Native (iOS / Android): react-native-mmkv, sub-millisecond synchronous reads.
 * Web / test environments: in-memory Map fallback — state does not survive a
 * process restart, which is fine for `pnpm demo` and vitest.
 */

export interface SyncKVStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  delete(key: string): void;
}

let backendInstance: SyncKVStore | null = null;

export function getBackend(): SyncKVStore {
  if (backendInstance != null) return backendInstance;

  // Lazy require so vitest and web environments don't crash when
  // react-native-mmkv (a native module) isn't resolvable.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mmkv = require('react-native-mmkv');
    if (mmkv?.MMKV != null) {
      const instance = new mmkv.MMKV({ id: 'gameshell' });
      backendInstance = {
        getString: (k) => instance.getString(k),
        set: (k, v) => instance.set(k, v),
        delete: (k) => instance.delete(k),
      };
      return backendInstance;
    }
  } catch {
    // fall through to in-memory
  }

  const map = new Map<string, string>();
  backendInstance = {
    getString: (k) => map.get(k),
    set: (k, v) => {
      map.set(k, v);
    },
    delete: (k) => {
      map.delete(k);
    },
  };
  return backendInstance;
}

/** Test-only: swap the storage backend. Resets to lazy default if `null`. */
export function __setBackendForTesting(b: SyncKVStore | null): void {
  backendInstance = b;
}
