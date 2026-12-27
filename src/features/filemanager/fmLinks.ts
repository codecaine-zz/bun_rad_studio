/**
 * Cross-platform Symlink, Hardlink & Windows Junction Manager.
 *
 * Supports creating relative/absolute symlinks, hardlinks (regular files only), and Windows directory junctions
 * with `assertCreatable` validation, inspecting links (`lstat` + `readlink` + broken/loop detection), and atomically
 * retargeting an existing symlink via temp-symlink + `rename` after `assertModifiable` validation.
 */
import { randomBytes } from "crypto";
import { promises as fsp } from "fs";
import {
  absolutePath,
  assertCreatable,
  assertFolder,
  assertModifiable,
  exists,
  lstatOrNull,
  pathApi,
  type FmContext,
} from "./fmCore";
import { FmError, validateName } from "./fmPaths";

/** Supported link types managed by `createLink`. */
export type LinkKind = "symlink" | "hardlink" | "junction";

/** Result returned by `inspectLink`. */
export interface LinkInspection {
  path: string;
  exists: boolean;
  isSymlink: boolean;
  isDir: boolean;
  isFile: boolean;
  /** Number of hard directory entries pointing to this inode (> 1 indicates hardlinked file). */
  nlink: number;
  isHardlink: boolean;
  /** Raw target string stored in the symlink (`readlink`), or null when not a symlink. */
  rawTarget: string | null;
  /** Absolute resolved target path, or null when not a symlink. */
  resolvedTarget: string | null;
  /** True when `rawTarget` is relative (does not start with `/` or drive letter). */
  isRelative: boolean;
  /** True when a symlink target does not exist or loops. */
  broken: boolean;
  /** True when following the symlink raises `ELOOP`. */
  loop: boolean;
  /** Target kind when reachable. */
  targetKind: "file" | "dir" | "other" | "missing" | "loop" | null;
}

/** Input options for `createLink`. */
export interface CreateLinkOptions {
  sourcePath: unknown;
  linkPath: unknown;
  kind: unknown;
  relative?: unknown;
}

/** Result returned by `createLink`. */
export interface CreateLinkResult {
  linkPath: string;
  sourcePath: string;
  kind: LinkKind;
  target: string;
  relative: boolean;
}

function normalizeLinkKind(input: unknown): LinkKind {
  if (input === "symlink" || input === "hardlink" || input === "junction") {
    return input;
  }
  throw new FmError(
    "BAD_REQUEST",
    'Link kind must be "symlink", "hardlink", or "junction".',
  );
}

/** Inspects a file, folder, hardlink, or symbolic link without following the link itself. */
export async function inspectLink(
  ctx: FmContext,
  pathInput: unknown,
): Promise<LinkInspection> {
  const targetPath = absolutePath(ctx, pathInput);
  const p = pathApi(ctx);
  const lst = await lstatOrNull(targetPath);
  if (!lst) {
    return {
      path: targetPath,
      exists: false,
      isSymlink: false,
      isDir: false,
      isFile: false,
      nlink: 0,
      isHardlink: false,
      rawTarget: null,
      resolvedTarget: null,
      isRelative: false,
      broken: false,
      loop: false,
      targetKind: null,
    };
  }

  if (!lst.isSymbolicLink()) {
    return {
      path: targetPath,
      exists: true,
      isSymlink: false,
      isDir: lst.isDirectory(),
      isFile: lst.isFile(),
      nlink: lst.nlink,
      isHardlink: lst.isFile() && lst.nlink > 1,
      rawTarget: null,
      resolvedTarget: null,
      isRelative: false,
      broken: false,
      loop: false,
      targetKind: null,
    };
  }

  const rawTarget = await fsp.readlink(targetPath);
  const isRelative = !p.isAbsolute(rawTarget);
  const resolvedTarget = isRelative
    ? p.resolve(p.dirname(targetPath), rawTarget)
    : p.resolve(rawTarget);

  let broken = false;
  let loop = false;
  let targetKind: LinkInspection["targetKind"] = "missing";
  try {
    const st = await fsp.stat(targetPath);
    targetKind = st.isDirectory() ? "dir" : st.isFile() ? "file" : "other";
  } catch (err: any) {
    broken = true;
    if (err?.code === "ELOOP") {
      loop = true;
      targetKind = "loop";
    } else {
      targetKind = "missing";
    }
  }

  return {
    path: targetPath,
    exists: true,
    isSymlink: true,
    isDir: targetKind === "dir",
    isFile: targetKind === "file",
    nlink: lst.nlink,
    isHardlink: false,
    rawTarget,
    resolvedTarget,
    isRelative,
    broken,
    loop,
    targetKind,
  };
}

