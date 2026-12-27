/**
 * Unified bounded LRU audio file cache with disk unlink on eviction and
 * `ctx.disposers` cleanup support.
 */
import { rmSync, unlinkSync, promises as fsp } from "fs";
import type { FmContext } from "./fmCore";

/** Base entry shape stored in {@link BoundedAudioCache}. */
export interface AudioCacheEntry {
  absPath: string;
  createdAt?: number;
}

/** Configuration for {@link createBoundedAudioCache}. */
export interface BoundedAudioCacheOptions<T extends AudioCacheEntry> {
  /** Maximum number of entries retained in memory (and on disk). Defaults to 64. */
  maxEntries?: number;
  /** Optional entry lifetime in milliseconds. Expired entries are evicted on lookup. */
  ttlMs?: number;
  /** Optional directory to recursively remove when `dispose()` is called. */
  dir?: string;
  /** Optional hook invoked whenever an entry is evicted, deleted, or disposed. */
  onEvict?: (id: string, entry: T) => void;
  /** Override file deletion (mainly for tests). */
  unlinkFile?: (absPath: string) => void | Promise<void>;
}

/** Public handle returned by {@link createBoundedAudioCache}. */
export interface BoundedAudioCache<T extends AudioCacheEntry> {
  readonly maxEntries: number;
  readonly size: number;
  get(id: string): T | null;
  has(id: string): boolean;
  set(id: string, entry: T): void;
  delete(id: string, removeFile?: boolean): boolean;
  clear(removeFiles?: boolean): void;
  dispose(): void;
  keys(): IterableIterator<string>;
  entries(): IterableIterator<[string, T]>;
  attachDisposer(ctx: FmContext): () => void;
}

function defaultUnlinkAsync(absPath: string): void {
  if (!absPath) return;
  void fsp.unlink(absPath).catch(() => {});
}

function defaultUnlinkSync(absPath: string): void {
  if (!absPath) return;
  try {
    unlinkSync(absPath);
  } catch {}
}

/**
 * Creates an LRU-bounded cache of synthesized audio files that unlinks evicted
 * files from disk and cleans up remaining files when disposed.
 */
export function createBoundedAudioCache<T extends AudioCacheEntry>(
  options: BoundedAudioCacheOptions<T> = {},
): BoundedAudioCache<T> {
  const maxEntries = Math.max(1, Math.floor(options.maxEntries ?? 64));
  const ttlMs =
    typeof options.ttlMs === "number" && options.ttlMs > 0
      ? options.ttlMs
      : undefined;
  const map = new Map<string, T>();
  const attachedContexts = new WeakSet<FmContext>();

  const removeDiskFile = (absPath: string, sync = false) => {
    if (!absPath) return;
    if (options.unlinkFile) {
      try {
        void options.unlinkFile(absPath);
      } catch {}
      return;
    }
    if (sync) {
      defaultUnlinkSync(absPath);
    } else {
      defaultUnlinkAsync(absPath);
    }
  };

  const evictEntry = (
    id: string,
    entry: T,
    removeFile: boolean,
    sync = false,
  ) => {
    if (removeFile) {
      removeDiskFile(entry.absPath, sync);
    }
    if (options.onEvict) {
      try {
        options.onEvict(id, entry);
      } catch {}
    }
  };

  const isExpired = (entry: T): boolean => {
    if (ttlMs === undefined || typeof entry.createdAt !== "number") {
      return false;
    }
    return Date.now() - entry.createdAt > ttlMs;
  };

  const cache: BoundedAudioCache<T> = {
    maxEntries,
    get size() {
      return map.size;
    },
    get(id: string): T | null {
      const key = String(id || "");
      const entry = map.get(key);
      if (!entry) return null;
      if (isExpired(entry)) {
        map.delete(key);
        evictEntry(key, entry, true);
        return null;
      }
      // Refresh LRU position (move to most-recently-used end).
      map.delete(key);
      map.set(key, entry);
      return entry;
    },
    has(id: string): boolean {
      const key = String(id || "");
      const entry = map.get(key);
      if (!entry) return false;
      if (isExpired(entry)) {
        map.delete(key);
        evictEntry(key, entry, true);
        return false;
      }
      return true;
    },
    set(id: string, entry: T): void {
      const key = String(id || "");
      const existing = map.get(key);
      if (existing) {
        map.delete(key);
        if (existing.absPath !== entry.absPath) {
          evictEntry(key, existing, true);
        }
      }
      map.set(key, entry);
      while (map.size > maxEntries) {
        const oldestKey = map.keys().next().value;
        if (oldestKey === undefined) break;
        const oldest = map.get(oldestKey);
        map.delete(oldestKey);
        if (oldest) {
          evictEntry(oldestKey, oldest, true);
        }
      }
    },
    delete(id: string, removeFile = true): boolean {
      const key = String(id || "");
      const entry = map.get(key);
      if (!entry) return false;
      map.delete(key);
      evictEntry(key, entry, removeFile);
      return true;
    },
    clear(removeFiles = true): void {
      const items = [...map.entries()];
      map.clear();
      for (const [id, entry] of items) {
        evictEntry(id, entry, removeFiles);
      }
    },
    dispose(): void {
      const items = [...map.entries()];
      map.clear();
      for (const [id, entry] of items) {
        evictEntry(id, entry, true, true);
      }
      if (options.dir) {
        try {
          rmSync(options.dir, { recursive: true, force: true });
        } catch {}
      }
    },
    keys(): IterableIterator<string> {
      return map.keys();
    },
    entries(): IterableIterator<[string, T]> {
      return map.entries();
    },
    attachDisposer(ctx: FmContext): () => void {
      const disposeFn = () => cache.dispose();
      if (!attachedContexts.has(ctx) && Array.isArray(ctx.disposers)) {
        attachedContexts.add(ctx);
        ctx.disposers.push(disposeFn);
      }
      return disposeFn;
    },
  };

  return cache;
}

/**
 * Inserts `key -> value` into `map` while enforcing an LRU maximum size cap.
 */
export function setBoundedMapEntry<K, V>(
  map: Map<K, V>,
  key: K,
  value: V,
  maxEntries: number,
): void {
  const cap = Math.max(1, Math.floor(maxEntries));
  if (map.has(key)) {
    map.delete(key);
  }
  map.set(key, value);
  while (map.size > cap) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}
