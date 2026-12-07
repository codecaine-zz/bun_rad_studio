/**
 * High-level cross-platform OS and desktop system APIs for SimpleGUI:
 * - Multi-display & OS places discovery (`getDisplays`, `getPrimaryDisplay`, `getSystemPlaces`)
 * - Shell file/URL/terminal/editor launchers (`openPath`, `openExternalTarget`, `revealInFolder`, `openInTerminal`, `openInEditor`)
 * - Cross-platform OS Trash / Recycle Bin (`moveToTrash`)
 * - Top-level text & image system clipboard (`clipboard`, `copyToClipboard`, `readClipboardText`, `writeClipboardImage`, `readClipboardImage`, `clearClipboard`)
 * - Standalone top-level native file pickers (`pickFile`, `pickFiles`, `pickFolder`, `saveFileDialog`)
 * - OS Keychain / Credential Manager storage (`secrets`, `getSecret`, `setSecret`, `deleteSecret`, `isKeychainAvailable`)
 * - Native OS desktop notifications (`notify`, `buildNotifyCommand`)
 * - Debounced recursive file/folder watcher (`watchPath`)
 * - Live OS appearance & dark-mode detection/watcher (`getSystemAppearance`, `watchSystemAppearance`)
 * - Single-instance IPC lock (`requestSingleInstanceLock`)
 * - Sleep/display-idle inhibitor & dock badge (`preventSleep`, `setDockBadge`)
 * - Privacy redaction & synchronous environment snapshot (`isScreenshotMode`, `redactSystemInfo`, `getEnvInfo`)
 */
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as net from "net";
import * as crypto from "crypto";
import { spawn, spawnSync } from "child_process";
import { dlopen, FFIType } from "bun:ffi";
import {
  getDisplaysNative,
  getPrimaryScreenDimensionsNative,
  setDockBadgeNative,
} from "./windowNative.ts";
import {
  getSystemPlaces,
  runNativeFileDialog,
  type FileDialogMode,
  type FileDialogOptions,
  type SystemPlace,
} from "./simplegui_dialogs.ts";
import { readClipboardTextSync, writeClipboardSync } from "./localGuard.ts";
import { Sys } from "./simplecli/sys/index.ts";

export { getSystemPlaces, type SystemPlace };
/** Snake_case alias of `getSystemPlaces`: returns standard OS user places and mounted drives/volumes. */
export const get_system_places = getSystemPlaces;

// ============================================================================
// Displays & Screen Enumeration
// ============================================================================

/** Physical display bounds and usable work area (excluding dock/menu bar/taskbar). */
export interface DisplayInfo {
  x: number;
  y: number;
  width: number;
  height: number;
  workArea: { x: number; y: number; width: number; height: number };
  primary: boolean;
}

/** Enumerates connected displays and their usable work areas (primary display first). */
export function getDisplays(): DisplayInfo[] {
  try {
    const screens = getDisplaysNative();
    if (screens.length > 0) {
      return screens.map((s, idx) => ({
        x: s.x,
        y: s.y,
        width: s.width,
        height: s.height,
        workArea: { ...s.work },
        primary: idx === 0,
      }));
    }
    const primary = getPrimaryScreenDimensionsNative();
    if (primary && primary.width > 0 && primary.height > 0) {
      return [
        {
          x: 0,
          y: 0,
          width: primary.width,
          height: primary.height,
          workArea: {
            x: 0,
            y: 0,
            width: primary.width,
            height: primary.height,
          },
          primary: true,
        },
      ];
    }
  } catch {
    /* defensive */
  }
  return [];
}
/** Snake_case alias of `getDisplays`: enumerates connected displays and their usable work areas. */
export const get_displays = getDisplays;

/** Returns the primary display geometry and work area, or `null` if unavailable. */
export function getPrimaryDisplay(): DisplayInfo | null {
  return getDisplays()[0] ?? null;
}
/** Snake_case alias of `getPrimaryDisplay`: returns the primary display geometry and work area. */
export const get_primary_display = getPrimaryDisplay;

// ============================================================================
// Shell File, Folder, Terminal, Editor & Trash Launchers
// ============================================================================

/** Platform command specification for spawning an OS launcher without shell interpolation. */
export interface OsCommandSpec {
  command: string;
  args: string[];
  /** Windows only: pass arguments verbatim (required for `explorer.exe /select,"..."`). */
  verbatim?: boolean;
}

function resolveLocalPath(p: string): string {
  const trimmed = String(p ?? "").trim();
  if (!trimmed) return "";
  if (
    trimmed === "~" ||
    trimmed.startsWith("~/") ||
    trimmed.startsWith("~\\")
  ) {
    return path.resolve(path.join(os.homedir(), trimmed.slice(1)));
  }
  return path.resolve(trimmed);
}

function isExternalUri(target: string): boolean {
  return /^(https?|mailto):/i.test(String(target ?? "").trim());
}

