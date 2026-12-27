// Everything the person can do to files, with Undo. Each operation calls the server, explains problems in plain
// words, offers Undo where it is possible, and refreshes the view.
import { ApiError, call, getToken } from "./api.js";
import { copyItemButton, readFromClipboard } from "./copyclip.js";
import {
  chooseConflict,
  confirmBox,
  openDialog,
  problemsBox,
  promptBox,
} from "./dialogs.js";
import { announce, h } from "./dom.js";
import { toast } from "./menus.js";
import { openInCode } from "./toolCatalog.js";
import { hasNoExtension, isKnownTextName } from "./codeLang.js";
import { openInEditor } from "./fileurl.js";
import { reviewPlan } from "./planDialog.js";
import { finishOpen } from "./openwith.js";
import {
  busy,
  goTo,
  goToIn,
  refresh,
  refreshTrashCount,
  saveSettings,
  showTrash,
} from "./nav.js";
import { buryItems } from "./graveBury.js";
import { activePane, currentPath, inTrash, isFolderView } from "./pane.js";
import { openPower } from "./power.js";
import { selectKeys, selectedEntries } from "./selection.js";
import { AUDIO_EXTS, VIDEO_EXTS } from "./mediaExts.js";
import { emit, on, state } from "./state.js";
import {
  looksLikeThemeImportPayload,
  pasteImportThemesFromText,
} from "./themesBoot.js";
import {
  announceVerdict,
  askOpenAnyway,
  skipMismatchGuard,
} from "./typecheck.js";
import {
  baseName,
  detectSnippetInfo,
  extractableEntries,
  isDocumentPackageEntry,
  joinPath,
  parentOf,
  plural,
  samePath,
} from "./util.js";
import { isLocked, unlockEntries } from "./vault.js";

// ---------------------------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------------------------

function tally(results) {
  const done = [];
  const failed = [];
  for (const r of results)
    (r.ok ? done : failed).push(r.ok ? r.value : r.message);
  return { done, failed };
}

async function reportFailures(failed, doing) {
  const unique = [...new Set(failed)];
  if (!unique.length) return;
  if (failed.length === 1) toast(unique[0], { kind: "error" });
  else
    await problemsBox(
      `${plural(failed.length, "item")} couldn't be ${doing}`,
      "Here is why:",
      unique,
    );
}

function fail(err) {
  toast(err instanceof ApiError ? err.message : "That didn't work.", {
    kind: "error",
  });
}

const names = (paths) => paths.map((p) => baseName(p, state.sep));
const canChangeHere = () => isFolderView();

function needFolder(what, pane = activePane()) {
  if (!isFolderView(pane)) {
    toast(
      inTrash(pane)
        ? `Open a folder first: ${what} isn't possible inside the Recycle Bin.`
        : `Close the search results first: ${what} needs a folder.`,
      { kind: "info" },
    );
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------------------------------------------
// Undo
// ---------------------------------------------------------------------------------------------------------------

export function pushUndo(label, run) {
  state.undoStack.push({ label, run });
  if (state.undoStack.length > 50) state.undoStack.shift();
  emit("undo");
}

export async function undo() {
  const entry = state.undoStack.pop();
  emit("undo");
  if (!entry) return toast("There is nothing to undo.");
  try {
    await busy(() => entry.run());
    toast(`Undone: ${entry.label}`, { kind: "success" });
  } catch (err) {
    toast(
      `Couldn't undo: ${err instanceof Error ? err.message : "something went wrong"}`,
      { kind: "error" },
    );
  }
  await refresh();
  await refreshTrashCount();
}

function ensureOk(results, what) {
  const { failed } = tally(results);
  if (failed.length) throw new Error(failed[0] ?? `${what} failed`);
}

// Windows that sit below this module (the Properties window) can't import it, so they ask for Undo steps by event.
on("undo-push", ({ label, run }) => pushUndo(label, run));
on("undo-last", () => undo());

/** Sends items to the Recycle Bin; resolves the records ({ path, id }) for those that worked. */
async function trashPaths(paths) {
  const res = await call("trash", { paths });
  return tally(res.results);
}

// ---------------------------------------------------------------------------------------------------------------
// Open
// ---------------------------------------------------------------------------------------------------------------

/**
 * Whether opening this file should use the Code editor (or the editor chosen in Settings) instead of the computer's own
 * program: plain text and source files, unless Settings says "the program my computer uses". Programs and scripts that
 * would run still ask first, as before.
 */
export function textOpensInEditor(entry) {
  return (
    !entry.isDir &&
    !entry.program &&
    state.settings.textOpensIn !== "system" &&
    isKnownTextName(entry.name)
  );
}

// Pictures the File Manager's viewer can show itself (the same list the server previews as pictures).
const VIEWABLE_PICTURES = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "svg",
  "ico",
  "avif",
]);

/** Pictures, sound and video open in the File Manager's own viewer and player, unless Settings says "the program my computer uses". */
export function mediaOpensInManager(entry) {
  if (entry.isDir || entry.program || state.settings.mediaOpensIn === "system")
    return false;
  const dot = entry.name.lastIndexOf(".");
  const ext = dot > 0 ? entry.name.slice(dot + 1).toLowerCase() : "";
  return (
    VIEWABLE_PICTURES.has(ext) || AUDIO_EXTS.has(ext) || VIDEO_EXTS.has(ext)
  );
}

const LOOK_INSIDE_MAX = 2 * 1024 * 1024;

/**
 * A file with no extension that isn't a well-known text name (NOTICE.third-party, a script without .sh, a data file) could be
 * anything: the server looks inside it, and it opens in the editor only when it really is text.
 */
async function isPlainTextInside(entry) {
  if (
    entry.isDir ||
    entry.program ||
    state.settings.textOpensIn === "system" ||
    !hasNoExtension(entry.name)
  )
    return false;
  if (
    entry.kind &&
    entry.kind !== "file" &&
    entry.kind !== "other" &&
    entry.kind !== "text"
  )
    return false;
  if (!(entry.size > 0) || entry.size > LOOK_INSIDE_MAX) return false;
  try {
    const { preview } = await call("preview", { path: entry.path });
    return preview?.type === "text";
  } catch {
    return false;
  }
}

export function isThemeFileEntry(entry) {
  if (!entry || entry.isDir || typeof entry.name !== "string") return false;
  const lower = entry.name.toLowerCase();
  return (
    lower.endsWith(".ccfm") ||
    lower.endsWith(".ccfm.txt") ||
    lower.endsWith(".theme.json") ||
    lower.endsWith(".theme-pack.json") ||
    lower.endsWith(".theme.css")
  );
}

