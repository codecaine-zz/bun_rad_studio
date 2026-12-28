/**
 * Looking at things: folder listings, properties, folder sizes, the sidebar places and drives, previews and search.
 * Nothing here changes anything on disk.
 */
import * as fs from "fs";
import { promises as fsp } from "fs";
import * as nodePath from "path";
import { runAsyncSubprocess } from "./fmAsyncSpawn";
import {
  absolutePath,
  assertFolder,
  pathApi,
  tick,
  type FmContext,
} from "./fmCore";
import {
  mediaKindOf,
  thumbnailsAvailable,
  wantsThumbnail,
} from "./fmQuickLook";
import {
  FmError,
  classify,
  describeFsError,
  isDocumentPackageName,
  isHiddenName,
  systemFileManagerName,
} from "./fmPaths";

/** Metadata for a single file, folder, or symbolic link returned in a folder listing or search result. */
export interface Entry {
  name: string;
  path: string;
  isDir: boolean;
  isSymlink: boolean;
  /** A link whose target is missing. */
  broken: boolean;
  size: number;
  mtimeMs: number;
  kind: string;
  icon: string;
  label: string;
  hidden: boolean;
  program: boolean;
  preview: "image" | "text" | null;
  readOnly: boolean;
  /** The twelve permission bits of the item itself; null for a link and on Windows. */
  mode: number | null;
}

/** Maximum number of directory entries returned in a single `listFolder` call before truncating. */
export const MAX_LIST_ENTRIES = 50_000;

const LIST_STAT_CONCURRENCY = 128;
const WALK_DIR_CONCURRENCY = 16;
const FOLDER_SIZE_CONCURRENCY = 6;
const LIST_PACKAGE_STATS_BUDGET_MS = 350;

/**
 * Runs `worker` over `items` using a bounded sliding worker pool while preserving output order.
 */
async function mapConcurrent<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const len = items.length;
  if (len === 0) return [];
  const results = new Array<R>(len);
  const count = Math.max(1, Math.min(limit, len));
  let nextIndex = 0;
  const runWorker = async () => {
    while (true) {
      const idx = nextIndex++;
      if (idx >= len) break;
      results[idx] = await worker(items[idx]!, idx);
    }
  };
  await Promise.all(Array.from({ length: count }, runWorker));
  return results;
}

function buildEntry(
  ctx: FmContext,
  full: string,
  name: string,
  isDir: boolean,
  isSymlink: boolean,
  broken: boolean,
  size: number,
  target: fs.Stats,
  st: fs.Stats,
): Entry {
  const execBit =
    ctx.platform !== "win32" && !isDir && (target.mode & 0o111) !== 0;
  const kind = classify(name, isDir, execBit);
  return {
    name,
    path: full,
    isDir,
    isSymlink,
    broken,
    size,
    mtimeMs: target.mtimeMs,
    kind: kind.kind,
    icon: broken ? "⛓️‍💥" : isSymlink && !isDir ? "🔗" : kind.icon,
    label: broken
      ? "Broken link"
      : isSymlink
        ? `Link to ${kind.label.toLowerCase()}`
        : kind.label,
    hidden: isHiddenName(name, ctx.platform),
    program: kind.program,
    preview: kind.preview,
    readOnly: ctx.platform === "win32" ? (target.mode & 0o200) === 0 : false,
    mode: ctx.platform === "win32" || isSymlink ? null : st.mode & 0o7777,
  };
}

async function resolvePackageSize(
  full: string,
  name: string,
  isDir: boolean,
  pkgDeadline?: number,
): Promise<number | null> {
  if (!isDir || !isDocumentPackageName(name)) return null;
  if (pkgDeadline !== undefined && Date.now() >= pkgDeadline) return null;
  const pkgStats = await folderStats(full, {
    maxEntries: 500,
    timeMs: 120,
  }).catch(() => null);
  return pkgStats ? pkgStats.bytes : null;
}

async function toEntry(
  ctx: FmContext,
  dir: string,
  name: string,
  p: typeof nodePath.posix,
  preStat?: fs.Stats,
  pkgDeadline?: number,
): Promise<Entry | null> {
  const full = p.join(dir, name);
  let st: fs.Stats;
  if (preStat) {
    st = preStat;
  } else {
    try {
      st = await fsp.lstat(full);
    } catch {
      return null; // vanished while listing
    }
  }
  let isDir = st.isDirectory();
  let broken = false;
  let target = st;
  const isSymlink = st.isSymbolicLink();
  if (isSymlink) {
    try {
      target = await fsp.stat(full);
      isDir = target.isDirectory();
    } catch {
      broken = true;
    }
  }
  const pkgSize = await resolvePackageSize(full, name, isDir, pkgDeadline);
  const size = isDir ? (pkgSize ?? 0) : target.size;
  return buildEntry(
    ctx,
    full,
    name,
    isDir,
    isSymlink,
    broken,
    size,
    target,
    st,
  );
}