function spawnDetached(spec: OsCommandSpec, cwd?: string): boolean {
  try {
    const child = spawn(spec.command, spec.args, {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      ...(spec.verbatim ? { windowsVerbatimArguments: true } : {}),
      ...(cwd ? { cwd } : {}),
    });
    child.on("error", () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}

/** Platform identifier accepted by pure command-builder helpers. */
export type OsPlatform =
  | "aix"
  | "android"
  | "darwin"
  | "freebsd"
  | "haiku"
  | "linux"
  | "openbsd"
  | "sunos"
  | "win32"
  | "cygwin"
  | "netbsd"
  | (string & {});

/** Builds the OS command specification for opening a file or directory with its default application. */
export function buildOpenPathCommand(
  filePath: string,
  platform: OsPlatform = process.platform,
): OsCommandSpec {
  if (platform === "darwin") return { command: "open", args: [filePath] };
  if (platform === "win32")
    return {
      command: "rundll32.exe",
      args: ["url.dll,FileProtocolHandler", filePath],
    };
  return { command: "xdg-open", args: [filePath] };
}

/** Builds the OS command specification for revealing and selecting a file or folder in the system file manager. */
export function buildRevealInFolderCommand(
  filePath: string,
  isDir: boolean,
  platform: OsPlatform = process.platform,
): OsCommandSpec {
  if (platform === "darwin") return { command: "open", args: ["-R", filePath] };
  if (platform === "win32")
    return {
      command: "explorer.exe",
      args: [`/select,"${filePath.replace(/"/g, "")}"`],
      verbatim: true,
    };
  return {
    command: "xdg-open",
    args: [isDir ? filePath : path.posix.dirname(filePath)],
  };
}

/** Builds the OS command specification for opening a system terminal rooted at `dirPath`, or `null` if none is available. */
export function buildOpenInTerminalCommand(
  dirPath: string,
  platform: OsPlatform = process.platform,
  whichFn?: (bin: string) => string | null,
): OsCommandSpec | null {
  const probe =
    whichFn ??
    ((bin: string) => (typeof Bun !== "undefined" ? Bun.which(bin) : null));
  if (platform === "darwin") {
    return { command: "open", args: ["-a", "Terminal", dirPath] };
  }
  if (platform === "win32") {
    if (probe("wt.exe")) {
      return { command: "wt.exe", args: ["-d", dirPath] };
    }
    return {
      command: "cmd.exe",
      args: ["/c", "start", "", "/D", dirPath, "cmd.exe"],
    };
  }
  const linuxCandidates: Array<{ bin: string; args: string[] }> = [
    { bin: "x-terminal-emulator", args: [] },
    { bin: "gnome-terminal", args: ["--working-directory", dirPath] },
    { bin: "konsole", args: ["--workdir", dirPath] },
    { bin: "xfce4-terminal", args: ["--working-directory", dirPath] },
    { bin: "alacritty", args: ["--working-directory", dirPath] },
    { bin: "kitty", args: ["--directory", dirPath] },
    { bin: "xterm", args: [] },
  ];
  for (const cand of linuxCandidates) {
    if (probe(cand.bin)) {
      return { command: cand.bin, args: cand.args };
    }
  }
  return null;
}

/** Opens a local file, folder, or `http:`/`https:`/`mailto:` URI using the operating system's default application. */
export function openPath(targetPath: string): boolean {
  const raw = String(targetPath ?? "").trim();
  if (!raw) return false;
  if (isExternalUri(raw)) return Sys.openUrl(raw);
  const resolved = resolveLocalPath(raw);
  if (!resolved) return false;
  return spawnDetached(buildOpenPathCommand(resolved));
}
/** Snake_case alias of `openPath`: opens a local file, folder, or external URI in its default application. */
export const open_path = openPath;

/** Opens an external URL (`http:`/`https:`/`mailto:`) or local file/folder path in the user's default system application. */
export function openExternalTarget(target: string): boolean {
  const raw = String(target ?? "").trim();
  if (!raw) return false;
  if (isExternalUri(raw)) return Sys.openUrl(raw);
  return openPath(raw);
}

/** Reveals and selects a file or directory in the OS file manager (Finder on macOS, Explorer on Windows, file manager on Linux). */
export function revealInFolder(filePath: string): boolean {
  const resolved = resolveLocalPath(filePath);
  if (!resolved) return false;
  let st: fs.Stats;
  try {
    st = fs.statSync(resolved);
  } catch {
    return false;
  }
  if (
    process.platform === "linux" &&
    typeof Bun !== "undefined" &&
    Bun.which("gdbus")
  ) {
    const uri = `file://${encodeURI(resolved)}`;
    const ok = spawnDetached({
      command: "gdbus",
      args: [
        "call",
        "--session",
        "--dest",
        "org.freedesktop.FileManager1",
        "--object-path",
        "/org/freedesktop/FileManager1",
        "--method",
        "org.freedesktop.FileManager1.ShowItems",
        `["${uri}"]`,
        "",
      ],
    });
    if (ok) return true;
  }
  return spawnDetached(buildRevealInFolderCommand(resolved, st.isDirectory()));
}
/** Snake_case alias of `revealInFolder`: reveals and selects a file or folder in the OS file manager. */
export const reveal_in_folder = revealInFolder;
/** Electron-style alias of `revealInFolder`: reveals and selects a file or folder in the OS file manager. */
export const showItemInFolder = revealInFolder;

/** Opens a new OS terminal window at `dirPath` (defaults to the current working directory; uses parent folder when given a file). */
export function openInTerminal(dirPath: string = process.cwd()): boolean {
  const resolved = resolveLocalPath(dirPath);
  if (!resolved) return false;
  let targetDir = resolved;
  try {
    const st = fs.statSync(resolved);
    if (!st.isDirectory()) targetDir = path.dirname(resolved);
  } catch {
    return false;
  }
  const spec = buildOpenInTerminalCommand(targetDir);
  if (!spec) return false;
  return spawnDetached(spec, targetDir);
}
/** Snake_case alias of `openInTerminal`: opens a new OS terminal window at the specified directory. */
export const open_in_terminal = openInTerminal;

/** Opens a file in the user's preferred code editor (via `Bun.openInEditor` when available, falling back to `openPath`). */
export function openInEditor(
  filePath: string,
  opts?: {
    editor?: "vscode" | "subl" | (string & {});
    line?: number;
    column?: number;
  },
): boolean {
  const resolved = resolveLocalPath(filePath);
  if (!resolved) return false;
  try {
    if (typeof Bun !== "undefined" && typeof Bun.openInEditor === "function") {
      Bun.openInEditor(resolved, opts as any);
      return true;
    }
  } catch {
    /* fallback to default opener */
  }
  return openPath(resolved);
}
/** Snake_case alias of `openInEditor`: opens a file in the user's preferred code editor. */
export const open_in_editor = openInEditor;

/** Outcome returned by `moveToTrash` listing successfully trashed paths and any failures. */
export interface TrashResult {
  ok: boolean;
  trashed: string[];
  failed: Array<{ path: string; error: string }>;
}

function formatTrashTimestamp(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

async function moveFileAcrossDevices(src: string, dest: string): Promise<void> {
  try {
    await fs.promises.rename(src, dest);
  } catch (err: any) {
    if (err?.code === "EXDEV") {
      await fs.promises.cp(src, dest, { recursive: true, force: false });
      await fs.promises.rm(src, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
}

/**
 * Moves a single resolved path into a FreeDesktop XDG Trash directory (`<trashRoot>/files` & `<trashRoot>/info`).
 * Exported for deterministic verification without modifying the user's real Trash.
 */
export async function moveSingleToXdgTrash(
  resolvedPath: string,
  trashRoot?: string,
): Promise<{ destPath: string; infoPath: string }> {
  const dataHome =
    process.env.XDG_DATA_HOME || path.join(os.homedir(), ".local", "share");
  const root = trashRoot ?? path.join(dataHome, "Trash");
  const filesDir = path.join(root, "files");
  const infoDir = path.join(root, "info");
  await fs.promises.mkdir(filesDir, { recursive: true });
  await fs.promises.mkdir(infoDir, { recursive: true });

  const parsed = path.parse(resolvedPath);
  let candidate = parsed.base;
  let counter = 1;
  while (
    fs.existsSync(path.join(filesDir, candidate)) ||
    fs.existsSync(path.join(infoDir, `${candidate}.trashinfo`))
  ) {
    candidate = `${parsed.name}.${counter}${parsed.ext}`;
    counter++;
  }

  const destPath = path.join(filesDir, candidate);
  const infoPath = path.join(infoDir, `${candidate}.trashinfo`);
  const infoContent =
    `[Trash Info]\n` +
    `Path=${encodeURI(resolvedPath)}\n` +
    `DeletionDate=${formatTrashTimestamp()}\n`;

  await fs.promises.writeFile(infoPath, infoContent, {
    encoding: "utf8",
    flag: "wx",
  });
  try {
    await moveFileAcrossDevices(resolvedPath, destPath);
  } catch (err) {
    await fs.promises.unlink(infoPath).catch(() => {});
    throw err;
  }
  return { destPath, infoPath };
}

async function moveSingleToMacTrash(resolvedPath: string): Promise<void> {
  const proc = spawnSync(
    "osascript",
    [
      "-e",
      "on run argv",
      "-e",
      'tell application "Finder" to delete (POSIX file (item 1 of argv) as alias)',
      "-e",
      "end run",
      resolvedPath,
    ],
    { encoding: "utf8", timeout: 10000 },
  );
  if (proc.status === 0 && !fs.existsSync(resolvedPath)) return;

  // Fallback for headless environments without Finder/WindowServer
  const trashDir = path.join(os.homedir(), ".Trash");
  await fs.promises.mkdir(trashDir, { recursive: true });
  const parsed = path.parse(resolvedPath);
  let candidate = parsed.base;
  let counter = 1;
  while (fs.existsSync(path.join(trashDir, candidate))) {
    candidate = `${parsed.name} ${counter}${parsed.ext}`;
    counter++;
  }
  await moveFileAcrossDevices(resolvedPath, path.join(trashDir, candidate));
}

async function moveSingleToWindowsRecycleBin(
  resolvedPath: string,
  isDir: boolean,
): Promise<void> {
  const method = isDir ? "DeleteDirectory" : "DeleteFile";
  const script =
    `Add-Type -AssemblyName Microsoft.VisualBasic; ` +
    `[Microsoft.VisualBasic.FileIO.FileSystem]::${method}(` +
    `$env:SG_TRASH_PATH, ` +
    `[Microsoft.VisualBasic.FileIO.UIOption]::OnlyErrorDialogs, ` +
    `[Microsoft.VisualBasic.FileIO.RecycleOption]::SendToRecycleBin)`;
  const proc = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      encoding: "utf8",
      timeout: 15000,
      windowsHide: true,
      env: { ...process.env, SG_TRASH_PATH: resolvedPath },
    },
  );
  if (proc.status !== 0) {
    throw new Error(
      (proc.stderr || proc.stdout || "Recycle Bin move failed").trim(),
    );
  }
}

/** Moves one or more files or directories to the OS Trash / Recycle Bin safely without permanent deletion. */
export async function moveToTrash(
  targetPaths: string | string[],
): Promise<TrashResult> {
  const inputs = Array.isArray(targetPaths) ? targetPaths : [targetPaths];
  const trashed: string[] = [];
  const failed: Array<{ path: string; error: string }> = [];

  for (const raw of inputs) {
    const resolved = resolveLocalPath(raw);
    if (!resolved) {
      failed.push({ path: String(raw ?? ""), error: "Empty path" });
      continue;
    }
    let st: fs.Stats;
    try {
      st = fs.lstatSync(resolved);
    } catch {
      failed.push({ path: resolved, error: "Path does not exist" });
      continue;
    }
    try {
      if (process.platform === "darwin") {
        await moveSingleToMacTrash(resolved);
      } else if (process.platform === "win32") {
        await moveSingleToWindowsRecycleBin(resolved, st.isDirectory());
      } else {
        let handled = false;
        if (typeof Bun !== "undefined" && Bun.which("gio")) {
          const r = spawnSync("gio", ["trash", resolved], {
            stdio: "ignore",
            timeout: 10000,
          });
          handled = r.status === 0;
        }
        if (!handled && typeof Bun !== "undefined" && Bun.which("kioclient5")) {
          const r = spawnSync("kioclient5", ["move", resolved, "trash:/"], {
            stdio: "ignore",
            timeout: 10000,
          });
          handled = r.status === 0;
        }
        if (!handled) {
          await moveSingleToXdgTrash(resolved);
        }
      }
      trashed.push(resolved);
    } catch (err: any) {
      failed.push({ path: resolved, error: String(err?.message ?? err) });
    }
  }

  return {
    ok: failed.length === 0 && trashed.length > 0,
    trashed,
    failed,
  };
}
/** Snake_case alias of `moveToTrash`: moves files or folders to the OS Trash / Recycle Bin. */
export const move_to_trash = moveToTrash;
/** Electron-style alias of `moveToTrash`: moves a file or folder to the OS Trash / Recycle Bin. */
export const trashItem = moveToTrash;

// ============================================================================
// Top-Level System Clipboard (Text + Image)
// ============================================================================

const CLIPBOARD_TIMEOUT_MS = 20_000;

async function runClipboardHelper(
  argv: string[],
  env: Record<string, string> = {},
): Promise<boolean> {
  try {
    const proc = Bun.spawn(argv, {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      windowsHide: true,
      env: { ...process.env, ...env },
    });
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        /* already exited */
      }
    }, CLIPBOARD_TIMEOUT_MS);
    const code = await proc.exited;
    clearTimeout(timer);
    return code === 0;
  } catch {
    return false;
  }
}

/** Writes plain text to the system clipboard without requiring a `SimpleWindow`. */
export function copyToClipboard(text: string): boolean {
  return writeClipboardSync(String(text ?? ""));
}
/** Snake_case alias of `copyToClipboard`: writes plain text to the system clipboard. */
export const copy_to_clipboard = copyToClipboard;

/** Reads plain text from the system clipboard without requiring a `SimpleWindow`. */
export function readClipboardText(): string {
  return readClipboardTextSync() ?? "";
}
/** Snake_case alias of `readClipboardText`: reads plain text from the system clipboard. */
export const read_clipboard_text = readClipboardText;

/** Clears the system clipboard by writing empty plain text. */
export function clearClipboard(): boolean {
  return writeClipboardSync("");
}
/** Snake_case alias of `clearClipboard`: clears the system clipboard. */
export const clear_clipboard = clearClipboard;

/** Writes PNG/image bytes or an image file path to the OS clipboard across macOS, Windows, and Linux. */
export async function writeClipboardImage(
  pngBytesOrFilePath: Uint8Array | string,
  mime = "image/png",
): Promise<boolean> {
  let filePath = "";
  let tempDir = "";
  try {
    if (typeof pngBytesOrFilePath === "string") {
      filePath = resolveLocalPath(pngBytesOrFilePath);
      if (!filePath || !fs.existsSync(filePath)) return false;
    } else {
      if (
        !(pngBytesOrFilePath instanceof Uint8Array) ||
        pngBytesOrFilePath.length === 0
      ) {
        return false;
      }
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "sg-clip-"));
      filePath = path.join(tempDir, "image.png");
      await fs.promises.writeFile(filePath, pngBytesOrFilePath);
    }

    if (process.platform === "darwin") {
      let pngPath = filePath;
      if (mime !== "image/png") {
        if (!tempDir)
          tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "sg-clip-"));
        pngPath = path.join(tempDir, "converted.png");
        if (
          !(await runClipboardHelper([
            "sips",
            "-s",
            "format",
            "png",
            filePath,
            "--out",
            pngPath,
          ]))
        ) {
          return false;
        }
      }
      return await runClipboardHelper([
        "osascript",
        "-e",
        "on run argv",
        "-e",
        "set the clipboard to (read (POSIX file (item 1 of argv)) as «class PNGf»)",
        "-e",
        "end run",
        pngPath,
      ]);
    }

    if (process.platform === "win32") {
      const script =
        "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; " +
        "$img = [System.Drawing.Image]::FromFile($env:SG_CLIP_FILE); " +
        "[System.Windows.Forms.Clipboard]::SetImage($img); " +
        "$img.Dispose()";
      return await runClipboardHelper(
        ["powershell.exe", "-NoProfile", "-STA", "-Command", script],
        { SG_CLIP_FILE: filePath },
      );
    }

    if (typeof Bun !== "undefined" && Bun.which("wl-copy")) {
      try {
        const proc = Bun.spawn(["wl-copy", "--type", mime], {
          stdin: Bun.file(filePath),
          stdout: "ignore",
          stderr: "ignore",
        });
        if ((await proc.exited) === 0) return true;
      } catch {
        /* fallback to xclip */
      }
    }
    if (typeof Bun !== "undefined" && Bun.which("xclip")) {
      return await runClipboardHelper([
        "xclip",
        "-selection",
        "clipboard",
        "-t",
        mime,
        "-i",
        filePath,
      ]);
    }
    return false;
  } catch {
    return false;
  } finally {
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
/** Snake_case alias of `writeClipboardImage`: writes an image file or PNG bytes to the system clipboard. */
export const write_clipboard_image = writeClipboardImage;

/** Reads PNG image bytes from the OS system clipboard, or `null` if no image is currently on the clipboard. */
export async function readClipboardImage(): Promise<Uint8Array | null> {
  const maxBytes = 64 * 1024 * 1024;
  let tempDir = "";
  try {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "sg-clip-read-"));
    const targetPath = path.join(tempDir, "clipboard.png");
    let wrote = false;

    if (process.platform === "darwin") {
      const appleScript = [
        "on run argv",
        "  set outPath to POSIX file (item 1 of argv)",
        "  try",
        "    set imgData to the clipboard as «class PNGf»",
        "  on error",
        "    error number -128",
        "  end try",
        "  set fRef to open for access outPath with write permission",
        "  try",
        "    set eof fRef to 0",
        "    write imgData to fRef",
        "    close access fRef",
        "  on error errMsg",
        "    try",
        "      close access fRef",
        "    end try",
        "    error errMsg",
        "  end try",
        "end run",
      ].join("\n");
      const r = spawnSync("osascript", ["-e", appleScript, targetPath], {
        stdio: "ignore",
        timeout: 6000,
      });
      wrote = r.status === 0 && fs.existsSync(targetPath);
    } else if (process.platform === "win32") {
      const ps =
        "Add-Type -AssemblyName System.Drawing; " +
        "$img = Get-Clipboard -Format Image; " +
        "if ($null -eq $img) { exit 2 }; " +
        "$img.Save($env:SG_CLIP_OUT, [System.Drawing.Imaging.ImageFormat]::Png)";
      const r = spawnSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-STA", "-Command", ps],
        {
          stdio: "ignore",
          timeout: 6000,
          windowsHide: true,
          env: { ...process.env, SG_CLIP_OUT: targetPath },
        },
      );
      wrote = r.status === 0 && fs.existsSync(targetPath);
    } else {
      const wl = spawnSync("wl-paste", ["--type", "image/png"], {
        maxBuffer: maxBytes,
        timeout: 5000,
      });
      if (wl.status === 0 && wl.stdout && wl.stdout.length > 0) {
        await fs.promises.writeFile(targetPath, wl.stdout);
        wrote = true;
      } else {
        const xc = spawnSync(
          "xclip",
          ["-selection", "clipboard", "-t", "image/png", "-o"],
          { maxBuffer: maxBytes, timeout: 5000 },
        );
        if (xc.status === 0 && xc.stdout && xc.stdout.length > 0) {
          await fs.promises.writeFile(targetPath, xc.stdout);
          wrote = true;
        }
      }
    }

    if (!wrote || !fs.existsSync(targetPath)) return null;
    const buf = await fs.promises.readFile(targetPath);
    return buf.length > 0 ? new Uint8Array(buf) : null;
  } catch {
    return null;
  } finally {
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
/** Snake_case alias of `readClipboardImage`: reads PNG image bytes from the OS system clipboard. */
export const read_clipboard_image = readClipboardImage;

/** Top-level system clipboard namespace providing text and image read/write/clear operations. */
export const clipboard = {
  readText: readClipboardText,
  writeText: copyToClipboard,
  readImage: readClipboardImage,
  writeImage: writeClipboardImage,
  clear: clearClipboard,
};

// ============================================================================
// Standalone Top-Level Native File & Folder Pickers
// ============================================================================

function runStandaloneFileDialog<T>(
  mode: FileDialogMode,
  opts: FileDialogOptions,
  extract: (paths: string[]) => T | null,
  cb?: (val: T | null) => void,
): Promise<T | null> {
  const res = runNativeFileDialog(mode, opts);
  const val = res.status === "ok" ? extract(res.paths) : null;
  if (cb) {
    try {
      cb(val);
    } catch {
      /* ignore callback errors */
    }
  }
  return Promise.resolve(val);
}

/** Opens a native OS Open File dialog without requiring a `SimpleWindow`, returning the selected path or `null`. */
export function pickFile(
  opts: FileDialogOptions = {},
  cb?: (filePath: string | null) => void,
): Promise<string | null> {
  return runStandaloneFileDialog(
    "open",
    { ...opts, multiple: false },
    (paths) => paths[0] ?? null,
    cb,
  );
}
/** Snake_case alias of `pickFile`: opens a standalone native OS Open File dialog. */
export const pick_file = pickFile;

/** Opens a native OS multi-file selection dialog without requiring a `SimpleWindow`. */
export function pickFiles(
  opts: FileDialogOptions = {},
  cb?: (filePaths: string[] | null) => void,
): Promise<string[] | null> {
  return runStandaloneFileDialog(
    "open",
    { ...opts, multiple: true },
    (paths) => paths,
    cb,
  );
}
/** Snake_case alias of `pickFiles`: opens a standalone native OS multi-file selection dialog. */
export const pick_files = pickFiles;

/** Opens a native OS folder selection dialog without requiring a `SimpleWindow`, returning the selected folder path or `null`. */
export function pickFolder(
  opts: FileDialogOptions = {},
  cb?: (folderPath: string | null) => void,
): Promise<string | null> {
  return runStandaloneFileDialog(
    "folder",
    opts,
    (paths) => paths[0] ?? null,
    cb,
  );
}
/** Snake_case alias of `pickFolder`: opens a standalone native OS folder selection dialog. */
export const pick_folder = pickFolder;

/** Opens a native OS Save File dialog without requiring a `SimpleWindow`, returning the chosen path or `null`. */
export function saveFileDialog(
  opts: FileDialogOptions = {},
  cb?: (filePath: string | null) => void,
): Promise<string | null> {
  return runStandaloneFileDialog("save", opts, (paths) => paths[0] ?? null, cb);
}
/** Snake_case alias of `saveFileDialog`: opens a standalone native OS Save File dialog. */
export const save_file_dialog = saveFileDialog;

// ============================================================================
// OS Keychain / Credential Manager Storage (Bun.secrets)
// ============================================================================

function secretOpts(
  service: string,
  name: string,
): { service: string; name: string } {
  return {
    service,
    name,
    ...(process.platform === "win32" ? { persist: "local" } : {}),
  } as { service: string; name: string };
}

function getBunSecrets(): {
  get(opts: { service: string; name: string }): Promise<string | null>;
  set(opts: { service: string; name: string; value: string }): Promise<void>;
  delete(opts: { service: string; name: string }): Promise<boolean>;
} | null {
  if (typeof Bun === "undefined") return null;
  const api = (Bun as any).secrets;
  return api && typeof api.get === "function" ? api : null;
}

/** Retrieves a secret from the OS credential store (macOS Keychain, Windows Credential Manager, Linux libsecret), or `null` if missing/unavailable. */
export async function getSecret(
  service: string,
  name: string,
): Promise<string | null> {
  const api = getBunSecrets();
  if (!api || !service || !name) return null;
  try {
    return (await api.get(secretOpts(service, name))) ?? null;
  } catch {
    return null;
  }
}
/** Snake_case alias of `getSecret`: retrieves a secret from the OS credential store. */
export const get_secret = getSecret;

/** Stores a secret in the OS credential store (macOS Keychain, Windows Credential Manager, Linux libsecret). */
export async function setSecret(
  service: string,
  name: string,
  value: string,
): Promise<boolean> {
  const api = getBunSecrets();
  if (!api || !service || !name) return false;
  try {
    await api.set({ ...secretOpts(service, name), value: String(value ?? "") });
    return true;
  } catch {
    return false;
  }
}
/** Snake_case alias of `setSecret`: stores a secret in the OS credential store. */
export const set_secret = setSecret;

/** Deletes a secret from the OS credential store, returning `true` if removed. */
export async function deleteSecret(
  service: string,
  name: string,
): Promise<boolean> {
  const api = getBunSecrets();
  if (!api || !service || !name) return false;
  try {
    return (await api.delete(secretOpts(service, name))) === true;
  } catch {
    return false;
  }
}
/** Snake_case alias of `deleteSecret`: deletes a secret from the OS credential store. */
export const delete_secret = deleteSecret;

/** Probes whether the OS credential store (Keychain / Credential Manager / Secret Service) is usable on this machine. */
export async function isKeychainAvailable(
  service = "simplegui",
): Promise<{ ok: boolean; reason: string }> {
  const api = getBunSecrets();
  if (!api) {
    return { ok: false, reason: "Bun.secrets is unavailable in this runtime." };
  }
  try {
    await api.get(secretOpts(service, "availability-check"));
    return { ok: true, reason: "" };
  } catch {
    return {
      ok: false,
      reason:
        process.platform === "linux"
          ? "Linux Secret Service (GNOME Keyring or KWallet with libsecret) is unavailable."
          : "OS credential store (Keychain / Credential Manager) is unavailable or denied access.",
    };
  }
}
/** Snake_case alias of `isKeychainAvailable`: checks whether the OS credential store is usable. */
export const is_keychain_available = isKeychainAvailable;

/** Namespace facade for OS Keychain / Credential Manager secret storage (`Bun.secrets`). */
export const secrets = {
  get: getSecret,
  set: setSecret,
  delete: deleteSecret,
  isAvailable: isKeychainAvailable,
};

// ============================================================================
// Native OS Desktop Notifications
// ============================================================================

/** Options for sending a native OS desktop notification. */
export interface NotifyOptions {
  title: string;
  body?: string;
  subtitle?: string;
  sound?: string | boolean;
  silent?: boolean;
  urgency?: "low" | "normal" | "critical";
  icon?: string;
  appName?: string;
  timeoutMs?: number;
}

/** Result returned by `notify()` describing whether the native notification succeeded and which backend ran. */
export interface NotifyResult {
  ok: boolean;
  backend: "macos" | "windows" | "linux" | "fallback" | "none";
  error?: string;
}

/** Notification command specification produced by `buildNotifyCommand`. */
export interface NotifyCommandSpec {
  command: string;
  args: string[];
  env?: Record<string, string>;
  backend: "macos" | "windows" | "linux";
}

/** Builds the safe, shell-free OS command specification for displaying a native desktop notification. */
export function buildNotifyCommand(
  opts: NotifyOptions,
  platform: OsPlatform = process.platform,
): NotifyCommandSpec {
  const title = String(opts.title ?? "");
  const body = String(opts.body ?? "");
  const subtitle = String(opts.subtitle ?? "");
  const soundName =
    opts.silent || opts.sound === false
      ? ""
      : typeof opts.sound === "string" && opts.sound.trim()
        ? opts.sound.trim()
        : opts.sound === true
          ? "default"
          : "";

  if (platform === "darwin") {
    const lines = [
      "on run argv",
      "  set nTitle to item 1 of argv",
      "  set nBody to item 2 of argv",
      "  set nSub to item 3 of argv",
      "  set nSound to item 4 of argv",
      '  if nSub is not "" and nSound is not "" then',
      "    display notification nBody with title nTitle subtitle nSub sound name nSound",
      '  else if nSub is not "" then',
      "    display notification nBody with title nTitle subtitle nSub",
      '  else if nSound is not "" then',
      "    display notification nBody with title nTitle sound name nSound",
      "  else",
      "    display notification nBody with title nTitle",
      "  end if",
      "end run",
    ].join("\n");
    return {
      command: "osascript",
      args: ["-e", lines, title, body, subtitle, soundName],
      backend: "macos",
    };
  }

  if (platform === "win32") {
    const appId = String(opts.appName || "SimpleGUI");
    const silentFlag = opts.silent || opts.sound === false ? "1" : "0";
    const psScript = [
      "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null;",
      "[Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null;",
      "$t = [System.Security.SecurityElement]::Escape($env:SG_NOTIF_TITLE);",
      "$b = [System.Security.SecurityElement]::Escape($env:SG_NOTIF_BODY);",
      "$s = [System.Security.SecurityElement]::Escape($env:SG_NOTIF_SUBTITLE);",
      "$audio = if ($env:SG_NOTIF_SILENT -eq '1') { '<audio silent=\"true\"/>' } else { '' };",
      "$subLine = if ($s) { \"<text>$s</text>\" } else { '' };",
      "$xmlStr = \"<toast><visual><binding template='ToastGeneric'><text>$t</text>$subLine<text>$b</text></binding></visual>$audio</toast>\";",
      "$xml = New-Object Windows.Data.Xml.Dom.XmlDocument;",
      "$xml.LoadXml($xmlStr);",
      "$toast = [Windows.UI.Notifications.ToastNotification]::new($xml);",
      "[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($env:SG_NOTIF_APPID).Show($toast);",
    ].join(" ");
    return {
      command: "powershell.exe",
      args: ["-NoProfile", "-NonInteractive", "-Command", psScript],
      env: {
        SG_NOTIF_TITLE: title,
        SG_NOTIF_BODY: body,
        SG_NOTIF_SUBTITLE: subtitle,
        SG_NOTIF_APPID: appId,
        SG_NOTIF_SILENT: silentFlag,
      },
      backend: "windows",
    };
  }

  const args: string[] = [];
  if (opts.appName) args.push(`--app-name=${opts.appName}`);
  if (opts.urgency) args.push(`--urgency=${opts.urgency}`);
  if (opts.icon) args.push(`--icon=${opts.icon}`);
  if (typeof opts.timeoutMs === "number" && opts.timeoutMs > 0) {
    args.push(`--expire-time=${Math.round(opts.timeoutMs)}`);
  }
  args.push("--", title);
  if (body) args.push(body);
  return {
    command: "notify-send",
    args,
    backend: "linux",
  };
}

/** Sends a native OS desktop notification across macOS, Windows, and Linux. */
export async function notify(
  optsOrTitle: string | NotifyOptions,
  body?: string,
): Promise<NotifyResult> {
  const opts: NotifyOptions =
    typeof optsOrTitle === "string"
      ? { title: optsOrTitle, body }
      : optsOrTitle;
  const title = String(opts?.title ?? "").trim();
  if (!title) {
    return { ok: false, backend: "none", error: "Empty notification title" };
  }
  const spec = buildNotifyCommand({ ...opts, title });
  try {
    const proc = Bun.spawn([spec.command, ...spec.args], {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "pipe",
      windowsHide: true,
      env: spec.env ? { ...process.env, ...spec.env } : process.env,
    });
    const timer = setTimeout(() => {
      try {
        proc.kill();
      } catch {
        /* already exited */
      }
    }, 8000);
    const code = await proc.exited;
    clearTimeout(timer);
    if (code === 0) {
      return { ok: true, backend: spec.backend };
    }
    const errText = await new Response(proc.stderr).text().catch(() => "");
    return {
      ok: false,
      backend: spec.backend,
      error: errText.trim() || `Exited with status ${code}`,
    };
  } catch (err: any) {
    return {
      ok: false,
      backend: spec.backend,
      error: String(err?.message ?? err),
    };
  }
}
/** Snake_case alias of `notify`: sends a native OS desktop notification. */
export const send_notification = notify;

// ============================================================================
// Debounced File & Folder Watcher
// ============================================================================

/** Filesystem change classification emitted by `watchPath`. */
export type FileWatchEventType = "add" | "change" | "delete" | "rename";

/** Event payload delivered to `watchPath` listeners. */
export interface FileWatchEvent {
  type: FileWatchEventType;
  path: string;
  relativePath: string;
  timestamp: number;
}

/** Options configuring `watchPath` recursion, debouncing, and path/extension filtering. */
export interface FileWatchOptions {
  recursive?: boolean;
  debounceMs?: number;
  ignore?: Array<string | RegExp>;
  extensions?: string[];
  filter?: (filePath: string) => boolean;
}

/** Lifecycle handle returned by `watchPath` for pausing, resuming, or closing file watches. */
export interface FileWatcherHandle {
  close(): void;
  pause(): void;
  resume(): void;
  isActive(): boolean;
  isPaused(): boolean;
  paths: string[];
}

const DEFAULT_WATCH_IGNORE = [
  /(^|[\\/])(\.git|node_modules|\.DS_Store)([\\/]|$)/,
];

function shouldIgnoreWatchPath(
  filePath: string,
  relativePath: string,
  opts: FileWatchOptions,
): boolean {
  const patterns =
    opts.ignore !== undefined ? opts.ignore : DEFAULT_WATCH_IGNORE;
  for (const pat of patterns) {
    if (typeof pat === "string") {
      if (pat && (filePath.includes(pat) || relativePath.includes(pat))) {
        return true;
      }
    } else if (pat instanceof RegExp) {
      if (pat.test(filePath) || pat.test(relativePath)) return true;
    }
  }
  if (opts.extensions && opts.extensions.length > 0) {
    const ext = path.extname(filePath).toLowerCase();
    const allowed = opts.extensions.map((e) => {
      const s = String(e).trim().toLowerCase();
      return s.startsWith(".") ? s : `.${s}`;
    });
    if (!allowed.includes(ext)) return true;
  }
  if (typeof opts.filter === "function") {
    try {
      if (!opts.filter(filePath)) return true;
    } catch {
      return true;
    }
  }
  return false;
}

function seedKnownPaths(
  rootPath: string,
  recursive: boolean,
  out: Set<string>,
): void {
  try {
    const st = fs.lstatSync(rootPath);
    out.add(rootPath);
    if (!st.isDirectory()) return;
    const entries = fs.readdirSync(rootPath, { withFileTypes: true });
    for (const ent of entries) {
      const full = path.join(rootPath, ent.name);
      out.add(full);
      if (
        recursive &&
        ent.isDirectory() &&
        ent.name !== ".git" &&
        ent.name !== "node_modules"
      ) {
        seedKnownPaths(full, true, out);
      }
    }
  } catch {
    /* skip unreadable paths */
  }
}

/** Watches one or more files or directories with debouncing, ignore/extension filters, and safe cleanup. */
export function watchPath(
  target: string | string[],
  optsOrCb: FileWatchOptions | ((ev: FileWatchEvent) => void),
  cb?: (ev: FileWatchEvent) => void,
): FileWatcherHandle {
  const opts: FileWatchOptions =
    typeof optsOrCb === "function" ? {} : optsOrCb || {};
  const listener: (ev: FileWatchEvent) => void =
    typeof optsOrCb === "function" ? optsOrCb : cb || (() => {});

  const targets = (Array.isArray(target) ? target : [target])
    .map((p) => resolveLocalPath(p))
    .filter(Boolean);
  const recursive = opts.recursive !== false;
  const debounceMs = Math.max(0, opts.debounceMs ?? 120);

  let active = true;
  let paused = false;
  const watchers: fs.FSWatcher[] = [];
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const known = new Set<string>();

  const dispatchPath = (
    fullPath: string,
    relativePath: string,
    rawEvent: string,
  ) => {
    if (!active || paused) return;
    if (shouldIgnoreWatchPath(fullPath, relativePath, opts)) return;

    const existed = known.has(fullPath);
    const existsNow = fs.existsSync(fullPath);
    let type: FileWatchEventType;
    if (rawEvent === "rename") {
      if (existsNow && !existed) {
        type = "add";
        known.add(fullPath);
      } else if (!existsNow) {
        type = "delete";
        known.delete(fullPath);
      } else {
        type = "change";
      }
    } else if (!existsNow) {
      type = "delete";
      known.delete(fullPath);
    } else if (!existed) {
      type = "add";
      known.add(fullPath);
    } else {
      type = "change";
    }

    try {
      listener({
        type,
        path: fullPath,
        relativePath,
        timestamp: Date.now(),
      });
    } catch {
      /* protect watcher loop from user callback errors */
    }
  };

  for (const resolved of targets) {
    if (!fs.existsSync(resolved)) continue;
    let isDir = false;
    try {
      isDir = fs.statSync(resolved).isDirectory();
    } catch {
      continue;
    }
    seedKnownPaths(resolved, recursive, known);

    const onRaw = (eventType: string, filename: string | Buffer | null) => {
      if (!active || paused) return;
      const rel = filename
        ? String(filename)
        : isDir
          ? ""
          : path.basename(resolved);
      const fullPath = isDir
        ? rel
          ? path.join(resolved, rel)
          : resolved
        : resolved;
      const relativePath = isDir ? rel : path.basename(resolved);

      const prevTimer = timers.get(fullPath);
      if (prevTimer) clearTimeout(prevTimer);

      if (debounceMs === 0) {
        timers.delete(fullPath);
        dispatchPath(fullPath, relativePath, eventType);
        return;
      }

      const t = setTimeout(() => {
        timers.delete(fullPath);
        dispatchPath(fullPath, relativePath, eventType);
      }, debounceMs);
      if (typeof (t as any).unref === "function") (t as any).unref();
      timers.set(fullPath, t);
    };

    try {
      const w = fs.watch(
        resolved,
        { recursive: isDir && recursive, persistent: false },
        onRaw,
      );
      w.on("error", () => {});
      watchers.push(w);
    } catch (err: any) {
      if (
        isDir &&
        recursive &&
        err?.code === "ERR_FEATURE_UNAVAILABLE_ON_PLATFORM"
      ) {
        try {
          const w = fs.watch(
            resolved,
            { recursive: false, persistent: false },
            onRaw,
          );
          w.on("error", () => {});
          watchers.push(w);
        } catch {
          /* ignore */
        }
      }
    }
  }

  return {
    paths: targets,
    isActive: () => active,
    isPaused: () => paused,
    pause: () => {
      paused = true;
    },
    resume: () => {
      paused = false;
    },
    close: () => {
      if (!active) return;
      active = false;
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      for (const w of watchers) {
        try {
          w.close();
        } catch {
          /* ignore */
        }
      }
      watchers.length = 0;
    },
  };
}
/** Snake_case alias of `watchPath`: watches files or directories with debouncing and filters. */
export const watch_path = watchPath;

// ============================================================================
// Live OS Appearance & Dark-Mode Detection + Watcher
// ============================================================================

/** Live operating system theme, accent color, and accessibility preferences snapshot. */
export interface SystemAppearance {
  mode: "dark" | "light";
  dark: boolean;
  accentColor: string | null;
  reducedMotion: boolean;
  highContrast: boolean;
}

const MAC_ACCENT_COLORS: Record<string, string> = {
  "-1": "#8e8e93",
  "0": "#ff3b30",
  "1": "#ff9500",
  "2": "#ffcc00",
  "3": "#28cd41",
  "4": "#007aff",
  "5": "#af52de",
  "6": "#ff2d55",
};

/** Maps macOS `defaults read -g AppleAccentColor` integer output to a CSS hex color string. */
export function parseMacAccentColor(raw: string): string | null {
  const key = String(raw ?? "").trim();
  return MAC_ACCENT_COLORS[key] ?? null;
}

/** Parses Windows `reg.exe query ... /v AccentColor` `REG_DWORD 0xAABBGGRR` output into `#rrggbb`. */
export function parseWindowsDwmAccent(regOutput: string): string | null {
  const m = /AccentColor\s+REG_DWORD\s+0x([0-9a-fA-F]{6,8})/i.exec(
    String(regOutput ?? ""),
  );
  if (!m || !m[1]) return null;
  const hex = m[1].padStart(8, "0");
  // Windows stores ABGR in DWORD
  const bb = hex.slice(2, 4).toLowerCase();
  const gg = hex.slice(4, 6).toLowerCase();
  const rr = hex.slice(6, 8).toLowerCase();
  return `#${rr}${gg}${bb}`;
}

/** Parses Linux GNOME/GTK color-scheme or theme name output into `"dark"` or `"light"`. */
export function parseLinuxColorScheme(raw: string): "dark" | "light" {
  const lower = String(raw ?? "")
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .toLowerCase();
  if (
    lower.includes("prefer-dark") ||
    lower.endsWith("-dark") ||
    lower.includes(":dark")
  ) {
    return "dark";
  }
  return "light";
}

function readCmdStdout(
  cmd: string,
  args: string[],
  timeout = 800,
): { ok: boolean; stdout: string } {
  try {
    const r = spawnSync(cmd, args, {
      encoding: "utf8",
      timeout,
      windowsHide: true,
    });
    return {
      ok: r.status === 0,
      stdout: String(r.stdout ?? "").trim(),
    };
  } catch {
    return { ok: false, stdout: "" };
  }
}

/** Queries the current OS color mode (`dark`/`light`), accent color, reduced motion, and high contrast flags. */
export function getSystemAppearance(): SystemAppearance {
  if (process.platform === "darwin") {
    const style = readCmdStdout("defaults", [
      "read",
      "-g",
      "AppleInterfaceStyle",
    ]);
    const dark = style.ok && style.stdout.toLowerCase() === "dark";
    const accentRes = readCmdStdout("defaults", [
      "read",
      "-g",
      "AppleAccentColor",
    ]);
    const accentColor = accentRes.ok
      ? parseMacAccentColor(accentRes.stdout)
      : null;
    const motion = readCmdStdout("defaults", [
      "read",
      "com.apple.universalaccess",
      "reduceMotion",
    ]);
    const contrast = readCmdStdout("defaults", [
      "read",
      "com.apple.universalaccess",
      "increaseContrast",
    ]);
    return {
      mode: dark ? "dark" : "light",
      dark,
      accentColor,
      reducedMotion: motion.ok && motion.stdout === "1",
      highContrast: contrast.ok && contrast.stdout === "1",
    };
  }

  if (process.platform === "win32") {
    const theme = readCmdStdout("reg.exe", [
      "query",
      "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize",
      "/v",
      "AppsUseLightTheme",
    ]);
    const dark = /AppsUseLightTheme\s+REG_DWORD\s+0x0\b/i.test(theme.stdout);
    const accent = readCmdStdout("reg.exe", [
      "query",
      "HKCU\\Software\\Microsoft\\Windows\\DWM",
      "/v",
      "AccentColor",
    ]);
    const accentColor = accent.ok ? parseWindowsDwmAccent(accent.stdout) : null;
    const hc = readCmdStdout("reg.exe", [
      "query",
      "HKCU\\Control Panel\\Accessibility\\HighContrast",
      "/v",
      "Flags",
    ]);
    const hcMatch = /Flags\s+REG_SZ\s+(\d+)/i.exec(hc.stdout);
    const highContrast = hcMatch ? (Number(hcMatch[1]) & 1) !== 0 : false;
    return {
      mode: dark ? "dark" : "light",
      dark,
      accentColor,
      reducedMotion: false,
      highContrast,
    };
  }

  const cs = readCmdStdout("gsettings", [
    "get",
    "org.gnome.desktop.interface",
    "color-scheme",
  ]);
  const schemeRaw = cs.ok
    ? cs.stdout
    : readCmdStdout("gsettings", [
        "get",
        "org.gnome.desktop.interface",
        "gtk-theme",
      ]).stdout ||
      process.env.GTK_THEME ||
      "";
  const mode = parseLinuxColorScheme(schemeRaw);
  const anim = readCmdStdout("gsettings", [
    "get",
    "org.gnome.desktop.interface",
    "enable-animations",
  ]);
  return {
    mode,
    dark: mode === "dark",
    accentColor: null,
    reducedMotion: anim.ok && anim.stdout.toLowerCase() === "false",
    highContrast: false,
  };
}
/** Snake_case alias of `getSystemAppearance`: queries OS dark/light mode, accent color, and accessibility flags. */
export const get_system_appearance = getSystemAppearance;

/** Watches OS theme/accent/accessibility changes and invokes `cb` whenever any value changes; returns a `stop()` function. */
export function watchSystemAppearance(
  cb: (appearance: SystemAppearance) => void,
  intervalMs = 2000,
): () => void {
  let stopped = false;
  let last = getSystemAppearance();
  const period = Math.max(250, Number(intervalMs) || 2000);
  const timer = setInterval(() => {
    if (stopped) return;
    const next = getSystemAppearance();
    if (
      next.mode !== last.mode ||
      next.accentColor !== last.accentColor ||
      next.reducedMotion !== last.reducedMotion ||
      next.highContrast !== last.highContrast
    ) {
      last = next;
      try {
        cb(next);
      } catch {
        /* ignore listener errors */
      }
    }
  }, period);
  if (typeof (timer as any).unref === "function") (timer as any).unref();
  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
  };
}
/** Snake_case alias of `watchSystemAppearance`: watches OS appearance changes and returns a `stop()` callback. */
export const watch_system_appearance = watchSystemAppearance;

