/**
 * Lightweight Git repository status lookup for File Manager panes (`pane/git-status`).
 *
 * Uses non-blocking `runAsyncSubprocess` with a 3-second timeout and a bounded
 * 32-entry LRU cache with a 2-second TTL so browsing folders stays responsive.
 */
import * as fs from "fs";
import { promises as fsp } from "fs";
import { runAsyncSubprocess } from "./fmAsyncSpawn";
import {
  absolutePath,
  pathApi,
  type FmContext,
  type FmHandler,
} from "./fmCore";

const GIT_TIMEOUT_MS = 3000;
const GIT_MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const CACHE_TTL_MS = 2000;
const MAX_CACHE_ENTRIES = 32;

/** Response payload returned by {@link paneGitStatus}. */
export interface PaneGitStatusResult {
  inRepo: boolean;
  root: string | null;
  branch: string | null;
  ahead: number;
  behind: number;
  fileStatuses: Record<string, string>;
  dirtyDirs: string[];
}

interface CacheEntry {
  expiresAt: number;
  value: PaneGitStatusResult;
}

const NOT_IN_REPO: PaneGitStatusResult = {
  inRepo: false,
  root: null,
  branch: null,
  ahead: 0,
  behind: 0,
  fileStatuses: {},
  dirtyDirs: [],
};

const statusCache = new Map<string, CacheEntry>();

function cloneResult(res: PaneGitStatusResult): PaneGitStatusResult {
  return {
    inRepo: res.inRepo,
    root: res.root,
    branch: res.branch,
    ahead: res.ahead,
    behind: res.behind,
    fileStatuses: { ...res.fileStatuses },
    dirtyDirs: [...res.dirtyDirs],
  };
}

function cacheGet(key: string): PaneGitStatusResult | null {
  const entry = statusCache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    statusCache.delete(key);
    return null;
  }
  statusCache.delete(key);
  statusCache.set(key, entry);
  return cloneResult(entry.value);
}

function cacheSet(key: string, value: PaneGitStatusResult): void {
  if (statusCache.has(key)) statusCache.delete(key);
  while (statusCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = statusCache.keys().next().value;
    if (oldest === undefined) break;
    statusCache.delete(oldest);
  }
  statusCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value: cloneResult(value),
  });
}

/** Clears the `pane/git-status` TTL cache (useful in tests). */
export function clearPaneGitCache(): void {
  statusCache.clear();
}

function unquoteGitPath(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    const inner = trimmed.slice(1, -1);
    return inner
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\")
      .replace(/\\t/g, "\t")
      .replace(/\\n/g, "\n");
  }
  return trimmed;
}

function parseBranchHeader(line: string): {
  branch: string | null;
  ahead: number;
  behind: number;
} {
  const rest = line.slice(3).trim();
  let ahead = 0;
  let behind = 0;
  const bracketMatch = /\[([^\]]+)\]\s*$/.exec(rest);
  if (bracketMatch) {
    const meta = bracketMatch[1]!;
    const a = /ahead\s+(\d+)/.exec(meta);
    const b = /behind\s+(\d+)/.exec(meta);
    if (a) ahead = Number(a[1]) || 0;
    if (b) behind = Number(b[1]) || 0;
  }
  const withoutBracket = bracketMatch
    ? rest.slice(0, bracketMatch.index).trim()
    : rest;
  if (/^HEAD\s*\(no branch\)$/i.test(withoutBracket)) {
    return { branch: "HEAD", ahead, behind };
  }
  const noCommits = /^(?:No commits yet|Initial commit) on\s+(.+)$/i.exec(
    withoutBracket,
  );
  if (noCommits) {
    return { branch: noCommits[1]!.trim(), ahead, behind };
  }
  const branch = withoutBracket.split("...")[0]?.trim() || null;
  return { branch, ahead, behind };
}

function badgeFromXY(xy: string): string {
  const x = xy[0] ?? " ";
  const y = xy[1] ?? " ";
  if (x === "?" && y === "?") return "?";
  if (x === "R" || y === "R") return "R";
  if (x === "A" || y === "A") return "A";
  if (x === "D" || y === "D") return "D";
  if (x === "C" || y === "C") return "A";
  if (x === "M" || y === "M" || x === "U" || y === "U") return "M";
  return "M";
}

function stripWinExtendedPrefix(value: string): string {
  return value.replace(/^\\\\\?\\/, "");
}

function nativeRealpath(target: string): string {
  const fn =
    typeof fs.realpathSync.native === "function"
      ? fs.realpathSync.native
      : fs.realpathSync;
  return stripWinExtendedPrefix(fn(target));
}

