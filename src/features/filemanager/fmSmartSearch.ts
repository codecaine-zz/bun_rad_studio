/**
 * Backend content search (`search/contents`) and Smart Folders (`smartfolder/run`) RPC handlers.
 *
 * Content search skips `.git`, `node_modules`, hidden dirs (when `!showHidden`), binary files
 * containing a `0x00` byte in the first 4 KB, and files larger than 4 MB.
 */
import * as fs from "fs";
import { promises as fsp } from "fs";
import {
  absolutePath,
  assertFolder,
  pathApi,
  tick,
  type FmContext,
  type FmHandler,
} from "./fmCore";
import type { Entry } from "./fmList";
import { paneGitStatus } from "./fmPaneGit";
import { FmError, classify, isHiddenName } from "./fmPaths";

const MAX_RESULTS_DEFAULT = 200;
const MAX_RESULTS_HARD = 500;
const MAX_FILE_BYTES = 4 * 1024 * 1024;
const BINARY_PROBE_BYTES = 4096;
const MAX_DEPTH_DEFAULT = 12;
const DEFAULT_TIME_MS = 10_000;
const DEFAULT_LARGE_BYTES = 100 * 1024 * 1024;
const DAY_MS = 86_400_000;
const SKIP_DIRS = new Set([".git", "node_modules"]);
const SNIPPET_MAX_CHARS = 200;

/** Content-search result entry matching `Entry` plus location and match metadata. */
export interface ContentSearchEntry extends Entry {
  folder: string;
  matchLine: number;
  matchSnippet: string;
}

/** Response payload for `search/contents`. */
export interface ContentSearchResult {
  entries: ContentSearchEntry[];
  truncated: boolean;
  skipped: number;
  mode: "contents";
}

/** Smart-folder result entry matching `Entry` plus parent folder path. */
export interface SmartFolderEntry extends Entry {
  folder: string;
  gitStatus?: string;
}

/** Response payload for `smartfolder/run`. */
export interface SmartFolderResult {
  entries: SmartFolderEntry[];
  truncated: boolean;
  label: string;
}

function buildFmEntry(
  ctx: FmContext,
  full: string,
  name: string,
  st: fs.Stats,
  isDir = st.isDirectory(),
  isSymlink = st.isSymbolicLink(),
  broken = false,
): Entry {
  const execBit = ctx.platform !== "win32" && !isDir && (st.mode & 0o111) !== 0;
  const kind = classify(name, isDir, execBit);
  return {
    name,
    path: full,
    isDir,
    isSymlink,
    broken,
    size: isDir ? 0 : st.size,
    mtimeMs: st.mtimeMs,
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
    readOnly: ctx.platform === "win32" ? (st.mode & 0o200) === 0 : false,
    mode: ctx.platform === "win32" || isSymlink ? null : st.mode & 0o7777,
  };
}