// ============================================================================
// Single-Instance Lock (Unix Domain Socket / Windows Named Pipe)
// ============================================================================

/** Launch metadata delivered to the primary instance when a second instance starts. */
export interface SingleInstancePayload {
  argv: string[];
  cwd: string;
  pid: number;
  timestamp: number;
  url?: string;
}

/** Active single-instance lock handle returned to the primary application instance. */
export interface SingleInstanceLock {
  appId: string;
  socketPath: string;
  release(): Promise<void>;
}

/** Configuration options for `requestSingleInstanceLock`. */
export interface SingleInstanceOptions {
  runtimeDir?: string;
  argv?: string[];
  cwd?: string;
  url?: string;
  timeoutMs?: number;
}

function buildLockSocketPath(appId: string, runtimeDir?: string): string {
  const safeBase =
    appId
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "app";
  const hash = crypto
    .createHash("sha256")
    .update(appId)
    .digest("hex")
    .slice(0, 10);
  const shortKey =
    safeBase.length > 24
      ? `${safeBase.slice(0, 20)}_${hash}`
      : `${safeBase}_${hash}`;

  if (process.platform === "win32") {
    return `\\\\.\\pipe\\simplegui-${shortKey}`;
  }
  const baseDir =
    runtimeDir ||
    process.env.XDG_RUNTIME_DIR ||
    path.join(os.tmpdir(), "simplegui-locks");
  const candidate = path.join(baseDir, `${shortKey}.sock`);
  // Keep Unix sun_path safely under 104 bytes on macOS
  if (candidate.length >= 96) {
    return path.join(baseDir, `sg_${hash}.sock`);
  }
  return candidate;
}

