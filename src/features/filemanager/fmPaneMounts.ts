/**
 * First-Class Pane Virtual Mounts (`archive://` & `remote://`) and Background Transfer Jobs.
 *
 * - `mount/archive-dir`: returns immediate virtual child folders & files at `dir` inside a `.zip`/`.tar*` archive
 * - `mount/remote-dir`: wraps `fmRemote.ts` directory listing with normalized breadcrumbs & `remote://` URI
 * - `mount/transfer`: queues background copy jobs via `ctx.jobs` (`local-to-remote`, `remote-to-local`,
 *   `archive-to-local`) returning `{ jobId }` compatible with `fmJobs.ts`
 */
import * as nodePath from "path";
import { absolutePath, type FmContext } from "./fmCore";
import { FmError } from "./fmPaths";
import { extractArchiveEntries, listArchiveEntries } from "./fmArchiveBrowse";
import {
  downloadRemoteFile,
  listRemoteEntries,
  uploadRemoteFile,
  type RemoteEntry,
  type RemoteProtocol,
} from "./fmRemote";
import type { JobStepSpec } from "./fmJobs";

/** Breadcrumb segment for an archive or remote virtual mount. */
export interface MountBreadcrumb {
  name: string;
  dir: string;
}

/** Immediate virtual child entry inside an archive directory listing. */
export interface ArchiveVirtualEntry {
  name: string;
  path: string;
  isDir: boolean;
  size: number;
  compressedSize: number;
  mtimeMs: number;
  safe: boolean;
  skipReason: string | null;
  count?: number;
}

/** Result returned by `mountArchiveDir`. */
export interface MountArchiveDirResult {
  mountUri: string;
  archivePath: string;
  format: "zip" | "tar";
  dir: string;
  parent: string | null;
  breadcrumbs: MountBreadcrumb[];
  entries: ArchiveVirtualEntry[];
  totalEntries: number;
  truncated: boolean;
}

/** Result returned by `mountRemoteDir`. */
export interface MountRemoteDirResult {
  mountUri: string;
  profileId: string;
  protocol: RemoteProtocol;
  path: string;
  parent: string | null;
  breadcrumbs: MountBreadcrumb[];
  entries: RemoteEntry[];
}

function normalizeArchiveDir(raw: unknown): string {
  if (typeof raw !== "string") return "";
  if (raw.includes("\0")) {
    throw new FmError(
      "BAD_PATH",
      "Archive folder path contains a null character.",
    );
  }
  const slashed = raw
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
  if (!slashed) return "";
  const parts = slashed.split("/").filter(Boolean);
  for (const part of parts) {
    if (part === ".." || part === ".") {
      throw new FmError("BAD_PATH", "Invalid archive folder traversal path.");
    }
  }
  if (/^[A-Za-z]:/.test(parts[0] ?? "")) {
    throw new FmError(
      "BAD_PATH",
      "Archive folder path cannot be a drive path.",
    );
  }
  return parts.join("/");
}

function archiveBreadcrumbs(
  archivePath: string,
  dir: string,
): MountBreadcrumb[] {
  const rootLabel = nodePath.basename(archivePath) || archivePath;
  const crumbs: MountBreadcrumb[] = [{ name: rootLabel, dir: "" }];
  if (!dir) return crumbs;
  let acc = "";
  for (const part of dir.split("/")) {
    acc = acc ? `${acc}/${part}` : part;
    crumbs.push({ name: part, dir: acc });
  }
  return crumbs;
}

function remoteBreadcrumbs(remotePath: string): MountBreadcrumb[] {
  const clean = nodePath.posix.normalize(
    remotePath.startsWith("/") ? remotePath : `/${remotePath}`,
  );
  const crumbs: MountBreadcrumb[] = [{ name: "/", dir: "/" }];
  if (clean === "/") return crumbs;
  let acc = "";
  for (const part of clean.split("/").filter(Boolean)) {
    acc = `${acc}/${part}`;
    crumbs.push({ name: part, dir: acc });
  }
  return crumbs;
}

/**
 * Lists the immediate virtual child folders & files at `dir` inside an archive.
 * Synthesizes virtual folder nodes even when the archive omits explicit directory records.
 */