function clampInt(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function findFirstContentMatch(
  text: string,
  query: string,
  caseSensitive: boolean,
): { line: number; snippet: string } | null {
  const needle = caseSensitive ? query : query.toLowerCase();
  const hay = caseSensitive ? text : text.toLowerCase();
  const idx = hay.indexOf(needle);
  if (idx < 0) return null;

  let line = 1;
  for (let i = 0; i < idx; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  let lineStart = text.lastIndexOf("\n", idx - 1) + 1;
  let lineEnd = text.indexOf("\n", idx);
  if (lineEnd < 0) lineEnd = text.length;
  let snippet = text.slice(lineStart, lineEnd).replace(/\r$/, "").trim();
  if (snippet.length > SNIPPET_MAX_CHARS) {
    const rel = Math.max(0, idx - lineStart);
    const start = Math.max(0, rel - 60);
    snippet = snippet.slice(start, start + SNIPPET_MAX_CHARS).trim();
  }
  return { line, snippet };
}

async function readTextIfNotBinary(
  filePath: string,
  knownSize: number,
  maxBytes = MAX_FILE_BYTES,
): Promise<string | null> {
  if (knownSize > maxBytes) return null;
  const fh = await fsp.open(filePath, "r").catch(() => null);
  if (!fh) return null;
  try {
    const probeLen = Math.min(knownSize, BINARY_PROBE_BYTES);
    if (probeLen > 0) {
      const probe = Buffer.alloc(probeLen);
      const { bytesRead } = await fh.read(probe, 0, probeLen, 0);
      if (probe.subarray(0, bytesRead).includes(0)) return null;
      if (knownSize <= probeLen) {
        return probe.subarray(0, bytesRead).toString("utf8");
      }
      const rest = Buffer.alloc(knownSize - bytesRead);
      const second = await fh.read(rest, 0, rest.length, bytesRead);
      return Buffer.concat([
        probe.subarray(0, bytesRead),
        rest.subarray(0, second.bytesRead),
      ]).toString("utf8");
    }
    return "";
  } catch {
    return null;
  } finally {
    await fh.close().catch(() => {});
  }
}

/** Searches recursively for text content matches under `body.path`. */
export async function searchContents(
  ctx: FmContext,
  body: Record<string, any>,
): Promise<ContentSearchResult> {
  const root = absolutePath(ctx, body.path);
  const query = typeof body.query === "string" ? body.query.trim() : "";
  if (!query) throw new FmError("BAD_REQUEST", "Type something to search for.");
  await assertFolder(root, "That folder");

  const p = pathApi(ctx);
  const showHidden = body.showHidden === true;
  const caseSensitive = body.caseSensitive === true;
  const maxResults = clampInt(
    body.maxResults,
    MAX_RESULTS_DEFAULT,
    1,
    MAX_RESULTS_DEFAULT,
  );
  const maxDepth = clampInt(body.maxDepth, MAX_DEPTH_DEFAULT, 1, 32);
  const deadline =
    Date.now() + clampInt(body.timeMs, DEFAULT_TIME_MS, 500, 30_000);

  const entries: ContentSearchEntry[] = [];
  let truncated = false;
  let skipped = 0;
  let scanned = 0;

  const queue: Array<{ dir: string; depth: number }> = [
    { dir: root, depth: 0 },
  ];

  while (queue.length > 0) {
    if (Date.now() > deadline || entries.length >= maxResults) {
      truncated = true;
      break;
    }
    const { dir, depth } = queue.shift()!;
    let dirents: fs.Dirent[];
    try {
      dirents = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      skipped++;
      continue;
    }

    for (const d of dirents) {
      if (Date.now() > deadline || entries.length >= maxResults) {
        truncated = true;
        break;
      }
      const name = d.name;
      if (SKIP_DIRS.has(name)) continue;
      if (!showHidden && isHiddenName(name, ctx.platform)) continue;

      const full = p.join(dir, name);
      if (d.isDirectory() && !d.isSymbolicLink()) {
        if (depth < maxDepth) queue.push({ dir: full, depth: depth + 1 });
        continue;
      }
      if (!d.isFile() || d.isSymbolicLink()) continue;

      scanned++;
      if (scanned % 100 === 0) await tick();

      const st = await fsp.lstat(full).catch(() => null);
      if (!st || !st.isFile() || st.size > MAX_FILE_BYTES) continue;

      const text = await readTextIfNotBinary(full, st.size, MAX_FILE_BYTES);
      if (text === null) continue;

      const match = findFirstContentMatch(text, query, caseSensitive);
      if (!match) continue;

      entries.push({
        ...buildFmEntry(ctx, full, name, st, false, false, false),
        folder: dir,
        matchLine: match.line,
        matchSnippet: match.snippet,
      });
    }
  }

  return { entries, truncated, skipped, mode: "contents" };
}

function normalizeExtList(extInput: unknown): Set<string> | null {
  if (!extInput) return null;
  const raw = Array.isArray(extInput)
    ? extInput
    : String(extInput)
        .split(",")
        .map((x) => x.trim());
  const out = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const clean = item.trim().replace(/^\./, "").toLowerCase();
    if (clean) out.add(clean);
  }
  return out.size > 0 ? out : null;
}

function matchNameQuery(name: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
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
    return re.test(name);
  }
  return name.toLowerCase().includes(q);
}

function fileExtensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function formatSmartLabel(preset: string, body: Record<string, any>): string {
  if (typeof body.label === "string" && body.label.trim()) {
    return body.label.trim();
  }
  if (preset === "modified-today") return "Modified Today";
  if (preset === "large-files") {
    const minBytes =
      typeof body.minBytes === "number" && Number.isFinite(body.minBytes)
        ? body.minBytes
        : DEFAULT_LARGE_BYTES;
    if (minBytes >= 1024 * 1024) {
      return `Large Files (> ${Math.round(minBytes / (1024 * 1024))} MB)`;
    }
    return `Large Files (> ${minBytes} B)`;
  }
  if (preset === "git-dirty") return "Git Dirty Files";
  if (typeof body.query === "string" && body.query.trim()) {
    return `Smart: ${body.query.trim()}`;
  }
  return "Smart Folder";
}

function isInsideRoot(
  ctx: FmContext,
  root: string,
  candidate: string,
): boolean {
  const p = pathApi(ctx);
  const rel = p.relative(
    ctx.platform === "win32" ? p.resolve(root).toLowerCase() : p.resolve(root),
    ctx.platform === "win32"
      ? p.resolve(candidate).toLowerCase()
      : p.resolve(candidate),
  );
  return !rel.startsWith("..") && !p.isAbsolute(rel);
}