/** Creates a symlink (relative or absolute), hardlink, or Windows directory junction. */
export async function createLink(
  ctx: FmContext,
  opts: CreateLinkOptions,
): Promise<CreateLinkResult> {
  const kind = normalizeLinkKind(opts.kind);
  const sourcePath = absolutePath(ctx, opts.sourcePath);
  const linkPath = absolutePath(ctx, opts.linkPath);
  const p = pathApi(ctx);
  const parentDir = p.dirname(linkPath);
  const linkName = p.basename(linkPath);

  await assertFolder(parentDir, "The folder for the new link");
  assertCreatable(ctx, parentDir);
  const nameReason = validateName(linkName, ctx.platform);
  if (nameReason) throw new FmError("BAD_NAME", nameReason);

  if (await exists(linkPath)) {
    throw new FmError(
      "EXISTS",
      `"${linkName}" already exists here. Choose a different link name.`,
    );
  }

  if (kind === "hardlink") {
    const st = await lstatOrNull(sourcePath);
    if (!st) {
      throw new FmError("NOT_FOUND", "The source file doesn't exist.");
    }
    if (st.isDirectory() || st.isSymbolicLink()) {
      throw new FmError(
        "BAD_REQUEST",
        "Hardlinks can only point to a regular file (not a folder or symlink).",
      );
    }
    await fsp.link(sourcePath, linkPath);
    return {
      linkPath,
      sourcePath,
      kind,
      target: sourcePath,
      relative: false,
    };
  }

  if (kind === "junction") {
    if (ctx.platform !== "win32") {
      throw new FmError(
        "UNSUPPORTED",
        "Windows junctions are only supported on Windows. Use a directory symlink on macOS/Linux.",
      );
    }
    const st = await fsp.stat(sourcePath).catch(() => null);
    if (!st || !st.isDirectory()) {
      throw new FmError(
        "NOT_A_FOLDER",
        "A Windows junction must point to an existing folder.",
      );
    }
    await fsp.symlink(sourcePath, linkPath, "junction");
    return {
      linkPath,
      sourcePath,
      kind,
      target: sourcePath,
      relative: false,
    };
  }

  // Symlink (relative or absolute)
  const useRelative = opts.relative === true;
  const target = useRelative
    ? p.relative(parentDir, sourcePath) || "."
    : sourcePath;
  let winType: "file" | "dir" | undefined;
  if (ctx.platform === "win32") {
    const st = await fsp.stat(sourcePath).catch(() => null);
    winType = st?.isDirectory() ? "dir" : "file";
  }
  await fsp.symlink(target, linkPath, winType);
  return {
    linkPath,
    sourcePath,
    kind,
    target,
    relative: useRelative,
  };
}

/** Atomically retargets an existing symbolic link via temp-symlink + `rename`. */
export async function repairLink(
  ctx: FmContext,
  opts: { linkPath: unknown; newTarget: unknown; relative?: unknown },
): Promise<LinkInspection> {
  const linkPath = absolutePath(ctx, opts.linkPath);
  assertModifiable(ctx, linkPath);
  const lst = await lstatOrNull(linkPath);
  if (!lst) {
    throw new FmError("NOT_FOUND", "That link doesn't exist.");
  }
  if (!lst.isSymbolicLink()) {
    throw new FmError(
      "BAD_REQUEST",
      "Only symbolic links can be repaired or retargeted.",
    );
  }
  if (typeof opts.newTarget !== "string" || !opts.newTarget.trim()) {
    throw new FmError("BAD_PATH", "Enter a new target path for the link.");
  }
  if (opts.newTarget.includes("\0")) {
    throw new FmError(
      "BAD_PATH",
      "Target path contains an invalid null character.",
    );
  }
  const p = pathApi(ctx);
  const rawNew = opts.newTarget.trim();
  const useRelative = opts.relative === true;
  const target =
    useRelative && p.isAbsolute(rawNew)
      ? p.relative(p.dirname(linkPath), rawNew) || "."
      : rawNew;

  let winType: "file" | "dir" | undefined;
  if (ctx.platform === "win32") {
    const absTarget = p.isAbsolute(target)
      ? target
      : p.resolve(p.dirname(linkPath), target);
    const st = await fsp.stat(absTarget).catch(() => null);
    winType = st?.isDirectory() ? "dir" : "file";
  }

  const tempPath = p.join(
    p.dirname(linkPath),
    `.fm-link-${randomBytes(6).toString("hex")}`,
  );
  await fsp.symlink(target, tempPath, winType);
  try {
    await fsp.rename(tempPath, linkPath);
  } catch (err) {
    await fsp.unlink(tempPath).catch(() => {});
    throw err;
  }
  return await inspectLink(ctx, linkPath);
}