export async function mountArchiveDir(
  ctx: FmContext,
  opts: { archivePath: unknown; dir?: unknown },
): Promise<MountArchiveDirResult> {
  const dir = normalizeArchiveDir(opts.dir);
  const listing = await listArchiveEntries(ctx, opts.archivePath);
  const prefix = dir ? `${dir}/` : "";
  const childDirs = new Map<string, ArchiveVirtualEntry>();
  const childFiles: ArchiveVirtualEntry[] = [];
  const seenFiles = new Set<string>();

  for (const ent of listing.entries) {
    const clean = ent.name.replace(/\\/g, "/").replace(/^\/+/, "");
    const trimmed = clean.replace(/\/+$/, "");
    if (!trimmed) continue;
    if (prefix) {
      if (!trimmed.startsWith(prefix)) continue;
    }
    const rel = prefix ? trimmed.slice(prefix.length) : trimmed;
    if (!rel) continue;
    const slashIdx = rel.indexOf("/");
    if (slashIdx >= 0) {
      const folderName = rel.slice(0, slashIdx);
      const folderPath = prefix ? `${prefix}${folderName}` : folderName;
      let d = childDirs.get(folderName);
      if (!d) {
        d = {
          name: folderName,
          path: folderPath,
          isDir: true,
          size: 0,
          compressedSize: 0,
          mtimeMs: ent.mtimeMs || 0,
          safe: true,
          skipReason: null,
          count: 0,
        };
        childDirs.set(folderName, d);
      }
      if (!ent.isDir) {
        d.size += ent.size;
        d.compressedSize += ent.compressedSize;
        d.count = (d.count ?? 0) + 1;
      }
      if (ent.mtimeMs > d.mtimeMs) d.mtimeMs = ent.mtimeMs;
    } else if (ent.isDir) {
      const folderPath = prefix ? `${prefix}${rel}` : rel;
      if (!childDirs.has(rel)) {
        childDirs.set(rel, {
          name: rel,
          path: folderPath,
          isDir: true,
          size: 0,
          compressedSize: 0,
          mtimeMs: ent.mtimeMs || 0,
          safe: ent.safe,
          skipReason: ent.skipReason,
          count: 0,
        });
      }
    } else {
      if (seenFiles.has(ent.name)) continue;
      seenFiles.add(ent.name);
      childFiles.push({
        name: rel,
        path: ent.name,
        isDir: false,
        size: ent.size,
        compressedSize: ent.compressedSize,
        mtimeMs: ent.mtimeMs,
        safe: ent.safe,
        skipReason: ent.skipReason,
      });
    }
  }

  const entries: ArchiveVirtualEntry[] = [
    ...[...childDirs.values()].sort((a, b) => a.name.localeCompare(b.name)),
    ...childFiles.sort((a, b) => a.name.localeCompare(b.name)),
  ];
  const parent = dir
    ? dir.includes("/")
      ? dir.slice(0, dir.lastIndexOf("/"))
      : ""
    : null;

  return {
    mountUri: `archive://${listing.archivePath}${dir ? `#/${dir}` : ""}`,
    archivePath: listing.archivePath,
    format: listing.format,
    dir,
    parent,
    breadcrumbs: archiveBreadcrumbs(listing.archivePath, dir),
    entries,
    totalEntries: listing.totalEntries,
    truncated: listing.truncated,
  };
}

/** Wraps `fmRemote.ts` directory listing with breadcrumbs and normalized `remote://` URI. */
export async function mountRemoteDir(
  ctx: FmContext,
  opts: { profileId: unknown; remotePath?: unknown; fetchFn?: typeof fetch },
): Promise<MountRemoteDirResult> {
  const res = await listRemoteEntries(ctx, opts);
  return {
    ...res,
    mountUri: `remote://${res.profileId}${res.path}`,
    breadcrumbs: remoteBreadcrumbs(res.path),
  };
}

/**
 * Queues a background transfer job via `ctx.jobs` compatible with `fmJobs.ts`.
 * Supports:
 * - `local-to-remote`: upload local file(s) to a remote SFTP/WebDAV folder
 * - `remote-to-local`: download remote file(s) to a local folder
 * - `archive-to-local`: selectively extract archive entries into a local folder
 */
