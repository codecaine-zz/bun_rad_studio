/**
 * Virtual Archive Browser & Selective Extraction.
 *
 * Lists entries inside `.zip` (and zip-family) archives natively via `fmZip.ts` central-directory parsing,
 * and `.tar`/`.tar.gz`/`.tgz`/`.tar.bz2`/`.tar.xz`/`.tar.zst` archives via `bsdtar`/`tar` argv arrays (no shell).
 * Previews individual text/image entries capped at 512 KB, and selectively extracts validated entries into a
 * target directory with strict zip-slip, path-traversal, symlink, and `O_EXCL` non-overwrite protections.
 */
import { randomBytes } from "crypto";
import * as fs from "fs";
import { promises as fsp } from "fs";
import { tmpdir } from "os";
import * as nodePath from "path";
import {
  absolutePath,
  assertCreatable,
  assertFolder,
  pathApi,
  type FmContext,
} from "./fmCore";
import { FmError, uniqueName, validateName } from "./fmPaths";
import { resolveTool } from "./fmToolDetect";
import { archiveExtensionOf } from "./fmExtract";
import { readCentralDirectory, readZipEntry, safeEntryPath } from "./fmZip";

/** Maximum bytes returned when previewing a single archive entry (512 KB). */
export const MAX_PREVIEW_BYTES = 512 * 1024;
/** Maximum number of entries surfaced when listing an archive. */
export const MAX_LIST_ARCHIVE_ENTRIES = 50_000;
/** Maximum bytes allowed for a single selectively extracted entry (512 MB). */
export const MAX_EXTRACT_ENTRY_BYTES = 512 * 1024 * 1024;

const ZIP_FAMILY_EXTS = new Set([
  "zip",
  "cbz",
  "whl",
  "jar",
  "apk",
  "ipa",
  "xpi",
]);
const TAR_FAMILY_EXTS = new Set([
  "tar",
  "tar.gz",
  "tgz",
  "tar.bz2",
  "tbz2",
  "tbz",
  "tar.xz",
  "txz",
  "tar.zst",
  "tzst",
]);

const IMAGE_MIMES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  ico: "image/x-icon",
  avif: "image/avif",
};

/** One entry returned by `listArchiveEntries`. */
export interface ArchiveEntryInfo {
  /** Normalized entry path inside the archive (POSIX slashes). */
  name: string;
  /** Raw entry name as stored in the archive. */
  rawName: string;
  isDir: boolean;
  isSymlink: boolean;
  size: number;
  compressedSize: number;
  mtimeMs: number;
  safe: boolean;
  skipReason: string | null;
}

/** Result returned by `listArchiveEntries`. */
export interface ArchiveListResult {
  archivePath: string;
  format: "zip" | "tar";
  entries: ArchiveEntryInfo[];
  truncated: boolean;
  totalEntries: number;
}

/** Result returned by `previewArchiveEntry`. */
export interface ArchivePreviewResult {
  archivePath: string;
  entryName: string;
  size: number;
  mime: string;
  isText: boolean;
  isImage: boolean;
  truncated: boolean;
  /** UTF-8 text when `isText`, base64 data URL when `isImage`, or `""` for binary files. */
  content: string;
}

/** Result returned by `extractArchiveEntries`. */
export interface ArchiveSelectiveExtractResult {
  archivePath: string;
  destDir: string;
  extracted: Array<{ entry: string; target: string; bytes: number }>;
  skipped: string[];
}

/** Returns true when `name` has an archive extension supported by the virtual browser. */
export function isBrowsableArchiveName(name: string): boolean {
  const ext = archiveExtensionOf(name);
  return ZIP_FAMILY_EXTS.has(ext) || TAR_FAMILY_EXTS.has(ext);
}

function archiveFormatOf(path: string): "zip" | "tar" {
  const ext = archiveExtensionOf(nodePath.basename(path));
  if (ZIP_FAMILY_EXTS.has(ext)) return "zip";
  if (TAR_FAMILY_EXTS.has(ext)) return "tar";
  throw new FmError(
    "UNSUPPORTED_ARCHIVE",
    `Browsing .${ext || "unknown"} archives isn't supported here yet. Supported: .zip, .tar, .tar.gz, .tgz, .tar.bz2, .tar.xz, .tar.zst.`,
  );
}