/** Runs a built-in preset or custom saved Smart Folder query under `body.path`. */
export async function runSmartFolder(
  ctx: FmContext,
  body: Record<string, any>,
): Promise<SmartFolderResult> {
  const root = absolutePath(ctx, body.path);
  await assertFolder(root, "That folder");

  const p = pathApi(ctx);
  const preset =
    typeof body.preset === "string" ? body.preset.trim().toLowerCase() : "";
  const label = formatSmartLabel(preset, body);
  const showHidden = body.showHidden === true;
  const query = typeof body.query === "string" ? body.query.trim() : "";
  const mode =
    typeof body.mode === "string" ? body.mode.trim().toLowerCase() : "name";
  const extSet = normalizeExtList(body.ext);
  const maxResults = clampInt(
    body.maxResults,
    MAX_RESULTS_DEFAULT,
    1,
    MAX_RESULTS_HARD,
  );
  const maxDepth = clampInt(body.maxDepth, MAX_DEPTH_DEFAULT, 1, 32);

  if (preset === "git-dirty") {
    const status = await paneGitStatus(ctx, { path: root, force: true });
    if (!status.inRepo) {
      return { entries: [], truncated: false, label };
    }
    const entries: SmartFolderEntry[] = [];
    let truncated = false;
    let rootCmp = p.resolve(root);
    if (ctx.platform === process.platform) {
      try {
        rootCmp =
          typeof fs.realpathSync.native === "function"
            ? fs.realpathSync.native(rootCmp)
            : fs.realpathSync(rootCmp);
      } catch {
        // Keep resolved root.
      }
    }
    for (const [filePath, badge] of Object.entries(status.fileStatuses)) {
      if (entries.length >= maxResults) {
        truncated = true;
        break;
      }
      let checkPath = filePath;
      if (ctx.platform === process.platform) {
        try {
          checkPath =
            typeof fs.realpathSync.native === "function"
              ? fs.realpathSync.native(filePath)
              : fs.realpathSync(filePath);
        } catch {
          // Keep original path (e.g. deleted file).
        }
      }
      if (
        !isInsideRoot(ctx, root, filePath) &&
        !isInsideRoot(ctx, rootCmp, checkPath)
      ) {
        continue;
      }
      const name = p.basename(filePath);
      const folder = p.dirname(filePath);
      if (extSet && !extSet.has(fileExtensionOf(name))) continue;
      if (query && mode !== "contents" && !matchNameQuery(name, query))
        continue;

      const st = await fsp.lstat(filePath).catch(() => null);
      if (st) {
        if (query && mode === "contents") {
          const text = await readTextIfNotBinary(filePath, st.size);
          if (text === null || !findFirstContentMatch(text, query, false)) {
            continue;
          }
        }
        entries.push({
          ...buildFmEntry(ctx, filePath, name, st),
          folder,
          gitStatus: badge,
        });
      } else {
        const kind = classify(name, false, false);
        entries.push({
          name,
          path: filePath,
          isDir: false,
          isSymlink: false,
          broken: false,
          size: 0,
          mtimeMs: 0,
          kind: kind.kind,
          icon: kind.icon,
          label: badge === "D" ? "Deleted in Git" : kind.label,
          hidden: isHiddenName(name, ctx.platform),
          program: kind.program,
          preview: kind.preview,
          readOnly: false,
          mode: null,
          folder,
          gitStatus: badge,
        });
      }
    }
    return { entries, truncated, label };
  }

  let minBytes: number | null =
    typeof body.minBytes === "number" && Number.isFinite(body.minBytes)
      ? Math.max(0, body.minBytes)
      : null;
  let maxAgeMs: number | null =
    typeof body.maxAgeHours === "number" && Number.isFinite(body.maxAgeHours)
      ? Math.max(0, body.maxAgeHours * 3_600_000)
      : null;

  if (preset === "modified-today" && maxAgeMs === null) {
    maxAgeMs = DAY_MS;
  } else if (preset === "large-files" && minBytes === null) {
    minBytes = DEFAULT_LARGE_BYTES;
  }

  const now = Date.now();
  const minMtimeMs = maxAgeMs !== null ? now - maxAgeMs : null;
  const deadline = now + DEFAULT_TIME_MS;

  const entries: SmartFolderEntry[] = [];
  let truncated = false;
  let scanned = 0;

  const queue: Array<{ dir: string; depth: number }> = [
    { dir: root, depth: 0 },
  ];

  while (queue.length > 0) {
    if (Date.now() > deadline || entries.length >= maxResults) {
      truncated = true;
      break;
    }
    const { dir, depth } = queue.shift()!;
    let dirents: fs.Dirent[];
    try {
      dirents = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const d of dirents) {
      if (Date.now() > deadline || entries.length >= maxResults) {
        truncated = true;
        break;
      }
      const name = d.name;
      if (SKIP_DIRS.has(name)) continue;
      if (!showHidden && isHiddenName(name, ctx.platform)) continue;

      const full = p.join(dir, name);
      if (d.isDirectory() && !d.isSymbolicLink()) {
        if (depth < maxDepth) queue.push({ dir: full, depth: depth + 1 });
        continue;
      }
      if (!d.isFile() || d.isSymbolicLink()) continue;

      scanned++;
      if (scanned % 200 === 0) await tick();

      if (extSet && !extSet.has(fileExtensionOf(name))) continue;
      if (query && mode !== "contents" && !matchNameQuery(name, query))
        continue;

      const st = await fsp.lstat(full).catch(() => null);
      if (!st || !st.isFile()) continue;

      if (minMtimeMs !== null && st.mtimeMs < minMtimeMs) continue;
      if (minBytes !== null && st.size < minBytes) continue;

      if (query && mode === "contents") {
        const text = await readTextIfNotBinary(full, st.size);
        if (text === null || !findFirstContentMatch(text, query, false)) {
          continue;
        }
      }

      entries.push({
        ...buildFmEntry(ctx, full, name, st, false, false, false),
        folder: dir,
      });
    }
  }

  if (preset === "large-files") {
    entries.sort((a, b) => b.size - a.size);
  } else if (preset === "modified-today") {
    entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
  }

  return { entries, truncated, label };
}

/** RPC handlers for content search and smart folders. */
export const smartSearchOperations: Record<string, FmHandler> = {
  async "search/contents"(ctx, body) {
    return await searchContents(ctx, body);
  },
  async "smartfolder/run"(ctx, body) {
    return await runSmartFolder(ctx, body);
  },
};
