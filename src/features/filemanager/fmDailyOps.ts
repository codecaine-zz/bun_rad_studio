/**
 * RPC handlers for the daily-driver File Manager features:
 * - Metadata-aware Bulk Rename (`ops/bulk-rename-meta`)
 * - Virtual Archive Browser & Selective Extraction (`archive/list`, `archive/preview-entry`, `archive/extract-entries`)
 * - Cross-platform Symlink / Hardlink / Windows Junction Manager (`links/create`, `links/inspect`, `links/repair`)
 * - Fuzzy Deep-Tree Quick Jump (`quickjump/search`)
 * - Native macOS Finder Color Tag Sync (`tags/sync-native`)
 * - Remote SFTP / WebDAV Profiles, Browser & Transfer (`remote/*`)
 */
import { createHash } from "crypto";
import * as fs from "fs";
import { promises as fsp } from "fs";
import * as zlib from "zlib";
import {
  absolutePath,
  assertFolder,
  pathApi,
  type FmContext,
  type FmHandler,
} from "./fmCore";
import { FmError } from "./fmPaths";
import { fileSource } from "./fmInfoCommon";
import { exifText } from "./fmInfoExif";
import { analyzeImage } from "./fmInfoImage";
import { bulkRename, type BulkSpec, type RenameEntryMeta } from "./fmOps";
import {
  extractArchiveEntries,
  listArchiveEntries,
  previewArchiveEntry,
} from "./fmArchiveBrowse";
import { createLink, inspectLink, repairLink } from "./fmLinks";
import { quickJumpSearch, syncNativeTags } from "./fmQuickJump";
import {
  deleteRemoteProfile,
  downloadRemoteFile,
  listRemoteEntries,
  listRemoteProfiles,
  saveRemoteProfile,
  uploadRemoteFile,
} from "./fmRemote";
import { dedupeHardlink, scanDiskTreemap, scanDuplicates } from "./fmDiskIntel";
import { mountArchiveDir, mountRemoteDir, mountTransfer } from "./fmPaneMounts";
import { gitActionOperations } from "./fmGitActions";
import { smartSearchOperations } from "./fmSmartSearch";

const MAX_HASH_BYTES = 128 * 1024 * 1024;
const EXIF_EXTS = new Set([
  "jpg",
  "jpeg",
  "tif",
  "tiff",
  "heic",
  "heif",
  "avif",
  "png",
  "webp",
]);

function specTemplateText(spec: BulkSpec): string {
  if (spec.mode === "number") return spec.pattern ?? "";
  if (spec.mode === "affix") return `${spec.prefix ?? ""}${spec.suffix ?? ""}`;
  return "";
}

async function computeFileDigests(
  filePath: string,
  needSha: boolean,
  needCrc: boolean,
): Promise<{ sha256?: string; crc32?: string }> {
  const st = await fsp.stat(filePath).catch(() => null);
  if (!st || !st.isFile() || st.size > MAX_HASH_BYTES) return {};
  const hash = needSha ? createHash("sha256") : null;
  let crc = 0;
  const stream = fs.createReadStream(filePath);
  for await (const chunk of stream) {
    const buf = chunk as Buffer;
    if (hash) hash.update(buf);
    if (needCrc) crc = zlib.crc32(buf, crc);
  }
  return {
    ...(hash ? { sha256: hash.digest("hex") } : {}),
    ...(needCrc ? { crc32: (crc >>> 0).toString(16).padStart(8, "0") } : {}),
  };
}

async function readExifMeta(
  filePath: string,
): Promise<{ exifDate?: string; exifCamera?: string }> {
  const dot = filePath.lastIndexOf(".");
  const ext = dot >= 0 ? filePath.slice(dot + 1).toLowerCase() : "";
  if (!EXIF_EXTS.has(ext)) return {};
  const fh = await fsp.open(filePath, "r").catch(() => null);
  if (!fh) return {};
  try {
    const st = await fh.stat();
    const img = await analyzeImage(fileSource(fh, st.size), ext);
    if (!img?.exif) return {};
    const exifDate =
      exifText(img.exif, "Exif", 0x9003) ||
      exifText(img.exif, "Exif", 0x9004) ||
      exifText(img.exif, "IFD0", 0x132);
    const make = exifText(img.exif, "IFD0", 0x10f);
    const model = exifText(img.exif, "IFD0", 0x110);
    const exifCamera =
      model && make && model.toLowerCase().startsWith(make.toLowerCase())
        ? model
        : [make, model].filter(Boolean).join(" ");
    return {
      ...(exifDate ? { exifDate } : {}),
      ...(exifCamera ? { exifCamera } : {}),
    };
  } catch {
    return {};
  } finally {
    await fh.close().catch(() => {});
  }
}