function pickTarBinary(ctx: FmContext): string {
  const bsdtar = resolveTool(ctx, "bsdtar");
  if (bsdtar) return bsdtar;
  const fromPath = Bun.which("bsdtar") ?? Bun.which("tar");
  if (fromPath) return fromPath;
  throw new FmError(
    "TOOL_MISSING",
    "Reading tar archives requires bsdtar or tar to be installed.",
  );
}

async function runArgvCapture(
  argv: string[],
  maxBytes: number,
  timeoutMs = 20_000,
): Promise<{
  stdout: Buffer;
  stderr: string;
  code: number;
  truncated: boolean;
}> {
  const proc = Bun.spawn(argv, {
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
  });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try {
      proc.kill();
    } catch {}
  }, timeoutMs);

  const chunks: Buffer[] = [];
  let total = 0;
  let truncated = false;
  const readStdout = (async () => {
    const reader = proc.stdout.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        if (total + buf.length > maxBytes) {
          const keep = Math.max(0, maxBytes - total);
          if (keep > 0) chunks.push(buf.subarray(0, keep));
          total = maxBytes;
          truncated = true;
          try {
            proc.kill();
          } catch {}
          break;
        }
        chunks.push(buf);
        total += buf.length;
      }
    } finally {
      reader.releaseLock();
    }
  })();

  const readStderr = new Response(proc.stderr).text().catch(() => "");
  const [code, stderr] = await Promise.all([
    proc.exited.catch(() => -1),
    readStderr,
    readStdout.catch(() => {}),
  ]).then(([c, err]) => [c, err] as const);
  clearTimeout(timer);

  if (timedOut) {
    throw new FmError("TIMEOUT", "Reading the archive took too long.");
  }
  return {
    stdout: Buffer.concat(chunks),
    stderr,
    code,
    truncated,
  };
}

function validateSafeArchiveEntryName(
  rawName: string,
  platform: FmContext["platform"],
  isSymlink: boolean,
): { safe: boolean; parts: string[]; skipReason: string | null } {
  if (rawName.includes("\0")) {
    return {
      safe: false,
      parts: [],
      skipReason: "it contains a null character",
    };
  }
  if (isSymlink) {
    return {
      safe: false,
      parts: [],
      skipReason: "symbolic links inside archives aren't allowed",
    };
  }
  const safe = safeEntryPath(rawName, platform);
  if ("skip" in safe) {
    return { safe: false, parts: [], skipReason: safe.skip };
  }
  return { safe: true, parts: safe.path, skipReason: null };
}

export function parseTarVerboseLine(
  line: string,
  platform: FmContext["platform"],
): ArchiveEntryInfo | null {
  const trimmed = line.replace(/\r$/, "");
  if (!trimmed.trim()) return null;
  // POSIX/BSD/GNU `tar -tvf` lines:
  // BSD: drwxr-xr-x  0 user group  0 Jan  1 00:00 dir/
  // BSD: -rw-r--r--  0 501  20   123 2025-01-01 12:30 path/to/file.txt
  // GNU: -rw-r--r-- runner/runner 15 2026-12-27 22:36 alpha.txt
  // Sym: lrwxr-xr-x  0 user group  0 Jan  1 00:00 link -> target
  const m =
    /^([dlhbcps-])([rwxsStT-]{9}[+@.]?)\s+(?:\d+\s+)?\S+(?:\s+(?!\d+(?:,\s*\d+)?\s+(?:\d{4}-\d{2}-\d{2}\s|[A-Z][a-z]{2}\s))\S+)?\s+(\d+(?:,\s*\d+)?)\s+((?:\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?)|(?:[A-Z][a-z]{2}\s+\d{1,2}\s+(?:\d{2}:\d{2}|\d{4})))\s+(.+)$/.exec(
      trimmed,
    );
  if (!m) return null;
  const typeChar = m[1]!;
  const size = Number.parseInt(m[3]!, 10) || 0;
  const dateText = m[4]!;
  let namePart = m[5]!;
  const isSymlink = typeChar === "l" || typeChar === "h";
  if (typeChar === "l" && namePart.includes(" -> ")) {
    namePart = namePart.slice(0, namePart.indexOf(" -> "));
  } else if (typeChar === "h" && namePart.includes(" link to ")) {
    namePart = namePart.slice(0, namePart.indexOf(" link to "));
  }
  const isDir = typeChar === "d" || namePart.endsWith("/");
  const parsedMs = Date.parse(dateText);
  const check = validateSafeArchiveEntryName(namePart, platform, isSymlink);
  return {
    name: namePart.replace(/\\/g, "/"),
    rawName: namePart,
    isDir,
    isSymlink,
    size: isDir ? 0 : size,
    compressedSize: 0,
    mtimeMs: Number.isFinite(parsedMs) ? parsedMs : 0,
    safe: check.safe,
    skipReason: check.skipReason,
  };
}

