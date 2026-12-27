/**
 * Fuzzy Deep-Tree Quick Jump & Native macOS Finder `xattr` Color Tag Sync.
 *
 * - `quickJumpSearch`: bounded BFS recursive fuzzy search under a root folder, skipping noisy dirs (`.git`,
 *   `node_modules`, `dist`, `.cache`, etc.), never following symlinks, capped at 200 results / 15,000 scanned entries.
 * - `syncNativeTags`: two-way read/write sync between File Manager color tags (`settings.json`) and macOS
 *   `com.apple.metadata:_kMDItemUserTags` via `xattr` + `plutil` argv arrays (no shell). Gracefully reports
 *   `{ supported: false }` on non-macOS platforms.
 */
import { promises as fsp } from "fs";
import { absolutePath, assertFolder, pathApi, type FmContext } from "./fmCore";
import { FmError } from "./fmPaths";
import {
  TAG_COLORS,
  loadSettings,
  updateSettings,
  type TagColor,
} from "./fmSettings";

/** Maximum matches returned by `quickJumpSearch`. */
export const QUICK_JUMP_MAX_RESULTS = 200;
/** Maximum filesystem entries scanned by `quickJumpSearch`. */
export const QUICK_JUMP_MAX_SCANNED = 15_000;

/** Default directory names skipped during deep-tree Quick Jump traversal. */
export const DEFAULT_SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  ".cache",
  ".next",
  ".turbo",
  "target",
  "__pycache__",
  ".venv",
  "venv",
  "coverage",
  ".DS_Store",
]);

/** Single match returned by `quickJumpSearch`. */
export interface QuickJumpMatch {
  name: string;
  relPath: string;
  path: string;
  isDir: boolean;
  score: number;
  size: number;
  mtimeMs: number;
}

/** Result returned by `quickJumpSearch`. */
export interface QuickJumpResult {
  root: string;
  query: string;
  matches: QuickJumpMatch[];
  scanned: number;
  truncated: boolean;
}

/** Scores a fuzzy match between lowercase `query` and `text`, or returns 0 when it doesn't match. */
export function fuzzyScore(
  query: string,
  name: string,
  relPath: string,
): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const n = name.toLowerCase();
  const r = relPath.toLowerCase();

  if (n === q) return 1000 - Math.min(200, relPath.length);
  if (n.startsWith(q)) return 800 - Math.min(200, n.length);
  const nameIdx = n.indexOf(q);
  if (nameIdx >= 0) {
    const boundary = nameIdx === 0 || /[\s._\-/]/.test(n[nameIdx - 1]!);
    return (boundary ? 650 : 520) - Math.min(150, nameIdx * 2 + n.length);
  }
  const relIdx = r.indexOf(q);
  if (relIdx >= 0) {
    return 400 - Math.min(150, relIdx + relPath.length * 0.5);
  }

  // Subsequence fuzzy scoring against basename first, then relative path.
  const subseq = (needle: string, hay: string): number => {
    let qi = 0;
    let score = 0;
    let streak = 0;
    for (let hi = 0; hi < hay.length && qi < needle.length; hi++) {
      if (hay[hi] === needle[qi]) {
        const isBoundary = hi === 0 || /[\s._\-/]/.test(hay[hi - 1]!);
        streak++;
        score += 10 + (isBoundary ? 12 : 0) + (streak > 1 ? 8 : 0);
        qi++;
      } else {
        streak = 0;
      }
    }
    return qi === needle.length ? score : 0;
  };

  const nameSub = subseq(q, n);
  if (nameSub > 0) return Math.max(1, 200 + nameSub - Math.min(80, n.length));
  const relSub = subseq(q, r);
  if (relSub > 0)
    return Math.max(1, 60 + relSub - Math.min(50, r.length * 0.3));
  return 0;
}

