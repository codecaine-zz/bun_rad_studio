// Right-click menus and the View menu items (shared by the toolbar, the menus and the keyboard).
import {
  canReadWithPhonon,
  canTranscribeWithAi,
  detectMergeMode,
  isMergeableMedia,
  isStudioMedia,
  isStudioPicture,
  openFolderInCode,
  openInCode,
  openInMediaDeck,
} from "./toolCatalog.js";
import { showMenu } from "./menus.js";
import {
  calculateFolderSizes,
  clearSearch,
  goToIn,
  refresh,
  saveSettings,
} from "./nav.js";
import * as ops from "./ops.js";
import {
  canCompareData,
  canCompareText,
  showCompareData,
  showCompareTextFiles,
} from "./datacompare.js";
import { showProperties } from "./extras.js";
import { copyFileUrls, copyTerminalPaths, openInEditor } from "./fileurl.js";
import { showMoreInfo } from "./fileinfo.js";
import {
  invertSelection,
  selectAll,
  selectSameKindOrExt,
} from "./selection.js";
import {
  activePane,
  currentPath,
  inTrash,
  isFolderView,
  left,
  right,
} from "./pane.js";
import { emit, state } from "./state.js";
import { setViewMode } from "./millerColumns.js";
import { openPower } from "./power.js";
import { looksLikeText } from "./codeLang.js";
import { envFileMenuItems, isSqliteFile, sqliteMenuItems } from "./dbFiles.js";
import { cloneSqliteMenuItems } from "./dbClone.js";
import { importFileMenuItems } from "./dbStaging.js";
import { showOpenWith } from "./openwith.js";
import { folderServeItems, serveMenuItems } from "./serveActions.js";
import { showToolsDialog } from "./tools.js";
import {
  archiveExtensionOf,
  baseName,
  extensionOf,
  extractableEntries,
  isDocumentPackageEntry,
  parentOf,
  samePath,
} from "./util.js";
import { labelOf } from "./keymap.js";
import { openQuickLook } from "./quicklook.js";
import {
  canCopyImage,
  canCopyText,
  copyImageFile,
  copyTextFile,
} from "./clipfile.js";
import { canLock, canUnlock, lockEntries, unlockEntries } from "./vault.js";
import { permissionItems } from "./permsQuick.js";
import { databaseStudioItems, moreToolsItem } from "./toolLauncher.js";
import { openNewTab } from "./tabs.js";
import {
  TAG_DEFS,
  editNoteDialog,
  noteForPath,
  setTagForPaths,
  tagForPath,
} from "./tags.js";

const PLAYABLE_EXTS = new Set([
  "mp3",
  "wav",
  "m4a",
  "aac",
  "flac",
  "ogg",
  "oga",
  "opus",
  "weba",
  "mp4",
  "m4v",
  "mov",
  "webm",
  "ogv",
  "m3u",
  "m3u8",
]);
const isPlayableOrPlaylist = (name) => PLAYABLE_EXTS.has(extensionOf(name));

const QUICK_MEDIA_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "tiff",
  "tif",
  "avif",
  "heic",
  "heif",
  "mp4",
  "m4v",
  "mov",
  "webm",
  "mkv",
  "avi",
  "ogv",
  "mp3",
  "wav",
  "m4a",
  "aac",
  "flac",
  "ogg",
  "oga",
  "opus",
  "srt",
  "vtt",
]);
const hasQuickMediaCandidate = (entries) =>
  entries.some((e) => !e.isDir && QUICK_MEDIA_EXTS.has(extensionOf(e.name)));