/** Lists entries in a `.zip` or `.tar*` archive without extracting it. */
export async function listArchiveEntries(
  ctx: FmContext,
  archiveInput: unknown,
): Promise<ArchiveListResult> {
  const archivePath = absolutePath(ctx, archiveInput);
  const st = await fsp.stat(archivePath).catch(() => null);
  if (!st || !st.isFile()) {
    throw new FmError(
      "NOT_A_FILE",
      "That archive doesn't exist or isn't a file.",
    );
  }
  const format = archiveFormatOf(archivePath);
  if (format === "zip") {
    const handle = await fsp.open(archivePath, "r");
    try {
      const central = await readCentralDirectory(handle, st.size);
      const truncated = central.length > MAX_LIST_ARCHIVE_ENTRIES;
      const entries: ArchiveEntryInfo[] = central
        .slice(0, MAX_LIST_ARCHIVE_ENTRIES)
        .map((e) => {
          const isSymlink = (e.mode & 0o170000) === 0o120000;
          const check = validateSafeArchiveEntryName(
            e.name,
            ctx.platform,
            isSymlink,
          );
          return {
            name: e.name.replace(/\\/g, "/"),
            rawName: e.name,
            isDir: e.isDir,
            isSymlink,
            size: e.isDir ? 0 : e.usize,
            compressedSize: e.csize,
            mtimeMs: e.mtime.getTime(),
            safe: check.safe,
            skipReason: check.skipReason,
          };
        });
      return {
        archivePath,
        format,
        entries,
        truncated,
        totalEntries: central.length,
      };
    } finally {
      await handle.close();
    }
  }

  const tarBin = pickTarBinary(ctx);
  const res = await runArgvCapture(
    [tarBin, "-tvf", archivePath],
    16 * 1024 * 1024,
  );
  if (res.code !== 0 && res.stdout.length === 0) {
    throw new FmError(
      "BAD_ARCHIVE",
      res.stderr.trim() || "Couldn't read the contents of that tar archive.",
    );
  }
  const lines = res.stdout.toString("utf8").split("\n");
  const entries: ArchiveEntryInfo[] = [];
  for (const line of lines) {
    const parsed = parseTarVerboseLine(line, ctx.platform);
    if (!parsed) continue;
    entries.push(parsed);
    if (entries.length >= MAX_LIST_ARCHIVE_ENTRIES) break;
  }
  return {
    archivePath,
    format,
    entries,
    truncated: res.truncated || entries.length >= MAX_LIST_ARCHIVE_ENTRIES,
    totalEntries: entries.length,
  };
}

function classifyPreviewBuffer(
  entryName: string,
  buf: Buffer,
  truncated: boolean,
): Omit<ArchivePreviewResult, "archivePath" | "entryName" | "size"> {
  const dot = entryName.lastIndexOf(".");
  const ext = dot >= 0 ? entryName.slice(dot + 1).toLowerCase() : "";
  const imgMime = IMAGE_MIMES[ext];
  if (imgMime && !truncated) {
    return {
      mime: imgMime,
      isText: false,
      isImage: true,
      truncated: false,
      content: `data:${imgMime};base64,${buf.toString("base64")}`,
    };
  }
  const sample = buf.subarray(0, Math.min(buf.length, 8192));
  let hasNull = false;
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] === 0) {
      hasNull = true;
      break;
    }
  }
  if (hasNull) {
    return {
      mime: "application/octet-stream",
      isText: false,
      isImage: false,
      truncated,
      content: "",
    };
  }
  return {
    mime: "text/plain; charset=utf-8",
    isText: true,
    isImage: false,
    truncated,
    content: buf.toString("utf8"),
  };
}