/** `viewer: false` (Quick Look's own Open) always hands pictures, sound and video to the computer's program. */
export async function openEntry(entry, { viewer = true } = {}) {
  if (inTrash())
    return toast(
      "Items in the Recycle Bin can't be opened. Restore one first (right-click, then Restore).",
    );
  if (entry.isDir && isDocumentPackageEntry(entry)) {
    if (viewer) {
      rememberRecent(entry.path);
      return emit("quicklook-open", entry);
    }
    return openFile(entry.path, false);
  }
  if (entry.isDir) return goToIn(activePane(), entry.path);
  if (isLocked(entry)) return unlockEntries([entry]);
  if (isThemeFileEntry(entry)) {
    try {
      const { text } = await call("themes/custom/read-file", {
        path: entry.path,
      });
      if (text && looksLikeThemeImportPayload(text)) {
        await pasteImportThemesFromText(text, { applyFirst: true });
        return;
      }
    } catch {
      /* fall through to standard open if reading as theme fails */
    }
  }
  const entryParent = parentOf(entry.path, state.sep);
  if (
    !entry.isDir &&
    state.cliUtilsDir &&
    samePath(entryParent, state.cliUtilsDir, state.sep === "\\") &&
    /^[A-Za-z0-9._-]+$/.test(entry.name)
  ) {
    const cmd = `${state.platform === "win32" ? ".\\" : "./"}${entry.name} `;
    emit("terminal-run-in", {
      folder: state.cliUtilsDir,
      command: cmd,
      submit: false,
    });
    toast(
      `Ready in Terminal: ${cmd.trim()} (add arguments or press Enter to run)`,
      { kind: "info" },
    );
    return;
  }
  if (textOpensInEditor(entry) || (await isPlainTextInside(entry))) {
    rememberRecent(entry.path);
    if (state.settings.textOpensIn === "editor") return openInEditor(entry);
    return openInCode(entry.path);
  }
  if (viewer && mediaOpensInManager(entry)) {
    rememberRecent(entry.path);
    // Quick Look imports this module, so it listens for the request instead of being imported here.
    return emit("quicklook-open", entry);
  }
  await openFile(entry.path, false);
}

/** Runs an application or program (a macOS .app folder, .exe, AppImage, script ...) instead of browsing into it; asks first. */
export async function openApplication(entry) {
  if (inTrash())
    return toast(
      "Items in the Recycle Bin can't be opened. Restore one first (right-click, then Restore).",
    );
  await openFile(entry.path, false);
}

/** Files opened in the built-in editor are listed under Recent too (the ones opened by another program already are). */
function rememberRecent(path) {
  if (state.settings.recentsEnabled === false) return;
  call("recent/add", { path })
    .then((r) => {
      if (r?.settings?.recents) state.settings.recents = r.settings.recents;
      emit("settings", {});
    })
    .catch(() => {});
}

on("recent-open", (path) => openPath(path));

/**
 * Opens an item known only by its path (Recent, Favorites), always inside the File Manager: a folder in the file list,
 * text in the built-in Code editor (even a file with no extension, like LICENSE), a locked file asks for the vault key,
 * and any other file is shown selected in its folder with Quick Look on it (pictures, sound, video, PDFs and documents
 * preview there; its Open button still hands it to another program when wanted). A path that is gone says so.
 */
export async function openPath(path) {
  let entry;
  try {
    entry = (await call("entry", { path })).entry;
  } catch (err) {
    return fail(err);
  }
  if (
    entry.isDir ||
    isLocked(entry) ||
    isThemeFileEntry(entry) ||
    textOpensInEditor(entry) ||
    (await isPlainTextInside(entry))
  )
    return openEntry(entry);
  const parent = parentOf(entry.path, state.sep);
  if (!parent) return openEntry(entry);
  await goTo(parent, { select: entry.path });
  rememberRecent(entry.path);
  // Quick Look imports this module, so it listens for the request instead of being imported here.
  emit("quicklook-open", entry);
}

async function openFile(path, confirmed, mismatchOk = false) {
  try {
    const res = await call("open", {
      path,
      confirmProgram: confirmed,
      confirmMismatch: mismatchOk || skipMismatchGuard(),
    });
    finishOpen(res, path);
    call("settings")
      .then((r) => {
        if (r?.settings?.recents) state.settings.recents = r.settings.recents;
        emit("settings", {});
      })
      .catch(() => {});
  } catch (err) {
    if (err instanceof ApiError && err.code === "TYPE_MISMATCH") {
      if (await askOpenAnyway(path, err)) await openFile(path, confirmed, true);
      return;
    }
    if (err instanceof ApiError && err.code === "NEEDS_CONFIRM") {
      const ok = await confirmBox({
        title: "Run this program?",
        message: `"${baseName(path, state.sep)}" is a program or installer. Opening it will run it on your computer. Only continue if you trust where it came from.`,
        confirmLabel: "Run it",
        danger: true,
      });
      if (ok) await openFile(path, true, mismatchOk);
      return;
    }
    fail(err);
  }
}

/** From a search result: open the folder it is in, with the item selected. */
export async function goToContaining(entry) {
  const parent = parentOf(entry.path, state.sep);
  if (parent) await goTo(parent, { select: entry.path });
}

export async function revealEntry(entry) {
  try {
    const r = await call("reveal", { path: entry.path });
    announce(`Showing in ${r.with}`);
  } catch (err) {
    fail(err);
  }
}

export async function copyPathOf(entries) {
  const text = entries.map((e) => e.path).join("\n");
  try {
    const r = await call("copytext", { text });
    toast(
      r.copied
        ? entries.length === 1
          ? "Path copied."
          : "Paths copied."
        : "Couldn't copy to the clipboard.",
      { kind: r.copied ? "success" : "error" },
    );
  } catch (err) {
    fail(err);
  }
}

