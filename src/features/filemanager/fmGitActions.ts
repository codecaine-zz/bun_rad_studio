/**
 * Backend Git action RPC handlers for the File Manager:
 * - `pane/git-diff`: unified diff against `HEAD` (or untracked file preview), capped at 256 KB
 * - `pane/git-branches`: list local branches and active branch
 * - `pane/git-action`: safe argv-only `stage`, `unstage`, `discard` (confirmation required), and `checkout-branch`
 *
 * All Git invocations use `runAsyncSubprocess` with argv arrays (zero shell strings)
 * and always pass `--` before file paths.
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
import { FmError } from "./fmPaths";

const GIT_TIMEOUT_MS = 5000;
const MAX_DIFF_BYTES = 256 * 1024;
const MAX_STATUS_BYTES = 128 * 1024;
const BINARY_PROBE_BYTES = 4096;

/** Response payload for `pane/git-diff`. */
export interface PaneGitDiffResult {
  inRepo: boolean;
  root: string | null;
  branch: string | null;
  status: string;
  diff: string;
  additions: number;
  deletions: number;
}

/** Response payload for `pane/git-branches`. */
export interface PaneGitBranchesResult {
  inRepo: boolean;
  current: string | null;
  branches: string[];
}

/** Response payload for `pane/git-action`. */
export interface PaneGitActionResult {
  ok: true;
  action: "stage" | "unstage" | "discard" | "checkout-branch";
  root: string;
  branch?: string;
  paths?: string[];
}

const NOT_IN_REPO_DIFF: PaneGitDiffResult = {
  inRepo: false,
  root: null,
  branch: null,
  status: "",
  diff: "",
  additions: 0,
  deletions: 0,
};

const NOT_IN_REPO_BRANCHES: PaneGitBranchesResult = {
  inRepo: false,
  current: null,
  branches: [],
};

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

function toGitRelPath(rawRel: string): string {
  return rawRel.replace(/\\/g, "/").replace(/^\/+/, "");
}

function safeRelativeToRoot(
  ctx: FmContext,
  gitRoot: string,
  targetPath: string,
): string | null {
  const p = pathApi(ctx);
  let rootForRel = p.resolve(gitRoot);
  let targetForRel = p.resolve(targetPath);
  if (ctx.platform === process.platform) {
    try {
      rootForRel = nativeRealpath(rootForRel);
    } catch {
      // Keep resolved root.
    }
    try {
      targetForRel = nativeRealpath(targetForRel);
    } catch {
      // Target may be deleted; resolve its parent instead.
      const parent = p.dirname(targetForRel);
      const base = p.basename(targetForRel);
      try {
        targetForRel = p.join(nativeRealpath(parent), base);
      } catch {
        // Keep resolved target.
      }
    }
  }
  const rel = p.relative(
    ctx.platform === "win32" ? rootForRel.toLowerCase() : rootForRel,
    ctx.platform === "win32" ? targetForRel.toLowerCase() : targetForRel,
  );
  if (rel.startsWith("..") || p.isAbsolute(rel)) return null;
  if (ctx.platform === "win32") {
    // Preserve original casing from targetForRel for the relative suffix.
    const suffix = targetForRel.slice(rootForRel.length);
    return toGitRelPath(suffix.replace(/^[\\/]+/, ""));
  }
  return toGitRelPath(rel);
}

async function resolveGitRoot(
  ctx: FmContext,
  inputPath: string,
): Promise<{ gitRoot: string; displayRoot: string; dir: string } | null> {
  const p = pathApi(ctx);
  let dir = p.resolve(inputPath);
  const st = await fsp.lstat(dir).catch(() => null);
  if (st && !st.isDirectory()) {
    dir = p.dirname(dir);
  } else if (!st) {
    // Deleted file path: walk up to nearest existing parent directory.
    let cur = p.dirname(dir);
    for (let i = 0; i < 64; i++) {
      const parentSt = await fsp.stat(cur).catch(() => null);
      if (parentSt?.isDirectory()) {
        dir = cur;
        break;
      }
      const next = p.dirname(cur);
      if (next === cur) return null;
      cur = next;
    }
  }

  try {
    const top = await runAsyncSubprocess(
      ["git", "-C", dir, "rev-parse", "--show-toplevel", "--show-prefix"],
      {
        timeoutMs: GIT_TIMEOUT_MS,
        maxOutputBytes: 64 * 1024,
      },
    );
    if (top.timedOut || top.exitCode !== 0) return null;
    const lines = top.stdout.split(/\r?\n/);
    const gitRoot = lines[0]?.trim();
    const gitPrefix = lines[1]?.trim() ?? "";
    if (!gitRoot) return null;

    let displayRoot = p.resolve(gitRoot);
    if (ctx.platform === process.platform) {
      try {
        const realRoot = nativeRealpath(displayRoot);
        const prefixParts = gitPrefix.split(/[\\/]+/).filter(Boolean);
        let candidate = dir;
        for (let i = 0; i < prefixParts.length; i++) {
          candidate = p.dirname(candidate);
        }
        const normCmp = (v: string) =>
          ctx.platform === "win32"
            ? stripWinExtendedPrefix(p.resolve(v)).toLowerCase()
            : stripWinExtendedPrefix(p.resolve(v));
        if (
          candidate &&
          normCmp(nativeRealpath(candidate)) === normCmp(realRoot)
        ) {
          displayRoot = candidate;
        }
      } catch {
        // Fall back to gitRoot.
      }
    }
    return { gitRoot, displayRoot, dir };
  } catch {
    return null;
  }
}