const BROWSABLE_ARCHIVE_EXTS = new Set([
  "zip",
  "cbz",
  "whl",
  "jar",
  "apk",
  "ipa",
  "xpi",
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
const isBrowsableArchiveName = (name) =>
  Boolean(name) && BROWSABLE_ARCHIVE_EXTS.has(archiveExtensionOf(name));

function lazyMacroSqliteMenuItems(entries) {
  if (entries.length !== 1 || entries[0].isDir || !isSqliteFile(entries[0]))
    return [];
  const e = entries[0];
  return [
    {
      label: "Run Bun JS macro on database…",
      icon: "⚡",
      tip: `Open the Bun JS & Visual Macro Studio targeting ${baseName(e.path, state.sep)}.`,
      action: async () => {
        const { showMacrosDialog } = await import("./dbMacros.js");
        await showMacrosDialog({ sqlitePath: e.path });
      },
    },
  ];
}

function lazyQuickMediaMenuItems(entries) {
  if (!hasQuickMediaCandidate(entries)) return [];
  return [
    {
      label: "One-click media actions…",
      icon: "⚡",
      tip: "Open quick conversions, trims, audio extraction, or subtitle burn-in actions for the selected media.",
      action: async () => {
        const { quickMediaMenuItems } = await import("./mediaQuick.js");
        const items = quickMediaMenuItems(entries);
        if (items.length) showMenu(items, { label: "One-click media" });
      },
    },
  ];
}

const mod = () => (state.platform === "darwin" ? "⌘" : "Ctrl+");
const del = () => (state.platform === "darwin" ? "⌘⌫" : "Del");
const buryKey = () => (state.platform === "darwin" ? "⌥⌫" : "Alt+Del");
const toGraveyard = () => state.settings.deleteTo === "graveyard";

function toggleColumn(colId) {
  const cur = Array.isArray(state.settings.columns)
    ? state.settings.columns
    : [];
  const next = cur.includes(colId)
    ? cur.filter((c) => c !== colId)
    : [...cur, colId];
  saveSettings({ columns: next });
}

function tagMenuItems(entries) {
  const paths = entries.map((x) => x.path).filter(Boolean);
  if (!paths.length) return [];
  const existing = paths.map((p) => tagForPath(p)?.id).filter(Boolean);
  const shared =
    existing.length === paths.length && existing.every((c) => c === existing[0])
      ? existing[0]
      : "";
  const items = TAG_DEFS.map((t) => ({
    label: `Tag: ${t.label}`,
    icon: "🏷️",
    checked: shared === t.id,
    tip: `Assign the ${t.label} color tag to the selected item${paths.length === 1 ? "" : "s"} so you can spot or filter them quickly.`,
    action: () => setTagForPaths(paths, shared === t.id ? "" : t.id),
  }));
  if (existing.length > 0) {
    items.push({
      label: "Clear color tag",
      icon: "✕",
      tip: "Remove the color tag from the selected files and folders.",
      action: () => setTagForPaths(paths, ""),
    });
  }
  return items;
}

export function viewMenuItems() {
  const s = state.settings;
  const cols = Array.isArray(s.columns) ? s.columns : [];
  const groupBy = s.groupBy || "none";
  const density = s.rowDensity || "comfortable";
  const view = (v, label) => ({
    label,
    checked: s.view === v,
    shortcut: labelOf(`view.${v}`),
    action: () => setViewMode(v),
  });
  const sort = (by, label) => ({
    label,
    checked: s.sortBy === by,
    action: () => saveSettings({ sortBy: by }),
  });
  const group = (g, label, tip) => ({
    label: `Group by: ${label}`,
    checked: groupBy === g,
    tip,
    action: () => saveSettings({ groupBy: g }),
  });
  const dens = (d, label, tip) => ({
    label: `Density: ${label}`,
    checked: density === d,
    tip,
    action: () => saveSettings({ rowDensity: d }),
  });
  return [
    { header: "View as" },
    view("details", "Details"),
    view("list", "List"),
    view("icons", "Icons"),
    view("columns", "Columns"),
    { separator: true },
    { header: "Sort by" },
    sort("name", "Name"),
    sort("modified", "Date modified"),
    sort("size", "Size"),
    sort("type", "Type"),
    { separator: true },
    {
      label: "Ascending order",
      checked: s.sortDir === "asc",
      action: () => saveSettings({ sortDir: "asc" }),
    },
    {
      label: "Descending order",
      checked: s.sortDir === "desc",
      action: () => saveSettings({ sortDir: "desc" }),
    },
    {
      label: "Folders first",
      checked: s.foldersFirst,
      action: () => saveSettings({ foldersFirst: !s.foldersFirst }),
    },
    { separator: true },
    { header: "Group by" },
    group(
      "none",
      "None",
      "Show all files and folders in one continuous list without section headers.",
    ),
    group(
      "kind",
      "Kind",
      "Group items under section headers for Folders and each file type.",
    ),
    group(
      "date",
      "Date",
      "Group items by when they were modified: Today, Yesterday, Earlier this week, Earlier this month, or Older.",
    ),
    group(
      "size",
      "Size",
      "Group files by size bucket: Empty, Tiny (< 10 KB), Small (< 1 MB), Medium (< 100 MB), or Large (> 100 MB).",
    ),
    { separator: true },
    { header: "Row density" },
    dens(
      "compact",
      "Compact",
      "Tighter row spacing so more files fit on screen at once.",
    ),
    dens(
      "comfortable",
      "Comfortable",
      "Balanced default spacing for everyday browsing.",
    ),
    dens(
      "spacious",
      "Spacious",
      "Taller rows for high readability or touch displays.",
    ),
    { separator: true },
    { header: "Details columns" },
    {
      label: "Column: Extension",
      checked: cols.includes("ext"),
      tip: "Show or hide the file extension column in the Details view.",
      action: () => toggleColumn("ext"),
    },
    {
      label: "Column: Permissions",
      checked: cols.includes("permissions"),
      tip: "Show or hide the rwx permissions column in the Details view.",
      action: () => toggleColumn("permissions"),
    },
    { separator: true },
    {
      label: "Show hidden files",
      checked: s.showHidden,
      shortcut: labelOf("view.hidden"),
      action: () => saveSettings({ showHidden: !s.showHidden }),
    },
    {
      label: "Calculate folder sizes",
      icon: "📐",
      shortcut: labelOf("view.folderSizes"),
      tip: "Compute total byte size and item counts for folders in this view so they display in the Size column and sort by size.",
      action: () => calculateFolderSizes(activePane()),
    },
    {
      label: "Show details panel",
      checked: s.showInfoPanel,
      shortcut: labelOf("view.info"),
      action: () => saveSettings({ showInfoPanel: !s.showInfoPanel }),
    },
  ];
}

/** In the Dual view: copy or move the selection into the folder of the other pane (the same as F5 and F6). */
function otherPaneItems() {
  if (state.workspace !== "dual") return [];
  const other = activePane().side === "left" ? right : left;
  const ready = isFolderView(other) && !!currentPath(other);
  return [
    {
      label: "Copy to the other pane",
      icon: "📋",
      shortcut: labelOf("dual.copy"),
      disabled: !ready,
      action: () => emit("dual-transfer", "copy"),
    },
    {
      label: "Move to the other pane",
      icon: "✂️",
      shortcut: labelOf("dual.move"),
      disabled: !ready,
      action: () => emit("dual-transfer", "move"),
    },
  ];
}

function entryItems(entries) {
  const one = entries.length === 1;
  const e = entries[0];
  const searching = !!activePane().search;
  if (inTrash()) {
    return [
      { label: "Restore", icon: "↩️", action: ops.restoreFromBin },
      {
        label: "Delete forever…",
        icon: "🗑️",
        danger: true,
        shortcut: labelOf("file.trash"),
        action: ops.trashSelection,
      },
      { separator: true },
      { label: "Empty Recycle Bin…", danger: true, action: ops.emptyBin },
    ];
  }
  const extractable = extractableEntries(entries);
  const transcribable = entries.filter(
    (x) => !x.isDir && canTranscribeWithAi(x),
  );
  const clip = !!state.clipboard;
  const convertible = entries.length > 0;
  return [
    one
      ? {
          label: "Open",
          icon: e.isDir && !isDocumentPackageEntry(e) ? "📂" : "📕",
          shortcut: "Enter",
          action: () => ops.openEntry(e),
        }
      : null,
    one && isDocumentPackageEntry(e)
      ? {
          label: "Show Package Contents",
          icon: "📂",
          tip: "Browse the internal files (OPF manifest, XHTML chapters, and images) inside this document bundle.",
          action: () => goToIn(activePane(), e.path),
        }
      : null,
    one && e.isDir
      ? {
          label: "Open in new tab",
          icon: "🗂️",
          tip: "Open this folder in a new folder tab at the top of the file list.",
          action: () => openNewTab(e.path),
        }
      : null,
    one && e.program
      ? {
          label: e.isDir ? "Open application" : "Run program",
          icon: "🚀",
          shortcut: labelOf("file.openApp"),
          tip: "Start this application or program (you are asked to confirm first). Press Enter on a Mac .app to browse inside it instead.",
          action: () => ops.openApplication(e),
        }
      : null,
    one
      ? {
          label: "Quick Look",
          icon: "👁️",
          shortcut: "Space",
          tip: "Look at a picture, play a sound or video, read a text file or see a document here, without opening another program.",
          action: () => openQuickLook(e),
        }
      : null,
    one && searching
      ? {
          label: "Open containing folder",
          icon: "📁",
          action: () => ops.goToContaining(e),
        }
      : null,
    ...studioMenuItems(entries),
    one && !e.isDir && e.kind === "image"
      ? {
          label: "Read QR code",
          icon: "🔳",
          tip: "Look for a QR code in this picture and show what it says.",
          action: () => openPower("qr", { read: e.path, name: e.name }),
        }
      : null,
    {
      label: "Ask Ollama AI Assistant…",
      icon: "🤖",
      tip: "Inspect, summarize, classify with SystemOne, read out loud with Text-to-Audio LLMs, or run structured JSON actions on the selected items.",
      action: () =>
        openPower("ollama", {
          subTab: "assistant",
          paths: entries.map((x) => x.path),
        }),
    },
    {
      label: "Ask LM Studio Bionic…",
      icon: "🧬",
      tip: "Inspect, summarize, inject @skills, run MLX/oMLX/Splash models, read aloud with Bionic Phonon 40M TTS, or transcribe audio with ExecuTorch Whisper ASR.",
      action: () =>
        openPower("bionic", {
          subTab: "assistant",
          paths: entries.map((x) => x.path),
        }),
    },
    entries.length >= 2
      ? {
          label: `Synthesize / Compare ${entries.length} Selected Files (Bionic)`,
          icon: "📑",
          tip: "Synthesize and compare the selected files or document packages into a structured Markdown report in LM Studio Bionic.",
          action: () =>
            openPower("bionic", {
              subTab: "assistant",
              paths: entries.map((x) => x.path),
              synthesize: true,
              mode: "compare",
            }),
        }
      : null,
    {
      label: "SystemOne Decision Check (/v1/systemone)",
      icon: "⚖️",
      tip: "Run ultra-fast noul (yes/no probability), choice (2-26 labels), or score (rubric) checks on the selected items.",
      action: () =>
        openPower("ollama", {
          subTab: "decision",
          paths: entries.map((x) => x.path),
        }),
    },
    one && ((!e.isDir && looksLikeText(e.name)) || isDocumentPackageEntry(e))
      ? {
          label: "Read out loud with Ollama AI (Text-to-Audio)",
          icon: "🔊",
          tip: "Read this file out loud or save as 24kHz WAV using Ollama Speech (Phonon on Apple Silicon or cross-platform Text-to-Audio LLMs on Linux & Windows).",
          action: () =>
            openPower("ollama", { subTab: "speech", paths: [e.path] }),
        }
      : null,
    one && ((!e.isDir && looksLikeText(e.name)) || isDocumentPackageEntry(e))
      ? {
          label: "Read out loud with Bionic Phonon 40M TTS",
          icon: "🧬",
          tip: "Synthesize 24kHz speech using LM Studio Bionic's native Apple Metal Phonon 40M Multilingual engine (xn-ptts).",
          action: () =>
            openPower("bionic", { subTab: "speech_asr", paths: [e.path] }),
        }
      : null,
    one && !e.isDir && (e.kind === "audio" || e.kind === "video")
      ? {
          label: "Transcribe Audio with Bionic Whisper ASR",
          icon: "🎙️",
          tip: "Transcribe this audio or video file to Markdown, TXT, SRT, or JSON using Bionic's ExecuTorch Whisper Metal ASR engine.",
          action: () =>
            openPower("bionic", { subTab: "speech_asr", paths: [e.path] }),
        }
      : null,
    transcribable.length > 0
      ? {
          label: "Transcribe Audio to Text…",
          icon: "🎙️",
          tip: "Open Audio-to-Text AI Studio with the selected audio or video file(s) queued for Whisper ASR transcription.",
          action: () =>
            openPower("transcribe", {
              paths: transcribable.map((x) => x.path),
            }),
        }
      : null,
    transcribable.length > 0
      ? {
          label: "Generate Subtitles (.SRT)",
          icon: "💬",
          tip: "Open Audio-to-Text AI Studio in SubRip (.srt) subtitle mode for the selected audio or video file(s).",
          action: () =>
            openPower("transcribe", {
              paths: transcribable.map((x) => x.path),
              format: "srt",
            }),
        }
      : null,
    one && canReadWithPhonon(e)
      ? {
          label: "Read out loud in Voice Reader",
          icon: "🗣️",
          tip: "Convert this file to plain text, follow along word-by-word with your default Ollama Phonon voice, or save it as an audio/video file.",
          action: () => openPower("phonon", { path: e.path, autoPlay: true }),
        }
      : null,
    one && canReadWithPhonon(e)
      ? {
          label: "Convert to Read-Along Video (Phonon)",
          icon: "🎬",
          tip: "Convert this file into a synchronized Read-Along MP4 Video where you can listen and follow along with the highlighted text.",
          action: () =>
            openPower("phonon", { path: e.path, autoExportVideo: true }),
        }
      : null,
    one && !e.isDir && looksLikeText(e.name) && e.size <= 20000
      ? {
          label: "Make a QR code from this text",
          icon: "🔳",
          tip: "Put the text of this file in a QR code (up to a few thousand characters).",
          action: () => openPower("qr", { makeFromFile: e.path }),
        }
      : null,
    one && !e.isDir && looksLikeText(e.name)
      ? {
          label: "Edit in Code editor",
          icon: "📝",
          shortcut: labelOf("file.editInCode"),
          action: () => openInCode(e.path),
        }
      : null,
    one && !e.isDir && looksLikeText(e.name)
      ? {
          label: "Open in your editor",
          icon: "🧑‍💻",
          tip: "Open this file in the code editor chosen in Settings (VS Code, Sublime Text, WebStorm or IntelliJ IDEA).",
          action: () => openInEditor(e),
        }
      : null,
    canCompareData(entries)
      ? {
          label: "Compare data files…",
          icon: "⚖️",
          tip: "Compare these two JSON, YAML or TOML files by what they say, ignoring key order and formatting, and list what differs.",
          action: () => showCompareData(entries),
        }
      : null,
    canCompareText(entries)
      ? {
          label: "Compare / Diff text & code…",
          icon: "🔀",
          tip: "Compare these two files or document packages line-by-line in Unified or Side-by-Side Split view, and copy or save a .patch file.",
          action: () => showCompareTextFiles(entries),
        }
      : null,
    one
      ? {
          label: noteForPath(e.path) ? "Edit sticky note…" : "Add sticky note…",
          icon: "📝",
          tip: "Attach or edit a persistent sticky note or reminder on this item (searchable via note:query or is:noted).",
          action: () => editNoteDialog(e),
        }
      : null,
    one
      ? {
          label: e.isDir
            ? "Open terminal here"
            : "Open terminal in this folder",
          icon: "⌨️",
          shortcut: labelOf("terminal.here"),
          tip: "Show the terminal and move it to this folder.",
          action: () =>
            emit(
              "terminal-here",
              e.isDir ? e.path : parentOf(e.path, state.sep),
            ),
        }
      : null,
    one &&
    !e.isDir &&
    (e.program ||
      (state.cliUtilsDir &&
        samePath(
          parentOf(e.path, state.sep),
          state.cliUtilsDir,
          state.sep === "\\",
        )) ||
      (state.cliAppsDir &&
        samePath(
          parentOf(e.path, state.sep),
          state.cliAppsDir,
          state.sep === "\\",
        ))) &&
    /^[A-Za-z0-9._-]+$/.test(e.name)
      ? {
          label: `Put ${state.platform === "win32" ? ".\\" : "./"}${e.name} in Terminal`,
          icon: "⌨️",
          tip: `Open the terminal in this file's folder and type ${state.platform === "win32" ? ".\\" : "./"}filename so you can add arguments or press Enter.`,
          action: () =>
            emit("terminal-run-in", {
              folder: parentOf(e.path, state.sep),
              command: `${state.platform === "win32" ? ".\\" : "./"}${e.name} `,
              submit: false,
            }),
        }
      : null,
    one &&
    !e.isDir &&
    (e.program ||
      (state.cliUtilsDir &&
        samePath(
          parentOf(e.path, state.sep),
          state.cliUtilsDir,
          state.sep === "\\",
        )) ||
      (state.cliAppsDir &&
        samePath(
          parentOf(e.path, state.sep),
          state.cliAppsDir,
          state.sep === "\\",
        ))) &&
    /^[A-Za-z0-9._-]+$/.test(e.name)
      ? {
          label: `Run ${state.platform === "win32" ? ".\\" : "./"}${e.name} in Terminal`,
          icon: "▶️",
          tip: `Open the terminal in this file's folder and run ${state.platform === "win32" ? ".\\" : "./"}filename right away.`,
          action: () =>
            emit("terminal-run-in", {
              folder: parentOf(e.path, state.sep),
              command: `${state.platform === "win32" ? ".\\" : "./"}${e.name}`,
              submit: true,
            }),
        }
      : null,
    {
      label: "Insert paths in Terminal",
      icon: "⌨️",
      tip: "Insert the selected files and folders as shell-quoted arguments. Nothing runs until you press Enter.",
      action: () =>
        emit(
          "terminal-insert-paths",
          entries.map((entry) => entry.path),
        ),
    },
    one && e.isDir
      ? {
          label: "Open folder in Code editor",
          icon: "📝",
          shortcut: labelOf("file.editInCode"),
          action: () => openFolderInCode(e.path),
        }
      : null,
    one && e.isDir && !searching
      ? {
          label: "New SQLite database in this folder",
          icon: "🗄️",
          tip: "Make a new, empty SQLite database file inside this folder, open that folder, and select it to rename or open in SQLite Studio.",
          action: () => ops.newSqliteIn(e.path),
        }
      : null,
    one && e.isDir
      ? {
          label: "Code statistics…",
          icon: "📊",
          action: () => openPower("dev", { root: e.path, section: "stats" }),
        }
      : null,
    ...serveMenuItems(entries),
    entries.some((x) => !x.isDir)
      ? {
          label: "Open with…",
          icon: "🧩",
          shortcut: labelOf("file.openWith"),
          action: () => showOpenWith(entries),
        }
      : null,
    ...sqliteMenuItems(entries),
    ...cloneSqliteMenuItems(entries),
    ...lazyMacroSqliteMenuItems(entries),
    ...envFileMenuItems(entries),
    ...importFileMenuItems(entries),
    one && !e.isDir && isBrowsableArchiveName(e.name)
      ? {
          label: "Browse archive contents…",
          icon: "🗂️",
          tip: "Inspect entries inside this archive, preview text/images (up to 512 KB), and selectively extract files.",
          action: async () => {
            const { openArchiveBrowserDialog } =
              await import("./dailyFeatures.js");
            await openArchiveBrowserDialog(e);
          },
        }
      : null,
    extractable.length > 0
      ? {
          label:
            extractable.length === 1
              ? "Extract here"
              : `Extract here (${extractable.length} items)`,
          icon: "📦",
          shortcut: labelOf("file.extract"),
          disabled: searching,
          tip: "Unpack smartly right here (unwraps a single root folder automatically, or creates a subfolder when the archive has multiple top-level items).",
          action: () => ops.extractSelection(entries, { mode: "smart" }),
        }
      : null,
    extractable.length === 1 &&
    !["gz", "svgz", "zst", "br", "bz2", "xz", "lzma", "lz4", "z"].includes(
      archiveExtensionOf(extractable[0].name),
    )
      ? (() => {
          const ext = archiveExtensionOf(extractable[0].name);
          const stem =
            (ext
              ? extractable[0].name.slice(
                  0,
                  Math.max(0, extractable[0].name.length - ext.length - 1),
                )
              : extractable[0].name) || "Extracted";
          return {
            label: `Extract to "${stem}/"`,
            icon: "📂",
            disabled: searching,
            tip: `Always unpack into a dedicated "${stem}" subfolder.`,
            action: () => ops.extractSelection(entries, { mode: "subfolder" }),
          };
        })()
      : null,
    one
      ? {
          label: `Show in ${state.fmName === "your file manager" ? "file manager" : state.fmName}`,
          icon: "🔎",
          shortcut: labelOf("file.reveal"),
          action: () => ops.revealEntry(e),
        }
      : null,
    one && e.isDir
      ? {
          label: ops.isFavorite(e.path)
            ? "Remove from Favorites"
            : "Add to Favorites",
          icon: "⭐",
          shortcut: labelOf("file.toggleFavorite"),
          action: () => ops.toggleFavorite(e.path),
        }
      : null,
    convertible
      ? {
          label: "Convert or process…",
          icon: "🧰",
          shortcut: labelOf("file.convert"),
          action: showToolsDialog,
        }
      : null,
    ...lazyQuickMediaMenuItems(entries),
    canLock(entries)
      ? {
          label: "Encrypt…",
          icon: "🔒",
          shortcut: labelOf("file.lock"),
          action: () => lockEntries(entries),
        }
      : null,
    canUnlock(entries)
      ? {
          label: "Decrypt…",
          icon: "🔓",
          shortcut: labelOf("file.lock"),
          action: () => unlockEntries(entries),
        }
      : null,
    one && !e.isDir && extensionOf(e.name) === "radsec"
      ? {
          label: "Open in Secrets",
          icon: "🗝️",
          tip: "Open the Secrets tool, where this encrypted vault backup can be restored (you will be asked for its master password).",
          action: () => openPower("secrets", { restorePath: e.path }),
        }
      : null,
    { separator: true },
    {
      label: "Cut",
      icon: "✂️",
      shortcut: labelOf("file.cut"),
      action: ops.cutSelection,
    },
    {
      label: "Copy",
      icon: "📋",
      shortcut: labelOf("file.copy"),
      action: ops.copySelection,
    },
    ...terminalCopyItems(entries),
    one && canCopyImage(e)
      ? {
          label: "Copy image to clipboard",
          icon: "🖼️",
          tip: "Put the picture itself on the clipboard, to paste into a document, a chat or an image editor. (Copy, above, copies the file so you can paste it into a folder.)",
          action: () => copyImageFile(e),
        }
      : null,
    one && canCopyText(e)
      ? {
          label: "Copy text to clipboard",
          icon: "📝",
          tip: "Put what is written in this file on the clipboard, to paste into a document or chat. (Copy, above, copies the file so you can paste it into a folder.)",
          action: () => copyTextFile(e),
        }
      : null,
    one && e.isDir
      ? {
          label: "Paste into this folder",
          icon: "📥",
          disabled: !clip,
          shortcut: "",
          action: () => ops.pasteInto(e.path),
        }
      : null,
    {
      label: "Duplicate",
      icon: "➕",
      shortcut: labelOf("file.duplicate"),
      disabled: searching,
      action: ops.duplicateSelection,
    },
    ...otherPaneItems(),
    { separator: true },
    {
      label: one ? "Rename" : `Rename ${entries.length} items…`,
      icon: "✏️",
      shortcut: one ? labelOf("file.rename") : "",
      action: ops.renameSelection,
    },
    !searching
      ? {
          label: one
            ? "New folder with this item"
            : `New folder with ${entries.length} items`,
          icon: "📁",
          shortcut: labelOf("file.newFolderWithSelection"),
          tip: "Create a new folder right here and move the selected items into it in one undoable step.",
          action: () => ops.newFolderWithSelection(entries),
        }
      : null,
    one && e.isDir && !isDocumentPackageEntry(e) && !searching
      ? {
          label: "Tidy & organize this folder…",
          icon: "🧹",
          tip: "Automatically organize loose files and document packages in this folder into clean category subfolders with 1-click Undo.",
          action: () => ops.tidyFolderHere(e.path),
        }
      : null,
    one && e.isDir && !isDocumentPackageEntry(e)
      ? {
          label: "Export folder inventory / tree…",
          icon: "🌳",
          tip: "Export this folder's directory tree or file inventory as ASCII Tree, Markdown Table, CSV, or JSON.",
          action: () => ops.showFolderInventoryDialog(e.path),
        }
      : null,
    entries.some((x) => !x.isDir)
      ? {
          label:
            entries.length === 1
              ? "Generate SHA-256 checksum (.sha256)"
              : `Generate SHA256SUMS manifest (${entries.length} items)`,
          icon: "🛡️",
          tip: "Compute SHA-256 cryptographic hashes and save a standard checksum manifest file in this folder with 1-click Undo.",
          action: () => ops.generateChecksumManifest(entries, "sha256"),
        }
      : null,
    one && !e.isDir
      ? {
          label: ops.isChecksumManifestName(e.name)
            ? "Verify checksum manifest…"
            : "Verify file checksum…",
          icon: "✅",
          tip: "Verify a .sha256 / .md5 / SHA256SUMS manifest or check a file against an expected SHA-256 / MD5 hash.",
          action: () => ops.verifyChecksumFile(e),
        }
      : null,
    entries.some((x) => x.isDir)
      ? {
          label:
            entries.filter((x) => x.isDir).length === 1
              ? "Calculate folder size"
              : "Calculate folder sizes",
          icon: "📐",
          shortcut: labelOf("view.folderSizes"),
          tip: "Measure total size and file/subfolder counts for the selected folder(s) and show them in the Size column.",
          action: () =>
            calculateFolderSizes(
              activePane(),
              entries.filter((x) => x.isDir).map((x) => x.path),
            ),
        }
      : null,
    {
      label: one
        ? "Run CLI utility on this item…"
        : `Run CLI utility on ${entries.length} items…`,
      icon: "🛠️",
      tip: "Open the Built-in RAD CLI Utilities studio with the selected path(s) pre-filled as arguments.",
      action: () =>
        openPower("cliutils", { paths: entries.map((x) => x.path) }),
    },
    {
      label: "Compress to zip",
      icon: "🗜️",
      shortcut: labelOf("file.zip"),
      disabled: searching,
      action: ops.zipSelection,
    },
    {
      label: "Copy path",
      icon: "🔗",
      shortcut: labelOf("file.copyPath"),
      action: () => ops.copyPathOf(entries),
    },
    {
      label: one ? "Copy filename" : `Copy ${entries.length} filenames`,
      icon: "🏷️",
      shortcut: labelOf("file.copyNames"),
      tip: "Copy only the file or folder names (without parent directory paths) to the clipboard.",
      action: () => ops.copyNamesOf(entries),
    },
    {
      label: "Copy path as a file:// address",
      icon: "🌐",
      shortcut: labelOf("file.copyFileUrl"),
      tip: "Copy the location as a file:// web address (spaces become %20), the form browsers and some programs understand.",
      action: () => copyFileUrls(entries),
    },
    {
      label:
        one && e.isDir
          ? "Select all folders"
          : one && extensionOf(e.name)
            ? `Select all .${extensionOf(e.name)} files`
            : "Select all of same type",
      icon: "☑️",
      tip: "Select every item in this view that shares the same file extension or folder kind.",
      action: () => selectSameKindOrExt(activePane()),
    },
    { separator: true },
    {
      label: "Move to Recycle Bin",
      icon: "🗑️",
      danger: true,
      shortcut: toGraveyard() ? "" : labelOf("file.trash"),
      action: ops.moveSelectionToBin,
    },
    {
      label: "Bury (Rip)",
      icon: "🪦",
      danger: true,
      tip: "Move to the Rip graveyard instead of deleting. You can undo it, and bring it back later from Find & more → Graveyard. Rip Studio shares this graveyard.",
      shortcut: toGraveyard() ? `${del()}  or  ${buryKey()}` : buryKey(),
      action: ops.burySelection,
    },
    {
      label: "Open Graveyard",
      icon: "🪦",
      tip: "Go to the Graveyard tool: see what you buried, restore it to where it came from, or delete it for good.",
      action: () => openPower("grave"),
    },
    moreToolsItem(),
    {
      label: "Delete permanently…",
      danger: true,
      shortcut: labelOf("file.deleteForever"),
      action: ops.deleteForever,
    },
    one && e.isDir && !isDocumentPackageEntry(e)
      ? {
          label: "Disk Usage Treemap…",
          icon: "🗺️",
          tip: "Visualize space usage in this folder with an interactive treemap and quick cleanup actions.",
          action: async () => {
            const { openDiskTreemapDialog } = await import("./diskIntel.js");
            await openDiskTreemapDialog(e.path);
          },
        }
      : null,
    one && e.isDir && !isDocumentPackageEntry(e)
      ? {
          label: "Find Duplicate Files…",
          icon: "🧬",
          tip: "Scan this folder for byte-identical duplicate files using SHA-256 and trash or hardlink dedupe.",
          action: async () => {
            const { openDuplicateFinderDialog } =
              await import("./diskIntel.js");
            await openDuplicateFinderDialog(e.path);
          },
        }
      : null,
    one
      ? {
          label: "Create / Repair Link or Junction…",
          icon: "🔗",
          tip: "Inspect a symlink/hardlink, atomically repair a broken symlink, or create a new symlink, hardlink, or Windows junction.",
          action: async () => {
            const { openLinkManagerDialog } =
              await import("./dailyFeatures.js");
            await openLinkManagerDialog(e);
          },
        }
      : null,
    state.platform === "darwin"
      ? {
          label: "Sync Finder color tags",
          icon: "🏷️",
          tip: "Two-way sync between File Manager color tags and native macOS Finder xattr tags.",
          action: async () => {
            const { syncNativeTagsAction } = await import("./dailyFeatures.js");
            await syncNativeTagsAction(entries.map((x) => x.path));
          },
        }
      : null,
    { separator: true },
    ...tagMenuItems(entries),
    { separator: true },
    ...permissionItems(entries),
    {
      label: "More info…",
      icon: "🔍",
      shortcut: labelOf("file.moreInfo"),
      action: () => showMoreInfo(entries.map((x) => x.path)),
    },
    {
      label: "Properties",
      icon: "ℹ️",
      shortcut: labelOf("file.properties"),
      action: () => showProperties(entries.map((x) => x.path)),
    },
  ];
}

export function showEntryMenu(entries, point) {
  if (!entries.length) return;
  showMenu(entryItems(entries), {
    ...point,
    label: "Actions for the selected items",
  });
}

export function backgroundItems() {
  if (inTrash()) {
    return [
      {
        label: "Empty Recycle Bin…",
        danger: true,
        disabled: state.trashCount === 0,
        action: ops.emptyBin,
      },
      {
        label: "Open Graveyard",
        icon: "🪦",
        tip: "Go to the Graveyard tool: see what you buried, restore it to where it came from, or delete it for good.",
        action: () => openPower("grave"),
      },
      { separator: true },
      {
        label: "Select all",
        shortcut: labelOf("file.selectAll"),
        action: selectAll,
      },
      {
        label: "Invert selection",
        shortcut: labelOf("file.invertSelection"),
        action: () => invertSelection(),
      },
      {
        label: "Refresh",
        shortcut: labelOf("nav.refresh"),
        action: () => refresh(),
      },
    ];
  }
  if (activePane().search) {
    return [
      { label: "Clear search", icon: "✕", action: clearSearch },
      {
        label: "Select all",
        shortcut: labelOf("file.selectAll"),
        action: selectAll,
      },
      {
        label: "Invert selection",
        shortcut: labelOf("file.invertSelection"),
        action: () => invertSelection(),
      },
      { separator: true },
      ...viewMenuItems(),
    ];
  }
  const here = currentPath();
  return [
    {
      label: "New folder",
      icon: "📁",
      shortcut: labelOf("file.newFolder"),
      action: ops.newFolder,
    },
    {
      label: "New file",
      icon: "📄",
      shortcut: labelOf("file.newFile"),
      action: ops.newFile,
    },
    {
      label: "New file from template…",
      icon: "✨",
      shortcut: labelOf("file.newTemplate"),
      tip: "Create a Markdown, TypeScript, Python, HTML, JSON, SQL, or config file from a starter template.",
      action: () => emit("new-template-dialog"),
    },
    {
      label: "New SQLite database",
      icon: "🗄️",
      shortcut: labelOf("file.newSqlite"),
      tip: "Make a new, empty SQLite database file here. Open it in SQLite Studio, add it as a connection, or fill it with a sample database.",
      action: ops.newSqlite,
    },
    {
      label: `New dated folder (${ops.localDateStamp()})`,
      icon: "📅",
      shortcut: labelOf("file.newDatedFolder"),
      tip: "Make a new folder here named with today's YYYY-MM-DD date, ready for organizing daily work or backups.",
      action: () => ops.newDatedFolder(),
    },
    {
      label: `New dated note (${ops.localDateStamp()}.md)`,
      icon: "📝",
      shortcut: labelOf("file.newDatedNote"),
      tip: "Make a new Markdown note here named with today's YYYY-MM-DD.md date.",
      action: () => ops.newDatedNote(),
    },
    { separator: true },
    {
      label: "Paste",
      icon: "📥",
      shortcut: labelOf("file.paste"),
      disabled: !state.clipboard,
      action: ops.paste,
    },
    {
      label: "Paste clipboard text as file",
      icon: "📋",
      shortcut: labelOf("file.pasteTextAsFile"),
      tip: "Create a new file in this folder from the text on your clipboard (auto-detects JSON, Markdown, SQL, HTML, TypeScript, CSV, or text).",
      action: () => ops.pasteTextAsFile(),
    },
    {
      label: "Paste clipboard image as file",
      icon: "🖼️",
      tip: "Save a screenshot or picture currently on your clipboard as a new PNG file in this folder.",
      action: () => ops.pasteClipboardImageAsFile(),
    },
    {
      label: "Select all",
      shortcut: labelOf("file.selectAll"),
      action: selectAll,
    },
    {
      label: "Select by pattern…",
      icon: "🎯",
      shortcut: labelOf("file.selectByPattern"),
      tip: "Select or deselect items matching a wildcard (*.ts), extension (ext:json), size (size:>1mb), or modification date (date:today).",
      action: () => emit("select-pattern-dialog"),
    },
    {
      label: "Invert selection",
      shortcut: labelOf("file.invertSelection"),
      action: () => invertSelection(),
    },
    {
      label: "Tidy & organize folder…",
      icon: "🧹",
      tip: "Automatically organize loose files and document packages in this folder into clean category subfolders (Books & Documents, Images & Screenshots, Audio & Music, Videos, Archives & Installers, Code & Data) with 1-click Undo.",
      action: () => ops.tidyFolderHere(),
    },
    {
      label: "Export folder inventory / tree…",
      icon: "🌳",
      tip: "Export this folder's directory tree or file inventory as ASCII Tree, Markdown Table, CSV, or JSON.",
      action: () => ops.showFolderInventoryDialog(here),
    },
    {
      label: "Calculate folder sizes",
      icon: "📐",
      shortcut: labelOf("view.folderSizes"),
      tip: "Calculate total byte sizes for all folders in this view.",
      action: () => calculateFolderSizes(activePane()),
    },
    {
      label: "Refresh",
      shortcut: labelOf("nav.refresh"),
      action: () => refresh(),
    },
    { separator: true },
    {
      label: "Disk Usage Treemap…",
      icon: "🗺️",
      tip: "Visualize space usage in this folder with an interactive treemap.",
      action: async () => {
        const { openDiskTreemapDialog } = await import("./diskIntel.js");
        await openDiskTreemapDialog(here);
      },
    },
    {
      label: "Find Duplicate Files…",
      icon: "🧬",
      tip: "Scan this folder for byte-identical duplicate files using SHA-256.",
      action: async () => {
        const { openDuplicateFinderDialog } = await import("./diskIntel.js");
        await openDuplicateFinderDialog(here);
      },
    },
    {
      label: "Quick Jump to file in folder…",
      icon: "⚡",
      tip: "Fuzzy search recursively under this folder (skipping .git, node_modules, dist, .cache).",
      action: async () => {
        const { openQuickJumpDialog } = await import("./dailyFeatures.js");
        await openQuickJumpDialog(here);
      },
    },
    {
      label: "Remote Connections (SFTP / WebDAV)…",
      icon: "🌐",
      tip: "Browse and transfer files over SFTP or WebDAV with saved connection profiles.",
      action: async () => {
        const { openRemoteBrowserDialog } = await import("./dailyFeatures.js");
        await openRemoteBrowserDialog();
      },
    },
    state.platform === "darwin"
      ? {
          label: "Sync Finder color tags",
          icon: "🏷️",
          tip: "Two-way sync between File Manager color tags and native macOS Finder xattr tags.",
          action: async () => {
            const { syncNativeTagsAction } = await import("./dailyFeatures.js");
            await syncNativeTagsAction();
          },
        }
      : null,
    {
      label: "Open terminal here",
      icon: "⌨️",
      shortcut: labelOf("terminal.here"),
      tip: "Show the terminal and move it to this folder.",
      action: () => emit("terminal-here", here),
    },
    {
      label: "Open CLI Utilities…",
      icon: "🛠️",
      tip: "Open the 76 Built-in RAD CLI Utilities with Quick Runner and Terminal integration.",
      action: () => openPower("cliutils"),
    },
    {
      label: "Open this folder in Code editor",
      icon: "📝",
      action: () => openFolderInCode(here),
    },
    {
      label: "Open Ollama AI Assistant…",
      icon: "🤖",
      tip: "Open the Built-In Ollama AI Assistant & Full Capability Router for this folder.",
      action: () => openPower("ollama", { subTab: "assistant" }),
    },
    {
      label: "Open LM Studio Bionic Studio…",
      icon: "🧬",
      tip: "Open the Built-In LM Studio Bionic AI Studio, @Skill Agent Hub, Phonon 40M TTS & ExecuTorch ASR for this folder.",
      action: () => openPower("bionic", { subTab: "assistant" }),
    },
    ...folderServeItems(here),
    {
      label: "Open Graveyard",
      icon: "🪦",
      tip: "Go to the Graveyard tool: see what you buried, restore it to where it came from, or delete it for good.",
      action: () => openPower("grave"),
    },
    ...databaseStudioItems(),
    moreToolsItem(),
    { separator: true },
    ...viewMenuItems(),
    { separator: true },
    {
      label: "More info about this folder…",
      icon: "🔍",
      action: () => showMoreInfo([here]),
    },
    {
      label: "Properties of this folder",
      icon: "ℹ️",
      action: () => showProperties([here]),
    },
  ];
}

export function showBackgroundMenu(point) {
  showMenu(backgroundItems(), { ...point, label: "Folder actions" });
}

/** "Edit in Image Studio" / "Edit in Media Studio": one file opens to edit; several open the studio to apply one look to all. */
function studioMenuItems(entries) {
  const pics = entries
    .filter((x) => !x.isDir && isStudioPicture(x.name))
    .map((x) => x.path);
  const media = entries
    .filter((x) => !x.isDir && isStudioMedia(x.name))
    .map((x) => x.path);
  const playable = entries.filter(
    (x) => !x.isDir && isPlayableOrPlaylist(x.name),
  );
  const mergeable = entries.filter((x) => !x.isDir && isMergeableMedia(x.name));
  return [
    playable.length
      ? {
          label:
            playable.length > 1
              ? `Play ${playable.length} tracks in Media Deck`
              : "Play in Media Deck",
          icon: "🎛️",
          tip: "Open the Media Deck with a 10-band equalizer, spectrum and radial visualizers, M3U playlist and karaoke lyrics.",
          action: () => openInMediaDeck({ entries: playable, enqueue: false }),
        }
      : null,
    playable.length
      ? {
          label:
            playable.length > 1
              ? `Enqueue ${playable.length} tracks in Media Deck`
              : "Enqueue in Media Deck",
          icon: "➕",
          tip: "Add the selected tracks or M3U playlist to the end of the Media Deck queue.",
          action: () => openInMediaDeck({ entries: playable, enqueue: true }),
        }
      : null,
    pics.length
      ? {
          label:
            pics.length > 1
              ? `Edit ${pics.length} pictures in Image Studio`
              : "Edit in Image Studio",
          icon: "🎨",
          tip:
            pics.length > 1
              ? "Choose a look (or a saved preset) once and apply it to every selected picture; each gets its own new copy."
              : "Change the light, color and shape of this picture with sliders, then save a copy.",
          action: () => openPower("imagestudio", { paths: pics }),
        }
      : null,
    pics.length === 1
      ? {
          label: "Paint in Paint Studio",
          icon: "🖌️",
          tip: "Open this picture on the canvas in Paint Studio (Chroma Studio Pro) to draw, paint, add layers, apply filters or trace over it.",
          action: () => openPower("paint", { path: pics[0] }),
        }
      : null,
    media.length
      ? {
          label:
            media.length > 1
              ? `Edit ${media.length} files in Media Studio`
              : "Edit in Media Studio",
          icon: "🎬",
          tip:
            media.length > 1
              ? "Choose the settings (or a saved preset) once and apply them to every selected song or video; each gets its own new copy."
              : "Trim, speed up, fade and clean up this song, recording or video, then save a copy.",
          action: () => openPower("mediastudio", { paths: media }),
        }
      : null,
    mergeable.length >= 2
      ? {
          label: `Merge ${mergeable.length} files in Media Merge…`,
          icon: "🎞️",
          tip: "Open Media Merge Studio to join, crossfade, mix, auto-duck, build a collage/PiP, mux audio, or create a slideshow.",
          action: () =>
            openPower("mediamerge", {
              paths: mergeable.map((x) => x.path),
              mode: detectMergeMode(mergeable.map((x) => x.name)),
            }),
        }
      : null,
  ];
}

/** Copy paths for an outside terminal. Windows has three kinds, each quoting (and spelling) paths its own way. */
function terminalCopyItems(entries) {
  if (state.platform !== "win32") {
    return [
      {
        label: "Copy paths for Terminal",
        icon: "📋",
        tip: "Copy quoted paths to paste after a command in a terminal (the built-in Terminal or any other).",
        action: () => copyTerminalPaths(entries, "posix"),
      },
    ];
  }
  return [
    {
      label: "Copy paths for PowerShell",
      icon: "📋",
      tip: "Copy quoted paths to paste after a command in PowerShell (also inside Windows Terminal).",
      action: () => copyTerminalPaths(entries, "powershell"),
    },
    {
      label: "Copy paths for Command Prompt",
      icon: "📋",
      tip: "Copy quoted paths to paste after a command in the Command Prompt (cmd).",
      action: () => copyTerminalPaths(entries, "cmd"),
    },
    {
      label: "Copy paths for WSL (Linux)",
      icon: "🐧",
      tip: "Copy the paths as Linux sees them (C:\\Users becomes /mnt/c/Users) to paste in WSL Bash.",
      action: () => copyTerminalPaths(entries, "wsl"),
    },
    {
      label: "Copy paths for Git Bash",
      icon: "📋",
      tip: "Copy the paths as Git Bash sees them (C:\\Users becomes /c/Users) to paste in Git Bash.",
      action: () => copyTerminalPaths(entries, "gitbash"),
    },
  ];
}