/** Copies only the base filenames (without directory paths) of `entries` to the clipboard. */
export async function copyNamesOf(entries = selectedEntries()) {
  if (!Array.isArray(entries) || entries.length === 0) return;
  const text = entries
    .map((e) => e.name || baseName(e.path, state.sep))
    .join("\n");
  try {
    const r = await call("copytext", { text });
    toast(
      r.copied
        ? entries.length === 1
          ? `Copied filename "${text}".`
          : `Copied ${plural(entries.length, "filename")}.`
        : "Couldn't copy to the clipboard.",
      { kind: r.copied ? "success" : "error" },
    );
  } catch (err) {
    fail(err);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// New folder / file, rename
// ---------------------------------------------------------------------------------------------------------------

/** The most recently created item: renaming it right away is part of creating it, not a separate undo step. */
let lastCreated = null;

async function createItem(op, label) {
  if (!needFolder(`creating a ${label}`)) return;
  const pane = activePane();
  try {
    const r = await busy(() => call(op, { parent: currentPath(pane) }));
    lastCreated = { path: r.path };
    const tracker = lastCreated;
    pushUndo(`new ${label}`, async () =>
      ensureOk(
        (await trashPaths([tracker.path])).failed.map((m) => ({
          ok: false,
          message: m,
        })),
        "undo",
      ),
    );
    await refresh({ keepSelection: false, pane });
    selectKeys([r.path], pane);
    emit("rename-request", { key: r.path, pane });
    if (op === "newsqlite") {
      toast(`Created "${baseName(r.path, state.sep)}".`, {
        kind: "info",
        action: {
          label: "Open in SQLite Studio",
          run: () => openPower("databases", { sqlitePath: tracker.path }),
        },
      });
    }
  } catch (err) {
    fail(err);
  }
}

export const newFolder = () => createItem("mkdir", "folder");
export const newFile = () => createItem("newfile", "file");
export const newSqlite = () => createItem("newsqlite", "SQLite database");

export function localDateStamp(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function uniqueInPane(pane, stem, ext = "") {
  const taken = new Set((pane.entries ?? []).map((e) => e.name));
  const first = `${stem}${ext}`;
  if (!taken.has(first)) return first;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${stem} (${i})${ext}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${stem}-${Date.now()}${ext}`;
}

/** Creates a folder named after `dateStr` (default: today's YYYY-MM-DD) in the active folder with Undo support. */
export async function newDatedFolder(dateStr = localDateStamp()) {
  if (!needFolder("creating a dated folder")) return null;
  const pane = activePane();
  const name = uniqueInPane(pane, dateStr);
  try {
    const r = await busy(() =>
      call("mkdir", { parent: currentPath(pane), name }),
    );
    lastCreated = { path: r.path };
    const tracker = lastCreated;
    pushUndo(`new folder "${r.name}"`, async () =>
      ensureOk(
        (await trashPaths([tracker.path])).failed.map((m) => ({
          ok: false,
          message: m,
        })),
        "undo",
      ),
    );
    await refresh({ keepSelection: false, pane });
    selectKeys([r.path], pane);
    toast(`Created folder "${r.name}".`, {
      kind: "success",
      action: { label: "Open", run: () => goToIn(pane, r.path) },
    });
    return r;
  } catch (err) {
    fail(err);
    return null;
  }
}

/** Creates a Markdown note named after `dateStr` (default: today's YYYY-MM-DD.md) in the active folder with Undo support. */
export async function newDatedNote(dateStr = localDateStamp()) {
  if (!needFolder("creating a dated note")) return null;
  const pane = activePane();
  const name = uniqueInPane(pane, dateStr, ".md");
  try {
    const r = await busy(() =>
      call("newfile", { parent: currentPath(pane), name }),
    );
    lastCreated = { path: r.path };
    const tracker = lastCreated;
    pushUndo(`new note "${r.name}"`, async () =>
      ensureOk(
        (await trashPaths([tracker.path])).failed.map((m) => ({
          ok: false,
          message: m,
        })),
        "undo",
      ),
    );
    await refresh({ keepSelection: false, pane });
    selectKeys([r.path], pane);
    toast(`Created note "${r.name}".`, {
      kind: "success",
      action: { label: "Edit in Code", run: () => openInCode(r.path) },
    });
    return r;
  } catch (err) {
    fail(err);
    return null;
  }
}

export async function newSqliteIn(folderPath) {
  const pane = activePane();
  if (!(await goToIn(pane, folderPath))) return;
  await createItem("newsqlite", "SQLite database");
}

/**
 * Groups the selected items (or provided paths/entries) into a newly created folder in the active pane,
 * with full atomic Undo support and immediate inline rename when no explicit `customName` is given.
 */
export async function newFolderWithSelection(
  entriesOrPaths = null,
  customName = null,
) {
  if (!needFolder("grouping items into a new folder")) return null;
  const pane = activePane();
  const rawList =
    Array.isArray(entriesOrPaths) && entriesOrPaths.length
      ? entriesOrPaths
      : selectedEntries(pane);
  const paths = rawList
    .map((x) => (typeof x === "string" ? x : x?.path))
    .filter(Boolean);
  if (paths.length === 0) {
    toast("Select one or more items first to group them into a new folder.", {
      kind: "info",
    });
    return null;
  }
  const stem =
    customName && String(customName).trim()
      ? String(customName).trim()
      : "New folder";
  const folderName = uniqueInPane(pane, stem);
  try {
    return await busy(async () => {
      const created = await call("mkdir", {
        parent: currentPath(pane),
        name: folderName,
      });
      const moveRes = await call("move", {
        sources: paths,
        dest: created.path,
        policy: "rename",
      });
      const movedItems = (moveRes.results || [])
        .filter((r) => r.ok && r.value?.destination)
        .map((r) => ({
          movedName: baseName(r.value.destination, state.sep),
          originalPath: r.value.source,
        }));
      lastCreated = { path: created.path };
      const tracker = lastCreated;
      pushUndo(
        `new folder with ${plural(movedItems.length, "item")}`,
        async () => {
          const pairs = movedItems.map((it) => ({
            from: joinPath(tracker.path, it.movedName, state.sep),
            to: it.originalPath,
          }));
          if (pairs.length) {
            ensureOk((await call("relocate", { pairs })).results, "undo move");
          }
          ensureOk(
            (await trashPaths([tracker.path])).failed.map((m) => ({
              ok: false,
              message: m,
            })),
            "undo folder",
          );
        },
      );
      await refresh({ keepSelection: false, pane });
      selectKeys([created.path], pane);
      if (!customName) {
        emit("rename-request", { key: created.path, pane });
      }
      toast(
        `Grouped ${plural(movedItems.length, "item")} into "${created.name}".`,
        {
          kind: "success",
          action: { label: "Undo", run: undo },
        },
      );
      return {
        path: created.path,
        name: created.name,
        count: movedItems.length,
      };
    });
  } catch (err) {
    fail(err);
    return null;
  }
}

/**
 * Creates a new file in the active folder from clipboard text (or `rawText`),
 * auto-detecting JSON, Markdown, SQL, HTML, SVG, CSV, TypeScript, or Shell script extensions.
 */
export async function pasteTextAsFile(rawText = null, customName = null) {
  if (!needFolder("saving clipboard text as a file")) return null;
  const pane = activePane();
  let text = rawText;
  if (typeof text !== "string") {
    try {
      text = await readFromClipboard();
    } catch {
      text = "";
    }
  }
  if (!text || !String(text).trim()) {
    toast("The clipboard doesn't contain any text to save as a file.", {
      kind: "info",
    });
    return null;
  }
  const info = detectSnippetInfo(text);
  const name =
    customName && String(customName).trim()
      ? String(customName).trim()
      : uniqueInPane(pane, info.baseName, `.${info.ext}`);
  try {
    const r = await busy(() =>
      call("newfile", {
        parent: currentPath(pane),
        name,
        content: String(text),
      }),
    );
    lastCreated = { path: r.path };
    const tracker = lastCreated;
    pushUndo(`pasted ${info.label} "${r.name}"`, async () =>
      ensureOk(
        (await trashPaths([tracker.path])).failed.map((m) => ({
          ok: false,
          message: m,
        })),
        "undo",
      ),
    );
    await refresh({ keepSelection: false, pane });
    selectKeys([r.path], pane);
    if (!customName) {
      emit("rename-request", { key: r.path, pane });
    }
    toast(`Created ${info.label} "${r.name}" from clipboard text.`, {
      kind: "success",
      action: { label: "Edit in Code", run: () => openInCode(tracker.path) },
    });
    return r;
  } catch (err) {
    fail(err);
    return null;
  }
}

/**
 * Saves an image from the system or browser clipboard as a new PNG file in the active folder with Undo support.
 */
export async function pasteClipboardImageAsFile(customName = null) {
  if (!needFolder("saving a clipboard picture as a file")) return null;
  const pane = activePane();
  let base64Png = "";
  if (
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard?.read === "function"
  ) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find(
          (t) => t === "image/png" || t.startsWith("image/"),
        );
        if (imgType) {
          const blob = await item.getType(imgType);
          const buf = await blob.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = "";
          for (let i = 0; i < bytes.length; i++)
            binary += String.fromCharCode(bytes[i]);
          base64Png = btoa(binary);
          break;
        }
      }
    } catch {}
  }
  try {
    const r = await busy(() =>
      call("clip/pasteImageAsFile", {
        dirPath: currentPath(pane),
        base64Png: base64Png || undefined,
        fileName: customName || undefined,
      }),
    );
    lastCreated = { path: r.path };
    const tracker = lastCreated;
    pushUndo(`pasted picture "${r.name}"`, async () =>
      ensureOk(
        (await trashPaths([tracker.path])).failed.map((m) => ({
          ok: false,
          message: m,
        })),
        "undo",
      ),
    );
    await refresh({ keepSelection: false, pane });
    selectKeys([r.path], pane);
    toast(`Saved clipboard image as "${r.name}".`, {
      kind: "success",
      action: { label: "Undo", run: undo },
    });
    return r;
  } catch (err) {
    fail(err);
    return null;
  }
}

/**
 * Smart Folder Tidy: previews and organizes loose files and document packages in `folderPath` (or the current folder)
 * into clean category subfolders (`Books & Documents`, `Images & Screenshots`, `Audio & Music`, `Videos`,
 * `Archives & Installers`, `Code & Data`) with full 1-click Undo support.
 */
export async function tidyFolderHere(folderPath = null) {
  if (!folderPath && !needFolder("tidying and organizing this folder"))
    return null;
  const pane = activePane();
  const targetDir = folderPath || currentPath(pane);
  try {
    const preview = await call("folder/tidy", {
      path: targetDir,
      preview: true,
    });
    if (!preview.movedCount) {
      toast("This folder is already tidy — no loose files to organize.", {
        kind: "info",
      });
      return preview;
    }
    const summary = Object.entries(preview.byCategory || {})
      .map(([cat, count]) => `${count} → ${cat}`)
      .join("  ·  ");
    const folderLabel = baseName(targetDir, state.sep) || targetDir;
    const ok = await confirmBox({
      title: `Tidy & organize "${folderLabel}"?`,
      message: `Organize ${plural(preview.movedCount, "loose item")} into category subfolders (${summary})? You can Undo this with one click.`,
      confirmLabel: `Organize ${plural(preview.movedCount, "item")}`,
    });
    if (!ok) return null;

    const res = await busy(() =>
      call("folder/tidy", { path: targetDir, preview: false }),
    );
    if (
      res.movedCount > 0 &&
      Array.isArray(res.moves) &&
      res.moves.length > 0
    ) {
      const reversePairs = res.moves.map((m) => ({ from: m.to, to: m.from }));
      pushUndo(
        `tidy "${folderLabel}" (${plural(res.movedCount, "item")})`,
        async () => {
          ensureOk(
            (await call("relocate", { pairs: reversePairs })).results,
            "undo tidy",
          );
        },
      );
    }
    await refresh({ keepSelection: false, pane });
    toast(
      `Organized ${plural(res.movedCount, "item")} into category folders (${summary}).`,
      {
        kind: "success",
        action: { label: "Undo", run: undo },
      },
    );
    return res;
  } catch (err) {
    fail(err);
    return null;
  }
}

/** Renames one item; throws an ApiError when the name isn't accepted (the caller shows it next to the name). */
export async function commitRename(path, newName, pane = activePane()) {
  const r = await call("rename", { path, name: newName });
  if (r.from === r.to) return r;
  if (state.clipboard?.paths?.includes(r.from)) {
    state.clipboard.paths = state.clipboard.paths.map((p) =>
      p === r.from ? r.to : p,
    );
    emit("clipboard");
  }
  if (lastCreated && lastCreated.path === r.from) {
    lastCreated.path = r.to;
    const top = state.undoStack.at(-1);
    if (top) top.label = `new item "${baseName(r.to, state.sep)}"`;
  } else {
    pushUndo(`rename "${baseName(r.from, state.sep)}"`, async () =>
      ensureOk(
        (await call("relocate", { pairs: [{ from: r.to, to: r.from }] }))
          .results,
        "rename",
      ),
    );
  }
  await refresh({ keepSelection: false, pane });
  selectKeys([r.to], pane);
  announceVerdict(r.to);
  return r;
}

/** Rename: in place for one item, a dialog with a preview for several. */
export async function renameSelection() {
  const pane = activePane();
  const items = selectedEntries(pane);
  if (!items.length || inTrash(pane)) return;
  if (items.length === 1)
    return emit("rename-request", { key: items[0].path, pane });
  const folders = new Set(items.map((e) => parentOf(e.path, state.sep)));
  if (folders.size !== 1)
    return toast(
      "To rename several items at once, they need to be in the same folder.",
    );
  const folder = [...folders][0];
  // The plan dialog runs the renames in the task queue and reports (with Undo) when they are done.
  const { bulkRenameMetaDialog } = await import("./dailyFeatures.js");
  await bulkRenameMetaDialog(
    folder,
    items.map((e) => e.name),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Copy, cut, paste, duplicate, drag and drop
// ---------------------------------------------------------------------------------------------------------------

export function copySelection() {
  const items = selectedEntries();
  if (!items.length || inTrash()) return;
  state.clipboard = { mode: "copy", paths: items.map((e) => e.path) };
  emit("clipboard");
  toast(
    `${plural(items.length, "item")} ready to paste. Open a folder and press Paste.`,
    { timeout: 3500 },
  );
}

export function cutSelection() {
  const items = selectedEntries();
  if (!items.length || inTrash()) return;
  state.clipboard = { mode: "cut", paths: items.map((e) => e.path) };
  emit("clipboard");
  toast(
    `${plural(items.length, "item")} ready to move. Open a folder and press Paste.`,
    { timeout: 3500 },
  );
}

export async function paste() {
  if (!state.clipboard) {
    let clipText = "";
    try {
      clipText = (await readFromClipboard()) || "";
      if (clipText && looksLikeThemeImportPayload(clipText)) {
        await pasteImportThemesFromText(clipText, { applyFirst: true });
        return;
      }
    } catch {
      /* ignore clipboard read errors and show standard message */
    }
    if (clipText.trim() && canChangeHere()) {
      const info = detectSnippetInfo(clipText);
      return toast(
        `No copied files in clipboard, but clipboard has ${info.label}.`,
        {
          kind: "info",
          action: {
            label: `Save as .${info.ext} file`,
            run: () => void pasteTextAsFile(clipText),
          },
        },
      );
    }
    return toast(
      "There's nothing to paste yet. Select items and choose Copy or Cut first (or copy a CCFM-THEME-v1 theme code to import it).",
    );
  }
  if (!needFolder("pasting")) return;
  await pasteInto(currentPath());
}

/** Pastes the clipboard into `dest` (the open folder, or a folder you right-clicked). */
export async function pasteInto(dest) {
  if (!state.clipboard) return;
  const { mode, paths } = state.clipboard;
  const moved = await transferInto(
    dest,
    paths,
    mode === "cut" ? "move" : "copy",
  );
  if (moved && mode === "cut") {
    state.clipboard = null;
    emit("clipboard");
  }
}

export async function duplicateSelection() {
  const items = selectedEntries();
  if (!items.length || !needFolder("duplicating")) return;
  await transferInto(
    currentPath(),
    items.map((e) => e.path),
    "copy",
  );
}

/** Jobs this page started, so that when one ends the page knows where to look and what Undo should do. */
const pendingTransfers = new Map();

/**
 * Copies or moves `sources` into `dest`, asking what to do about name clashes. The work runs in the tasks tray (so the
 * rest of the window stays usable); what happens when it ends is in `onFileOpDone`. Resolves true when it was started.
 * `pane` is the list the person is working in (it loses its selection and shows the new items when they land in it).
 */
export async function transferInto(dest, sources, mode, pane = activePane()) {
  const verb = mode === "copy" ? "Copy" : "Move";
  try {
    const { conflicts } = await call("conflicts", { sources, dest });
    let policy = "rename";
    if (conflicts.length) {
      policy = await chooseConflict({ conflicts, verb });
      if (!policy) return false;
    }
    const { job } = await call("fileops/start", {
      mode,
      sources,
      dest,
      policy,
    });
    pendingTransfers.set(job.id, { mode, dest, pane });
    emit("job-started", job);
    announce(
      `${verb} started: ${plural(sources.length, "item")}. Progress is in the task list.`,
    );
    return true;
  } catch (err) {
    fail(err);
    return false;
  }
}

/** A copy or move from the queue ended (finished, partly failed or cancelled): refresh, offer Undo for what was done, say what was not. */
async function onFileOpDone(job) {
  if (state.planJobs.has(job.id)) return;
  if (job.kind === "rename") return refresh({ keepSelection: false });
  const mine = pendingTransfers.get(job.id);
  pendingTransfers.delete(job.id);
  const mode = job.kind;
  const worked = job.steps
    .filter((s) => s.state === "done" && s.item?.destination)
    .map((s) => ({
      source: s.item.source,
      destination: s.item.destination,
      replaced: s.item.replacedTrashId
        ? { trashId: s.item.replacedTrashId }
        : null,
    }));
  if (worked.length) {
    pushUndo(`${mode} of ${plural(worked.length, "item")}`, () =>
      undoTransfer(mode, worked),
    );
    const skipped = job.steps.filter(
      (s) => s.state === "skipped" && s.skipReason === "policy",
    ).length;
    const problems =
      job.failed + job.steps.filter((s) => s.skipReason === "cancelled").length;
    const text = `${mode === "copy" ? "Copied" : "Moved"} ${plural(worked.length, "item")}${skipped ? ` (${skipped} skipped)` : ""}${problems ? `. ${plural(problems, "item")} did not finish: see the task list` : ""}.`;
    toast(text, {
      kind: problems ? "info" : "success",
      action: { label: "Undo", run: undo },
    });
  } else if (!job.failed && job.state !== "cancelled") {
    toast(
      mode === "move"
        ? "Those items are already in this folder."
        : "Nothing was copied.",
    );
  }
  const pane = mine?.pane ?? activePane();
  await refresh({ keepSelection: false, pane });
  if (mine && worked.length && currentPath(pane) === mine.dest)
    selectKeys(
      worked.map((w) => w.destination),
      pane,
    );
}

on("fileop-done", (job) => {
  onFileOpDone(job).catch((err) => fail(err));
});

async function undoTransfer(mode, worked) {
  if (mode === "copy") {
    const { failed } = await trashPaths(worked.map((w) => w.destination));
    if (failed.length) throw new Error(failed[0]);
  } else {
    ensureOk(
      (
        await call("relocate", {
          pairs: worked.map((w) => ({ from: w.destination, to: w.source })),
        })
      ).results,
      "move",
    );
  }
  const replaced = worked
    .filter((w) => w.replaced)
    .map((w) => w.replaced.trashId);
  if (replaced.length) await call("trash/restore", { ids: replaced });
}

/** Dropping items onto a folder: moves them (or copies, with the copy key held). */
export async function dropOnto(destPath, sources, copy) {
  const real = sources.filter((s) => s !== destPath);
  if (!real.length) return;
  await transferInto(destPath, real, copy ? "copy" : "move");
}

export async function dropOnTrash(sources) {
  await trashItems(sources);
}

/** Uploads external OS files dropped onto a folder target via `POST /api/upload-drop`, refreshes the pane, and shows a summary toast. */
export async function dropExternalFiles(destPath, files) {
  const list = Array.from(files ?? []).filter(Boolean);
  if (!destPath || !list.length) return { uploaded: [], failed: [] };
  const uploaded = [];
  const failed = [];
  await busy(async () => {
    for (const file of list) {
      const name =
        typeof file.name === "string" && file.name.trim()
          ? file.name.trim()
          : "dropped-file";
      try {
        const query = new URLSearchParams({ dir: destPath, name });
        const res = await fetch(`/api/upload-drop?${query}`, {
          method: "POST",
          headers: {
            "x-fm-token": getToken(),
            "Content-Type": file.type || "application/octet-stream",
          },
          body: file,
        });
        let data = null;
        try {
          data = await res.json();
        } catch {}
        if (!res.ok || !data || data.ok === false) {
          failed.push(data?.error?.message ?? `Couldn't add "${name}".`);
        } else {
          uploaded.push({
            path: data.path,
            name: data.name,
            size: data.size ?? 0,
          });
        }
      } catch {
        failed.push(`Couldn't add "${name}".`);
      }
    }
    if (uploaded.length) {
      const addedPaths = uploaded.map((u) => u.path);
      pushUndo(`add ${plural(uploaded.length, "dropped file")}`, async () =>
        ensureOk(
          (await trashPaths(addedPaths)).failed.map((m) => ({
            ok: false,
            message: m,
          })),
          "undo",
        ),
      );
      await refresh({ keepSelection: false });
      toast(
        uploaded.length === 1
          ? `Added "${uploaded[0].name}" to "${baseName(destPath, state.sep) || destPath}".`
          : `Added ${plural(uploaded.length, "file")} to "${baseName(destPath, state.sep) || destPath}".`,
        {
          kind: "success",
          action: { label: "Undo", run: undo },
        },
      );
    }
    if (failed.length) await reportFailures(failed, "added");
  });
  return { uploaded, failed };
}