/**
 * Builds an `Entry` using the file-type already reported by `readdir(..., { withFileTypes: true })`.
 * Live symlinks take a single `stat()` call instead of `lstat()` + `stat()`.
 */
async function toEntryFromDirent(
  ctx: FmContext,
  dir: string,
  d: fs.Dirent,
  p: typeof nodePath.posix,
  pkgDeadline?: number,
): Promise<Entry | null> {
  const name = d.name;
  const full = p.join(dir, name);
  if (d.isSymbolicLink()) {
    try {
      const target = await fsp.stat(full);
      const isDir = target.isDirectory();
      const pkgSize = await resolvePackageSize(full, name, isDir, pkgDeadline);
      const size = isDir ? (pkgSize ?? 0) : target.size;
      return buildEntry(
        ctx,
        full,
        name,
        isDir,
        true,
        false,
        size,
        target,
        target,
      );
    } catch {
      let st: fs.Stats;
      try {
        st = await fsp.lstat(full);
      } catch {
        return null; // vanished while listing
      }
      return buildEntry(ctx, full, name, false, true, true, 0, st, st);
    }
  }
  const knownNonLink =
    d.isFile() ||
    d.isDirectory() ||
    d.isFIFO() ||
    d.isSocket() ||
    d.isBlockDevice() ||
    d.isCharacterDevice();
  if (!knownNonLink) {
    // DT_UNKNOWN on certain network/FUSE filesystems: fall back to lstat-first check.
    return toEntry(ctx, dir, name, p, undefined, pkgDeadline);
  }
  let st: fs.Stats;
  try {
    st = await fsp.lstat(full);
  } catch {
    return null; // vanished while listing
  }
  const isDir = d.isDirectory() || st.isDirectory();
  const pkgSize = await resolvePackageSize(full, name, isDir, pkgDeadline);
  const size = isDir ? (pkgSize ?? 0) : st.size;
  return buildEntry(ctx, full, name, isDir, false, false, size, st, st);
}

/** Result of listing a folder, including its absolute path, parent folder path, entry list, and truncation indicator. */
export interface Listing {
  path: string;
  parent: string | null;
  entries: Entry[];
  total: number;
  truncated: boolean;
}

/** The listing entry for one item (what the file list would show for it), for opening a path from Recent or Favorites. */
export async function entryFor(ctx: FmContext, input: unknown): Promise<Entry> {
  const full = absolutePath(ctx, input);
  const p = pathApi(ctx);
  const name = p.basename(full);
  const dir = p.dirname(full);
  if (dir === full) {
    try {
      const st = await fsp.stat(full);
      if (st.isDirectory()) {
        const kind = classify(full, true, false);
        return {
          name: name || full,
          path: full,
          isDir: true,
          isSymlink: false,
          broken: false,
          size: 0,
          mtimeMs: st.mtimeMs,
          kind: kind.kind,
          icon: kind.icon,
          label: kind.label,
          hidden: false,
          program: false,
          preview: null,
          readOnly: false,
          mode: ctx.platform === "win32" ? null : st.mode & 0o7777,
        };
      }
    } catch {}
  }
  const entry = name && dir !== full ? await toEntry(ctx, dir, name, p) : null;
  if (!entry)
    throw new FmError(
      "NOT_FOUND",
      `"${name || full}" isn't there any more. It may have been moved, renamed or deleted.`,
    );
  return entry;
}