function tryForwardToExistingInstance(
  socketPath: string,
  payload: SingleInstancePayload,
  timeoutMs: number,
): Promise<"sent" | "dead"> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (outcome: "sent" | "dead") => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };
    const sock = net.createConnection(socketPath);
    const timer = setTimeout(() => {
      sock.destroy();
      finish("dead");
    }, timeoutMs);
    if (typeof (timer as any).unref === "function") (timer as any).unref();

    sock.on("connect", () => {
      sock.write(`${JSON.stringify(payload)}\n`, () => {
        clearTimeout(timer);
        sock.end();
        finish("sent");
      });
    });
    sock.on("error", () => {
      clearTimeout(timer);
      finish("dead");
    });
  });
}

function bindPrimaryLockServer(
  socketPath: string,
  onSecondInstance?: (payload: SingleInstancePayload) => void,
): Promise<net.Server> {
  return new Promise((resolve, reject) => {
    const server = net.createServer((conn) => {
      let buf = "";
      conn.setEncoding("utf8");
      conn.on("data", (chunk: string) => {
        if (buf.length + chunk.length > 64 * 1024) {
          conn.destroy();
          return;
        }
        buf += chunk;
        let idx: number;
        while ((idx = buf.indexOf("\n")) !== -1) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          try {
            const parsed = JSON.parse(line) as SingleInstancePayload;
            if (onSecondInstance) onSecondInstance(parsed);
          } catch {
            /* ignore malformed payload */
          }
        }
      });
      conn.on("error", () => {});
    });

    const onError = (err: any) => {
      server.removeListener("listening", onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener("error", onError);
      server.unref();
      resolve(server);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(socketPath);
  });
}

/**
 * Acquires a single-instance OS lock for `appId`. Returns a `SingleInstanceLock` handle for the primary
 * instance, or `null` after forwarding launch arguments to an already-running primary instance.
 */
export async function requestSingleInstanceLock(
  appId: string,
  onSecondInstance?: (payload: SingleInstancePayload) => void,
  opts: SingleInstanceOptions = {},
): Promise<SingleInstanceLock | null> {
  const normalizedId = String(appId ?? "").trim() || "simplegui";
  const socketPath = buildLockSocketPath(normalizedId, opts.runtimeDir);
  if (process.platform !== "win32") {
    fs.mkdirSync(path.dirname(socketPath), { recursive: true, mode: 0o700 });
  }

  const payload: SingleInstancePayload = {
    argv: opts.argv ?? process.argv.slice(2),
    cwd: opts.cwd ?? process.cwd(),
    pid: process.pid,
    timestamp: Date.now(),
    ...(opts.url ? { url: opts.url } : {}),
  };

  const makeHandle = (server: net.Server): SingleInstanceLock => {
    let released = false;
    return {
      appId: normalizedId,
      socketPath,
      release: async () => {
        if (released) return;
        released = true;
        await new Promise<void>((res) => {
          try {
            server.close(() => res());
          } catch {
            res();
          }
        });
        if (process.platform !== "win32") {
          try {
            fs.unlinkSync(socketPath);
          } catch {
            /* ignore */
          }
        }
      },
    };
  };

  try {
    const server = await bindPrimaryLockServer(socketPath, onSecondInstance);
    return makeHandle(server);
  } catch (err: any) {
    if (err?.code !== "EADDRINUSE") {
      throw err;
    }
    const outcome = await tryForwardToExistingInstance(
      socketPath,
      payload,
      opts.timeoutMs ?? 1200,
    );
    if (outcome === "sent") {
      return null;
    }
    // Stale socket left by a crashed process: remove on Unix and retry once
    if (process.platform !== "win32") {
      try {
        fs.unlinkSync(socketPath);
      } catch {
        /* ignore */
      }
    }
    try {
      const server = await bindPrimaryLockServer(socketPath, onSecondInstance);
      return makeHandle(server);
    } catch (retryErr: any) {
      if (retryErr?.code === "EADDRINUSE") {
        await tryForwardToExistingInstance(
          socketPath,
          payload,
          opts.timeoutMs ?? 1200,
        );
        return null;
      }
      throw retryErr;
    }
  }
}
/** Snake_case alias of `requestSingleInstanceLock`: acquires a single-instance IPC lock for `appId`. */
export const request_single_instance_lock = requestSingleInstanceLock;

// ============================================================================
// Power / Sleep Inhibitor & Dock Badge
// ============================================================================

/** Handle returned by `preventSleep()` for releasing a power/display-sleep assertion. */
export interface SleepBlockerHandle {
  readonly active: boolean;
  readonly mode: "display" | "system";
  release(): void;
}

/** Prevents the display or system from sleeping while long-running work executes; call `.release()` when done. */
export function preventSleep(
  reason = "Application activity",
  mode: "display" | "system" = "display",
): SleepBlockerHandle {
  let active = false;
  let releaseImpl: () => void = () => {};

  try {
    if (process.platform === "darwin") {
      const flag = mode === "display" ? "-d" : "-i";
      const child = spawn("caffeinate", [flag, "-w", String(process.pid)], {
        stdio: "ignore",
        detached: false,
      });
      child.on("error", () => {});
      child.unref();
      active = true;
      releaseImpl = () => {
        try {
          child.kill();
        } catch {
          /* ignore */
        }
      };
    } else if (process.platform === "win32") {
      const k32 = dlopen("kernel32.dll", {
        SetThreadExecutionState: { args: [FFIType.u32], returns: FFIType.u32 },
      });
      // ES_CONTINUOUS (0x80000000) | ES_SYSTEM_REQUIRED (0x1) | ES_DISPLAY_REQUIRED (0x2)
      const flags =
        (0x80000000 | 0x00000001 | (mode === "display" ? 0x00000002 : 0)) >>> 0;
      k32.symbols.SetThreadExecutionState(flags);
      active = true;
      releaseImpl = () => {
        try {
          k32.symbols.SetThreadExecutionState(0x80000000 >>> 0);
          k32.close();
        } catch {
          /* ignore */
        }
      };
    } else if (typeof Bun !== "undefined" && Bun.which("systemd-inhibit")) {
      const child = spawn(
        "systemd-inhibit",
        [
          `--what=${mode === "display" ? "idle:sleep" : "sleep"}`,
          "--who=simplegui",
          `--why=${String(reason || "Application activity")}`,
          "sleep",
          "infinity",
        ],
        { stdio: "ignore", detached: false },
      );
      child.on("error", () => {});
      child.unref();
      active = true;
      releaseImpl = () => {
        try {
          child.kill();
        } catch {
          /* ignore */
        }
      };
    }
  } catch {
    active = false;
  }

  return {
    get active() {
      return active;
    },
    mode,
    release: () => {
      if (!active) return;
      active = false;
      releaseImpl();
    },
  };
}
/** Snake_case alias of `preventSleep`: prevents display or system sleep until released. */
export const prevent_sleep = preventSleep;

/** Sets or clears the OS application dock badge count/label (`null`, `""`, or `<= 0` clears it). */
export function setDockBadge(countOrLabel: number | string | null): boolean {
  let label: string | null = null;
  if (typeof countOrLabel === "number") {
    label =
      countOrLabel > 0 && Number.isFinite(countOrLabel)
        ? String(countOrLabel)
        : null;
  } else if (typeof countOrLabel === "string") {
    label = countOrLabel.trim() ? countOrLabel : null;
  }
  return setDockBadgeNative(label);
}
/** Snake_case alias of `setDockBadge`: sets or clears the OS application dock badge label. */
export const set_dock_badge = setDockBadge;

// ============================================================================
// Privacy Redaction (SCREENSHOT_MODE) & Synchronous Environment Snapshot
// ============================================================================

function escapeRegexLiteral(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Returns `true` when `SCREENSHOT_MODE=1` (or `"true"`) is active so apps can mask personal/host info. */
export function isScreenshotMode(): boolean {
  const v = String(process.env.SCREENSHOT_MODE ?? "")
    .trim()
    .toLowerCase();
  return v === "1" || v === "true";
}
/** Snake_case alias of `isScreenshotMode`: returns `true` when `SCREENSHOT_MODE` redaction is enabled. */
export const is_screenshot_mode = isScreenshotMode;

/**
 * Redacts personal home paths, usernames, hostnames, MAC addresses, and non-loopback IPv4 addresses
 * from `text` when `SCREENSHOT_MODE=1` (or when `opts.force` is `true`).
 */
export function redactSystemInfo(
  text: string,
  opts: { force?: boolean; demoUser?: string; demoHost?: string } = {},
): string {
  const input = String(text ?? "");
  if (!input || (!opts.force && !isScreenshotMode())) return input;

  const demoUser = opts.demoUser ?? "demo";
  const demoHost = opts.demoHost ?? "workstation.local";
  let out = input;

  const home = os.homedir();
  const maskedHome =
    process.platform === "win32"
      ? `C:\\Users\\${demoUser}`
      : `/Users/${demoUser}`;
  if (home && home.length >= 3) {
    out = out.replace(new RegExp(escapeRegexLiteral(home), "g"), maskedHome);
  }

  try {
    const user = os.userInfo().username;
    if (
      user &&
      user.length >= 3 &&
      user.toLowerCase() !== demoUser.toLowerCase()
    ) {
      out = out.replace(
        new RegExp(`\\b${escapeRegexLiteral(user)}\\b`, "gi"),
        demoUser,
      );
    }
  } catch {
    /* ignore */
  }

  const host = os.hostname();
  if (
    host &&
    host.length >= 3 &&
    host.toLowerCase() !== demoHost.toLowerCase()
  ) {
    out = out.replace(new RegExp(escapeRegexLiteral(host), "gi"), demoHost);
    const shortHost = host.split(".")[0];
    if (shortHost && shortHost.length >= 3 && shortHost !== host) {
      out = out.replace(
        new RegExp(`\\b${escapeRegexLiteral(shortHost)}\\b`, "gi"),
        demoHost.split(".")[0] || demoHost,
      );
    }
  }

  // Mask MAC addresses
  out = out.replace(
    /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g,
    "00:00:00:00:00:00",
  );

  // Mask non-loopback IPv4 addresses (preserve 127.0.0.1 and 0.0.0.0)
  out = out.replace(
    /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g,
    (ip) => (ip === "127.0.0.1" || ip === "0.0.0.0" ? ip : "192.0.2.10"),
  );

  return out;
}
/** Snake_case alias of `redactSystemInfo`: masks sensitive host/user/network strings in screenshot mode. */
export const redact_system_info = redactSystemInfo;

/** Synchronous runtime environment and OS capability snapshot returned by `getEnvInfo()`. */
export interface EnvInfo {
  platform: string;
  arch: string;
  release: string;
  bunVersion: string | null;
  isStandalone: boolean;
  locale: string;
  timezone: string;
  darkMode: boolean;
  screenshotMode: boolean;
}

/** Returns a synchronous snapshot of OS platform, arch, locale, timezone, Bun version, dark mode, and screenshot mode. */
export function getEnvInfo(): EnvInfo {
  const intl = Intl.DateTimeFormat().resolvedOptions();
  return {
    platform: process.platform,
    arch: process.arch,
    release: os.release(),
    bunVersion: typeof Bun !== "undefined" ? Bun.version : null,
    isStandalone:
      typeof Bun !== "undefined" &&
      Boolean((Bun as any).isStandaloneExecutable),
    locale: intl.locale || "en-US",
    timezone: intl.timeZone || "UTC",
    darkMode: getSystemAppearance().dark,
    screenshotMode: isScreenshotMode(),
  };
}
/** Snake_case alias of `getEnvInfo`: returns a synchronous snapshot of runtime and OS environment metadata. */
export const get_env_info = getEnvInfo;
