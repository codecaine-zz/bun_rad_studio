/**
 * Shared plumbing for the File Manager's operations: where its data lives, how paths are checked before anything
 * is changed, and the few low-level moves (copy a tree, move across disks) the other modules build on.
 */
import * as fs from "fs";
import { promises as fsp } from "fs";
import { homedir } from "os";
import * as nodePath from "path";
import { defaultEditorHooks } from "./fmEditorHooks";
import { createJobHub, type JobHub } from "./fmJobs";
import { historyHooks } from "./fmOpHistory";
import { defaultClipboard, type ClipboardHooks } from "./fmClipboard";
import {
  FmError,
  isSameOrInside,
  platformName,
  protectedReason,
  type Platform,
} from "./fmPaths";
import type { DatabasesHooks } from "./fmDbHooks";
import type { SecretsHooks } from "./fmSecretsHooks";
import type { GraveyardHooks } from "./fmGraveyardHooks";
import type { SubdomainsHooks } from "./fmSubdomainsHooks";
import type { TaskManagerHooks } from "./fmTaskManager";
import type { SysinfoHooks } from "./fmSysinfo";

/** What "Open in editor" needs from the computer, replaceable so tests never start a real editor. */
export interface EditorHooks {
  /** Where a command is on the PATH, or null (`Bun.which`). */
  which(name: string): string | null;
  /** The environment variables the editor choice looks at ($VISUAL and $EDITOR). */
  env: Record<string, string | undefined>;
  /** Starts the editor in the background (`Bun.openInEditor`); it can't tell afterwards whether it worked. */
  open(
    path: string,
    options: {
      editor?: string;
      line?: number;
      column?: number;
      command?: string;
    },
  ): void;
}

/** Execution context for File Manager operations holding platform paths, Recycle Bin root, job hub, and injectable OS hooks. */
export interface FmContext {
  platform: Platform;
  /** Optional CPU architecture override (`arm64`, `x64`, etc.) for cross-platform testing. */
  arch?: string;
  /** The user's home folder (places, "~", protection). */
  home: string;
  /** Where the app keeps its own files: settings and the Recycle Bin. */
  dataDir: string;
  /** Optional sandbox root directory for confining relative or sandboxed file operations. */
  sandboxRoot?: string;
  /** Allows download manager requests to target private/loopback networks (disabled by default for SSRF safety). */
  allowPrivateDownloads?: boolean;
  /** Requires explicit `confirmed: true` when starting a LAN-bound (`0.0.0.0`) dev server. */
  requireServeLanConfirm?: boolean;
  /** The Recycle Bin folder. Nothing in it may be changed except through the Recycle Bin functions. */
  trashRoot: string;
  /** Starts a program for "Open". Replaceable so tests never launch real applications. */
  launch: (
    command: string,
    args: string[],
    options?: { windowsVerbatimArguments?: boolean },
  ) => Promise<void>;
  /** When set, helper programs (ffmpeg and so on) are only looked for in these folders. For tests. */
  toolDirs?: string[];
  /** Starting a code editor for "Open in editor". */
  editor: EditorHooks;
  /** Test replacements for the Secrets feature's clock, network, clipboard and key-derivation cost. */
  secrets?: Partial<SecretsHooks>;
  /** Test replacements for the Databases feature's keychain, child programs, clock and environment. */
  databases?: Partial<DatabasesHooks>;
  /** The Rip graveyard folder. Unset means the Rip engine's own choice (`GRAVEYARD`, else ~/.local/share/rip/graveyard). For tests. */
  graveyardDir?: string;
  /** Test replacements for the graveyard's "same disk?" check and a hook inside the copy loop. */
  graveyardHooks?: Partial<GraveyardHooks>;
  /** Test replacements for the Subdomains tool's fetch, DNS, HTTP and TCP calls, clock and program start. */
  subdomains?: Partial<SubdomainsHooks>;
  /** Test replacements for the cross-platform Process & Task Manager tool. */
  tasks?: Partial<TaskManagerHooks>;
  /** Test replacements for the cross-platform System Information tool. */
  sysinfo?: Partial<SysinfoHooks>;
  /** Optional test overrides for the Built-In Ollama AI Assistant & Full Capability Router. */
  ollama?: {
    baseUrl?: string;
    cloudBaseUrl?: string;
    apiKey?: string;
    totalRamBytes?: number;
    platform?: string;
    arch?: string;
    cpuModel?: string;
    cpuCores?: number;
    ollamaBinPath?: string | null;
    installBinaryHook?: (
      platform: string,
      arch: string,
      onProgress: (step: string, pct: number) => void,
    ) => Promise<{ installedPath: string }>;
    playAudioCommand?:
      string[] | ((wavPath: string, platform: string) => Promise<void>);
  };
  /** Putting text and pictures on the system clipboard. Replaceable so tests never touch the real one. */
  clipboard: ClipboardHooks;
  /** Background work: conversions and installs. */
  jobs: JobHub;
  /** Cleanup that must run when the server stops (watchers, child processes, timers). Add with `ctx.disposers.push(fn)`. */
  disposers: Array<() => void>;
}