async function currentBranchOf(gitRoot: string): Promise<string | null> {
  const head = await runAsyncSubprocess(
    ["git", "-C", gitRoot, "rev-parse", "--abbrev-ref", "HEAD"],
    { timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: 16 * 1024 },
  );
  if (!head.timedOut && head.exitCode === 0) {
    const name = head.stdout.trim();
    if (name) return name;
  }
  const sym = await runAsyncSubprocess(
    ["git", "-C", gitRoot, "symbolic-ref", "--short", "HEAD"],
    { timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: 16 * 1024 },
  );
  if (!sym.timedOut && sym.exitCode === 0) {
    const name = sym.stdout.trim();
    if (name) return name;
  }
  return null;
}

function statusBadgeFromPorcelainLine(line: string): string {
  if (line.length < 2) return "";
  const x = line[0] ?? " ";
  const y = line[1] ?? " ";
  if (x === "?" && y === "?") return "?";
  if (x === "R" || y === "R") return "R";
  if (x === "A" || y === "A") return "A";
  if (x === "D" || y === "D") return "D";
  if (x === "C" || y === "C") return "A";
  if (x === "M" || y === "M" || x === "U" || y === "U") return "M";
  return "";
}

function countDiffStats(diff: string): {
  additions: number;
  deletions: number;
} {
  let additions = 0;
  let deletions = 0;
  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith("+") && !line.startsWith("+++ ")) additions++;
    else if (line.startsWith("-") && !line.startsWith("--- ")) deletions++;
  }
  return { additions, deletions };
}

function capUtf8Bytes(text: string, maxBytes: number): string {
  const buf = Buffer.from(text, "utf8");
  if (buf.byteLength <= maxBytes) return text;
  const notice = "\n… (diff truncated at 256 KB)";
  const allowed = Math.max(0, maxBytes - Buffer.byteLength(notice, "utf8"));
  return buf.subarray(0, allowed).toString("utf8") + notice;
}

async function buildUntrackedDiff(
  absPath: string,
  relPath: string,
): Promise<string> {
  const st = await fsp.lstat(absPath).catch(() => null);
  if (!st || !st.isFile()) return "";
  const fh = await fsp.open(absPath, "r").catch(() => null);
  if (!fh) return "";
  try {
    const readLen = Math.min(st.size, MAX_DIFF_BYTES);
    const buf = Buffer.alloc(readLen);
    const { bytesRead } = await fh.read(buf, 0, readLen, 0);
    const slice = buf.subarray(0, bytesRead);
    const probe = slice.subarray(0, Math.min(bytesRead, BINARY_PROBE_BYTES));
    if (probe.includes(0)) {
      return `--- /dev/null\n+++ b/${relPath}\nBinary file (${st.size} bytes)\n`;
    }
    const text = slice.toString("utf8");
    const rawLines = text.split(/\r?\n/);
    if (rawLines.length > 0 && rawLines[rawLines.length - 1] === "") {
      rawLines.pop();
    }
    const header = `diff --git a/${relPath} b/${relPath}\nnew file mode 100644\n--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1,${rawLines.length} @@\n`;
    const body = rawLines.map((l) => `+${l}`).join("\n");
    const combined = body ? `${header}${body}\n` : header;
    return capUtf8Bytes(combined, MAX_DIFF_BYTES);
  } finally {
    await fh.close().catch(() => {});
  }
}

