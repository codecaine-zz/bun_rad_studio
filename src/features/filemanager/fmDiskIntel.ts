/**
 * Disk Intelligence backend:
 * - Interactive Disk Usage Treemap (`disk/treemap`) — bounded BFS/DFS skipping symlinks
 * - Smart Duplicate Finder (`disk/duplicates`) — size bucketing -> 4 KB head+tail SHA-256 -> full streaming SHA-256
 * - Hardlink Deduplication (`disk/dedupe-hardlink`) — verified SHA-256 + same device (`st.dev`) + atomic link+rename
 */
import { createHash, randomBytes } from "crypto";
import * as fs from "fs";
import { promises as fsp } from "fs";
import {
  absolutePath,
  assertFolder,
  assertModifiable,
  pathApi,
  type FmContext,
} from "./fmCore";
import { FmError } from "./fmPaths";

export const DEFAULT_TREEMAP_MAX_ENTRIES = 25_000;
export const DEFAULT_TREEMAP_MAX_DEPTH = 8;
export const DEFAULT_DUP_MAX_FILES = 15_000;
const PREHASH_WINDOW_BYTES = 4096;

/** One node in a hierarchical disk usage treemap. */
export interface TreemapNode {
  name: string;
  path: string;
  isDir: boolean;
  bytes: number;
  count: number;
  children?: TreemapNode[];
}

/** Result returned by `scanDiskTreemap`. */
export interface DiskTreemapResult {
  root: string;
  totalBytes: number;
  scannedFiles: number;
  truncated: boolean;
  children: TreemapNode[];
}

/** One file member inside a duplicate group. */
export interface DuplicateFileEntry {
  path: string;
  name: string;
  mtimeMs: number;
}

/** Group of byte-identical files sharing the same SHA-256 digest. */
export interface DuplicateGroup {
  sha256: string;
  bytes: number;
  wastedBytes: number;
  files: DuplicateFileEntry[];
}

/** Result returned by `scanDuplicates`. */
export interface DiskDuplicatesResult {
  groups: DuplicateGroup[];
  totalWastedBytes: number;
  scannedFiles: number;
  truncated: boolean;
}

/** Result returned by `dedupeHardlink`. */
export interface DedupeHardlinkResult {
  keepPath: string;
  linked: string[];
  skipped: Array<{ path: string; reason: string }>;
  savedBytes: number;
}