/** One API operation: takes the JSON body and returns the JSON answer (or throws an FmError). */
export type FmHandler = (
  ctx: FmContext,
  body: Record<string, any>,
) => Promise<unknown>;

/** Configuration and dependency-injection overrides for constructing an `FmContext`. */
export interface FmContextOptions {
  platform?: Platform;
  arch?: string;
  home?: string;
  sandboxRoot?: string;
  allowPrivateDownloads?: boolean;
  requireServeLanConfirm?: boolean;
  dataDir?: string;
  launch?: FmContext["launch"];
  toolDirs?: string[];
  editor?: Partial<EditorHooks>;
  secrets?: Partial<SecretsHooks>;
  databases?: Partial<DatabasesHooks>;
  graveyardDir?: string;
  graveyardHooks?: Partial<GraveyardHooks>;
  subdomains?: Partial<SubdomainsHooks>;
  tasks?: Partial<TaskManagerHooks>;
  sysinfo?: Partial<SysinfoHooks>;
  ollama?: FmContext["ollama"];
  clipboard?: Partial<ClipboardHooks>;
}

const isWinHostPath = (s?: string) =>
  process.platform === "win32" &&
  typeof s === "string" &&
  (/^[A-Za-z]:[\\/]/.test(s) || s.startsWith("\\"));

const isPosixHostPath = (s?: string) =>
  process.platform !== "win32" &&
  typeof s === "string" &&
  s.startsWith("/") &&
  !s.startsWith("//");

const pathForSample = (
  platform: FmContext["platform"],
  ...samples: Array<string | undefined>
) => {
  if (samples.some(isWinHostPath)) return nodePath.win32;
  if (samples.some(isPosixHostPath)) return nodePath.posix;
  return platform === "win32" ? nodePath.win32 : nodePath.posix;
};

/** Creates a new `FmContext` with resolved home/data/trash directories and default or custom subsystem hooks. */
export function createContext(options: FmContextOptions = {}): FmContext {
  const platform = options.platform ?? platformName();
  const rawHome = options.home ?? homedir();
  const p = pathForSample(platform, rawHome, options.dataDir);
  const home = p.resolve(rawHome);
  const sandboxRoot = options.sandboxRoot
    ? p.resolve(options.sandboxRoot)
    : undefined;
  const dataDir = p.resolve(options.dataDir ?? p.join(home, ".bun_rad_studio"));
  return {
    platform,
    ...(options.arch ? { arch: options.arch } : {}),
    home,
    sandboxRoot,
    allowPrivateDownloads: options.allowPrivateDownloads === true,
    requireServeLanConfirm: options.requireServeLanConfirm === true,
    dataDir,
    trashRoot: p.join(dataDir, "file_manager_trash"),
    launch: options.launch ?? defaultLaunch,
    toolDirs: options.toolDirs,
    editor: {
      ...defaultEditorHooks({ platform, home, toolDirs: options.toolDirs }),
      ...options.editor,
    },
    clipboard: { ...defaultClipboard(), ...options.clipboard },
    jobs: createJobHub(2, historyHooks({ dataDir })),
    secrets: options.secrets,
    databases: options.databases,
    graveyardDir: options.graveyardDir
      ? p.resolve(options.graveyardDir)
      : undefined,
    graveyardHooks: options.graveyardHooks,
    subdomains: options.subdomains,
    tasks: options.tasks,
    sysinfo: options.sysinfo,
    ollama: options.ollama,
    disposers: [],
  };
}

async function defaultLaunch(
  command: string,
  args: string[],
  options: { windowsVerbatimArguments?: boolean } = {},
): Promise<void> {
  const { spawn } = await import("child_process");
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      windowsVerbatimArguments: options.windowsVerbatimArguments,
    });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