/** Previews a single safe file entry from a `.zip` or `.tar*` archive, capped at `maxBytes` (default 512 KB). */
export async function previewArchiveEntry(
  ctx: FmContext,
  archiveInput: unknown,
  entryNameInput: unknown,
  maxBytes = MAX_PREVIEW_BYTES,
): Promise<ArchivePreviewResult> {
  if (typeof entryNameInput !== "string" || !entryNameInput.trim()) {
    throw new FmError("BAD_REQUEST", "Choose an archive entry to preview.");
  }
  const cap = Math.max(1024, Math.min(MAX_PREVIEW_BYTES, maxBytes));
  const archivePath = absolutePath(ctx, archiveInput);
  const st = await fsp.stat(archivePath).catch(() => null);
  if (!st || !st.isFile()) {
    throw new FmError("NOT_A_FILE", "That archive doesn't exist.");
  }
  const check = validateSafeArchiveEntryName(
    entryNameInput,
    ctx.platform,
    false,
  );
  if (!check.safe) {
    throw new FmError(
      "UNSAFE_ENTRY",
      `Refused to preview "${entryNameInput}": ${check.skipReason}.`,
    );
  }
  const targetNorm = entryNameInput.replace(/\\/g, "/");
  const format = archiveFormatOf(archivePath);

  if (format === "zip") {
    const handle = await fsp.open(archivePath, "r");
    try {
      const central = await readCentralDirectory(handle, st.size);
      const entry = central.find(
        (e) =>
          e.name.replace(/\\/g, "/") === targetNorm ||
          e.name === entryNameInput,
      );
      if (!entry) {
        throw new FmError(
          "NOT_FOUND",
          `"${entryNameInput}" isn't in this archive.`,
        );
      }
      if ((entry.mode & 0o170000) === 0o120000) {
        throw new FmError(
          "UNSAFE_ENTRY",
          "Symbolic links inside archives can't be previewed.",
        );
      }
      if (entry.isDir) {
        throw new FmError(
          "BAD_REQUEST",
          "Select a file (not a folder) to preview.",
        );
      }
      if (entry.usize > cap) {
        // Only read full entry up to cap+1 bytes if small enough; refuse huge entries cleanly.
        const dot = entry.name.lastIndexOf(".");
        const ext = dot >= 0 ? entry.name.slice(dot + 1).toLowerCase() : "";
        if (IMAGE_MIMES[ext]) {
          throw new FmError(
            "TOO_BIG",
            `This image is larger than the ${Math.round(cap / 1024)} KB preview limit.`,
          );
        }
        throw new FmError(
          "TOO_BIG",
          `"${entry.name}" is larger than the ${Math.round(cap / 1024)} KB preview limit. Extract it to inspect.`,
        );
      }
      const data = await readZipEntry(handle, st.size, entry, cap);
      const info = classifyPreviewBuffer(entry.name, data, false);
      return {
        archivePath,
        entryName: entry.name,
        size: entry.usize,
        ...info,
      };
    } finally {
      await handle.close();
    }
  }

  // Tar format: verify entry exists & is safe and not a symlink first.
  const list = await listArchiveEntries(ctx, archivePath);
  const entry = list.entries.find(
    (e) => e.name === targetNorm || e.rawName === entryNameInput,
  );
  if (!entry) {
    throw new FmError(
      "NOT_FOUND",
      `"${entryNameInput}" isn't in this archive.`,
    );
  }
  if (!entry.safe || entry.isSymlink) {
    throw new FmError(
      "UNSAFE_ENTRY",
      `Refused to preview "${entry.name}": ${entry.skipReason ?? "unsafe entry"}.`,
    );
  }
  if (entry.isDir) {
    throw new FmError(
      "BAD_REQUEST",
      "Select a file (not a folder) to preview.",
    );
  }
  if (entry.rawName.startsWith("-")) {
    throw new FmError(
      "UNSAFE_ENTRY",
      "Entries whose names begin with '-' can't be previewed safely.",
    );
  }
  const tarBin = pickTarBinary(ctx);
  const res = await runArgvCapture(
    [tarBin, "-xOf", archivePath, "--", entry.rawName],
    cap + 1,
  );
  if (res.code !== 0 && res.stdout.length === 0) {
    throw new FmError(
      "BAD_ARCHIVE",
      res.stderr.trim() || `Couldn't read "${entry.name}" from the archive.`,
    );
  }
  const truncated = res.truncated || res.stdout.length > cap;
  const sliced = truncated ? res.stdout.subarray(0, cap) : res.stdout;
  const info = classifyPreviewBuffer(entry.name, sliced, truncated);
  return {
    archivePath,
    entryName: entry.name,
    size: entry.size || sliced.length,
    ...info,
  };
}