function clampInt(
  raw: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

/** Streams a full file through SHA-256 without buffering the entire file in memory. */
async function fullSha256(filePath: string): Promise<string> {
  const hash = createHash("sha256");
  const stream = fs.createReadStream(filePath);
  for await (const chunk of stream) {
    hash.update(chunk as Buffer);
  }
  return hash.digest("hex");
}

/** Computes a fast partial SHA-256 over the first 4 KB + last 4 KB of a file. */
async function preHash4kHeadTail(
  filePath: string,
  size: number,
): Promise<string> {
  const fh = await fsp.open(filePath, "r");
  try {
    const hash = createHash("sha256");
    if (size <= PREHASH_WINDOW_BYTES * 2) {
      const buf = Buffer.allocUnsafe(size);
      const { bytesRead } = await fh.read(buf, 0, size, 0);
      hash.update(buf.subarray(0, bytesRead));
      return hash.digest("hex");
    }
    const head = Buffer.allocUnsafe(PREHASH_WINDOW_BYTES);
    const tail = Buffer.allocUnsafe(PREHASH_WINDOW_BYTES);
    const hRes = await fh.read(head, 0, PREHASH_WINDOW_BYTES, 0);
    const tRes = await fh.read(
      tail,
      0,
      PREHASH_WINDOW_BYTES,
      Math.max(0, size - PREHASH_WINDOW_BYTES),
    );
    hash.update(head.subarray(0, hRes.bytesRead));
    hash.update(tail.subarray(0, tRes.bytesRead));
    return hash.digest("hex");
  } finally {
    await fh.close().catch(() => {});
  }
}

function sortTreemapChildren(nodes: TreemapNode[]): void {
  nodes.sort((a, b) =>
    b.bytes !== a.bytes ? b.bytes - a.bytes : a.name.localeCompare(b.name),
  );
  for (const n of nodes) {
    if (n.children && n.children.length > 0) {
      sortTreemapChildren(n.children);
    }
  }
}

/**
 * Scans `path` for an interactive disk usage treemap.
 * Bounded by `maxEntries` (default 25,000) and `maxDepth` (default 8), skipping symlinks.
 */
export async function scanDiskTreemap(
  ctx: FmContext,
  opts: {
    path: unknown;
    maxEntries?: unknown;
    maxDepth?: unknown;
  },
): Promise<DiskTreemapResult> {
  const root = absolutePath(ctx, opts.path);
  await assertFolder(root, "That folder");
  const maxEntries = clampInt(
    opts.maxEntries,
    DEFAULT_TREEMAP_MAX_ENTRIES,
    1,
    100_000,
  );
  const maxDepth = clampInt(opts.maxDepth, DEFAULT_TREEMAP_MAX_DEPTH, 1, 16);
  const p = pathApi(ctx);

  let scannedEntries = 0;
  let scannedFiles = 0;
  let truncated = false;

  async function walkDir(
    dirPath: string,
    depth: number,
  ): Promise<{ bytes: number; count: number; children: TreemapNode[] }> {
    const children: TreemapNode[] = [];
    let bytes = 0;
    let count = 0;
    if (depth >= maxDepth || truncated) {
      return { bytes, count, children };
    }
    let dirents: fs.Dirent[];
    try {
      dirents = await fsp.readdir(dirPath, { withFileTypes: true });
    } catch {
      return { bytes, count, children };
    }
    for (const d of dirents) {
      if (scannedEntries >= maxEntries) {
        truncated = true;
        break;
      }
      if (d.isSymbolicLink()) continue;
      const fullPath = p.join(dirPath, d.name);
      scannedEntries++;
      if (d.isDirectory()) {
        if (depth + 1 < maxDepth) {
          const sub = await walkDir(fullPath, depth + 1);
          bytes += sub.bytes;
          count += sub.count;
          children.push({
            name: d.name,
            path: fullPath,
            isDir: true,
            bytes: sub.bytes,
            count: sub.count,
            children: sub.children,
          });
        } else {
          // At depth boundary: record folder node without recursing further.
          children.push({
            name: d.name,
            path: fullPath,
            isDir: true,
            bytes: 0,
            count: 0,
            children: [],
          });
        }
      } else if (d.isFile()) {
        const st = await fsp.lstat(fullPath).catch(() => null);
        if (!st || st.isSymbolicLink() || !st.isFile()) continue;
        scannedFiles++;
        bytes += st.size;
        count += 1;
        children.push({
          name: d.name,
          path: fullPath,
          isDir: false,
          bytes: st.size,
          count: 1,
        });
      }
    }
    return { bytes, count, children };
  }

  const res = await walkDir(root, 0);
  sortTreemapChildren(res.children);
  return {
    root,
    totalBytes: res.bytes,
    scannedFiles,
    truncated,
    children: res.children,
  };
}

/**
 * Finds duplicate regular files under `path` using a 3-stage pipeline:
 * 1. Exact byte-size grouping
 * 2. 4 KB head + 4 KB tail SHA-256 pre-hash on multi-file size buckets
 * 3. Full streaming SHA-256 on surviving collisions
 */
export async function scanDuplicates(
  ctx: FmContext,
  opts: {
    path: unknown;
    minBytes?: unknown;
    maxFiles?: unknown;
  },
): Promise<DiskDuplicatesResult> {
  const root = absolutePath(ctx, opts.path);
  await assertFolder(root, "That folder");
  const minBytes = clampInt(opts.minBytes, 1, 1, Number.MAX_SAFE_INTEGER);
  const maxFiles = clampInt(opts.maxFiles, DEFAULT_DUP_MAX_FILES, 1, 50_000);
  const p = pathApi(ctx);

  interface CandidateFile {
    path: string;
    name: string;
    size: number;
    mtimeMs: number;
    dev: number;
    ino: number;
  }

  const bySize = new Map<number, CandidateFile[]>();
  const queue: string[] = [root];
  let scannedFiles = 0;
  let truncated = false;

  while (queue.length > 0 && !truncated) {
    const dir = queue.shift()!;
    let dirents: fs.Dirent[];
    try {
      dirents = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const d of dirents) {
      if (d.isSymbolicLink()) continue;
      const fullPath = p.join(dir, d.name);
      if (d.isDirectory()) {
        queue.push(fullPath);
        continue;
      }
      if (!d.isFile()) continue;
      if (scannedFiles >= maxFiles) {
        truncated = true;
        break;
      }
      const st = await fsp.lstat(fullPath).catch(() => null);
      if (!st || st.isSymbolicLink() || !st.isFile()) continue;
      scannedFiles++;
      if (st.size < minBytes) continue;
      let bucket = bySize.get(st.size);
      if (!bucket) {
        bucket = [];
        bySize.set(st.size, bucket);
      }
      bucket.push({
        path: fullPath,
        name: d.name,
        size: st.size,
        mtimeMs: st.mtimeMs,
        dev: st.dev,
        ino: st.ino,
      });
    }
  }

  const groups: DuplicateGroup[] = [];
  let totalWastedBytes = 0;

  for (const [bytes, candidates] of bySize) {
    if (candidates.length < 2) continue;

    // Stage 2: 4 KB head + 4 KB tail pre-hash
    const byPreHash = new Map<string, CandidateFile[]>();
    for (const f of candidates) {
      try {
        const pre = await preHash4kHeadTail(f.path, bytes);
        let b = byPreHash.get(pre);
        if (!b) {
          b = [];
          byPreHash.set(pre, b);
        }
        b.push(f);
      } catch {
        // File vanished or unreadable; skip cleanly.
      }
    }

    // Stage 3: Full streaming SHA-256 on surviving collisions
    for (const survivors of byPreHash.values()) {
      if (survivors.length < 2) continue;
      const byFullHash = new Map<string, CandidateFile[]>();
      for (const f of survivors) {
        try {
          const sha = await fullSha256(f.path);
          let b = byFullHash.get(sha);
          if (!b) {
            b = [];
            byFullHash.set(sha, b);
          }
          b.push(f);
        } catch {
          // Skip unreadable file.
        }
      }
      for (const [sha256, dupes] of byFullHash) {
        if (dupes.length < 2) continue;
        // Deduplicate counting wastedBytes by distinct inode+dev so already-hardlinked files report accurately.
        const uniqueInodes = new Set(dupes.map((d) => `${d.dev}:${d.ino}`));
        const wastedCopies = Math.max(0, uniqueInodes.size - 1);
        const wastedBytes = wastedCopies * bytes;
        totalWastedBytes += wastedBytes;
        const files = dupes
          .map((d) => ({ path: d.path, name: d.name, mtimeMs: d.mtimeMs }))
          .sort(
            (a, b) => b.mtimeMs - a.mtimeMs || a.path.localeCompare(b.path),
          );
        groups.push({ sha256, bytes, wastedBytes, files });
      }
    }
  }

  groups.sort(
    (a, b) =>
      b.wastedBytes - a.wastedBytes ||
      b.bytes - a.bytes ||
      a.sha256.localeCompare(b.sha256),
  );

  return {
    groups,
    totalWastedBytes,
    scannedFiles,
    truncated,
  };
}

/**
 * Replaces duplicate files in `replacePaths` with hardlinks to `keepPath` after verifying:
 * 1. Both are regular non-symlink files
 * 2. Both reside on the exact same device (`st.dev`)
 * 3. Both have identical byte size and identical full streaming SHA-256 hash
 * Uses an atomic temp hardlink + `rename` so no file is ever left deleted on error.
 */
export async function dedupeHardlink(
  ctx: FmContext,
  opts: {
    keepPath: unknown;
    replacePaths: unknown;
  },
): Promise<DedupeHardlinkResult> {
  const keepPath = absolutePath(ctx, opts.keepPath);
  if (!Array.isArray(opts.replacePaths) || opts.replacePaths.length === 0) {
    throw new FmError(
      "BAD_REQUEST",
      "Provide at least one duplicate path to replace with a hardlink.",
    );
  }
  const keepStat = await fsp.lstat(keepPath).catch(() => null);
  if (!keepStat || keepStat.isSymbolicLink() || !keepStat.isFile()) {
    throw new FmError(
      "NOT_A_FILE",
      "The file to keep must exist and be a regular file.",
    );
  }
  const keepHash = await fullSha256(keepPath);
  const p = pathApi(ctx);

  const linked: string[] = [];
  const skipped: Array<{ path: string; reason: string }> = [];
  let savedBytes = 0;

  for (const raw of opts.replacePaths) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const target = absolutePath(ctx, raw);
    if (target === keepPath) {
      skipped.push({ path: target, reason: "Same path as the kept file." });
      continue;
    }
    try {
      assertModifiable(ctx, target);
    } catch (err: any) {
      skipped.push({
        path: target,
        reason: err?.message || "That file is protected.",
      });
      continue;
    }
    const targetStat = await fsp.lstat(target).catch(() => null);
    if (!targetStat || targetStat.isSymbolicLink() || !targetStat.isFile()) {
      skipped.push({
        path: target,
        reason: "Target doesn't exist or isn't a regular file.",
      });
      continue;
    }
    if (targetStat.dev !== keepStat.dev) {
      skipped.push({
        path: target,
        reason: "Files are on different disks/devices (cannot hardlink).",
      });
      continue;
    }
    if (targetStat.ino === keepStat.ino) {
      skipped.push({
        path: target,
        reason: "Already hardlinked to the kept file.",
      });
      continue;
    }
    if (targetStat.size !== keepStat.size) {
      skipped.push({
        path: target,
        reason: "File size differs from the kept file.",
      });
      continue;
    }
    const targetHash = await fullSha256(target);
    if (targetHash !== keepHash) {
      skipped.push({
        path: target,
        reason: "SHA-256 content mismatch — refused to replace.",
      });
      continue;
    }

    const tmpLink = p.join(
      p.dirname(target),
      `.fm-dedupe-${randomBytes(6).toString("hex")}`,
    );
    try {
      await fsp.link(keepPath, tmpLink);
      await fsp.rename(tmpLink, target);
      linked.push(target);
      savedBytes += targetStat.size;
    } catch (err: any) {
      await fsp.unlink(tmpLink).catch(() => {});
      skipped.push({
        path: target,
        reason: err?.message || "Failed to create hardlink.",
      });
    }
  }

  return { keepPath, linked, skipped, savedBytes };
}