/** A path from a client: must be a non-empty string without null characters and absolute for this platform. Leading `~` / `~/` expands against `ctx.home`. */
export function absolutePath(ctx: FmContext, input: unknown): string {
  if (typeof input !== "string" || !input.trim())
    throw new FmError("BAD_PATH", "No location was given.");
  if (input.includes("\0"))
    throw new FmError("BAD_PATH", "That location isn't valid.");
  const p = pathForSample(ctx.platform, input, ctx.home, ctx.dataDir);
  let expanded = input;
  if (ctx.home) {
    if (expanded === "~") expanded = ctx.home;
    else if (
      expanded.startsWith("~/") ||
      (ctx.platform === "win32" && expanded.startsWith("~\\"))
    ) {
      expanded = p.join(ctx.home, expanded.slice(2));
    }
  }
  if (!p.isAbsolute(expanded))
    throw new FmError("BAD_PATH", "That location isn't a full path.");
  return p.resolve(expanded);
}

/** Returns `nodePath.win32` or `nodePath.posix` matching the context's target platform. */
export function pathApi(
  ctx: Pick<FmContext, "platform"> & { home?: string; dataDir?: string },
) {
  return pathForSample(ctx.platform, ctx.home, ctx.dataDir);
}

function deepestRealPath(target: string): string | null {
  try {
    let cur = nodePath.resolve(target);
    const tail: string[] = [];
    for (let i = 0; i < 64; i++) {
      try {
        const real = fs.realpathSync(cur);
        return tail.length ? nodePath.join(real, ...tail.reverse()) : real;
      } catch {
        const parent = nodePath.dirname(cur);
        if (parent === cur) return null;
        tail.push(nodePath.basename(cur));
        cur = parent;
      }
    }
  } catch {}
  return null;
}

/** Throws an `FmError("PROTECTED")` if `target` (or its resolved real path) is a protected system, home, or Recycle Bin path. */
export function assertModifiable(ctx: FmContext, target: string): void {
  const reason = protectedReason(
    target,
    { platform: ctx.platform, home: ctx.home, extraProtected: [ctx.trashRoot] },
    "modify",
  );
  if (reason) throw new FmError("PROTECTED", reason);
  if (ctx.platform === process.platform) {
    const p = pathApi(ctx);
    const parentReal = deepestRealPath(p.dirname(target));
    if (parentReal) {
      const realTarget = p.join(parentReal, p.basename(target));
      const realHome = deepestRealPath(ctx.home) ?? ctx.home;
      const realTrash = deepestRealPath(ctx.trashRoot) ?? ctx.trashRoot;
      const realReason = protectedReason(
        realTarget,
        { platform: ctx.platform, home: realHome, extraProtected: [realTrash] },
        "modify",
      );
      if (realReason) throw new FmError("PROTECTED", realReason);
    }
  }
}

/** Throws an `FmError("PROTECTED")` if new items may not be created inside `parent`. */
export function assertCreatable(ctx: FmContext, parent: string): void {
  const reason = protectedReason(
    parent,
    { platform: ctx.platform, home: ctx.home, extraProtected: [ctx.trashRoot] },
    "create",
  );
  if (reason) throw new FmError("PROTECTED", reason);
  if (ctx.platform === process.platform) {
    const realParent = deepestRealPath(parent);
    if (realParent) {
      const realHome = deepestRealPath(ctx.home) ?? ctx.home;
      const realTrash = deepestRealPath(ctx.trashRoot) ?? ctx.trashRoot;
      const realReason = protectedReason(
        realParent,
        { platform: ctx.platform, home: realHome, extraProtected: [realTrash] },
        "create",
      );
      if (realReason) throw new FmError("PROTECTED", realReason);
    }
  }
}

/** Returns `fsp.lstat(target)` or `null` when the path does not exist (`ENOENT`/`ENOTDIR`). */
export async function lstatOrNull(target: string): Promise<fs.Stats | null> {
  try {
    return await fsp.lstat(target);
  } catch (err: any) {
    if (err?.code === "ENOENT" || err?.code === "ENOTDIR") return null;
    throw err;
  }
}

/** Returns true if a file, directory, or symlink exists at `target` (without following symlinks). */
export async function exists(target: string): Promise<boolean> {
  return (await lstatOrNull(target)) !== null;
}