function resolveDisplayRoot(
  ctx: FmContext,
  requestedDir: string,
  gitRoot: string,
  gitPrefix = "",
): string {
  const p = pathApi(ctx);
  const resolvedDir = p.resolve(requestedDir);
  const resolvedGitRoot = p.resolve(gitRoot);
  if (ctx.platform !== process.platform) return resolvedGitRoot;
  const normCmp = (v: string) => {
    const stripped = stripWinExtendedPrefix(p.resolve(v));
    return ctx.platform === "win32" ? stripped.toLowerCase() : stripped;
  };
  try {
    const realRoot = nativeRealpath(resolvedGitRoot);
    const prefixParts = unquoteGitPath(gitPrefix)
      .split(/[\\/]+/)
      .filter(Boolean);
    let byPrefix = resolvedDir;
    for (let i = 0; i < prefixParts.length; i++) {
      byPrefix = p.dirname(byPrefix);
    }
    if (byPrefix && normCmp(nativeRealpath(byPrefix)) === normCmp(realRoot)) {
      return byPrefix;
    }

    const realDir = nativeRealpath(resolvedDir);
    const rel = p.relative(
      ctx.platform === "win32" ? realRoot.toLowerCase() : realRoot,
      ctx.platform === "win32" ? realDir.toLowerCase() : realDir,
    );
    if (!rel) return resolvedDir;
    if (!rel.startsWith("..") && !p.isAbsolute(rel)) {
      const parts = rel.split(/[\\/]+/).filter(Boolean);
      let candidate = resolvedDir;
      for (let i = 0; i < parts.length; i++) {
        candidate = p.dirname(candidate);
      }
      if (
        candidate &&
        normCmp(nativeRealpath(candidate)) === normCmp(realRoot)
      ) {
        return candidate;
      }
    }
  } catch {
    // Fall back to git's reported root.
  }
  return resolvedGitRoot;
}

/** Parses `git status --porcelain=v1 -b -uall` stdout into a structured status summary. */
export function parseGitPorcelain(
  ctx: FmContext,
  root: string,
  stdout: string,
): Omit<PaneGitStatusResult, "inRepo" | "root"> {
  const p = pathApi(ctx);
  const normRoot = p.resolve(root);
  let branch: string | null = null;
  let ahead = 0;
  let behind = 0;
  const fileStatuses: Record<string, string> = {};
  const dirtySet = new Set<string>();

  const lines = stdout.split(/\r?\n/);
  for (const line of lines) {
    if (!line) continue;
    if (line.startsWith("## ")) {
      const parsed = parseBranchHeader(line);
      branch = parsed.branch;
      ahead = parsed.ahead;
      behind = parsed.behind;
      continue;
    }
    if (line.length < 4) continue;
    const xy = line.slice(0, 2);
    if (xy === "!!") continue;
    let rawPath = line.slice(3);
    if ((xy[0] === "R" || xy[0] === "C") && rawPath.includes(" -> ")) {
      const arrowIdx = rawPath.lastIndexOf(" -> ");
      if (arrowIdx >= 0) rawPath = rawPath.slice(arrowIdx + 4);
    }
    const relPath = unquoteGitPath(rawPath).replace(/\/+$/, "");
    if (!relPath) continue;
    const absPath = p.resolve(normRoot, relPath);
    fileStatuses[absPath] = badgeFromXY(xy);

    let parent = p.dirname(absPath);
    while (parent !== normRoot && parent !== p.dirname(parent)) {
      if (dirtySet.has(parent)) break;
      dirtySet.add(parent);
      parent = p.dirname(parent);
    }
  }

  return {
    branch,
    ahead,
    behind,
    fileStatuses,
    dirtyDirs: [...dirtySet].sort(),
  };
}

/** Inspects the Git status for the folder in `body.path`. */
export async function paneGitStatus(
  ctx: FmContext,
  body: Record<string, any>,
): Promise<PaneGitStatusResult> {
  const dir = pathApi(ctx).resolve(absolutePath(ctx, body.path));
  const force = body.force === true;
  if (!force) {
    const cached = cacheGet(dir);
    if (cached) return cached;
  }

  const st = await fsp.stat(dir).catch(() => null);
  if (!st?.isDirectory()) {
    cacheSet(dir, NOT_IN_REPO);
    return cloneResult(NOT_IN_REPO);
  }

  try {
    const top = await runAsyncSubprocess(
      ["git", "-C", dir, "rev-parse", "--show-toplevel", "--show-prefix"],
      {
        timeoutMs: GIT_TIMEOUT_MS,
        maxOutputBytes: 64 * 1024,
      },
    );
    if (top.timedOut || top.exitCode !== 0) {
      cacheSet(dir, NOT_IN_REPO);
      return cloneResult(NOT_IN_REPO);
    }
    const topLines = top.stdout.split(/\r?\n/);
    const gitRoot = topLines[0]?.trim();
    const gitPrefix = topLines[1]?.trim() ?? "";
    if (!gitRoot) {
      cacheSet(dir, NOT_IN_REPO);
      return cloneResult(NOT_IN_REPO);
    }

    const status = await runAsyncSubprocess(
      ["git", "-C", gitRoot, "status", "--porcelain=v1", "-b", "-uall"],
      {
        timeoutMs: GIT_TIMEOUT_MS,
        maxOutputBytes: GIT_MAX_OUTPUT_BYTES,
      },
    );
    if (status.timedOut || status.exitCode !== 0) {
      cacheSet(dir, NOT_IN_REPO);
      return cloneResult(NOT_IN_REPO);
    }

    const displayRoot = resolveDisplayRoot(ctx, dir, gitRoot, gitPrefix);
    const parsed = parseGitPorcelain(ctx, displayRoot, status.stdout);
    const result: PaneGitStatusResult = {
      inRepo: true,
      root: displayRoot,
      ...parsed,
    };
    cacheSet(dir, result);
    return cloneResult(result);
  } catch {
    cacheSet(dir, NOT_IN_REPO);
    return cloneResult(NOT_IN_REPO);
  }
}

/** JSON API operations for pane Git status badges and branch info. */
export const paneGitOperations: Record<string, FmHandler> = {
  async "pane/git-status"(ctx, body) {
    return await paneGitStatus(ctx, body);
  },
};