async function writeExclusiveFile(
  destDir: string,
  desiredName: string,
  data: Buffer,
  platform: FmContext["platform"],
): Promise<string> {
  const reason = validateName(desiredName, platform);
  if (reason) throw new FmError("BAD_NAME", reason);
  const existing = await fsp.readdir(destDir);
  const ci = platform !== "linux";
  const taken = new Set(existing.map((n) => (ci ? n.toLowerCase() : n)));
  const finalName = uniqueName(desiredName, (candidate) => {
    const k = ci ? candidate.toLowerCase() : candidate;
    if (taken.has(k)) return true;
    try {
      fs.lstatSync(nodePath.join(destDir, candidate));
      return true;
    } catch {
      return false;
    }
  });
  const target = nodePath.join(destDir, finalName);
  if (nodePath.dirname(target) !== nodePath.resolve(destDir)) {
    throw new FmError("UNSAFE_ENTRY", "Target escaped the destination folder.");
  }
  const fh = await fsp.open(
    target,
    fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL,
    0o644,
  );
  try {
    await fh.writeFile(data);
  } finally {
    await fh.close();
  }
  return target;
}

/**
 * Selectively extracts individual entries into `destDir` using non-overwriting `uniqueName` + `O_EXCL`.
 * Refuses `..`, absolute paths, drive letters, and symlinks.
 */