/** Validates a Git branch name so it cannot be interpreted as a CLI flag or contain invalid characters. */
export function isValidBranchRef(branch: unknown): branch is string {
  if (typeof branch !== "string" || branch.length === 0) return false;
  if (branch.startsWith("-")) return false;
  if (/[\x00-\x20\x7f~^:?*[\\]/.test(branch)) return false;
  if (branch.includes("..") || branch.includes("@{") || branch.includes("//"))
    return false;
  if (branch.endsWith("/") || branch.endsWith(".") || branch.endsWith(".lock"))
    return false;
  return true;
}

/** Returns a unified Git diff against `HEAD` (or untracked preview) for `body.path`. */
export async function paneGitDiff(
  ctx: FmContext,
  body: Record<string, any>,
): Promise<PaneGitDiffResult> {
  const target = absolutePath(ctx, body.path);
  const repo = await resolveGitRoot(ctx, target);
  if (!repo) return { ...NOT_IN_REPO_DIFF };

  const relPath = safeRelativeToRoot(ctx, repo.gitRoot, target);
  if (relPath === null) return { ...NOT_IN_REPO_DIFF };

  const branch = await currentBranchOf(repo.gitRoot);
  const statusArgs = relPath
    ? ["git", "-C", repo.gitRoot, "status", "--porcelain=v1", "--", relPath]
    : ["git", "-C", repo.gitRoot, "status", "--porcelain=v1"];
  const statusRes = await runAsyncSubprocess(statusArgs, {
    timeoutMs: GIT_TIMEOUT_MS,
    maxOutputBytes: MAX_STATUS_BYTES,
  });
  const firstStatusLine =
    !statusRes.timedOut && statusRes.exitCode === 0
      ? (statusRes.stdout.split(/\r?\n/).find(Boolean) ?? "")
      : "";
  const status = relPath ? statusBadgeFromPorcelainLine(firstStatusLine) : "";

  const diffArgs = relPath
    ? ["git", "-C", repo.gitRoot, "diff", "HEAD", "--", relPath]
    : ["git", "-C", repo.gitRoot, "diff", "HEAD"];
  let diffRes = await runAsyncSubprocess(diffArgs, {
    timeoutMs: GIT_TIMEOUT_MS,
    maxOutputBytes: MAX_DIFF_BYTES,
  });

  if (
    diffRes.exitCode !== 0 &&
    !diffRes.timedOut &&
    /HEAD/i.test(diffRes.stderr)
  ) {
    // Unborn repository (no commits yet): combine cached + unstaged diffs.
    const stagedArgs = relPath
      ? ["git", "-C", repo.gitRoot, "diff", "--cached", "--", relPath]
      : ["git", "-C", repo.gitRoot, "diff", "--cached"];
    diffRes = await runAsyncSubprocess(stagedArgs, {
      timeoutMs: GIT_TIMEOUT_MS,
      maxOutputBytes: MAX_DIFF_BYTES,
    });
  }

  let diff = !diffRes.timedOut && diffRes.exitCode === 0 ? diffRes.stdout : "";
  if (
    diffRes.truncatedStdout ||
    Buffer.byteLength(diff, "utf8") > MAX_DIFF_BYTES
  ) {
    diff = capUtf8Bytes(diff, MAX_DIFF_BYTES);
  }

  if (!diff && relPath && status === "?") {
    diff = await buildUntrackedDiff(target, relPath);
  }

  const { additions, deletions } = countDiffStats(diff);
  return {
    inRepo: true,
    root: repo.displayRoot,
    branch,
    status,
    diff,
    additions,
    deletions,
  };
}

/** Lists local Git branches for the repository containing `body.path`. */
export async function paneGitBranches(
  ctx: FmContext,
  body: Record<string, any>,
): Promise<PaneGitBranchesResult> {
  const target = absolutePath(ctx, body.path);
  const repo = await resolveGitRoot(ctx, target);
  if (!repo) return { ...NOT_IN_REPO_BRANCHES };

  const res = await runAsyncSubprocess(
    ["git", "-C", repo.gitRoot, "branch", "--format=%(refname:short)\t%(HEAD)"],
    { timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: MAX_DIFF_BYTES },
  );
  if (res.timedOut || res.exitCode !== 0) {
    return {
      inRepo: true,
      current: await currentBranchOf(repo.gitRoot),
      branches: [],
    };
  }

  const branches: string[] = [];
  let current: string | null = null;
  for (const line of res.stdout.split(/\r?\n/)) {
    if (!line) continue;
    const tabIdx = line.indexOf("\t");
    const name = (tabIdx >= 0 ? line.slice(0, tabIdx) : line).trim();
    const headFlag = tabIdx >= 0 ? line.slice(tabIdx + 1).trim() : "";
    if (!name) continue;
    branches.push(name);
    if (headFlag === "*") current = name;
  }
  return { inRepo: true, current, branches };
}

function collectRelPaths(
  ctx: FmContext,
  gitRoot: string,
  body: Record<string, any>,
): string[] {
  const rawList: unknown[] = Array.isArray(body.paths)
    ? body.paths
    : body.path !== undefined
      ? [body.path]
      : [];
  if (rawList.length === 0) {
    throw new FmError("BAD_REQUEST", "Select at least one file.");
  }
  const relPaths: string[] = [];
  for (const item of rawList) {
    const abs = absolutePath(ctx, item);
    const rel = safeRelativeToRoot(ctx, gitRoot, abs);
    if (rel === null) {
      throw new FmError(
        "BAD_PATH",
        "One or more selected items are outside the Git repository.",
      );
    }
    if (!rel) {
      throw new FmError("BAD_REQUEST", "Select files inside the repository.");
    }
    if (!relPaths.includes(rel)) relPaths.push(rel);
  }
  return relPaths;
}

/** Performs safe argv-only Git actions (`stage`, `unstage`, `discard`, `checkout-branch`). */
export async function paneGitAction(
  ctx: FmContext,
  body: Record<string, any>,
): Promise<PaneGitActionResult> {
  const action = body.action;
  if (
    action !== "stage" &&
    action !== "unstage" &&
    action !== "discard" &&
    action !== "checkout-branch"
  ) {
    throw new FmError(
      "BAD_REQUEST",
      `Unsupported Git action: ${String(action)}`,
    );
  }

  const anchorInput =
    body.root ??
    body.path ??
    (Array.isArray(body.paths) ? body.paths[0] : undefined);
  const anchorPath = absolutePath(ctx, anchorInput);
  const repo = await resolveGitRoot(ctx, anchorPath);
  if (!repo) {
    throw new FmError(
      "BAD_REQUEST",
      "That folder is not inside a Git repository.",
    );
  }

  if (action === "checkout-branch") {
    const branch = body.branch;
    if (!isValidBranchRef(branch)) {
      throw new FmError("BAD_REQUEST", "Invalid Git branch name.");
    }
    const res = await runAsyncSubprocess(
      ["git", "-C", repo.gitRoot, "checkout", branch],
      { timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: MAX_STATUS_BYTES },
    );
    if (res.timedOut || res.exitCode !== 0) {
      throw new FmError(
        "GIT_FAILED",
        res.timedOut
          ? "Git checkout timed out."
          : (res.stderr || res.stdout || "Git checkout failed.").trim(),
      );
    }
    return {
      ok: true,
      action,
      root: repo.displayRoot,
      branch,
    };
  }

  const relPaths = collectRelPaths(ctx, repo.gitRoot, body);

  if (action === "stage") {
    const res = await runAsyncSubprocess(
      ["git", "-C", repo.gitRoot, "add", "--", ...relPaths],
      { timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: MAX_STATUS_BYTES },
    );
    if (res.timedOut || res.exitCode !== 0) {
      throw new FmError(
        "GIT_FAILED",
        res.timedOut
          ? "Git add timed out."
          : (res.stderr || res.stdout || "Git add failed.").trim(),
      );
    }
    return { ok: true, action, root: repo.displayRoot, paths: relPaths };
  }

  if (action === "unstage") {
    let res = await runAsyncSubprocess(
      ["git", "-C", repo.gitRoot, "reset", "HEAD", "--", ...relPaths],
      { timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: MAX_STATUS_BYTES },
    );
    if (
      !res.timedOut &&
      res.exitCode !== 0 &&
      /HEAD|ambiguous argument|unknown revision/i.test(res.stderr)
    ) {
      res = await runAsyncSubprocess(
        ["git", "-C", repo.gitRoot, "rm", "--cached", "--", ...relPaths],
        { timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: MAX_STATUS_BYTES },
      );
    }
    if (res.timedOut || res.exitCode !== 0) {
      throw new FmError(
        "GIT_FAILED",
        res.timedOut
          ? "Git unstage timed out."
          : (res.stderr || res.stdout || "Git unstage failed.").trim(),
      );
    }
    return { ok: true, action, root: repo.displayRoot, paths: relPaths };
  }

  // action === "discard"
  if (body.confirmed !== true) {
    throw new FmError(
      "BAD_REQUEST",
      "Discarding Git changes requires explicit confirmation.",
    );
  }
  const res = await runAsyncSubprocess(
    ["git", "-C", repo.gitRoot, "checkout", "--", ...relPaths],
    { timeoutMs: GIT_TIMEOUT_MS, maxOutputBytes: MAX_STATUS_BYTES },
  );
  if (res.timedOut || res.exitCode !== 0) {
    throw new FmError(
      "GIT_FAILED",
      res.timedOut
        ? "Git discard timed out."
        : (res.stderr || res.stdout || "Git checkout failed.").trim(),
    );
  }
  return { ok: true, action, root: repo.displayRoot, paths: relPaths };
}

/** RPC handlers for Git diffs, branches, and safe working-tree actions. */
export const gitActionOperations: Record<string, FmHandler> = {
  async "pane/git-diff"(ctx, body) {
    return await paneGitDiff(ctx, body);
  },
  async "pane/git-branches"(ctx, body) {
    return await paneGitBranches(ctx, body);
  },
  async "pane/git-action"(ctx, body) {
    return await paneGitAction(ctx, body);
  },
};