/** Performs a bounded BFS fuzzy search under `root`. */
export async function quickJumpSearch(
  ctx: FmContext,
  opts: {
    root: unknown;
    query?: unknown;
    maxResults?: unknown;
    maxScanned?: unknown;
    includeHidden?: unknown;
    maxDepth?: unknown;
  },
): Promise<QuickJumpResult> {
  const root = absolutePath(ctx, opts.root);
  await assertFolder(root, "The search folder");
  const query = typeof opts.query === "string" ? opts.query.trim() : "";
  const maxResults = Math.max(
    1,
    Math.min(
      QUICK_JUMP_MAX_RESULTS,
      typeof opts.maxResults === "number" && Number.isFinite(opts.maxResults)
        ? Math.floor(opts.maxResults)
        : QUICK_JUMP_MAX_RESULTS,
    ),
  );
  const maxScanned = Math.max(
    10,
    Math.min(
      QUICK_JUMP_MAX_SCANNED,
      typeof opts.maxScanned === "number" && Number.isFinite(opts.maxScanned)
        ? Math.floor(opts.maxScanned)
        : QUICK_JUMP_MAX_SCANNED,
    ),
  );
  const maxDepth = Math.max(
    1,
    Math.min(
      16,
      typeof opts.maxDepth === "number" && Number.isFinite(opts.maxDepth)
        ? Math.floor(opts.maxDepth)
        : 10,
    ),
  );
  const includeHidden = opts.includeHidden === true;
  const p = pathApi(ctx);

  const queue: Array<{ dir: string; rel: string; depth: number }> = [
    { dir: root, rel: "", depth: 0 },
  ];
  const matches: QuickJumpMatch[] = [];
  let scanned = 0;
  let truncated = false;

  while (queue.length > 0) {
    if (scanned >= maxScanned) {
      truncated = true;
      break;
    }
    const current = queue.shift()!;
    let entries;
    try {
      entries = await fsp.readdir(current.dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const ent of entries) {
      if (scanned >= maxScanned) {
        truncated = true;
        break;
      }
      const name = ent.name;
      if (DEFAULT_SKIP_DIRS.has(name)) continue;
      if (!includeHidden && name.startsWith(".")) continue;
      if (ent.isSymbolicLink()) continue;
      scanned++;

      const fullPath = p.join(current.dir, name);
      const relPath = current.rel ? `${current.rel}/${name}` : name;
      const isDir = ent.isDirectory();

      const score = fuzzyScore(query, name, relPath);
      if (score > 0) {
        const st = await fsp.lstat(fullPath).catch(() => null);
        if (st && !st.isSymbolicLink()) {
          matches.push({
            name,
            relPath,
            path: fullPath,
            isDir,
            score,
            size: isDir ? 0 : st.size,
            mtimeMs: st.mtimeMs,
          });
        }
      }

      if (isDir && current.depth + 1 < maxDepth) {
        queue.push({ dir: fullPath, rel: relPath, depth: current.depth + 1 });
      }
    }
  }

  matches.sort(
    (a, b) =>
      b.score - a.score ||
      a.relPath.length - b.relPath.length ||
      a.name.localeCompare(b.name),
  );
  return {
    root,
    query,
    matches: matches.slice(0, maxResults),
    scanned,
    truncated: truncated || matches.length > maxResults,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Native macOS Finder xattr Color Tag Sync
// ---------------------------------------------------------------------------------------------------------------

const XATTR_TAG_KEY = "com.apple.metadata:_kMDItemUserTags";

const COLOR_TO_FINDER: Record<TagColor, string> = {
  red: "Red\n6",
  orange: "Orange\n7",
  yellow: "Yellow\n5",
  green: "Green\n2",
  blue: "Blue\n4",
  purple: "Purple\n3",
  gray: "Gray\n1",
};

const FINDER_NAME_TO_COLOR = new Map<string, TagColor>([
  ["red", "red"],
  ["orange", "orange"],
  ["yellow", "yellow"],
  ["green", "green"],
  ["blue", "blue"],
  ["purple", "purple"],
  ["gray", "gray"],
  ["grey", "gray"],
]);

/** Injectable backend for reading/writing Finder tag lists (used by tests). */
export interface NativeTagBackend {
  readTags(path: string): Promise<string[]>;
  writeTags(path: string, tags: string[]): Promise<void>;
}

/** Per-item outcome returned by `syncNativeTags`. */
export interface NativeTagSyncItem {
  path: string;
  action: "read" | "written" | "cleared" | "unchanged" | "error";
  color: TagColor | null;
  nativeTags: string[];
  error?: string;
}

/** Result returned by `syncNativeTags`. */
export interface NativeTagSyncResult {
  supported: boolean;
  platform: FmContext["platform"];
  direction: "both" | "read" | "write";
  reason?: string;
  synced: NativeTagSyncItem[];
  updatedSettings: boolean;
}

async function runCmd(
  argv: string[],
  stdinBytes?: Buffer,
): Promise<{ code: number; stdout: Buffer; stderr: string }> {
  const proc = Bun.spawn(argv, {
    stdin: stdinBytes ? "pipe" : "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  if (stdinBytes && proc.stdin) {
    proc.stdin.write(stdinBytes);
    proc.stdin.end();
  }
  const [code, stdoutArr, stderr] = await Promise.all([
    proc.exited.catch(() => -1),
    new Response(proc.stdout).arrayBuffer().catch(() => new ArrayBuffer(0)),
    new Response(proc.stderr).text().catch(() => ""),
  ]);
  return { code, stdout: Buffer.from(stdoutArr), stderr };
}

const defaultMacBackend: NativeTagBackend = {
  async readTags(path: string): Promise<string[]> {
    const xattrRes = await runCmd(["xattr", "-px", XATTR_TAG_KEY, path]);
    if (xattrRes.code !== 0) return [];
    const hex = xattrRes.stdout.toString("utf8").replace(/\s+/g, "");
    if (!hex) return [];
    const bin = Buffer.from(hex, "hex");
    const jsonRes = await runCmd(
      ["plutil", "-convert", "json", "-o", "-", "-"],
      bin,
    );
    if (jsonRes.code !== 0) return [];
    try {
      const parsed = JSON.parse(jsonRes.stdout.toString("utf8"));
      return Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : [];
    } catch {
      return [];
    }
  },
  async writeTags(path: string, tags: string[]): Promise<void> {
    if (tags.length === 0) {
      await runCmd(["xattr", "-d", XATTR_TAG_KEY, path]);
      return;
    }
    const jsonBuf = Buffer.from(JSON.stringify(tags), "utf8");
    const plistRes = await runCmd(
      ["plutil", "-convert", "binary1", "-o", "-", "-"],
      jsonBuf,
    );
    if (plistRes.code !== 0) {
      throw new FmError(
        "TAG_SYNC_FAILED",
        "Failed to encode macOS Finder tags.",
      );
    }
    const hex = plistRes.stdout.toString("hex");
    const writeRes = await runCmd(["xattr", "-wx", XATTR_TAG_KEY, hex, path]);
    if (writeRes.code !== 0) {
      throw new FmError(
        "TAG_SYNC_FAILED",
        writeRes.stderr.trim() || "Failed to write macOS Finder tags.",
      );
    }
  },
};

function colorFromNativeTags(tags: string[]): TagColor | null {
  for (const tag of tags) {
    const name = tag.split("\n")[0]!.trim().toLowerCase();
    const mapped = FINDER_NAME_TO_COLOR.get(name);
    if (mapped) return mapped;
  }
  return null;
}

/**
 * Synchronizes File Manager color tags with native macOS Finder `com.apple.metadata:_kMDItemUserTags`.
 * On non-macOS platforms returns `{ supported: false }` without error.
 */
export async function syncNativeTags(
  ctx: FmContext,
  opts: {
    paths?: unknown;
    direction?: unknown;
    backend?: NativeTagBackend;
  } = {},
): Promise<NativeTagSyncResult> {
  const direction: "both" | "read" | "write" =
    opts.direction === "read" || opts.direction === "write"
      ? opts.direction
      : "both";
  if (ctx.platform !== "darwin" && !opts.backend) {
    return {
      supported: false,
      platform: ctx.platform,
      direction,
      reason: "Native Finder color tag sync is only available on macOS.",
      synced: [],
      updatedSettings: false,
    };
  }
  const backend = opts.backend ?? defaultMacBackend;
  const settings = await loadSettings(ctx);
  const nextTags: Record<string, TagColor> = { ...(settings.tags ?? {}) };
  let updatedSettings = false;

  const targetPaths: string[] =
    Array.isArray(opts.paths) && opts.paths.length > 0
      ? opts.paths.map((p) => absolutePath(ctx, p))
      : Object.keys(nextTags);

  const validColors = new Set<string>(TAG_COLORS);
  const synced: NativeTagSyncItem[] = [];

  for (const targetPath of targetPaths) {
    try {
      const fmColor =
        nextTags[targetPath] && validColors.has(nextTags[targetPath]!)
          ? nextTags[targetPath]!
          : null;
      const nativeTags = await backend.readTags(targetPath);
      const nativeColor = colorFromNativeTags(nativeTags);

      if (direction === "write") {
        if (fmColor) {
          const desired = [COLOR_TO_FINDER[fmColor]];
          await backend.writeTags(targetPath, desired);
          synced.push({
            path: targetPath,
            action: "written",
            color: fmColor,
            nativeTags: desired,
          });
        } else if (nativeColor) {
          await backend.writeTags(targetPath, []);
          synced.push({
            path: targetPath,
            action: "cleared",
            color: null,
            nativeTags: [],
          });
        } else {
          synced.push({
            path: targetPath,
            action: "unchanged",
            color: null,
            nativeTags,
          });
        }
      } else if (direction === "read") {
        if (nativeColor && nativeColor !== fmColor) {
          nextTags[targetPath] = nativeColor;
          updatedSettings = true;
          synced.push({
            path: targetPath,
            action: "read",
            color: nativeColor,
            nativeTags,
          });
        } else {
          synced.push({
            path: targetPath,
            action: "unchanged",
            color: fmColor,
            nativeTags,
          });
        }
      } else {
        // Two-way "both": FM color takes precedence when set; otherwise import Finder color.
        if (fmColor && fmColor !== nativeColor) {
          const desired = [COLOR_TO_FINDER[fmColor]];
          await backend.writeTags(targetPath, desired);
          synced.push({
            path: targetPath,
            action: "written",
            color: fmColor,
            nativeTags: desired,
          });
        } else if (!fmColor && nativeColor) {
          nextTags[targetPath] = nativeColor;
          updatedSettings = true;
          synced.push({
            path: targetPath,
            action: "read",
            color: nativeColor,
            nativeTags,
          });
        } else {
          synced.push({
            path: targetPath,
            action: "unchanged",
            color: fmColor,
            nativeTags,
          });
        }
      }
    } catch (err: any) {
      synced.push({
        path: targetPath,
        action: "error",
        color: nextTags[targetPath] ?? null,
        nativeTags: [],
        error: String(err?.message ?? "Failed to sync Finder tag."),
      });
    }
  }

  if (updatedSettings) {
    await updateSettings(ctx, { tags: nextTags });
  }
  return {
    supported: true,
    platform: ctx.platform,
    direction,
    synced,
    updatedSettings,
  };
}