// ---------------------------------------------------------------------------------------------------------------
// Recycle Bin and deleting
// ---------------------------------------------------------------------------------------------------------------

/** Deleting (the Delete key and button): to the Recycle Bin, or to the Rip graveyard when Settings says so. Both can be undone. */
export async function trashSelection() {
  if (inTrash()) return deleteFromTrashForever();
  if (state.settings.deleteTo === "graveyard") return burySelection();
  return moveSelectionToBin();
}

/** Always moves to the app's Recycle Bin, whatever Delete is set to use. */
export async function moveSelectionToBin() {
  if (inTrash()) return deleteFromTrashForever();
  const items = selectedEntries();
  if (!items.length) return;
  await trashItems(items.map((e) => e.path));
}

/** Always buries in the Rip graveyard (shared with Rip Studio and the rip tools). Undo brings it back. */
export async function burySelection() {
  if (inTrash())
    return toast("Open a folder first: the Recycle Bin can't be buried.", {
      kind: "info",
    });
  const items = selectedEntries();
  if (!items.length) return;
  await buryItems(items.map((e) => e.path));
}

async function trashItems(paths) {
  try {
    const { done, failed } = await busy(() => trashPaths(paths));
    if (done.length) {
      if (state.clipboard?.paths?.length) {
        const gone = new Set(paths);
        const remaining = state.clipboard.paths.filter((p) => !gone.has(p));
        state.clipboard = remaining.length
          ? { ...state.clipboard, paths: remaining }
          : null;
        emit("clipboard");
      }
      const ids = done.map((d) => d.id);
      pushUndo(`delete of ${plural(done.length, "item")}`, async () =>
        ensureOk((await call("trash/restore", { ids })).results, "restore"),
      );
      toast(`Moved ${plural(done.length, "item")} to the Recycle Bin.`, {
        kind: "success",
        action: { label: "Undo", run: undo },
      });
    }
    await refresh({ keepSelection: false });
    await refreshTrashCount();
    await reportFailures(failed, "deleted");
  } catch (err) {
    fail(err);
  }
}