/** Lists the entries inside directory `input`, optionally including hidden dotfiles and system files. */
export async function listFolder(
  ctx: FmContext,
  input: unknown,
  options: { showHidden?: boolean } = {},
): Promise<Listing> {
  const dir = absolutePath(ctx, input);
  const p = pathApi(ctx);
  await assertFolder(dir, "That folder");
  let dirents: fs.Dirent[];
  try {
    dirents = await fsp.readdir(dir, { withFileTypes: true });
  } catch (err) {
    throw new FmError(
      describeFsError(err).code,
      describeFsError(err, "open that folder").message,
    );
  }
  const visible = options.showHidden
    ? dirents
    : dirents.filter((d) => !isHiddenName(d.name, ctx.platform));
  const total = visible.length;
  const slice =
    visible.length > MAX_LIST_ENTRIES
      ? visible.slice(0, MAX_LIST_ENTRIES)
      : visible;
  const pkgDeadline = Date.now() + LIST_PACKAGE_STATS_BUDGET_MS;
  const resolved = await mapConcurrent(slice, LIST_STAT_CONCURRENCY, (d) =>
    toEntryFromDirent(ctx, dir, d, p, pkgDeadline),
  );
  const entries: Entry[] = [];
  for (const e of resolved) if (e) entries.push(e);
  const parent = p.dirname(dir);
  return {
    path: dir,
    parent: parent === dir ? null : parent,
    entries,
    total,
    truncated: total > slice.length,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Sizes and properties
// ---------------------------------------------------------------------------------------------------------------

/** Cumulative byte size, file count, and subfolder count for a directory tree. */
export interface FolderStats {
  bytes: number;
  files: number;
  folders: number;
  /** The count stopped early (too many items or too long); the numbers are a minimum. */
  partial: boolean;
}

/** Adds up a folder without following links. Gives up politely after `maxEntries` items or `timeMs`. */
export async function folderStats(
  root: string,
  limits: { maxEntries?: number; timeMs?: number } = {},
): Promise<FolderStats> {
  const maxEntries = limits.maxEntries ?? 300_000;
  const deadline = Date.now() + (limits.timeMs ?? 8000);
  const stats: FolderStats = { bytes: 0, files: 0, folders: 0, partial: false };
  const stack = [root];
  let seen = 0;
  while (stack.length) {
    if (Date.now() > deadline || seen >= maxEntries) {
      stats.partial = true;
      return stats;
    }
    const wave = stack.splice(
      Math.max(0, stack.length - WALK_DIR_CONCURRENCY),
      WALK_DIR_CONCURRENCY,
    );
    const waveListings = await mapConcurrent(
      wave,
      WALK_DIR_CONCURRENCY,
      async (dir) => {
        try {
          const names = await fsp.readdir(dir, { withFileTypes: true });
          return { dir, names };
        } catch {
          return null; // not readable: skip it
        }
      },
    );
    const pendingFiles: string[] = [];
    let stopped = false;
    for (const item of waveListings) {
      if (!item) continue;
      for (const d of item.names) {
        if (++seen > maxEntries || Date.now() > deadline) {
          stats.partial = true;
          stopped = true;
          break;
        }
        const full = nodePath.join(item.dir, d.name);
        if (d.isSymbolicLink()) {
          stats.files++;
          continue;
        }
        if (d.isDirectory()) {
          stats.folders++;
          stack.push(full);
        } else {
          stats.files++;
          pendingFiles.push(full);
        }
        if (seen % 500 === 0) await tick();
      }
      if (stopped) break;
    }
    if (pendingFiles.length > 0) {
      const statResults = await mapConcurrent(
        pendingFiles,
        LIST_STAT_CONCURRENCY,
        (f) => fsp.lstat(f).catch(() => null),
      );
      for (const st of statResults) if (st) stats.bytes += st.size;
    }
    if (stopped) return stats;
  }
  return stats;
}

/**
 * Calculates total byte size, file count, and subfolder count for up to 200 folders on demand.
 */
export async function calculateFolderSizes(
  ctx: FmContext,
  inputs: unknown,
  limits: {
    maxEntriesPerFolder?: number;
    timeMsPerFolder?: number;
    totalTimeMs?: number;
  } = {},
): Promise<{ sizes: Record<string, FolderStats> }> {
  if (!Array.isArray(inputs) || inputs.length === 0)
    throw new FmError("BAD_REQUEST", "Provide at least one folder path.");
  const paths = inputs.slice(0, 200).map((i) => absolutePath(ctx, i));
  const maxEntries = limits.maxEntriesPerFolder ?? 20_000;
  const timeMs = limits.timeMsPerFolder ?? 2500;
  const totalTimeMs = limits.totalTimeMs ?? 8000;
  const deadline = Date.now() + totalTimeMs;
  const sizes: Record<string, FolderStats> = {};
  await mapConcurrent(paths, FOLDER_SIZE_CONCURRENCY, async (p) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return;
    try {
      const lst = await fsp.lstat(p);
      if (lst.isDirectory()) {
        sizes[p] = await folderStats(p, {
          maxEntries,
          timeMs: Math.min(timeMs, Math.max(50, remaining)),
        });
      }
    } catch {
      // Skip folders that disappeared or cannot be read
    }
  });
  return { sizes };
}

/** Detailed properties summary for one or more selected files and folders (size, counts, timestamps, permissions, symlink target). */
export interface Properties {
  count: number;
  name: string;
  path: string | null;
  location: string | null;
  kind: string;
  isDir: boolean;
  size: number;
  files: number;
  folders: number;
  partial: boolean;
  createdMs: number | null;
  modifiedMs: number | null;
  accessedMs: number | null;
  permissions: string | null;
  readOnly: boolean;
  linkTarget: string | null;
  hidden: boolean;
}

/** Computes aggregated `Properties` (size, file/folder counts, timestamps, permissions) for the paths in `inputs`. */
export async function propertiesOf(
  ctx: FmContext,
  inputs: unknown,
): Promise<Properties> {
  if (!Array.isArray(inputs) || inputs.length === 0)
    throw new FmError("BAD_REQUEST", "Nothing was selected.");
  const paths = inputs.map((i) => absolutePath(ctx, i));
  const p = pathApi(ctx);
  let size = 0;
  let files = 0;
  let folders = 0;
  let partial = false;
  const stats: Array<{ path: string; lst: fs.Stats }> = [];
  const deadline = Date.now() + 8000;
  let firstErr: unknown = null;
  for (const path of paths) {
    let lst: fs.Stats;
    try {
      lst = await fsp.lstat(path);
    } catch (err) {
      if (paths.length === 1) throw err;
      firstErr ??= err;
      partial = true;
      continue;
    }
    stats.push({ path, lst });
    if (lst.isDirectory()) {
      const remaining = Math.max(100, deadline - Date.now());
      const sub = await folderStats(path, {
        timeMs: Math.min(8000, remaining),
      }); // counts what is inside, not the folder itself
      size += sub.bytes;
      files += sub.files;
      folders += sub.folders;
      partial ||= sub.partial;
    } else {
      files++;
      size += lst.size;
    }
  }
  if (stats.length === 0 && firstErr) throw firstErr;
  const first = stats[0]!;
  const single = paths.length === 1;
  let linkTarget: string | null = null;
  let targetStat = first.lst;
  if (single && first.lst.isSymbolicLink()) {
    linkTarget = await fsp.readlink(first.path).catch(() => null);
    targetStat = await fsp.stat(first.path).catch(() => first.lst);
  }
  const isDir = single ? targetStat.isDirectory() : false;
  const name = single
    ? p.basename(first.path) || first.path
    : `${paths.length} items`;
  const sameParent = paths.every((x) => p.dirname(x) === p.dirname(paths[0]!));
  return {
    count: paths.length,
    name,
    path: single ? first.path : null,
    location: sameParent ? p.dirname(paths[0]!) : null,
    kind: single
      ? first.lst.isSymbolicLink()
        ? "Link"
        : classify(name, isDir).label
      : "Several items",
    isDir,
    size,
    files,
    folders: single && !isDir ? 0 : folders,
    partial,
    createdMs: single ? first.lst.birthtimeMs || null : null,
    modifiedMs: single ? first.lst.mtimeMs : null,
    accessedMs: single ? first.lst.atimeMs : null,
    permissions:
      single && ctx.platform !== "win32"
        ? (targetStat.mode & 0o777).toString(8).padStart(3, "0")
        : null,
    readOnly: single ? (targetStat.mode & 0o200) === 0 : false,
    linkTarget,
    hidden: single ? isHiddenName(name, ctx.platform) : false,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Places and drives
// ---------------------------------------------------------------------------------------------------------------

/** Sidebar shortcut or mounted drive entry with optional free/total disk space in bytes. */
export interface Place {
  id: string;
  name: string;
  path: string;
  icon: string;
  freeBytes?: number;
  totalBytes?: number;
}

function isDirectory(path: string): boolean {
  try {
    return fs.statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function diskSpace(
  path: string,
): { freeBytes: number; totalBytes: number } | null {
  try {
    const s = (fs as any).statfsSync(path);
    return {
      freeBytes: Number(s.bavail) * Number(s.bsize),
      totalBytes: Number(s.blocks) * Number(s.bsize),
    };
  } catch {
    return null;
  }
}

/** Linux: folders named in ~/.config/user-dirs.dirs (they may be translated or moved). */
function xdgUserDirs(home: string): Record<string, string> {
  try {
    const text = fs.readFileSync(
      nodePath.join(home, ".config", "user-dirs.dirs"),
      "utf8",
    );
    const out: Record<string, string> = {};
    for (const m of text.matchAll(/^XDG_(\w+)_DIR="([^"]+)"/gm))
      out[m[1]!] = m[2]!.replace(/^\$HOME/, home);
    return out;
  } catch {
    return {};
  }
}

/** macOS: mount points that the system marks `nobrowse` (Recovery, Preboot ...): Finder hides these, so do we. */
export function parseNoBrowseMounts(mountOutput: string): Set<string> {
  const hidden = new Set<string>();
  for (const line of mountOutput.split("\n")) {
    const m = /^.+? on (.+) \(([^)]*)\)\s*$/.exec(line);
    if (
      m &&
      m[2]!
        .split(",")
        .map((o) => o.trim())
        .includes("nobrowse")
    )
      hidden.add(m[1]!);
  }
  return hidden;
}

/** Linux: the places that are really mounted, from /proc/mounts (spaces are written as \040). */
export function parseMountPoints(procMounts: string): Set<string> {
  const points = new Set<string>();
  for (const line of procMounts.split("\n")) {
    const parts = line.split(" ");
    if (parts.length >= 2 && parts[1])
      points.add(parts[1].replace(/\\040/g, " ").replace(/\\011/g, "\t"));
  }
  return points;
}

let cachedNoBrowse: { at: number; set: Set<string> } | null = null;

function readNoBrowse(): Set<string> {
  const now = Date.now();
  if (cachedNoBrowse && now - cachedNoBrowse.at < 5000)
    return cachedNoBrowse.set;
  try {
    const out = Bun.spawnSync(["/sbin/mount"], {
      stdout: "pipe",
      stderr: "ignore",
      timeout: 2000,
    });
    const set =
      out.exitCode === 0
        ? parseNoBrowseMounts(out.stdout.toString())
        : new Set<string>();
    cachedNoBrowse = { at: now, set };
    return set;
  } catch {
    const set = new Set<string>();
    cachedNoBrowse = { at: now, set };
    return set;
  }
}

/** Async, TTL-cached macOS `nobrowse` mount reader powered by {@link runAsyncSubprocess}. */
export async function readNoBrowseAsync(): Promise<Set<string>> {
  const now = Date.now();
  if (cachedNoBrowse && now - cachedNoBrowse.at < 5000)
    return cachedNoBrowse.set;
  try {
    const out = await runAsyncSubprocess(["/sbin/mount"], {
      timeoutMs: 2000,
      maxOutputBytes: 512 * 1024,
      windowsHide: true,
    });
    const set =
      !out.timedOut && out.exitCode === 0
        ? parseNoBrowseMounts(out.stdout)
        : new Set<string>();
    cachedNoBrowse = { at: now, set };
    return set;
  } catch {
    const set = new Set<string>();
    cachedNoBrowse = { at: now, set };
    return set;
  }
}

async function isDirectoryAsync(target: string): Promise<boolean> {
  try {
    return (await fsp.stat(target)).isDirectory();
  } catch {
    return false;
  }
}

async function diskSpaceAsync(
  target: string,
): Promise<{ total: number; free: number } | null> {
  if (typeof fsp.statfs !== "function") return null;
  try {
    const s = await fsp.statfs(target);
    return {
      total: Number(s.blocks) * Number(s.bsize),
      free: Number(s.bavail) * Number(s.bsize),
    };
  } catch {
    return null;
  }
}

const MAC_SYSTEM_VOLUMES = new Set([
  "Recovery",
  "Preboot",
  "VM",
  "Update",
  "xarts",
  "iSCPreboot",
  "Hardware",
]);

/** Discovers standard user folders (`places`) and mounted volumes/drives (`drives`) for the File Manager sidebar. */
export function listPlaces(ctx: FmContext): {
  places: Place[];
  drives: Place[];
  platform: string;
  fileManagerName: string;
  separator: string;
  home: string;
} {
  const p = pathApi(ctx);
  const xdg = ctx.platform === "linux" ? xdgUserDirs(ctx.home) : {};
  const candidates: Array<[string, string, string, string]> = [
    ["home", "Home", ctx.home, "🏠"],
    ["desktop", "Desktop", xdg.DESKTOP ?? p.join(ctx.home, "Desktop"), "🖥️"],
    [
      "documents",
      "Documents",
      xdg.DOCUMENTS ?? p.join(ctx.home, "Documents"),
      "📄",
    ],
    [
      "downloads",
      "Downloads",
      xdg.DOWNLOAD ?? p.join(ctx.home, "Downloads"),
      "⬇️",
    ],
    [
      "pictures",
      "Pictures",
      xdg.PICTURES ?? p.join(ctx.home, "Pictures"),
      "🖼️",
    ],
    ["music", "Music", xdg.MUSIC ?? p.join(ctx.home, "Music"), "🎵"],
    [
      "videos",
      ctx.platform === "darwin" ? "Movies" : "Videos",
      xdg.VIDEOS ??
        p.join(ctx.home, ctx.platform === "darwin" ? "Movies" : "Videos"),
      "🎞️",
    ],
  ];
  const places = candidates
    .filter(([id, , path]) => id === "home" || isDirectory(path))
    .map(([id, name, path, icon]) => ({ id, name, path, icon }));

  const drives: Place[] = [];
  if (ctx.platform === "win32") {
    for (let c = 65; c <= 90; c++) {
      const root = `${String.fromCharCode(c)}:\\`;
      if (isDirectory(root))
        drives.push({
          id: `drive-${root}`,
          name: `Local Disk (${root.slice(0, 2)})`,
          path: root,
          icon: "💽",
          ...(diskSpace(root) ?? {}),
        });
    }
  } else {
    drives.push({
      id: "drive-root",
      name: "Computer",
      path: "/",
      icon: "💻",
      ...(diskSpace("/") ?? {}),
    });
    const mountParents =
      ctx.platform === "darwin"
        ? ["/Volumes"]
        : ["/media", "/run/media", "/mnt"];
    const user = nodePath.basename(ctx.home);
    const hiddenVolumes =
      ctx.platform === "darwin" ? readNoBrowse() : new Set<string>();
    let mounted: Set<string> | null = null;
    if (ctx.platform === "linux") {
      try {
        mounted = parseMountPoints(fs.readFileSync("/proc/mounts", "utf8"));
      } catch {
        mounted = null;
      }
    }
    for (const parent of mountParents) {
      for (const base of [parent, nodePath.join(parent, user)]) {
        let names: string[] = [];
        try {
          names = fs.readdirSync(base);
        } catch {
          continue;
        }
        for (const n of names) {
          const full = nodePath.join(base, n);
          if (base === parent && nodePath.join(parent, user) === full) continue; // the per-user folder only holds drives
          try {
            if (
              fs.lstatSync(full).isSymbolicLink() &&
              fs.realpathSync(full) === "/"
            )
              continue; // the startup disk, listed as "Computer"
          } catch {
            continue;
          }
          if (
            hiddenVolumes.has(full) ||
            (ctx.platform === "darwin" && MAC_SYSTEM_VOLUMES.has(n))
          )
            continue;
          if (mounted && !mounted.has(full)) continue; // an empty folder under /mnt, not a disk
          if (isDirectory(full) && !drives.some((d) => d.path === full))
            drives.push({
              id: `drive-${full}`,
              name: n,
              path: full,
              icon: "💾",
              ...(diskSpace(full) ?? {}),
            });
        }
      }
    }
  }
  return {
    places,
    drives,
    platform: ctx.platform,
    fileManagerName: systemFileManagerName(ctx.platform),
    separator: p.sep,
    home: ctx.home,
  };
}

/**
 * Non-blocking async variant of {@link listPlaces} used by the HTTP server so
 * slow or stale network mounts cannot stall startup or the event loop.
 */
export async function listPlacesAsync(ctx: FmContext): Promise<{
  places: Place[];
  drives: Place[];
  platform: string;
  fileManagerName: string;
  separator: string;
  home: string;
}> {
  const p = pathApi(ctx);
  const xdg = ctx.platform === "linux" ? xdgUserDirs(ctx.home) : {};
  const candidates: Array<[string, string, string, string]> = [
    ["home", "Home", ctx.home, "🏠"],
    ["desktop", "Desktop", xdg.DESKTOP ?? p.join(ctx.home, "Desktop"), "🖥️"],
    [
      "documents",
      "Documents",
      xdg.DOCUMENTS ?? p.join(ctx.home, "Documents"),
      "📄",
    ],
    [
      "downloads",
      "Downloads",
      xdg.DOWNLOAD ?? p.join(ctx.home, "Downloads"),
      "⬇️",
    ],
    [
      "pictures",
      "Pictures",
      xdg.PICTURES ?? p.join(ctx.home, "Pictures"),
      "🖼️",
    ],
    ["music", "Music", xdg.MUSIC ?? p.join(ctx.home, "Music"), "🎵"],
    [
      "videos",
      ctx.platform === "darwin" ? "Movies" : "Videos",
      xdg.VIDEOS ??
        p.join(ctx.home, ctx.platform === "darwin" ? "Movies" : "Videos"),
      "🎞️",
    ],
  ];
  const placesChecks = await Promise.all(
    candidates.map(async ([id, name, path, icon]) => ({
      place: { id, name, path, icon },
      keep: id === "home" || (await isDirectoryAsync(path)),
    })),
  );
  const places: Place[] = placesChecks
    .filter((item) => item.keep)
    .map((item) => item.place);

  const drives: Place[] = [];
  if (ctx.platform === "win32") {
    const letters = Array.from(
      { length: 26 },
      (_, i) => `${String.fromCharCode(65 + i)}:\\`,
    );
    const found = await Promise.all(
      letters.map(async (root) => {
        if (!(await isDirectoryAsync(root))) return null;
        return {
          id: `drive-${root}`,
          name: `Local Disk (${root.slice(0, 2)})`,
          path: root,
          icon: "💽",
          ...((await diskSpaceAsync(root)) ?? {}),
        } satisfies Place;
      }),
    );
    for (const d of found) {
      if (d) drives.push(d);
    }
  } else {
    const [rootSpace, hiddenVolumes, procMounts] = await Promise.all([
      diskSpaceAsync("/"),
      ctx.platform === "darwin"
        ? readNoBrowseAsync()
        : Promise.resolve(new Set<string>()),
      ctx.platform === "linux"
        ? fsp.readFile("/proc/mounts", "utf8").catch(() => null)
        : Promise.resolve(null),
    ]);
    drives.push({
      id: "drive-root",
      name: "Computer",
      path: "/",
      icon: "💻",
      ...(rootSpace ?? {}),
    });
    const mountParents =
      ctx.platform === "darwin"
        ? ["/Volumes"]
        : ["/media", "/run/media", "/mnt"];
    const user = nodePath.basename(ctx.home);
    const mounted = procMounts ? parseMountPoints(procMounts) : null;
    for (const parent of mountParents) {
      for (const base of [parent, nodePath.join(parent, user)]) {
        let names: string[] = [];
        try {
          names = await fsp.readdir(base);
        } catch {
          continue;
        }
        for (const n of names) {
          const full = nodePath.join(base, n);
          if (base === parent && nodePath.join(parent, user) === full) continue;
          try {
            const lst = await fsp.lstat(full);
            if (lst.isSymbolicLink()) {
              const real = await fsp.realpath(full).catch(() => "");
              if (real === "/") continue;
            }
          } catch {
            continue;
          }
          if (
            hiddenVolumes.has(full) ||
            (ctx.platform === "darwin" && MAC_SYSTEM_VOLUMES.has(n))
          )
            continue;
          if (mounted && !mounted.has(full)) continue;
          if (
            (await isDirectoryAsync(full)) &&
            !drives.some((d) => d.path === full)
          ) {
            drives.push({
              id: `drive-${full}`,
              name: n,
              path: full,
              icon: "💾",
              ...((await diskSpaceAsync(full)) ?? {}),
            });
          }
        }
      }
    }
  }
  return {
    places,
    drives,
    platform: ctx.platform,
    fileManagerName: systemFileManagerName(ctx.platform),
    separator: p.sep,
    home: ctx.home,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Preview
// ---------------------------------------------------------------------------------------------------------------

import {
  inspectPackageDirectoryRich,
  inspectRichPreview,
  type RichPreview,
} from "./fmPreview";

/** Maximum number of leading bytes read from a file when generating a text or rich preview (64 KiB). */
export const PREVIEW_BYTES = 64 * 1024;

/** Discriminated union describing how the File Manager Info/Quick Look panel should preview a file. */
export type Preview =
  | {
      type: "text";
      text: string;
      truncated: boolean;
      size: number;
      rich?: RichPreview;
    }
  | { type: "image"; size: number; rich?: RichPreview }
  /** Sound or video the page can play itself (streamed from /api/raw). */
  | { type: "audio" | "video"; size: number; rich?: RichPreview }
  /** A document the system can draw a picture of (macOS Quick Look): /api/raw?thumb=1. */
  | { type: "thumb"; size: number; rich?: RichPreview }
  | { type: "binary"; size: number; rich?: RichPreview }
  | { type: "none"; size: number; rich?: RichPreview };

/** Inspects `input` and returns a `Preview` payload (text snippet, media kind, Quick Look thumbnail availability, and rich structured metadata). */
export async function previewFile(
  ctx: FmContext,
  input: unknown,
): Promise<Preview> {
  const path = absolutePath(ctx, input);
  const st = await fsp.stat(path);
  const base = pathApi(ctx).basename(path);
  if (st.isDirectory()) {
    const hasPkgThumb = wantsThumbnail(base) && thumbnailsAvailable(ctx);
    const pkgRich = await inspectPackageDirectoryRich(path, hasPkgThumb).catch(
      () => null,
    );
    if (pkgRich) {
      const pkgStats = await folderStats(path, {
        maxEntries: 500,
        timeMs: 200,
      }).catch(() => ({ bytes: 0 }));
      return {
        type: hasPkgThumb ? "thumb" : "binary",
        size: pkgStats.bytes,
        rich: pkgRich,
      };
    }
    return { type: "none", size: 0 };
  }
  const kind = classify(base, false);
  if (kind.preview === "image") return { type: "image", size: st.size };
  const media = mediaKindOf(base);
  if (media) return { type: media, size: st.size };
  const hasThumb = wantsThumbnail(base) && thumbnailsAvailable(ctx);
  if (st.size === 0) {
    return hasThumb
      ? { type: "thumb", size: 0 }
      : { type: "text", text: "", truncated: false, size: 0 };
  }
  const handle = await fsp.open(path, "r");
  try {
    const length = Math.min(st.size, PREVIEW_BYTES);
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, length, 0);
    const head = buffer.subarray(0, bytesRead);
    if (hasThumb) {
      const rich = await inspectRichPreview(
        handle,
        path,
        st.size,
        head,
        null,
        true,
      ).catch(() => null);
      return { type: "thumb", size: st.size, ...(rich ? { rich } : {}) };
    }
    let isBin = head.subarray(0, 8192).includes(0);
    if (!isBin && kind.preview !== "text") {
      // Unknown extension: show it as text only when it really looks like text.
      let odd = 0;
      for (const b of head.subarray(0, 4096))
        if (b < 9 || (b > 13 && b < 32)) odd++;
      if (odd > 4096 * 0.02) isBin = true;
    }
    if (isBin) {
      const rich = await inspectRichPreview(
        handle,
        path,
        st.size,
        head,
        null,
        false,
      ).catch(() => null);
      return { type: "binary", size: st.size, ...(rich ? { rich } : {}) };
    }
    const text = new TextDecoder("utf-8").decode(head);
    const rich = await inspectRichPreview(
      handle,
      path,
      st.size,
      head,
      text,
      false,
    ).catch(() => null);
    return {
      type: "text",
      text,
      truncated: st.size > bytesRead,
      size: st.size,
      ...(rich ? { rich } : {}),
    };
  } finally {
    await handle.close();
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------------------------------------------

/** Filtering, depth, result count, and timeout limits for recursive folder searches. */
export interface SearchOptions {
  showHidden?: boolean;
  maxResults?: number;
  timeMs?: number;
  maxDepth?: number;
  /** Only this kind of file (image, video, audio, document, ...). Folders are always matched by name. */
  kind?: string;
}

/** Result of `searchFolder`, containing matched entries with their parent folder paths and scan statistics. */
export interface SearchResult {
  entries: Array<Entry & { folder: string }>;
  truncated: boolean;
  /** Folders that could not be read (no permission). */
  skipped: number;
  scanned: number;
}

/** "photo" matches any name containing it; "*.jpg" or "report?.txt" match the whole name. Case does not matter. */
export function nameMatcher(query: string): (name: string) => boolean {
  const q = query.trim().toLowerCase();
  if (/[*?]/.test(q)) {
    const re = new RegExp(
      "^" +
        q
          .replace(/[.+^${}()|[\]\\]/g, "\\$&")
          .replace(/\*/g, ".*")
          .replace(/\?/g, ".") +
        "$",
      "i",
    );
    return (name) => re.test(name);
  }
  return (name) => name.toLowerCase().includes(q);
}

/** Searches recursively under `rootInput` for files and folders matching `queryInput` (substring or `*`/`?` glob) within `options` bounds. */
export async function searchFolder(
  ctx: FmContext,
  rootInput: unknown,
  queryInput: unknown,
  options: SearchOptions = {},
): Promise<SearchResult> {
  const root = absolutePath(ctx, rootInput);
  const query = typeof queryInput === "string" ? queryInput.trim() : "";
  if (!query) throw new FmError("BAD_REQUEST", "Type something to search for.");
  await assertFolder(root, "That folder");
  const p = pathApi(ctx);
  const matches = nameMatcher(query);
  const maxResults = options.maxResults ?? 1000;
  const maxDepth = options.maxDepth ?? 12;
  const deadline = Date.now() + (options.timeMs ?? 10_000);
  const result: SearchResult = {
    entries: [],
    truncated: false,
    skipped: 0,
    scanned: 0,
  };
  const queue: Array<{ dir: string; depth: number }> = [
    { dir: root, depth: 0 },
  ];
  while (queue.length) {
    if (Date.now() > deadline || result.entries.length >= maxResults) {
      result.truncated = true;
      return result;
    }
    const wave = queue.splice(0, WALK_DIR_CONCURRENCY);
    const waveListings = await mapConcurrent(
      wave,
      WALK_DIR_CONCURRENCY,
      async (item) => {
        try {
          const dirents = await fsp.readdir(item.dir, { withFileTypes: true });
          return { ...item, dirents };
        } catch {
          return null;
        }
      },
    );
    const pendingMatches: Array<{ dir: string; dirent: fs.Dirent }> = [];
    let stopped = false;
    for (const listing of waveListings) {
      if (!listing) {
        result.skipped++;
        continue;
      }
      for (const d of listing.dirents) {
        const name = d.name;
        if (!options.showHidden && isHiddenName(name, ctx.platform)) continue;
        result.scanned++;
        if (Date.now() > deadline) {
          result.truncated = true;
          stopped = true;
          break;
        }
        const full = p.join(listing.dir, name);
        if (
          d.isDirectory() &&
          !d.isSymbolicLink() &&
          listing.depth < maxDepth
        ) {
          queue.push({ dir: full, depth: listing.depth + 1 });
        }
        if (matches(name)) {
          // Do not skip when filtering by "program" because execBit can reclassify extensionless files.
          if (
            options.kind &&
            options.kind !== "program" &&
            d.isFile() &&
            !d.isSymbolicLink() &&
            classify(name, false, false).kind !== options.kind
          ) {
            continue;
          }
          pendingMatches.push({ dir: listing.dir, dirent: d });
          if (result.entries.length + pendingMatches.length >= maxResults) {
            // Drain resolution below; if more matches exist we will mark truncated on check or next item.
            if (result.entries.length + pendingMatches.length > maxResults) {
              pendingMatches.pop();
              result.truncated = true;
              stopped = true;
              break;
            }
          }
        }
        if (result.scanned % 300 === 0) await tick();
      }
      if (stopped) break;
    }
    if (pendingMatches.length > 0) {
      const resolved = await mapConcurrent(
        pendingMatches,
        LIST_STAT_CONCURRENCY,
        async (m) => {
          const entry = await toEntryFromDirent(ctx, m.dir, m.dirent, p);
          return entry ? { entry, folder: m.dir } : null;
        },
      );
      for (const r of resolved) {
        if (!r) continue;
        if (!options.kind || r.entry.isDir || r.entry.kind === options.kind) {
          result.entries.push({ ...r.entry, folder: r.folder });
          if (result.entries.length >= maxResults) {
            result.truncated = true;
            return result;
          }
        }
      }
    }
    if (stopped) {
      result.truncated = true;
      return result;
    }
  }
  return result;
}
