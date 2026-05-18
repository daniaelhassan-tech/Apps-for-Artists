/*
 * MMKV-backed save layer for game-mode state.
 *
 * API: synchronous load / save / clear, keyed by modeId. Schema-versioned
 * so future state-shape changes can be migrated or wiped without breaking
 * older installs.
 *
 * Native (iOS / Android): backed by react-native-mmkv, sub-millisecond
 * synchronous reads. Web / test environments: graceful fallback to an
 * in-memory Map (state does not survive a process restart, which is fine
 * for `pnpm demo` and vitest — neither needs persistence semantics).
 *
 * Each persisted blob is wrapped in a `PersistedEnvelope` that carries
 * the schema version. On read, if the version doesn't match `CURRENT_VERSION`,
 * the slot is wiped — modes that want migration should explicitly bump
 * their own internal schema and version-check on hydrate.
 */

const STORAGE_PREFIX = 'gameshell.mode.';
const CURRENT_VERSION = 1;

interface PersistedEnvelope<T> {
  v: number;
  data: T;
}

interface SyncKVStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  delete(key: string): void;
}

let backendInstance: SyncKVStore | null = null;

function getBackend(): SyncKVStore {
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

  // In-memory fallback. Survives within one process. Good enough for
  // tests, the staging web demo, and any environment without native modules.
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

function keyFor(modeId: string): string {
  return `${STORAGE_PREFIX}${modeId}`;
}

/** Load persisted state for a mode. Returns null when nothing is stored or schema mismatches. */
export function loadState<T>(modeId: string): T | null {
  const raw = getBackend().getString(keyFor(modeId));
  if (raw == null) return null;
  try {
    const parsed = JSON.parse(raw) as PersistedEnvelope<T>;
    if (parsed?.v !== CURRENT_VERSION) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

/** Persist state for a mode. Synchronous; safe to call from every onStateChange. */
export function saveState<T>(modeId: string, state: T): void {
  const envelope: PersistedEnvelope<T> = { v: CURRENT_VERSION, data: state };
  getBackend().set(keyFor(modeId), JSON.stringify(envelope));
}

/** Wipe persisted state for a mode. Used when a player resets a save. */
export function clearState(modeId: string): void {
  getBackend().delete(keyFor(modeId));
}

/** Test-only: swap the storage backend. Resets to lazy default if `null`. */
export function __setBackendForTesting(b: SyncKVStore | null): void {
  backendInstance = b;
}