/** Shift+Delete: shows exactly what would be deleted for good, and deletes only after approval. */
export async function deleteForever() {
  if (inTrash()) return deleteFromTrashForever();
  const items = selectedEntries();
  if (!items.length) return;
  await reviewPlan(
    { type: "delete", paths: items.map((e) => e.path), permanent: true },
    { applyLabel: "Delete for good" },
  );
}

export async function restoreFromBin() {
  const items = selectedEntries();
  if (!items.length || !inTrash()) return;
  try {
    const res = await busy(() =>
      call("trash/restore", { ids: items.map((e) => e.path) }),
    );
    const { done, failed } = tally(res.results);
    if (done.length) {
      const restored = done.map((d) => d.restoredTo);
      pushUndo(`restore of ${plural(done.length, "item")}`, async () => {
        const { failed: f } = await trashPaths(restored);
        if (f.length) throw new Error(f[0]);
      });
      const first = restored[0];
      toast(`Restored ${plural(done.length, "item")}.`, {
        kind: "success",
        action: {
          label: "Show",
          run: () =>
            goTo(parentOf(first, state.sep) ?? first, { select: first }),
        },
      });
    }
    await refresh({ keepSelection: false });
    await refreshTrashCount();
    await reportFailures(failed, "restored");
  } catch (err) {
    fail(err);
  }
}

