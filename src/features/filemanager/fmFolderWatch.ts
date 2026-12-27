/**
 * Live folder watching over WebSocket (`/ws/watch`) for active File Manager panes.
 *
 * Uses non-recursive `fs.watch(dir)` (safe across macOS, Linux, and Windows) with
 * reference-counted OS watchers shared across clients, up to 4 active directories
 * per client, `.fm-*` / `.DS_Store` noise filtering, and 250ms per-directory coalescing.
 */
import * as fs from "fs";
import { promises as fsp } from "fs";
import * as nodePath from "path";
import {
  absolutePath,
  pathApi,
  type FmContext,
  type FmHandler,
} from "./fmCore";

/** Maximum number of active directory paths each WebSocket client may watch. */
export const MAX_WATCH_DIRS_PER_CLIENT = 4;
/** Debounce window in milliseconds for coalescing filesystem events per directory. */
export const WATCH_DEBOUNCE_MS = 250;
/** Maximum accepted JSON message byte/char length from `/ws/watch` clients. */
export const MAX_WATCH_MESSAGE_BYTES = 16 * 1024;

/** Minimal WebSocket send/close surface implemented by Bun ServerWebSocket and test doubles. */
export interface WatchPeer {
  send(text: string): void;
  close?(code?: number, reason?: string): void;
}

/** WebSocket upgrade payload stored on `ws.data` for `/ws/watch` connections. */
export interface WatchSocketData {
  kind: "watch";
  client?: WatchClient;
}

/** Connected `/ws/watch` client handle managed by {@link FolderWatchHub}. */
export interface WatchClient {
  readonly paths: ReadonlySet<string>;
  readonly peer: WatchPeer;
  seq: number;
  closed: boolean;
}

/** Live folder watch hub returned by {@link createWatchHub}. */
export interface FolderWatchHub {
  attach(peer: WatchPeer): WatchClient;
  handleMessage(client: WatchClient, raw: string): Promise<void>;
  detach(client: WatchClient): void;
  activeWatchers(): number;
  watchedPaths(): string[];
  closeAll(): void;
}

interface DirWatcherEntry {
  dir: string;
  watcher: fs.FSWatcher;
  clients: Set<WatchClient>;
  timer: ReturnType<typeof setTimeout> | null;
}

const hubsByCtx = new WeakMap<FmContext, FolderWatchHub>();

/** Returns true when a watcher event filename is temporary or OS metadata noise. */
export function isIgnoredWatchFilename(
  filename: string | Buffer | null | undefined,
): boolean {
  if (!filename) return false;
  const normalized = String(filename).replace(/\\/g, "/");
  const base = normalized.split("/").pop() ?? "";
  if (!base) return false;
  if (base === ".DS_Store" || base === "Thumbs.db" || base === "desktop.ini") {
    return true;
  }
  return base.startsWith(".fm-");
}

function sendJson(peer: WatchPeer, payload: Record<string, unknown>): void {
  try {
    peer.send(JSON.stringify(payload));
  } catch {
    // Peer already closed or unreachable.
  }
}