export async function extractArchiveEntries(
  ctx: FmContext,
  archiveInput: unknown,
  entryNamesInput: unknown,
  destInput: unknown,
): Promise<ArchiveSelectiveExtractResult> {
  if (!Array.isArray(entryNamesInput) || entryNamesInput.length === 0) {
    throw new FmError("BAD_REQUEST", "Select at least one entry to extract.");
  }
  const archivePath = absolutePath(ctx, archiveInput);
  const destDir = absolutePath(ctx, destInput);
  await assertFolder(destDir, "The destination folder");
  assertCreatable(ctx, destDir);
  const st = await fsp.stat(archivePath).catch(() => null);
  if (!st || !st.isFile()) {
    throw new FmError("NOT_A_FILE", "That archive doesn't exist.");
  }

  const p = pathApi(ctx);
  const requested = entryNamesInput.filter(
    (x): x is string => typeof x === "string" && x.length > 0,
  );
  const extracted: ArchiveSelectiveExtractResult["extracted"] = [];
  const skipped: string[] = [];
  const format = archiveFormatOf(archivePath);

  if (format === "zip") {
    const handle = await fsp.open(archivePath, "r");
    try {
      const central = await readCentralDirectory(handle, st.size);
      for (const reqName of requested) {
        const norm = reqName.replace(/\\/g, "/");
        const entry = central.find(
          (e) => e.name.replace(/\\/g, "/") === norm || e.name === reqName,
        );
        if (!entry) {
          skipped.push(`"${reqName}": not found in archive.`);
          continue;
        }
        const isSymlink = (entry.mode & 0o170000) === 0o120000;
        const check = validateSafeArchiveEntryName(
          entry.name,
          ctx.platform,
          isSymlink,
        );
        if (!check.safe) {
          skipped.push(`"${entry.name}": ${check.skipReason}.`);
          continue;
        }
        if (entry.isDir) {
          skipped.push(`"${entry.name}": skipped folder entry.`);
          continue;
        }
        const base = check.parts[check.parts.length - 1]!;
        const data = await readZipEntry(
          handle,
          st.size,
          entry,
          MAX_EXTRACT_ENTRY_BYTES,
        );
        const target = await writeExclusiveFile(
          destDir,
          base,
          data,
          ctx.platform,
        );
        extracted.push({ entry: entry.name, target, bytes: data.length });
      }
      return { archivePath, destDir, extracted, skipped };
    } finally {
      await handle.close();
    }
  }

  // Tar format: extract each validated entry into an isolated temp directory, verify non-symlink, then copy with O_EXCL.
  const list = await listArchiveEntries(ctx, archivePath);
  const tarBin = pickTarBinary(ctx);
  const stageDir = await fsp.mkdtemp(nodePath.join(tmpdir(), "fm-arch-sel-"));
  try {
    for (const reqName of requested) {
      const norm = reqName.replace(/\\/g, "/");
      const entry = list.entries.find(
        (e) => e.name === norm || e.rawName === reqName,
      );
      if (!entry) {
        skipped.push(`"${reqName}": not found in archive.`);
        continue;
      }
      const check = validateSafeArchiveEntryName(
        entry.name,
        ctx.platform,
        entry.isSymlink,
      );
      if (!check.safe) {
        skipped.push(`"${entry.name}": ${check.skipReason}.`);
        continue;
      }
      if (entry.isDir) {
        skipped.push(`"${entry.name}": skipped folder entry.`);
        continue;
      }
      if (entry.rawName.startsWith("-")) {
        skipped.push(`"${entry.name}": unsafe leading '-'.`);
        continue;
      }
      const subDir = nodePath.join(stageDir, randomBytes(6).toString("hex"));
      await fsp.mkdir(subDir, { recursive: true });
      const res = await runArgvCapture(
        [
          tarBin,
          "--no-same-owner",
          "--no-same-permissions",
          "-xf",
          archivePath,
          "-C",
          subDir,
          "--",
          entry.rawName,
        ],
        1024 * 1024,
        30_000,
      );
      if (res.code !== 0) {
        skipped.push(
          `"${entry.name}": ${res.stderr.trim() || "failed to extract"}.`,
        );
        continue;
      }
      const extractedPath = nodePath.join(subDir, ...check.parts);
      const rel = nodePath.relative(subDir, extractedPath);
      if (rel.startsWith("..") || nodePath.isAbsolute(rel)) {
        skipped.push(`"${entry.name}": path escaped staging directory.`);
        continue;
      }
      const lst = await fsp.lstat(extractedPath).catch(() => null);
      if (!lst || lst.isSymbolicLink() || !lst.isFile()) {
        skipped.push(`"${entry.name}": refused symlink or non-file entry.`);
        continue;
      }
      if (lst.size > MAX_EXTRACT_ENTRY_BYTES) {
        skipped.push(`"${entry.name}": exceeded max extraction size.`);
        continue;
      }
      const base = p.basename(extractedPath);
      const existing = await fsp.readdir(destDir);
      const ci = ctx.platform !== "linux";
      const taken = new Set(existing.map((n) => (ci ? n.toLowerCase() : n)));
      const finalName = uniqueName(base, (candidate) => {
        if (taken.has(ci ? candidate.toLowerCase() : candidate)) return true;
        try {
          fs.lstatSync(p.join(destDir, candidate));
          return true;
        } catch {
          return false;
        }
      });
      const target = p.join(destDir, finalName);
      await fsp.copyFile(extractedPath, target, fs.constants.COPYFILE_EXCL);
      extracted.push({ entry: entry.name, target, bytes: lst.size });
    }
    return { archivePath, destDir, extracted, skipped };
  } finally {
    await fsp.rm(stageDir, { recursive: true, force: true }).catch(() => {});
  }
}