async function deleteFromTrashForever() {
  const items = selectedEntries();
  if (!items.length) return;
  const ok = await confirmBox({
    title: "Delete forever?",
    message: `${items.length === 1 ? `"${items[0].name}"` : plural(items.length, "item")} will be deleted permanently from the Recycle Bin. This can't be undone.`,
    confirmLabel: "Delete forever",
    danger: true,
  });
  if (!ok) return;
  try {
    const r = await busy(() =>
      call("trash/delete", { ids: items.map((e) => e.path), confirm: true }),
    );
    toast(`Deleted ${plural(r.deleted, "item")} permanently.`, {
      kind: "success",
    });
    await refresh({ keepSelection: false });
    await refreshTrashCount();
  } catch (err) {
    fail(err);
  }
}

export async function emptyBin() {
  if (state.trashCount === 0) return toast("The Recycle Bin is already empty.");
  const ok = await confirmBox({
    title: "Empty the Recycle Bin?",
    message: `All ${plural(state.trashCount, "item")} in the Recycle Bin will be deleted permanently. This can't be undone.`,
    confirmLabel: "Empty Recycle Bin",
    danger: true,
  });
  if (!ok) return;
  try {
    const r = await busy(() => call("trash/delete", { confirm: true }));
    toast(`Emptied the Recycle Bin (${plural(r.deleted, "item")}).`, {
      kind: "success",
    });
    if (inTrash()) await showTrash({ push: false });
    await refreshTrashCount();
    state.undoStack = state.undoStack.filter(
      (u) => !/^delete of|^restore of/.test(u.label),
    );
    emit("undo");
  } catch (err) {
    fail(err);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Zip
// ---------------------------------------------------------------------------------------------------------------

export async function zipSelection() {
  const pane = activePane();
  const items = selectedEntries(pane);
  if (!items.length || !needFolder("making a zip file")) return;
  try {
    const r = await busy(() =>
      call("zip", { paths: items.map((e) => e.path) }),
    );
    pushUndo(`zip "${baseName(r.zipPath, state.sep)}"`, async () => {
      const { failed } = await trashPaths([r.zipPath]);
      if (failed.length) throw new Error(failed[0]);
    });
    const extra = r.skippedLinks
      ? ` ${plural(r.skippedLinks, "shortcut")} (links) were left out.`
      : "";
    toast(
      `Created "${baseName(r.zipPath, state.sep)}" with ${plural(r.files, "file")}.${extra}`,
      { kind: "success", action: { label: "Undo", run: undo } },
    );
    await refresh({ keepSelection: false, pane });
    selectKeys([r.zipPath], pane);
  } catch (err) {
    fail(err);
  }
}

export async function unzipEntry(entry) {
  await extractSelection([entry]);
}

on("archive-extract", (req) => {
  if (req?.entry) {
    void extractSelection([req.entry], {
      mode: req.mode || "smart",
      pane: req.pane,
      onStart: req.onSuccess,
    });
  }
});

export async function extractSelection(
  entriesInput,
  { mode = "smart", pane: paneArg = null, onStart = null } = {},
) {
  const pane = paneArg || activePane();
  if (!needFolder("extracting", pane)) return;
  const raw = Array.isArray(entriesInput)
    ? entriesInput
    : selectedEntries(pane);
  const items = extractableEntries(raw);
  if (!items.length) {
    toast(
      raw.length
        ? "None of the selected items is a compressed file or archive that can be extracted."
        : "Select a compressed file or archive to extract.",
      { kind: "info" },
    );
    return;
  }
  onStart?.();
  try {
    const r = await busy(() =>
      call("extract", {
        paths: items.map((e) => e.path),
        mode: mode === "subfolder" ? "subfolder" : "smart",
      }),
    );
    const results = Array.isArray(r.results) ? r.results : [];
    const createdPaths = results
      .map((it) => it.output || it.folder)
      .filter(Boolean);
    if (createdPaths.length) {
      const undoLabel =
        items.length === 1
          ? `extract "${items[0].name}"`
          : `extract ${plural(createdPaths.length, "archive")}`;
      pushUndo(undoLabel, async () => {
        const { failed } = await trashPaths(createdPaths);
        if (failed.length) throw new Error(failed[0]);
      });
      if (results.length === 1) {
        const first = results[0];
        const targetName = baseName(first.output || first.folder, state.sep);
        const msg =
          first.isFolder === false
            ? `Uncompressed "${targetName}".`
            : `Extracted ${plural(first.files, "file")} into "${targetName}".`;
        toast(msg, { kind: "success", action: { label: "Undo", run: undo } });
      } else {
        const totalFiles = results.reduce(
          (sum, it) => sum + (Number(it.files) || 0),
          0,
        );
        toast(
          `Extracted ${plural(results.length, "archive")} (${plural(totalFiles, "file")}).`,
          { kind: "success", action: { label: "Undo", run: undo } },
        );
      }
      await refresh({ keepSelection: false, pane });
      selectKeys(createdPaths, pane);
    }
    const allSkipped = results.flatMap((it) => it.skipped || []);
    if (allSkipped.length) {
      await problemsBox(
        "Some items were skipped",
        "These items were not extracted, to keep your computer safe:",
        allSkipped.slice(0, 20),
      );
    }
    const errMsgs = Array.isArray(r.errors)
      ? r.errors.map((e) => `${baseName(e.path, state.sep)}: ${e.message}`)
      : [];
    if (errMsgs.length) {
      await reportFailures(errMsgs, "extracted");
    }
  } catch (err) {
    fail(err);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Favorites
// ---------------------------------------------------------------------------------------------------------------

export const isFavorite = (path) => state.settings.favorites.includes(path);

export async function toggleFavorite(path) {
  const wasFav = isFavorite(path);
  const favorites = wasFav
    ? state.settings.favorites.filter((f) => f !== path)
    : [...state.settings.favorites, path];
  const patch = { favorites };
  if (
    wasFav &&
    state.settings.favoriteNames &&
    Object.prototype.hasOwnProperty.call(state.settings.favoriteNames, path)
  ) {
    const nextNames = { ...state.settings.favoriteNames };
    delete nextNames[path];
    patch.favoriteNames = nextNames;
  }
  try {
    await saveSettings(patch);
    toast(
      isFavorite(path)
        ? `Added "${baseName(path, state.sep)}" to Favorites.`
        : `Removed "${baseName(path, state.sep)}" from Favorites.`,
      { timeout: 3000 },
    );
  } catch (err) {
    fail(err);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Checksum Manifest Generator & Verifier + Folder Inventory / Tree Exporter
// ---------------------------------------------------------------------------------------------------------------

export function isChecksumManifestName(name) {
  const lower = String(name || "").toLowerCase();
  return (
    /\.(sha256|sha1|md5|sfv|sums)$/i.test(lower) ||
    /^(sha256sums|sha1sums|md5sums|checksums(\.txt)?)$/i.test(lower)
  );
}

/** Generates a SHA-256 (or MD5/SHA-1) checksum manifest file for the selected items (or active selection), with Undo. */
export async function generateChecksumManifest(
  entries = null,
  algorithm = "sha256",
) {
  const pane = activePane();
  const list =
    Array.isArray(entries) && entries.length ? entries : selectedEntries(pane);
  if (!list.length) {
    toast("Select one or more files to generate a checksum manifest.", {
      kind: "info",
    });
    return null;
  }
  try {
    const res = await busy(() =>
      call("checksum/generate", {
        paths: list.map((e) => (typeof e === "string" ? e : e.path)),
        algorithm,
        saveFile: true,
      }),
    );
    if (res.savedPath) {
      pushUndo(`create checksum manifest "${res.savedName}"`, async () => {
        const { failed } = await trashPaths([res.savedPath]);
        if (failed.length) throw new Error(failed[0]);
      });
      await refresh({ keepSelection: false, pane });
      selectKeys([res.savedPath], pane);
    }
    toast(
      `Saved ${res.algorithm.toUpperCase()} manifest "${res.savedName}" (${plural(res.items.length, "file")}).`,
      {
        kind: "success",
        action: { label: "Undo", run: undo },
      },
    );
    return res;
  } catch (err) {
    fail(err);
    return null;
  }
}

/** Verifies a checksum manifest (.sha256, .md5, SHA256SUMS) or verifies a single file against an expected hash. */
export async function verifyChecksumFile(entryOrPath = null) {
  const pane = activePane();
  const target = entryOrPath || selectedEntries(pane)[0];
  const path = typeof target === "string" ? target : target?.path;
  const name =
    (typeof target === "object" && target?.name) ||
    baseName(path || "", state.sep);
  if (!path) {
    toast("Select a file or .sha256 / SHA256SUMS manifest to verify.", {
      kind: "info",
    });
    return null;
  }

  let res = null;
  if (isChecksumManifestName(name)) {
    try {
      res = await busy(() => call("checksum/verify", { path }));
    } catch (err) {
      fail(err);
      return null;
    }
  } else {
    // Try automatic sidecar verification first; if no sidecar exists, prompt for expected hash
    try {
      res = await busy(() => call("checksum/verify", { path }));
    } catch (err) {
      if (err instanceof ApiError && err.code === "NEEDS_EXPECTED_HASH") {
        res = await promptBox({
          title: `Verify Checksum — ${name}`,
          label: "Paste expected SHA-256, SHA-1, or MD5 hash",
          value: "",
          confirmLabel: "Verify",
          hint: "Tip: If a .sha256 sidecar file is in the same folder, Verification runs automatically without asking.",
          submit: async (hashText) => {
            return await call("checksum/verify", {
              path,
              expectedHash: hashText,
            });
          },
        });
        if (!res) return null;
      } else {
        fail(err);
        return null;
      }
    }
  }

  const allOk = res.failed === 0 && res.missing === 0 && res.passed > 0;
  const statusEl = h(
    "p",
    {
      class: `cmp-verdict ${allOk ? "cmp-same" : "cmp-diff"}`,
      role: "status",
    },
    allOk
      ? `✔ Verified ${plural(res.passed, "file")} (${res.algorithm.toUpperCase()}) — all checksums match!`
      : `✖ Verification found issues: ${res.passed} passed, ${res.failed} mismatched, ${res.missing} missing.`,
  );

  const tbody = h(
    "tbody",
    {},
    ...res.results.map((r) =>
      h(
        "tr",
        {},
        h("td", { class: "checksum-verify-name" }, r.name),
        h(
          "td",
          { class: "checksum-verify-cell" },
          r.status === "ok"
            ? "✅ Match"
            : r.status === "mismatch"
              ? "❌ Mismatch"
              : "⚠️ Missing file",
        ),
        h(
          "td",
          { class: "checksum-verify-digest" },
          r.status === "ok"
            ? r.actual
            : `Expected: ${r.expected}\nActual:   ${r.actual || "(missing)"}`,
        ),
      ),
    ),
  );

  openDialog({
    title: `Checksum Verification — ${res.manifestName}`,
    wide: true,
    body: [
      statusEl,
      h(
        "div",
        { class: "checksum-verify-scroll" },
        h(
          "table",
          { class: "checksum-verify-table" },
          h(
            "thead",
            {},
            h(
              "tr",
              { class: "checksum-verify-head-row" },
              h("th", { class: "checksum-verify-cell" }, "File"),
              h("th", { class: "checksum-verify-cell" }, "Result"),
              h("th", { class: "checksum-verify-cell" }, "Digest"),
            ),
          ),
          tbody,
        ),
      ),
    ],
    buttons: [{ label: "Close", primary: true, value: true }],
  });
  return res;
}

/** Interactive dialog to preview, copy, or save a Folder Inventory / Directory Tree (ASCII Tree, Markdown, CSV, JSON). */
export async function showFolderInventoryDialog(folderPath = null) {
  const pane = activePane();
  const targetDir = folderPath || currentPath(pane);
  if (!targetDir) {
    toast(
      "Open or select a folder first to export its directory tree or inventory.",
      { kind: "info" },
    );
    return null;
  }
  let format = "tree";
  let maxDepth = 3;
  let includeHidden = false;
  let latestRes = null;

  const previewArea = h(
    "pre",
    {
      class: "preview-text inv-preview",
      dataset: { inventoryPreview: "" },
    },
    "Loading folder inventory…",
  );
  const statsSpan = h(
    "span",
    { class: "hint", dataset: { inventoryStats: "" } },
    "",
  );

  async function refreshPreview() {
    try {
      const res = await call("folder/inventory", {
        path: targetDir,
        format,
        maxDepth,
        includeHidden,
        saveFile: false,
      });
      latestRes = res;
      previewArea.textContent = res.content;
      statsSpan.textContent = `${plural(res.totalFolders, "folder")}, ${plural(res.totalFiles, "file")}${res.truncated ? " (truncated at 500 items)" : ""}`;
    } catch (err) {
      previewArea.textContent =
        err instanceof ApiError
          ? err.message
          : "Failed to load folder inventory.";
    }
  }

  const fmtSelect = h(
    "select",
    {
      class: "select",
      dataset: { inventoryFormat: "" },
      title: "Choose the export format for this folder inventory",
      "aria-label": "Inventory format",
      onchange: () => {
        format = fmtSelect.value;
        refreshPreview();
      },
    },
    h("option", { value: "tree" }, "🌳 ASCII Directory Tree (.txt)"),
    h("option", { value: "markdown" }, "📝 Markdown Inventory Table (.md)"),
    h("option", { value: "csv" }, "📊 Spreadsheet CSV (.csv)"),
    h("option", { value: "json" }, "🧩 Structured JSON (.json)"),
  );

  const depthSelect = h(
    "select",
    {
      class: "select",
      dataset: { inventoryDepth: "" },
      title: "Choose how many subfolder levels deep to include",
      "aria-label": "Maximum folder depth",
      onchange: () => {
        maxDepth = Number(depthSelect.value) || 3;
        refreshPreview();
      },
    },
    ...[1, 2, 3, 4, 5, 6].map((d) =>
      h(
        "option",
        { value: String(d), selected: d === 3 },
        `Depth: ${d} level${d === 1 ? "" : "s"}`,
      ),
    ),
  );

  const hiddenChk = h("input", {
    type: "checkbox",
    dataset: { inventoryHidden: "" },
    title: "Include hidden dotfiles and dot-folders in the inventory",
    onchange: () => {
      includeHidden = hiddenChk.checked;
      refreshPreview();
    },
  });

  const saveBtn = h(
    "button",
    {
      type: "button",
      class: "btn primary",
      dataset: { inventorySaveBtn: "" },
      title: "Save this inventory into a new file inside the folder",
      onclick: async () => {
        try {
          const res = await busy(() =>
            call("folder/inventory", {
              path: targetDir,
              format,
              maxDepth,
              includeHidden,
              saveFile: true,
            }),
          );
          if (res.savedPath) {
            pushUndo(`export inventory "${res.savedName}"`, async () => {
              const { failed } = await trashPaths([res.savedPath]);
              if (failed.length) throw new Error(failed[0]);
            });
            await refresh({ keepSelection: false, pane });
            selectKeys([res.savedPath], pane);
          }
          toast(`Saved folder inventory as "${res.savedName}".`, {
            kind: "success",
            action: { label: "Undo", run: undo },
          });
        } catch (err) {
          fail(err);
        }
      },
    },
    "💾 Save to File",
  );

  await refreshPreview();

  openDialog({
    title: `Export Folder Inventory & Tree — ${baseName(targetDir, state.sep) || targetDir}`,
    wide: true,
    body: [
      h(
        "div",
        { class: "inv-toolbar" },
        fmtSelect,
        depthSelect,
        h(
          "label",
          { class: "inv-dotfile-label" },
          hiddenChk,
          "Include dotfiles",
        ),
        statsSpan,
      ),
      previewArea,
      h(
        "div",
        { class: "inv-footer" },
        h(
          "div",
          { class: "inv-actions" },
          copyItemButton({
            label: "the folder inventory",
            getText: () => latestRes?.content || "",
            words: "📋 Copy to Clipboard",
          }),
          saveBtn,
        ),
        h(
          "span",
          { class: "hint" },
          "Great for READMEs, documentation, audits & LLM context",
        ),
      ),
    ],
    buttons: [{ label: "Close", primary: true, value: true }],
  });
}