export async function mountTransfer(
  ctx: FmContext,
  body: Record<string, any>,
): Promise<{ jobId: string; kind: string; title: string; total: number }> {
  const direction = String(body.direction ?? "").trim();

  if (direction === "local-to-remote") {
    const profileId = body.profileId;
    const remoteDir = body.remoteDir ?? "/";
    const rawPaths: unknown[] = Array.isArray(body.localPaths)
      ? body.localPaths
      : body.localPath
        ? [body.localPath]
        : [];
    const localPaths = rawPaths.filter(
      (x): x is string => typeof x === "string" && x.trim().length > 0,
    );
    if (!localPaths.length) {
      throw new FmError(
        "BAD_REQUEST",
        "Choose at least one local file to upload.",
      );
    }
    const steps: JobStepSpec[] = localPaths.map((lp) => {
      const abs = absolutePath(ctx, lp);
      const label = nodePath.basename(abs);
      return {
        label: `Upload ${label}`,
        item: { source: abs, destination: String(remoteDir) },
        prepare: async () => ({
          work: async (_signal, log, progress) => {
            log(`Uploading ${label} to ${String(remoteDir)}…`);
            const res = await uploadRemoteFile(ctx, {
              profileId,
              localPath: abs,
              remoteDir,
            });
            progress.bytes(res.bytes);
            progress.files(1);
            progress.item({
              source: abs,
              destination: res.remotePath,
              bytes: res.bytes,
              files: 1,
            });
            return `Uploaded to ${res.remotePath}`;
          },
        }),
      };
    });
    const job = ctx.jobs.start({
      kind: "copy",
      title: `Upload ${localPaths.length} file${localPaths.length === 1 ? "" : "s"} to remote`,
      steps,
    });
    return {
      jobId: job.id,
      kind: job.kind,
      title: job.title,
      total: job.total,
    };
  }

  if (direction === "remote-to-local") {
    const profileId = body.profileId;
    const destDir = absolutePath(ctx, body.destDir);
    const rawPaths: unknown[] = Array.isArray(body.remotePaths)
      ? body.remotePaths
      : body.remotePath
        ? [body.remotePath]
        : [];
    const remotePaths = rawPaths.filter(
      (x): x is string => typeof x === "string" && x.trim().length > 0,
    );
    if (!remotePaths.length) {
      throw new FmError(
        "BAD_REQUEST",
        "Choose at least one remote file to download.",
      );
    }
    const steps: JobStepSpec[] = remotePaths.map((rp) => {
      const label = nodePath.posix.basename(rp);
      return {
        label: `Download ${label}`,
        item: { source: rp, destination: destDir },
        prepare: async () => ({
          work: async (_signal, log, progress) => {
            log(`Downloading ${rp}…`);
            const res = await downloadRemoteFile(ctx, {
              profileId,
              remotePath: rp,
              destDir,
            });
            progress.bytes(res.bytes);
            progress.files(1);
            progress.item({
              source: rp,
              destination: res.localPath,
              bytes: res.bytes,
              files: 1,
            });
            return `Saved as ${res.name}`;
          },
        }),
      };
    });
    const job = ctx.jobs.start({
      kind: "copy",
      title: `Download ${remotePaths.length} file${remotePaths.length === 1 ? "" : "s"} from remote`,
      steps,
    });
    return {
      jobId: job.id,
      kind: job.kind,
      title: job.title,
      total: job.total,
    };
  }

  if (direction === "archive-to-local") {
    const archivePath = absolutePath(ctx, body.archivePath);
    const destDir = absolutePath(ctx, body.destDir);
    const entries = Array.isArray(body.entries)
      ? body.entries.filter(
          (x): x is string => typeof x === "string" && x.trim().length > 0,
        )
      : [];
    if (!entries.length) {
      throw new FmError(
        "BAD_REQUEST",
        "Select at least one archive entry to extract.",
      );
    }
    const job = ctx.jobs.start({
      kind: "copy",
      title: `Extract ${entries.length} item${entries.length === 1 ? "" : "s"} from ${nodePath.basename(archivePath)}`,
      steps: [
        {
          label: `Extract from ${nodePath.basename(archivePath)}`,
          item: { source: archivePath, destination: destDir },
          prepare: async () => ({
            work: async (_signal, log, progress) => {
              log(`Extracting ${entries.length} entries to ${destDir}…`);
              const res = await extractArchiveEntries(
                ctx,
                archivePath,
                entries,
                destDir,
              );
              let totalBytes = 0;
              for (const x of res.extracted) totalBytes += x.bytes;
              progress.bytes(totalBytes);
              progress.files(res.extracted.length);
              progress.item({
                source: archivePath,
                destination: destDir,
                bytes: totalBytes,
                files: res.extracted.length,
              });
              if (res.skipped.length > 0 && res.extracted.length === 0) {
                throw new FmError("UNSAFE_ENTRY", res.skipped[0]!);
              }
              return `Extracted ${res.extracted.length} file${res.extracted.length === 1 ? "" : "s"}${res.skipped.length ? ` (${res.skipped.length} skipped)` : ""}`;
            },
          }),
        },
      ],
    });
    return {
      jobId: job.id,
      kind: job.kind,
      title: job.title,
      total: job.total,
    };
  }

  throw new FmError(
    "BAD_REQUEST",
    'Transfer direction must be "local-to-remote", "remote-to-local", or "archive-to-local".',
  );
}