/** Creates and registers a live folder watch hub for `ctx`. */
export function createWatchHub(ctx: FmContext): FolderWatchHub {
  const existing = hubsByCtx.get(ctx);
  if (existing) return existing;

  const entries = new Map<string, DirWatcherEntry>();
  const clients = new Set<WatchClient>();
  let disposed = false;

  const removeClientFromDir = (client: WatchClient, dir: string): void => {
    const entry = entries.get(dir);
    if (!entry) return;
    entry.clients.delete(client);
    if (entry.clients.size === 0) {
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      entries.delete(dir);
      try {
        entry.watcher.close();
      } catch {
        // Already closed.
      }
    }
  };

  const scheduleChange = (entry: DirWatcherEntry): void => {
    if (disposed || entry.clients.size === 0) return;
    if (entry.timer) clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      entry.timer = null;
      if (disposed || entry.clients.size === 0) return;
      const msg = JSON.stringify({
        type: "changed",
        path: entry.dir,
        ts: Date.now(),
      });
      for (const client of entry.clients) {
        if (client.closed) continue;
        try {
          client.peer.send(msg);
        } catch {
          // Ignore send errors on closing sockets.
        }
      }
    }, WATCH_DEBOUNCE_MS);
    entry.timer.unref?.();
  };

  const ensureDirWatcher = (dir: string): DirWatcherEntry | null => {
    const current = entries.get(dir);
    if (current) return current;
    let watcher: fs.FSWatcher;
    try {
      watcher = fs.watch(dir, { recursive: false }, (_event, filename) => {
        if (isIgnoredWatchFilename(filename)) return;
        const active = entries.get(dir);
        if (active) scheduleChange(active);
      });
    } catch {
      return null;
    }
    const entry: DirWatcherEntry = {
      dir,
      watcher,
      clients: new Set(),
      timer: null,
    };
    watcher.on("error", () => {
      if (entry.timer) {
        clearTimeout(entry.timer);
        entry.timer = null;
      }
      if (entries.get(dir) === entry) {
        entries.delete(dir);
      }
      for (const client of entry.clients) {
        (client.paths as Set<string>).delete(dir);
      }
      entry.clients.clear();
      try {
        watcher.close();
      } catch {
        // Already closed.
      }
    });
    entries.set(dir, entry);
    return entry;
  };

  const applySubscription = async (
    client: WatchClient,
    rawPaths: unknown[],
  ): Promise<void> => {
    const mySeq = ++client.seq;
    const p = pathApi(ctx);
    const resolved: string[] = [];
    const seen = new Set<string>();
    for (const raw of rawPaths) {
      if (resolved.length >= MAX_WATCH_DIRS_PER_CLIENT) break;
      if (typeof raw !== "string" || !raw.trim()) continue;
      let abs: string;
      try {
        abs = p.normalize(absolutePath(ctx, raw));
      } catch {
        continue;
      }
      if (seen.has(abs)) continue;
      const st = await fsp.stat(abs).catch(() => null);
      if (!st?.isDirectory()) continue;
      seen.add(abs);
      resolved.push(abs);
    }
    if (disposed || client.closed || client.seq !== mySeq) return;

    const nextSet = new Set(resolved);
    const clientPaths = client.paths as Set<string>;
    for (const oldDir of [...clientPaths]) {
      if (!nextSet.has(oldDir)) {
        clientPaths.delete(oldDir);
        removeClientFromDir(client, oldDir);
      }
    }
    const active: string[] = [];
    for (const dir of resolved) {
      const entry = ensureDirWatcher(dir);
      if (!entry) continue;
      entry.clients.add(client);
      clientPaths.add(dir);
      active.push(nodePath.normalize(dir));
    }
    sendJson(client.peer, { type: "subscribed", paths: active });
  };

  const hub: FolderWatchHub = {
    attach(peer) {
      const client: WatchClient = {
        peer,
        paths: new Set<string>(),
        seq: 0,
        closed: false,
      };
      clients.add(client);
      return client;
    },

    async handleMessage(client, raw) {
      if (disposed || client.closed) return;
      if (typeof raw !== "string" || raw.length > MAX_WATCH_MESSAGE_BYTES) {
        return;
      }
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (!msg || typeof msg !== "object" || Array.isArray(msg)) return;
      if (msg.type === "subscribe") {
        const list = Array.isArray(msg.paths)
          ? msg.paths
          : typeof msg.path === "string"
            ? [msg.path]
            : [];
        await applySubscription(client, list);
      } else if (msg.type === "unsubscribe") {
        client.seq++;
        const clientPaths = client.paths as Set<string>;
        if (Array.isArray(msg.paths)) {
          for (const rawPath of msg.paths) {
            if (typeof rawPath !== "string") continue;
            let abs: string;
            try {
              abs = pathApi(ctx).normalize(absolutePath(ctx, rawPath));
            } catch {
              continue;
            }
            if (clientPaths.delete(abs)) {
              removeClientFromDir(client, abs);
            }
          }
        } else {
          for (const oldDir of [...clientPaths]) {
            clientPaths.delete(oldDir);
            removeClientFromDir(client, oldDir);
          }
        }
        sendJson(client.peer, {
          type: "subscribed",
          paths: [...clientPaths],
        });
      }
    },

    detach(client) {
      if (client.closed) return;
      client.closed = true;
      client.seq++;
      clients.delete(client);
      const clientPaths = client.paths as Set<string>;
      for (const dir of [...clientPaths]) {
        clientPaths.delete(dir);
        removeClientFromDir(client, dir);
      }
    },

    activeWatchers() {
      return entries.size;
    },

    watchedPaths() {
      return [...entries.keys()];
    },

    closeAll() {
      if (disposed) return;
      disposed = true;
      for (const client of [...clients]) {
        client.closed = true;
        client.seq++;
        (client.paths as Set<string>).clear();
        try {
          client.peer.close?.(1000, "Server shutting down.");
        } catch {
          // Ignore close errors.
        }
      }
      clients.clear();
      for (const entry of [...entries.values()]) {
        if (entry.timer) {
          clearTimeout(entry.timer);
          entry.timer = null;
        }
        entry.clients.clear();
        try {
          entry.watcher.close();
        } catch {
          // Already closed.
        }
      }
      entries.clear();
    },
  };

  hubsByCtx.set(ctx, hub);
  ctx.disposers.push(() => hub.closeAll());
  return hub;
}

/** Returns the live folder watch hub attached to `ctx`, if one exists. */
export function getFolderWatchHub(ctx: FmContext): FolderWatchHub | null {
  return hubsByCtx.get(ctx) ?? null;
}

/** JSON API operations exposed for live folder watching. */
export const folderWatchOperations: Record<string, FmHandler> = {
  async "watch/status"(ctx) {
    const hub = hubsByCtx.get(ctx);
    return { activeWatchers: hub ? hub.activeWatchers() : 0 };
  },
};