/** Verifies that `target` exists and is a directory, throwing a descriptive `FmError` otherwise. */
export async function assertFolder(
  target: string,
  what = "That location",
): Promise<void> {
  let st: fs.Stats;
  try {
    st = await fsp.stat(target);
  } catch (err: any) {
    if (err?.code === "ENOENT")
      throw new FmError("NOT_FOUND", `${what} doesn't exist.`);
    throw err;
  }
  if (!st.isDirectory())
    throw new FmError("NOT_A_FOLDER", `${what} isn't a folder.`);
}

/** Copies a file, folder or link. Links are copied as links (never followed), and nothing existing is overwritten. */
export async function copyTree(
  source: string,
  destination: string,
): Promise<void> {
  const st = await fsp.lstat(source);
  if (st.isDirectory()) {
    await fsp.cp(source, destination, {
      recursive: true,
      verbatimSymlinks: true,
      preserveTimestamps: true,
      errorOnExist: true,
      force: false,
    });
  } else if (st.isSymbolicLink()) {
    await fsp.symlink(await fsp.readlink(source), destination);
  } else {
    await fsp.copyFile(source, destination, fs.constants.COPYFILE_EXCL);
    await fsp.utimes(destination, st.atime, st.mtime).catch(() => {});
  }
}

/** Renames, or copies then removes when the two places are on different disks. Never overwrites on the copy path. */
export async function moveTree(
  source: string,
  destination: string,
): Promise<void> {
  try {
    await fsp.rename(source, destination);
    return;
  } catch (err: any) {
    if (err?.code !== "EXDEV") throw err;
  }
  await copyTree(source, destination);
  try {
    await fsp.rm(source, { recursive: true, force: false });
  } catch (err) {
    // The copy exists but the original could not be removed: keep both rather than lose data.
    throw new FmError(
      "PARTIAL_MOVE",
      "The item was copied to the new place, but the original could not be removed. Both copies still exist.",
    );
  }
}

/** Same disk entry, used to tell a case-only rename ("a.txt" to "A.txt") from a real name clash. */
export async function sameEntry(a: string, b: string): Promise<boolean> {
  try {
    const [x, y] = await Promise.all([fsp.lstat(a), fsp.lstat(b)]);
    if (x.isSymbolicLink() !== y.isSymbolicLink()) return false;
    if (process.platform === "win32") {
      if (x.ino !== 0 && y.ino !== 0 && (x.ino !== y.ino || x.dev !== y.dev)) {
        return false;
      }
      if (x.isSymbolicLink()) {
        const [dirA, dirB] = await Promise.all([
          fsp.realpath(nodePath.win32.dirname(a)),
          fsp.realpath(nodePath.win32.dirname(b)),
        ]);
        return (
          dirA.toLowerCase() === dirB.toLowerCase() &&
          nodePath.win32.basename(a).toLowerCase() ===
            nodePath.win32.basename(b).toLowerCase()
        );
      }
      const [ra, rb] = await Promise.all([fsp.realpath(a), fsp.realpath(b)]);
      return ra.toLowerCase() === rb.toLowerCase();
    }
    return x.ino !== 0 && x.ino === y.ino && x.dev === y.dev;
  } catch {
    return false;
  }
}

/** Throws an `FmError("INTO_ITSELF")` if moving or copying `source` into `destDir` would place a folder inside itself. */
export function assertNotIntoItself(
  ctx: FmContext,
  source: string,
  destDir: string,
): void {
  if (isSameOrInside(destDir, source, ctx.platform))
    throw new FmError("INTO_ITSELF", "A folder can't be placed inside itself.");
  if (ctx.platform === process.platform) {
    const realSource = deepestRealPath(source);
    const realDest = deepestRealPath(destDir);
    if (
      realSource &&
      realDest &&
      isSameOrInside(realDest, realSource, ctx.platform)
    ) {
      throw new FmError(
        "INTO_ITSELF",
        "A folder can't be placed inside itself.",
      );
    }
  }
}

/** Runs `fn` for each item, collecting a result or a plain-language error per item, so one failure doesn't stop the rest. */
export async function eachItem<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  describe: (err: unknown) => { code: string; message: string },
): Promise<
  Array<{ ok: true; value: R } | { ok: false; code: string; message: string }>
> {
  const out: Array<
    { ok: true; value: R } | { ok: false; code: string; message: string }
  > = [];
  for (const item of items) {
    try {
      out.push({ ok: true, value: await fn(item) });
    } catch (err) {
      out.push({ ok: false, ...describe(err) });
    }
  }
  return out;
}

/** Yields to the event loop, so long scans don't freeze the server. */
export const tick = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 0));