/** Resolves real per-file metadata (`mtimeMs`, `parent`, EXIF, `sha256`, `crc32`) for a bulk rename spec. */
export async function resolveRenameMeta(
  ctx: FmContext,
  folderInput: unknown,
  namesInput: unknown,
  spec: BulkSpec,
): Promise<Record<string, RenameEntryMeta>> {
  const folder = absolutePath(ctx, folderInput);
  await assertFolder(folder, "That folder");
  if (!Array.isArray(namesInput)) {
    throw new FmError("BAD_REQUEST", "Nothing was selected.");
  }
  const p = pathApi(ctx);
  const parentName = p.basename(folder);
  const tpl = specTemplateText(spec);
  const needSha = /\{sha256(?::\d+)?\}/i.test(tpl);
  const needCrc = /\{crc32\}/i.test(tpl);
  const needExif = /\{exif:(?:date|camera)\}/i.test(tpl);

  const metaByName: Record<string, RenameEntryMeta> = {};
  for (const name of namesInput) {
    if (typeof name !== "string" || name !== p.basename(name)) continue;
    const fullPath = p.join(folder, name);
    const st = await fsp.lstat(fullPath).catch(() => null);
    const entry: RenameEntryMeta = {
      parent: parentName,
      ...(st ? { mtimeMs: st.mtimeMs } : {}),
    };
    if (st?.isFile()) {
      if (needExif) {
        Object.assign(entry, await readExifMeta(fullPath));
      }
      if (needSha || needCrc) {
        Object.assign(
          entry,
          await computeFileDigests(fullPath, needSha, needCrc),
        );
      }
    }
    metaByName[name] = entry;
  }
  return metaByName;
}

/** Daily-driver File Manager RPC operations spread into `workspaceOperations`. */
export const dailyOperations: Record<string, FmHandler> = {
  async "ops/bulk-rename-meta"(ctx, b) {
    const spec = b.spec as BulkSpec;
    if (!spec || typeof spec !== "object" || typeof spec.mode !== "string") {
      throw new FmError("BAD_REQUEST", "Invalid bulk rename specification.");
    }
    const metaByName = await resolveRenameMeta(ctx, b.folder, b.names, spec);
    return await bulkRename(
      ctx,
      b.folder,
      b.names,
      spec,
      b.apply === true,
      metaByName,
    );
  },

  async "archive/list"(ctx, b) {
    return await listArchiveEntries(ctx, b.path);
  },
  async "archive/preview-entry"(ctx, b) {
    return await previewArchiveEntry(ctx, b.path, b.entry, b.maxBytes);
  },
  async "archive/extract-entries"(ctx, b) {
    return await extractArchiveEntries(ctx, b.path, b.entries, b.destDir);
  },

  async "links/create"(ctx, b) {
    return await createLink(ctx, {
      sourcePath: b.sourcePath,
      linkPath: b.linkPath,
      kind: b.kind,
      relative: b.relative,
    });
  },
  async "links/inspect"(ctx, b) {
    return await inspectLink(ctx, b.path);
  },
  async "links/repair"(ctx, b) {
    return await repairLink(ctx, {
      linkPath: b.linkPath,
      newTarget: b.newTarget,
      relative: b.relative,
    });
  },

  async "quickjump/search"(ctx, b) {
    return await quickJumpSearch(ctx, {
      root: b.root,
      query: b.query,
      maxResults: b.maxResults,
      maxScanned: b.maxScanned,
      includeHidden: b.includeHidden,
      maxDepth: b.maxDepth,
    });
  },
  async "tags/sync-native"(ctx, b) {
    return await syncNativeTags(ctx, {
      paths: b.paths,
      direction: b.direction,
    });
  },

  async "remote/profiles-list"(ctx) {
    return await listRemoteProfiles(ctx);
  },
  async "remote/profiles-save"(ctx, b) {
    return await saveRemoteProfile(ctx, b);
  },
  async "remote/profiles-delete"(ctx, b) {
    return await deleteRemoteProfile(ctx, b.id);
  },
  async "remote/list"(ctx, b) {
    return await listRemoteEntries(ctx, {
      profileId: b.profileId,
      remotePath: b.remotePath,
    });
  },
  async "remote/download"(ctx, b) {
    return await downloadRemoteFile(ctx, {
      profileId: b.profileId,
      remotePath: b.remotePath,
      destDir: b.destDir,
      localName: b.localName,
    });
  },
  async "remote/upload"(ctx, b) {
    return await uploadRemoteFile(ctx, {
      profileId: b.profileId,
      localPath: b.localPath,
      remoteDir: b.remoteDir,
      remoteName: b.remoteName,
    });
  },

  async "disk/treemap"(ctx, b) {
    return await scanDiskTreemap(ctx, {
      path: b.path,
      maxEntries: b.maxEntries,
      maxDepth: b.maxDepth,
    });
  },
  async "disk/duplicates"(ctx, b) {
    return await scanDuplicates(ctx, {
      path: b.path,
      minBytes: b.minBytes,
      maxFiles: b.maxFiles,
    });
  },
  async "disk/dedupe-hardlink"(ctx, b) {
    return await dedupeHardlink(ctx, {
      keepPath: b.keepPath,
      replacePaths: b.replacePaths,
    });
  },

  async "mount/archive-dir"(ctx, b) {
    return await mountArchiveDir(ctx, {
      archivePath: b.archivePath,
      dir: b.dir,
    });
  },
  async "mount/remote-dir"(ctx, b) {
    return await mountRemoteDir(ctx, {
      profileId: b.profileId,
      remotePath: b.remotePath,
    });
  },
  async "mount/transfer"(ctx, b) {
    return await mountTransfer(ctx, b);
  },

  ...gitActionOperations,
  ...smartSearchOperations,
};
