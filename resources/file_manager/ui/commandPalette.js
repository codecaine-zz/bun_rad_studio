// Universal Command Palette & Quick-Jump Omnibar (Mod+Shift+P / Mod+P / #viewbar-palette).
// Searches across File Manager actions, Places, Favorites, Drives, Open Tabs, Recent files, current folder entries,
// all Power Tools & Studios, RAD File Templates, Color Tag filters, and View/Theme settings.
import { ApiError, call } from "./api.js";
import { openCalendarDialog } from "./chrome.js";
import {
  canTranscribeWithAi,
  isKindleReaderSupported,
  isPhononSupported,
  openFolderInCode,
} from "./toolCatalog.js";
import { canCompareText, showCompareTextFiles } from "./datacompare.js";
import { openDialog } from "./dialogs.js";
import { $, clear, h, iconForEntry } from "./dom.js";
import { swapDualPanes } from "./dual.js";
import { showHelp, showSettings } from "./extras.js";
import { hintOf, labelOf } from "./keymap.js";
import { toast } from "./menus.js";
import {
  calculateFolderSizes,
  goToIn,
  saveSettings,
  showTrash,
  visibleEntries,
} from "./nav.js";
import { showOperationHistory } from "./opHistory.js";
import * as ops from "./ops.js";
import { activePane, currentPath } from "./pane.js";
import { listPowerTabs, openPower } from "./power.js";
import {
  KIND_CHIP_DEFS,
  RAD_FILE_TEMPLATES,
  focusQuickFilter,
  newFromTemplate,
  setKindFilter,
  showNewTemplateDialog,
  showSelectByPatternDialog,
} from "./quickbar.js";
import {
  invertSelection,
  selectAll,
  selectOnly,
  selectSameKindOrExt,
  selectedEntries,
} from "./selection.js";
import { showShortcutsDialog } from "./shortcutsDialog.js";
import { emit, on, state } from "./state.js";
import {
  closeTab,
  duplicateTab,
  openNewTab,
  reopenClosedTab,
  switchTab,
} from "./tabs.js";
import { TAG_DEFS, editNoteDialog } from "./tags.js";
import { showToolsDialog } from "./tools.js";
import { baseName, isDocumentPackageEntry, parentOf } from "./util.js";
import { lockSelection } from "./vault.js";

export const PALETTE_CATEGORIES = [
  { id: "all", label: "All", icon: "⚡" },
  { id: "actions", label: "Actions", icon: "⌘" },
  { id: "places", label: "Places & Files", icon: "📂" },
  { id: "tools", label: "Tools & Studios", icon: "🧰" },
  { id: "templates", label: "Templates", icon: "✨" },
  { id: "view", label: "View & Themes", icon: "🎨" },
];

const MAX_RECENT_COMMANDS = 15;

function recordRecentCommand(id) {
  if (!id) return;
  const list = Array.isArray(state.recentCommands) ? state.recentCommands : [];
  state.recentCommands = [id, ...list.filter((x) => x !== id)].slice(
    0,
    MAX_RECENT_COMMANDS,
  );
}

/** Builds the live searchable catalog of commands, places, files, tools, templates, and view options. */
export function buildPaletteCatalog() {
  const items = [];
  const add = (item) => items.push(item);
  const inFiles = (fn) => {
    if (state.workspace === "home" || state.workspace === "tools")
      emit("workspace-go", "files");
    return fn();
  };

  // 1. Core File & Folder Actions
  add({
    id: "act.newTemplateDialog",
    category: "actions",
    icon: "✨",
    title: "New file from template…",
    subtitle:
      "Create a starter Markdown, TypeScript, Python, HTML, JSON, SQL, or config file",
    shortcut: labelOf("file.newTemplate"),
    keywords: "template starter boilerplate new file create code",
    run: () => inFiles(() => showNewTemplateDialog()),
  });
  add({
    id: "act.newFolder",
    category: "actions",
    icon: "📁",
    title: "New folder",
    subtitle: "Create a new folder in the current location",
    shortcut: labelOf("file.newFolder"),
    keywords: "mkdir directory create folder",
    run: () => inFiles(() => ops.newFolder()),
  });
  add({
    id: "act.newFolderWithSelection",
    category: "actions",
    icon: "📁",
    title: "New folder with selection",
    subtitle:
      "Group the selected files and folders into a newly created folder",
    shortcut: labelOf("file.newFolderWithSelection"),
    keywords: "group folderize new folder selection move",
    run: () => inFiles(() => ops.newFolderWithSelection()),
  });
  add({
    id: "act.newFile",
    category: "actions",
    icon: "📄",
    title: "New empty file",
    subtitle: "Create a blank text file in the current location",
    shortcut: labelOf("file.newFile"),
    keywords: "touch create file empty",
    run: () => inFiles(() => ops.newFile()),
  });
  add({
    id: "act.pasteTextAsFile",
    category: "actions",
    icon: "📋",
    title: "Paste clipboard text as new file",
    subtitle:
      "Create a new file from clipboard text (auto-detects JSON, Markdown, SQL, HTML, TypeScript, CSV, or text)",
    shortcut: labelOf("file.pasteTextAsFile"),
    keywords: "paste clipboard text snippet file create",
    run: () => inFiles(() => ops.pasteTextAsFile()),
  });
  add({
    id: "act.pasteImageAsFile",
    category: "actions",
    icon: "🖼️",
    title: "Paste clipboard image as PNG file",
    subtitle:
      "Save a screenshot or picture on your clipboard as a new PNG file in this folder",
    keywords: "paste clipboard image picture screenshot png file create",
    run: () => inFiles(() => ops.pasteClipboardImageAsFile()),
  });
  add({
    id: "act.tidyFolder",
    category: "actions",
    icon: "🧹",
    title: "Tidy & organize current folder…",
    subtitle:
      "Organize loose files and document packages into category subfolders with 1-click Undo",
    keywords: "tidy organize clean sort folder categories",
    run: () => inFiles(() => ops.tidyFolderHere()),
  });
  add({
    id: "act.folderInventory",
    category: "actions",
    icon: "🌳",
    title: "Export folder inventory / directory tree…",
    subtitle:
      "Export ASCII Directory Tree, Markdown Table, CSV, or JSON inventory of the current folder",
    keywords:
      "export folder inventory tree ascii markdown csv json directory list",
    run: () => inFiles(() => ops.showFolderInventoryDialog()),
  });
  add({
    id: "act.checksumGen",
    category: "actions",
    icon: "🛡️",
    title: "Generate SHA-256 checksum manifest (.sha256 / SHA256SUMS)",
    subtitle:
      "Compute SHA-256 digests for selected files and save a manifest file",
    keywords: "checksum sha256 hash manifest generate integrity",
    run: () => inFiles(() => ops.generateChecksumManifest()),
  });
  add({
    id: "act.checksumVerify",
    category: "actions",
    icon: "✅",
    title: "Verify checksum manifest or file hash…",
    subtitle:
      "Verify a .sha256 / .md5 / SHA256SUMS manifest or check a file against an expected hash",
    keywords: "checksum verify sha256 md5 sha1 hash integrity",
    run: () => inFiles(() => ops.verifyChecksumFile()),
  });
  add({
    id: "act.stickyNote",
    category: "actions",
    icon: "📝",
    title: "Add or edit sticky note on selected item…",
    subtitle:
      "Attach a persistent searchable note or reminder to a file or folder",
    keywords: "sticky note annotation comment reminder memo",
    run: () =>
      inFiles(() => {
        const sel = selectedEntries(activePane());
        if (sel[0]) void editNoteDialog(sel[0]);
      }),
  });
  add({
    id: "act.diffTextFiles",
    category: "actions",
    icon: "🔀",
    title: "Compare / Diff 2 selected text, code, or document files…",
    subtitle:
      "Line-by-line Unified & Side-by-Side Split diff viewer with .patch export",
    keywords: "diff compare text code document patch lines",
    run: () =>
      inFiles(() => {
        const sel = selectedEntries(activePane());
        if (canCompareText(sel)) void showCompareTextFiles(sel);
      }),
  });
  add({
    id: "act.newSqlite",
    category: "actions",
    icon: "🪶",
    title: "New SQLite database",
    subtitle: "Create a new SQLite database file and open in SQLite Studio",
    shortcut: labelOf("file.newSqlite"),
    keywords: "sqlite db database create",
    run: () => inFiles(() => ops.newSqlite()),
  });
  add({
    id: "act.newDatedFolder",
    category: "actions",
    icon: "📅",
    title: `New dated folder (${ops.localDateStamp()})`,
    subtitle: "Create a folder named with today's YYYY-MM-DD date",
    shortcut: labelOf("file.newDatedFolder"),
    keywords: "date today folder daily",
    run: () => inFiles(() => ops.newDatedFolder()),
  });
  add({
    id: "act.newDatedNote",
    category: "actions",
    icon: "📝",
    title: `New dated note (${ops.localDateStamp()}.md)`,
    subtitle: "Create a Markdown note named with today's YYYY-MM-DD date",
    shortcut: labelOf("file.newDatedNote"),
    keywords: "note markdown journal daily today",
    run: () => inFiles(() => ops.newDatedNote()),
  });
  add({
    id: "act.quickFilter",
    category: "actions",
    icon: "⚡",
    title: "Filter items in current folder",
    subtitle: "Focus the live instant folder filter bar",
    keywords: "filter narrow search folder quickbar",
    run: () => inFiles(() => focusQuickFilter()),
  });
  add({
    id: "act.calculateFolderSizes",
    category: "actions",
    icon: "📐",
    title: "Calculate folder sizes",
    subtitle:
      "Measure total byte sizes and file counts for folders in this view",
    shortcut: labelOf("view.folderSizes"),
    keywords: "folder size bytes calculate measure disk usage",
    run: () => inFiles(() => calculateFolderSizes(activePane())),
  });
  add({
    id: "act.openInCode",
    category: "actions",
    icon: "📝",
    title: "Open current folder in Code editor",
    subtitle: "Open the built-in multi-tab Code editor on this folder",
    shortcut: labelOf("file.editInCode"),
    keywords: "code editor ide edit folder",
    run: () => {
      const p = currentPath() || state.home;
      if (p) openFolderInCode(p);
    },
  });
  add({
    id: "act.toggleTerminal",
    category: "actions",
    icon: "⌨️",
    title: "Toggle built-in Terminal",
    subtitle: "Show or hide the integrated terminal panel",
    shortcut: labelOf("terminal.toggle"),
    keywords: "terminal shell console bash zsh",
    run: () => emit("toggle-terminal"),
  });
  add({
    id: "act.terminalHere",
    category: "actions",
    icon: "⌨️",
    title: "Open Terminal in current folder",
    subtitle: "Show the terminal and cd to the active folder",
    shortcut: labelOf("terminal.here"),
    keywords: "terminal here cd shell folder",
    run: () => emit("terminal-here", currentPath() || state.home),
  });
  add({
    id: "act.newTab",
    category: "actions",
    icon: "🗂️",
    title: "New folder tab",
    subtitle: "Open a new folder tab in the tab bar",
    shortcut: labelOf("nav.newTab"),
    keywords: "tab new open folder",
    run: () => inFiles(() => openNewTab()),
  });
  add({
    id: "act.duplicateTab",
    category: "actions",
    icon: "🗂️",
    title: "Duplicate current folder tab",
    subtitle: "Clone the active folder tab",
    shortcut: labelOf("nav.duplicateTab"),
    keywords: "tab duplicate clone",
    run: () => inFiles(() => duplicateTab()),
  });
  add({
    id: "act.closeTab",
    category: "actions",
    icon: "✕",
    title: "Close current folder tab",
    subtitle: "Close the active folder tab",
    shortcut: labelOf("nav.closeTab"),
    keywords: "tab close",
    run: () => inFiles(() => closeTab()),
  });
  add({
    id: "act.reopenTab",
    category: "actions",
    icon: "↺",
    title: "Reopen closed folder tab",
    subtitle: "Restore the most recently closed folder tab",
    shortcut: labelOf("nav.reopenTab"),
    keywords: "tab reopen restore closed undo",
    run: () => inFiles(() => reopenClosedTab()),
  });
  add({
    id: "act.swapDualPanes",
    category: "actions",
    icon: "⇌",
    title: "Dual view: Swap left and right pane folders",
    subtitle: "Exchange the folders open in the left and right panes",
    keywords: "dual pane swap exchange left right",
    run: () => {
      if (state.workspace !== "dual") emit("workspace-go", "dual");
      void swapDualPanes();
    },
  });
  add({
    id: "act.toggleFavorite",
    category: "actions",
    icon: "⭐",
    title: "Pin or unpin current folder in Favorites",
    subtitle: currentPath() || "Current folder",
    shortcut: labelOf("file.toggleFavorite"),
    keywords: "favorite pin star bookmark folder",
    run: () => {
      const p = currentPath();
      if (p) void ops.toggleFavorite(p);
    },
  });
  add({
    id: "act.copyFolderPath",
    category: "actions",
    icon: "🔗",
    title: "Copy current folder path",
    subtitle: currentPath() || "",
    shortcut: labelOf("file.copyPath"),
    keywords: "copy path clipboard address pwd",
    run: () => {
      const p = currentPath();
      if (p) void ops.copyPathOf([{ path: p }]);
    },
  });
  add({
    id: "act.copyNames",
    category: "actions",
    icon: "🏷️",
    title: "Copy selected filenames only",
    subtitle: "Copy only the base file/folder names without directory paths",
    shortcut: labelOf("file.copyNames"),
    keywords: "copy filename name base clipboard",
    run: () => inFiles(() => ops.copyNamesOf()),
  });
  add({
    id: "act.convert",
    category: "actions",
    icon: "🧰",
    title: "Convert or batch process files…",
    subtitle: "Convert pictures, audio, video, and documents",
    shortcut: labelOf("file.convert"),
    keywords: "convert batch ffmpeg imagemagick shrink resize",
    run: () => showToolsDialog(),
  });
  add({
    id: "act.ollamaAi",
    category: "actions",
    icon: "🤖",
    title: "Ollama AI Assistant & Full Capability Router",
    subtitle:
      "Chat, deep thinking, vision, SystemOne decision, cross-platform text-to-audio speech LLMs, meaning search, web search & 1-click auto-install",
    keywords:
      "ollama ai assistant llm chat vision systemone decision speech tts audio meaning search auto install linux windows mac",
    run: () => openPower("ollama"),
  });
  add({
    id: "act.bionicAi",
    category: "actions",
    icon: "🧬",
    title: "LM Studio Bionic AI Studio & @Skill Agent Hub",
    subtitle:
      "Apple Silicon MLX/oMLX/Splash LLMs & VLMs, @Skill Agent Injection, Bionic Projects, Phonon 40M Multilingual 24kHz Metal TTS, ExecuTorch Whisper ASR & Nomic Embeddings",
    keywords:
      "bionic lm studio lms mlx omlx splash ai assistant skills projects phonon tts whisper asr transcribe embeddings rag",
    run: () => openPower("bionic"),
  });
  if (isPhononSupported()) {
    add({
      id: "act.phononTts",
      category: "actions",
      icon: "🗣️",
      title: "Ollama Text-to-Speech & Voice Reader (Phonon)",
      subtitle:
        "Read files out loud, convert documents to plain text, set default voice, and export MP3/WAV/FLAC/M4A/Opus audio",
      keywords:
        "ollama phonon tts text to speech voice reader read out loud audio mp3 wav flac audiobook",
      run: () => openPower("phonon"),
    });
    if (isKindleReaderSupported()) {
      add({
        id: "act.kindleAudioReader",
        category: "actions",
        icon: "📖",
        title: "Kindle: Read Open Book Pages & Create Audio…",
        subtitle:
          "Capture open Amazon Kindle or Cloud Reader pages via OCR, clean text, read aloud, or export MP3/M4B/WAV audio",
        keywords:
          "kindle book read pages ocr screen capture audio mp3 m4b audiobook voice reader",
        run: () => openPower("phonon", { focusKindle: true }),
      });
      add({
        id: "act.kindleReadAlongMp4",
        category: "actions",
        icon: "🎬",
        title: "Kindle: Capture & Export Read-Along Video (.MP4)…",
        subtitle:
          "Capture open Amazon Kindle pages via OCR, auto-detect book title, and render a 1080p synchronized Read-Along .MP4 video into the current folder",
        keywords:
          "kindle book video mp4 read along karaoke subtitles ocr screen capture phonon",
        run: () =>
          openPower("phonon", { focusKindle: true, autoCaptureMp4: true }),
      });
    }
  }
  add({
    id: "act.transcribeAudio",
    category: "actions",
    icon: "🎙️",
    title: "Audio to Text: Transcribe Selected Audio/Video or Mic…",
    subtitle:
      "Transcribe selected audio/video files or record microphone speech to Markdown, TXT, SRT, VTT, LRC, or JSON",
    keywords:
      "transcribe audio speech to text stt asr whisper microphone dictation markdown txt json",
    run: () => {
      const media = selectedEntries(activePane()).filter(
        (e) => !e.isDir && canTranscribeWithAi(e),
      );
      openPower(
        "transcribe",
        media.length ? { paths: media.map((e) => e.path) } : undefined,
      );
    },
  });
  add({
    id: "act.transcribeSubtitles",
    category: "actions",
    icon: "💬",
    title: "Audio to Text: Generate Subtitles (.SRT / .VTT)",
    subtitle:
      "Open Audio-to-Text AI Studio in SubRip (.srt) subtitle mode for the selected audio or video files",
    keywords:
      "subtitles captions srt vtt lrc transcribe video audio whisper speech to text",
    run: () => {
      const media = selectedEntries(activePane()).filter(
        (e) => !e.isDir && canTranscribeWithAi(e),
      );
      openPower("transcribe", {
        format: "srt",
        ...(media.length ? { paths: media.map((e) => e.path) } : {}),
      });
    },
  });
  add({
    id: "act.lock",
    category: "actions",
    icon: "🔒",
    title: "Encrypt or decrypt selected items (Lock)",
    subtitle: "Password-protect files or unlock .radenc files",
    shortcut: labelOf("file.lock"),
    keywords: "encrypt decrypt lock password vault security",
    run: () => void lockSelection(),
  });
  add({
    id: "act.rename",
    category: "actions",
    icon: "✏️",
    title: "Rename / Bulk Rename selection",
    subtitle:
      "Rename one item inline or batch rename multiple items with preview",
    shortcut: labelOf("file.rename"),
    keywords: "rename batch bulk",
    run: () => void ops.renameSelection(),
  });
  add({
    id: "act.zip",
    category: "actions",
    icon: "🗜️",
    title: "Compress selection to .zip",
    subtitle: "Create a zip archive from the selected items",
    shortcut: labelOf("file.zip"),
    keywords: "zip archive compress pack",
    run: () => void ops.zipSelection(),
  });
  add({
    id: "act.extract",
    category: "actions",
    icon: "📦",
    title: "Extract selected archive here",
    subtitle: "Unpack .zip, .tar.gz, .7z, or compressed files",
    shortcut: labelOf("file.extract"),
    keywords: "unzip extract unpack archive",
    run: () => void ops.extractSelection(),
  });
  add({
    id: "act.archiveBrowse",
    category: "actions",
    icon: "🗂️",
    title: "Browse Archive Contents…",
    subtitle:
      "Inspect, preview (up to 512 KB), and selectively extract entries inside a .zip or .tar archive",
    keywords: "archive zip tar browse preview selective extract",
    run: () =>
      inFiles(async () => {
        const { openArchiveBrowserDialog } = await import("./dailyFeatures.js");
        await openArchiveBrowserDialog();
      }),
  });
  add({
    id: "act.linkManager",
    category: "actions",
    icon: "🔗",
    title: "Create / Repair Link or Junction…",
    subtitle:
      "Create relative/absolute symlinks, hardlinks, or Windows junctions, and atomically repair broken symlinks",
    keywords: "symlink hardlink junction link repair retarget broken",
    run: () =>
      inFiles(async () => {
        const { openLinkManagerDialog } = await import("./dailyFeatures.js");
        await openLinkManagerDialog();
      }),
  });
  add({
    id: "act.quickJumpDeep",
    category: "actions",
    icon: "⚡",
    title: "Quick Jump to File in Folder…",
    subtitle:
      "Fast fuzzy deep-tree search under the current folder (skips .git, node_modules, dist, .cache)",
    keywords: "quick jump fuzzy search tree find file",
    run: () =>
      inFiles(async () => {
        const { openQuickJumpDialog } = await import("./dailyFeatures.js");
        await openQuickJumpDialog();
      }),
  });
  add({
    id: "act.syncNativeTags",
    category: "actions",
    icon: "🏷️",
    title: "Sync Native macOS Finder Color Tags",
    subtitle:
      "Two-way sync between File Manager color tags and macOS Finder xattr tags",
    keywords: "tags finder xattr macos color sync",
    run: async () => {
      const { syncNativeTagsAction } = await import("./dailyFeatures.js");
      await syncNativeTagsAction();
    },
  });
  add({
    id: "act.remoteConnections",
    category: "actions",
    icon: "🌐",
    title: "Remote Connections (SFTP / WebDAV)…",
    subtitle:
      "Manage saved SFTP and WebDAV profiles, browse remote folders, and upload/download files",
    keywords: "remote sftp webdav ssh ftp upload download cloud server",
    run: async () => {
      const { openRemoteBrowserDialog } = await import("./dailyFeatures.js");
      await openRemoteBrowserDialog();
    },
  });
  add({
    id: "act.diskTreemap",
    category: "actions",
    icon: "🗺️",
    title: "Disk Usage Treemap…",
    subtitle:
      "Visualize folder disk usage with proportional blocks, drill-down breadcrumbs, and quick cleanup",
    keywords: "disk usage treemap space analyzer size cleanup",
    run: () =>
      inFiles(async () => {
        const { openDiskTreemapDialog } = await import("./diskIntel.js");
        await openDiskTreemapDialog();
      }),
  });
  add({
    id: "act.diskDuplicates",
    category: "actions",
    icon: "🧬",
    title: "Find Duplicate Files…",
    subtitle:
      "Detect byte-identical files using SHA-256, keep newest/oldest, trash, or hardlink dedupe",
    keywords: "duplicates dedupe hardlink sha256 disk cleanup",
    run: () =>
      inFiles(async () => {
        const { openDuplicateFinderDialog } = await import("./diskIntel.js");
        await openDuplicateFinderDialog();
      }),
  });
  add({
    id: "act.selectAll",
    category: "actions",
    icon: "☑️",
    title: "Select all items in folder",
    subtitle: "Select every visible item in the active pane",
    shortcut: labelOf("file.selectAll"),
    keywords: "select all",
    run: () => inFiles(() => selectAll()),
  });
  add({
    id: "act.selectByPattern",
    category: "actions",
    icon: "🎯",
    title: "Select items by pattern or criteria…",
    subtitle:
      "Select or deselect items matching a glob (*.ts), size (size:>1mb), date (date:today), or regex",
    shortcut: labelOf("file.selectByPattern"),
    keywords: "select pattern glob wildcard criteria filter regex",
    run: () => inFiles(() => showSelectByPatternDialog()),
  });
  add({
    id: "act.selectSameType",
    category: "actions",
    icon: "☑️",
    title: "Select all items of same type / extension",
    subtitle:
      "Select every item in this folder sharing the selected extension or folder kind",
    keywords: "select same extension type kind similar",
    run: () => inFiles(() => selectSameKindOrExt(activePane())),
  });
  add({
    id: "act.invertSelection",
    category: "actions",
    icon: "🔄",
    title: "Invert selection",
    subtitle: "Flip which items are selected in the active pane",
    shortcut: labelOf("file.invertSelection"),
    keywords: "invert selection flip",
    run: () => inFiles(() => invertSelection()),
  });
  add({
    id: "act.undo",
    category: "actions",
    icon: "↶",
    title: "Undo last file operation",
    subtitle: state.undoStack.at(-1)?.label
      ? `Undo: ${state.undoStack.at(-1).label}`
      : "Undo the most recent copy, move, rename, or delete",
    shortcut: labelOf("file.undo"),
    keywords: "undo revert restore",
    run: () => void ops.undo(),
  });
  add({
    id: "act.activity",
    category: "actions",
    icon: "🕘",
    title: "Activity & Operation History",
    subtitle: "Inspect past file transfers, renames, and jobs",
    shortcut: labelOf("app.activity"),
    keywords: "activity history log jobs operations",
    run: () => void showOperationHistory(),
  });
  add({
    id: "act.cliutils.open",
    category: "actions",
    icon: "🛠️",
    title: "Open Built-in RAD CLI Utilities Studio",
    subtitle:
      "Browse, Quick Run, or launch any of the 76 command-line utilities",
    keywords: "cli utilities tools terminal command line quick run",
    run: () => openPower("cliutils"),
  });
  add({
    id: "act.cliutils.selection",
    category: "actions",
    icon: "⚡",
    title: "Run CLI Utility on Selected Items…",
    subtitle:
      "Open CLI Utilities with selected files/folders pre-filled as arguments",
    keywords: "cli run utility selected files args",
    run: () =>
      openPower("cliutils", {
        paths: selectedEntries().map((e) => e.path),
      }),
  });
  add({
    id: "act.cliutils.tokei",
    category: "actions",
    icon: "📊",
    title: "CLI Quick Run: Count Lines of Code (tokei)",
    subtitle: "Run ./tokei on the active folder in the Quick Runner Console",
    keywords: "tokei lines of code loc stats cli",
    run: () =>
      openPower("cliutils", {
        query: "tokei",
        toolId: "tokei",
        args: ".",
        autoRun: true,
      }),
  });
  add({
    id: "act.calendar",
    category: "actions",
    icon: "🗓️",
    title: "Calendar, World Clocks & Timestamp Converter",
    subtitle:
      "Interactive calendar, world time zones, and Unix epoch converter",
    keywords: "calendar clock time date epoch timestamp",
    run: () => openCalendarDialog(),
  });
  add({
    id: "act.settings",
    category: "actions",
    icon: "⚙️",
    title: "Settings",
    subtitle: "Configure appearance, behavior, editors, and defaults",
    shortcut: labelOf("app.settings"),
    keywords: "settings preferences options config",
    run: () => showSettings(),
  });
  add({
    id: "act.shortcuts",
    category: "actions",
    icon: "⌨️",
    title: "Keyboard Shortcuts…",
    subtitle: "View and customize every keyboard shortcut",
    shortcut: labelOf("app.shortcuts"),
    keywords: "keyboard shortcuts hotkeys keybindings",
    run: () => void showShortcutsDialog(),
  });
  add({
    id: "act.help",
    category: "actions",
    icon: "❓",
    title: "Help & User Guide",
    subtitle: "Overview of features and keyboard shortcuts",
    shortcut: labelOf("app.help"),
    keywords: "help documentation guide manual",
    run: () => showHelp(),
  });

  // 2. RAD File Templates
  for (const tpl of RAD_FILE_TEMPLATES) {
    add({
      id: `tpl.create.${tpl.id}`,
      category: "templates",
      icon: tpl.icon,
      title: `Template: ${tpl.label} (${tpl.defaultName})`,
      subtitle: tpl.desc,
      keywords: `template new create ${tpl.label} ${tpl.defaultName} ${tpl.category}`,
      run: () =>
        inFiles(() => newFromTemplate(tpl.id, "", { openInEditor: false })),
    });
  }

  // 3. Places, Favorites, Drives, Open Tabs, Recent Files & Current Folder Entries
  const pane = activePane();
  const seenFolders = new Set();
  for (const favPath of state.settings.favorites ?? []) {
    seenFolders.add(favPath);
    const customName =
      state.settings.favoriteNames?.[favPath] ||
      baseName(favPath, state.sep) ||
      favPath;
    add({
      id: `place.fav.${favPath}`,
      category: "places",
      icon: "⭐",
      title: `Favorite: ${customName}`,
      subtitle: favPath,
      keywords: `favorite pinned star folder ${customName} ${favPath}`,
      openTabPath: favPath,
      run: () => inFiles(() => goToIn(activePane(), favPath)),
    });
  }
  for (const pl of state.places ?? []) {
    seenFolders.add(pl.path);
    add({
      id: `place.std.${pl.path}`,
      category: "places",
      icon: pl.icon || "📁",
      title: `Go to ${pl.name}`,
      subtitle: pl.path,
      keywords: `place folder go ${pl.name} ${pl.path}`,
      openTabPath: pl.path,
      run: () => inFiles(() => goToIn(activePane(), pl.path)),
    });
  }
  for (const d of state.drives ?? []) {
    seenFolders.add(d.path);
    add({
      id: `place.drive.${d.path}`,
      category: "places",
      icon: d.icon || "💽",
      title: `Drive: ${d.name}`,
      subtitle: d.path,
      keywords: `drive disk volume ${d.name} ${d.path}`,
      openTabPath: d.path,
      run: () => inFiles(() => goToIn(activePane(), d.path)),
    });
  }
  add({
    id: "place.trash",
    category: "places",
    icon: "🗑️",
    title: "Go to Recycle Bin",
    subtitle: `${state.trashCount || 0} item${state.trashCount === 1 ? "" : "s"} in the Recycle Bin`,
    keywords: "trash recycle bin deleted",
    run: () => inFiles(() => showTrash()),
  });
  for (const tab of state.tabs ?? []) {
    if (tab.location?.kind === "folder" && tab.location.path) {
      const name = baseName(tab.location.path, state.sep) || tab.location.path;
      add({
        id: `place.tab.${tab.id}`,
        category: "places",
        icon: "🗂️",
        title: `Switch to Tab: ${name}`,
        subtitle: tab.location.path,
        keywords: `tab switch ${name} ${tab.location.path}`,
        openTabPath: tab.location.path,
        run: () => inFiles(() => switchTab(tab.id)),
      });
    }
  }
  const histFolders = [];
  for (let i = (state.history?.length ?? 0) - 1; i >= 0; i--) {
    const loc = state.history[i];
    const p =
      loc?.kind === "folder" ? loc.path : typeof loc === "string" ? loc : "";
    if (p && !seenFolders.has(p) && p !== currentPath(pane)) {
      seenFolders.add(p);
      histFolders.push(p);
      if (histFolders.length >= 10) break;
    }
  }
  for (const histPath of histFolders) {
    const name = baseName(histPath, state.sep) || histPath;
    add({
      id: `place.hist.${histPath}`,
      category: "places",
      icon: "↺",
      title: `Visited folder: ${name}`,
      subtitle: histPath,
      keywords: `visited history recent folder ${name} ${histPath}`,
      openTabPath: histPath,
      run: () => inFiles(() => goToIn(activePane(), histPath)),
    });
  }
  for (const rec of (state.settings.recents ?? []).slice(0, 12)) {
    const name = baseName(rec.path, state.sep) || rec.path;
    add({
      id: `place.recent.${rec.path}`,
      category: "places",
      icon: "🕘",
      title: `Recent: ${name}`,
      subtitle: rec.path,
      keywords: `recent file open ${name} ${rec.path}`,
      openTabPath: parentOf(rec.path, state.sep) || "",
      run: () => inFiles(() => ops.openPath(rec.path)),
    });
  }
  for (const entry of visibleEntries(pane).slice(0, 60)) {
    add({
      id: `entry.${entry.path}`,
      category: "places",
      icon: iconForEntry(entry),
      title: entry.isDir
        ? `Open folder: ${entry.name}`
        : `Open file: ${entry.name}`,
      subtitle: entry.path,
      keywords: `${entry.name} ${entry.label || ""} ${entry.isDir ? "folder directory" : "file"}`,
      openTabPath: entry.isDir ? entry.path : "",
      run: () =>
        inFiles(() => {
          const curPane = activePane();
          if (entry.isDir) return goToIn(curPane, entry.path);
          selectOnly(entry.path, curPane);
          return ops.openEntry(entry);
        }),
    });
  }

  // 4. Power Tools & Studios
  for (const tool of listPowerTabs()) {
    add({
      id: `tool.${tool.id}`,
      category: "tools",
      icon: tool.icon || "🧰",
      title: `Tool: ${tool.label}`,
      subtitle: `${tool.groupLabel} — ${tool.tip}`,
      keywords: `tool studio app power ${tool.id} ${tool.label} ${tool.groupLabel} ${tool.tip}`,
      run: () => openPower(tool.id),
    });
  }

  // 5. View, Workspace, Density, Grouping, Kind Filters, Color Tags & Themes
  const alt = state.platform === "darwin" ? "⌥" : "Alt+";
  add({
    id: "view.ws.files",
    category: "view",
    icon: "🗂️",
    title: "Workspace: Files view",
    subtitle: "Browse files and folders",
    shortcut: `${alt}1`,
    keywords: "workspace files view",
    run: () => emit("workspace-go", "files"),
  });
  add({
    id: "view.ws.home",
    category: "view",
    icon: "🏠",
    title: "Workspace: Home dashboard",
    subtitle: "Quick actions, pinned folders, recent files, and all tools",
    shortcut: `${alt}2`,
    keywords: "workspace home start dashboard",
    run: () => emit("workspace-go", "home"),
  });
  add({
    id: "view.ws.tools",
    category: "view",
    icon: "🧰",
    title: "Workspace: Tools view",
    subtitle: "Full-window Power tools and studios",
    shortcut: `${alt}3`,
    keywords: "workspace tools power",
    run: () => emit("workspace-go", "tools"),
  });
  add({
    id: "view.ws.split",
    category: "view",
    icon: "◫",
    title: "Workspace: Split view (Files + Tool)",
    subtitle: "Browse files alongside any Power tool or studio",
    shortcut: `${alt}4`,
    keywords: "workspace split side by side",
    run: () => emit("workspace-go", "split"),
  });
  add({
    id: "view.ws.dual",
    category: "view",
    icon: "♊",
    title: "Workspace: Dual-pane commander view",
    subtitle: "Two independent folder panes side by side (F5 copy, F6 move)",
    shortcut: `${alt}5`,
    keywords: "workspace dual two panes commander",
    run: () => emit("workspace-go", "dual"),
  });
  add({
    id: "view.layout.details",
    category: "view",
    icon: "☰",
    title: "Layout: Details view",
    subtitle: "Columns for Name, Date modified, Type, and Size",
    shortcut: labelOf("view.details"),
    keywords: "view details table columns",
    run: () => saveSettings({ view: "details" }),
  });
  add({
    id: "view.layout.list",
    category: "view",
    icon: "☷",
    title: "Layout: Compact List view",
    subtitle: "Multi-column compact list of names",
    shortcut: labelOf("view.list"),
    keywords: "view list compact",
    run: () => saveSettings({ view: "list" }),
  });
  add({
    id: "view.layout.icons",
    category: "view",
    icon: "▦",
    title: "Layout: Icons grid view",
    subtitle: "Grid of large file and folder thumbnails",
    shortcut: labelOf("view.icons"),
    keywords: "view icons grid thumbnails",
    run: () => saveSettings({ view: "icons" }),
  });
  add({
    id: "view.layout.columns",
    category: "view",
    icon: "▥",
    title: "Layout: Columns view (Miller Columns)",
    subtitle: "Finder-style multi-column browser with rightmost preview card",
    keywords: "view columns miller finder browser preview",
    run: async () => {
      const { setViewMode } = await import("./millerColumns.js");
      setViewMode("columns");
    },
  });

  add({
    id: "view.density.compact",
    category: "view",
    icon: "↕️",
    title: "Row Density: Compact",
    subtitle: "Fit more rows on screen with tighter vertical spacing",
    keywords: "density compact tight rows",
    run: () => saveSettings({ rowDensity: "compact" }),
  });
  add({
    id: "view.density.comfortable",
    category: "view",
    icon: "↕️",
    title: "Row Density: Comfortable (Default)",
    subtitle: "Balanced standard spacing for file rows",
    keywords: "density comfortable normal default rows",
    run: () => saveSettings({ rowDensity: "comfortable" }),
  });
  add({
    id: "view.density.spacious",
    category: "view",
    icon: "↕️",
    title: "Row Density: Spacious",
    subtitle: "Generous row height for high readability",
    keywords: "density spacious large tall rows",
    run: () => saveSettings({ rowDensity: "spacious" }),
  });

  add({
    id: "view.group.none",
    category: "view",
    icon: "📑",
    title: "Group by: None",
    subtitle: "Show all items in a single continuous list",
    keywords: "group none ungrouped",
    run: () => saveSettings({ groupBy: "none" }),
  });
  add({
    id: "view.group.kind",
    category: "view",
    icon: "📑",
    title: "Group by: Kind",
    subtitle: "Group items under section headers by file type",
    keywords: "group kind type category",
    run: () => saveSettings({ groupBy: "kind" }),
  });
  add({
    id: "view.group.date",
    category: "view",
    icon: "📑",
    title: "Group by: Date modified",
    subtitle: "Group items into Today, Yesterday, Earlier this week, and Older",
    keywords: "group date time modified",
    run: () => saveSettings({ groupBy: "date" }),
  });
  add({
    id: "view.group.size",
    category: "view",
    icon: "📑",
    title: "Group by: Size",
    subtitle: "Group files into Tiny, Small, Medium, and Large buckets",
    keywords: "group size bytes",
    run: () => saveSettings({ groupBy: "size" }),
  });

  for (const chip of KIND_CHIP_DEFS) {
    add({
      id: `view.kind.${chip.id}`,
      category: "view",
      icon: chip.icon,
      title: `Filter folder by kind: ${chip.label}`,
      subtitle: chip.tip,
      keywords: `filter kind chip ${chip.label}`,
      run: () => inFiles(() => setKindFilter(chip.id)),
    });
  }
  for (const tag of TAG_DEFS) {
    add({
      id: `view.tag.${tag.id}`,
      category: "view",
      icon: "🏷️",
      title: `Filter by Color Tag: ${tag.label}`,
      subtitle: `Show only items tagged ${tag.label} (or clear if already active)`,
      keywords: `tag color filter #${tag.id} ${tag.label}`,
      run: () =>
        inFiles(() => {
          state.tagFilter = state.tagFilter === tag.id ? "" : tag.id;
          emit("view");
        }),
    });
  }
  add({
    id: "view.hidden",
    category: "view",
    icon: "👁️",
    title: "Toggle hidden files (dotfiles)",
    subtitle: state.settings.showHidden
      ? "Currently showing hidden files"
      : "Currently hiding hidden files",
    shortcut: labelOf("view.hidden"),
    keywords: "hidden dotfiles show hide",
    run: () => saveSettings({ showHidden: !state.settings.showHidden }),
  });
  add({
    id: "view.info",
    category: "view",
    icon: "ℹ️",
    title: "Toggle Details side panel",
    subtitle: "Show or hide the inspector panel on the right",
    shortcut: labelOf("view.info"),
    keywords: "details info inspector panel sidebar",
    run: () => emit("toggle-info"),
  });
  add({
    id: "view.themes",
    category: "view",
    icon: "🎨",
    title: "Theme Gallery & Studio…",
    subtitle: "Browse all themes, atmospheric shaders, and visual presets",
    shortcut: labelOf("app.themes"),
    keywords: "theme gallery colors dark light shaders fx",
    run: () => emit("theme-picker"),
  });
  add({
    id: "view.randomTheme",
    category: "view",
    icon: "🎲",
    title: "Quick Random Theme",
    subtitle: "Apply a random theme immediately",
    shortcut: labelOf("app.randomTheme"),
    keywords: "random theme shuffle color",
    run: () => emit("theme-random", { mode: "any" }),
  });
  add({
    id: "view.randomUltraTheme",
    category: "view",
    icon: "⚡",
    title: "Quick Random Ultra / God-Mode Theme",
    subtitle:
      "Apply a random flagship Ultra / God-Mode theme with atmospheric FX",
    shortcut: labelOf("app.randomUltraTheme"),
    keywords: "random ultra godmode theme fx",
    run: () => emit("theme-random", { mode: "ultra" }),
  });
  add({
    id: "view.toggleFx",
    category: "view",
    icon: "✨",
    title: "Toggle Theme Animations & FX",
    subtitle: "Turn atmospheric and UI element shaders on or off",
    shortcut: labelOf("app.toggleThemeFx"),
    keywords: "toggle fx animations shaders performance",
    run: () => emit("theme-toggle-fx", {}),
  });

  return items;
}

function isSubsequence(needle, hay) {
  let j = 0;
  for (let i = 0; i < hay.length && j < needle.length; i++) {
    if (hay[i] === needle[j]) j++;
  }
  return j === needle.length;
}

function stripTypedPathPrefixAndQuotes(raw) {
  let s = String(raw || "").trim();
  if (s.startsWith("@")) s = s.slice(1).trim();
  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function looksLikeTypedPath(raw) {
  const s = stripTypedPathPrefixAndQuotes(raw);
  if (!s) return false;
  if (s === "~" || /^~[\\/]/.test(s)) return true;
  if (s === "." || s === ".." || /^\.\.?[\\/]/.test(s)) return true;
  if (/^[A-Za-z]:[\\/]/.test(s) || /^[A-Za-z]:$/.test(s)) return true;
  if (/^file:\/\//i.test(s)) return true;
  if (/^\$[A-Za-z_{]/.test(s) || /^%[A-Za-z_]/.test(s)) return true;
  if (s.startsWith("/") && s.length >= 2 && !s.startsWith("/ ")) return true;
  if (!/\s/.test(s) && /[\\/]/.test(s) && !s.startsWith("/")) return true;
  return false;
}

/** Scores and filters catalog items for a query and active category tab. */
export function filterPaletteItems(
  catalog,
  rawQuery = "",
  activeCategory = "all",
) {
  let q = String(rawQuery || "").trim();
  let forcedCat = activeCategory;
  if (q.startsWith(">")) {
    forcedCat = "actions";
    q = q.slice(1).trim();
  } else if (
    q.startsWith("@") ||
    (q.startsWith("/") && !looksLikeTypedPath(q))
  ) {
    forcedCat = "places";
    q = q.slice(1).trim();
  } else if (q.startsWith("?") || q.startsWith("!")) {
    forcedCat = "tools";
    q = q.slice(1).trim();
  } else if (q.startsWith("+")) {
    forcedCat = "templates";
    q = q.slice(1).trim();
  } else if (q.startsWith("#")) {
    forcedCat = "view";
    q = q.slice(1).trim();
  }

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const recentOrder = Array.isArray(state.recentCommands)
    ? state.recentCommands
    : [];
  const scored = [];

  for (const item of catalog) {
    if (forcedCat !== "all" && item.category !== forcedCat) continue;
    const titleLower = (item.title || "").toLowerCase();
    const subLower = (item.subtitle || "").toLowerCase();
    const kwLower = (item.keywords || "").toLowerCase();
    const hay = `${titleLower} ${subLower} ${kwLower}`;

    let fuzzyOnly = false;
    if (words.length > 0 && !words.every((w) => hay.includes(w))) {
      if (
        words.length === 1 &&
        words[0].length >= 2 &&
        words[0].length <= 16 &&
        isSubsequence(words[0], titleLower)
      ) {
        fuzzyOnly = true;
      } else {
        continue;
      }
    }

    let score = 0;
    const recIdx = recentOrder.indexOf(item.id);
    if (recIdx >= 0) score += (MAX_RECENT_COMMANDS - recIdx) * 8;
    if (words.length === 0) {
      if (item.category === "actions") score += 20;
      else if (item.category === "tools") score += 15;
      else if (item.category === "templates") score += 12;
      else if (item.category === "places") score += 10;
    } else if (fuzzyOnly) {
      score += 6;
    } else {
      const fullQ = words.join(" ");
      if (titleLower === fullQ) score += 200;
      else if (titleLower.startsWith(fullQ)) score += 120;
      else if (titleLower.includes(fullQ)) score += 70;
      for (const w of words) {
        if (titleLower.startsWith(w)) score += 35;
        else if (titleLower.includes(w)) score += 20;
        else if (kwLower.includes(w)) score += 10;
      }
    }
    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}

/**
 * Opens the interactive Command Palette & Quick-Jump Omnibar dialog.
 */
export function openCommandPalette(initialQuery = "") {
  const existing = document.getElementById("command-palette-input");
  if (existing && existing instanceof HTMLInputElement) {
    if (initialQuery) {
      existing.value = initialQuery;
      existing.dispatchEvent(new Event("input", { bubbles: true }));
    }
    existing.focus();
    existing.select();
    return null;
  }

  const catalog = buildPaletteCatalog();
  let activeCat = "all";
  let activeIndex = 0;
  let visible = [];

  const input = h("input", {
    id: "command-palette-input",
    type: "search",
    class: "cp-input",
    value: typeof initialQuery === "string" ? initialQuery : "",
    title: "Search commands, files, places, tools, and templates",
    placeholder:
      "Type a command, file, place, tool, or template… (> actions, @ places, ? tools, + templates)",
    autocomplete: "off",
    spellcheck: "false",
    role: "combobox",
    "aria-expanded": "true",
    "aria-autocomplete": "list",
    "aria-controls": "cp-list",
    "aria-label": "Command Palette search",
    "data-own-enter": "true",
  });

  const catStrip = h("div", {
    class: "cp-cats",
    role: "tablist",
    "aria-label": "Command categories",
  });
  const listEl = h("div", {
    id: "cp-list",
    class: "cp-list",
    role: "listbox",
    "aria-label": "Matching commands and items",
  });
  const countBadge = h("span", {
    id: "cp-count",
    class: "cp-count",
    role: "status",
    "aria-live": "polite",
  });

  function renderCategories() {
    clear(catStrip);
    for (const c of PALETTE_CATEGORIES) {
      const selected = c.id === activeCat;
      catStrip.append(
        h(
          "button",
          {
            type: "button",
            role: "tab",
            class: `cp-cat-btn${selected ? " active" : ""}`,
            title: `Show ${c.label} commands`,
            dataset: { cpCat: c.id },
            "aria-selected": String(selected),
            onclick: () => {
              activeCat = c.id;
              activeIndex = 0;
              renderCategories();
              renderResults();
              input.focus();
            },
          },
          h("span", { "aria-hidden": "true" }, c.icon),
          h("span", {}, c.label),
        ),
      );
    }
  }

  function syncActiveRow() {
    const rows = [...listEl.querySelectorAll(".cp-item")];
    rows.forEach((r, idx) => {
      const sel = idx === activeIndex;
      r.classList.toggle("active", sel);
      r.setAttribute("aria-selected", String(sel));
      if (sel) {
        input.setAttribute("aria-activedescendant", r.id);
        r.scrollIntoView?.({ block: "nearest" });
      }
    });
    if (!rows.length) input.removeAttribute("aria-activedescendant");
  }

  let dlg;

  async function navigateTypedPath(rawPath, { inNewTab = false } = {}) {
    const cleaned = stripTypedPathPrefixAndQuotes(rawPath);
    try {
      const r = await call("typedpath", {
        text: cleaned,
        cwd: currentPath() || state.home,
      });
      if (!r.exists) {
        toast(`"${cleaned}" doesn't exist.`, { kind: "error" });
        return false;
      }
      const isPkg = isDocumentPackageEntry({
        name: baseName(r.path, state.sep),
        isDir: r.isDir,
      });
      const treatAsDir = Boolean(r.isDir && !isPkg);
      if (state.workspace === "home" || state.workspace === "tools") {
        emit("workspace-go", "files");
      }
      if (inNewTab) {
        const dir = treatAsDir
          ? r.path
          : (parentOf(r.path, state.sep) ?? r.path);
        await openNewTab(dir);
        if (!treatAsDir) selectOnly(r.path, activePane());
      } else if (treatAsDir) {
        await goToIn(activePane(), r.path);
      } else {
        await goToIn(activePane(), parentOf(r.path, state.sep) ?? r.path, {
          select: r.path,
        });
      }
      return true;
    } catch (err) {
      toast(
        err instanceof ApiError ? err.message : "That isn't a valid location.",
        { kind: "error" },
      );
      return false;
    }
  }

  function executeItem(item, { inNewTab = false } = {}) {
    if (!item) return;
    if (item.isTypedPath) {
      void (async () => {
        const ok = await (inNewTab && item.runNewTab
          ? item.runNewTab()
          : item.run());
        if (ok !== false) {
          recordRecentCommand(item.id);
          dlg?.close(item.id);
        } else {
          input.focus();
          input.select();
        }
      })();
      return;
    }
    recordRecentCommand(item.id);
    dlg?.close(item.id);
    queueMicrotask(() => {
      try {
        if (inNewTab && item.runNewTab) {
          item.runNewTab();
        } else if (inNewTab && item.openTabPath) {
          if (state.workspace === "home" || state.workspace === "tools") {
            emit("workspace-go", "files");
          }
          void openNewTab(item.openTabPath);
        } else {
          item.run();
        }
      } catch (err) {
        console.error("Command Palette action failed", err);
      }
    });
  }

  function renderResults() {
    const rawTrimmed = input.value.trim();
    const cleanedPath = stripTypedPathPrefixAndQuotes(rawTrimmed);
    const matched = filterPaletteItems(catalog, input.value, activeCat);
    if (
      looksLikeTypedPath(rawTrimmed) &&
      (activeCat === "all" || activeCat === "places")
    ) {
      matched.unshift({
        id: `goto.path.${cleanedPath}`,
        category: "places",
        icon: "📂",
        isTypedPath: true,
        title: `Go to path: ${cleanedPath}`,
        subtitle: `Jump directly to this folder or file path (${state.platform === "darwin" ? "⌘Enter" : "Ctrl+Enter"} for new tab)`,
        shortcut: "Enter",
        run: () => navigateTypedPath(cleanedPath, { inNewTab: false }),
        runNewTab: () => navigateTypedPath(cleanedPath, { inNewTab: true }),
      });
    }
    visible = matched.slice(0, 60);
    if (activeIndex >= visible.length)
      activeIndex = Math.max(0, visible.length - 1);
    countBadge.textContent = `${visible.length} match${visible.length === 1 ? "" : "es"}`;
    clear(listEl);
    if (!visible.length) {
      listEl.append(
        h(
          "div",
          { class: "cp-empty" },
          h("p", {}, "No matching commands, places, or tools."),
          h(
            "p",
            { class: "hint" },
            "Try fewer letters or switch category tabs above.",
          ),
        ),
      );
      input.removeAttribute("aria-activedescendant");
      return;
    }
    const recentSet = new Set(state.recentCommands ?? []);
    visible.forEach((item, idx) => {
      const isRecent = !input.value.trim() && recentSet.has(item.id);
      const row = h(
        "div",
        {
          id: `cp-opt-${idx}`,
          role: "option",
          class: `cp-item${idx === activeIndex ? " active" : ""}`,
          dataset: { cpId: item.id },
          "aria-selected": String(idx === activeIndex),
          onmouseenter: () => {
            activeIndex = idx;
            syncActiveRow();
          },
          onclick: (ev) =>
            executeItem(item, { inNewTab: ev.metaKey || ev.ctrlKey }),
        },
        h(
          "span",
          { class: "cp-item-icon", "aria-hidden": "true" },
          item.icon || "⚡",
        ),
        h(
          "span",
          { class: "cp-item-body" },
          h(
            "span",
            { class: "cp-item-title-row" },
            h("span", { class: "cp-item-title" }, item.title),
            isRecent ? h("span", { class: "cp-badge-recent" }, "Recent") : null,
          ),
          item.subtitle
            ? h("span", { class: "cp-item-sub" }, item.subtitle)
            : null,
        ),
        item.shortcut
          ? h("kbd", { class: "cp-item-kbd" }, item.shortcut)
          : null,
      );
      listEl.append(row);
    });
    syncActiveRow();
  }

  input.addEventListener("input", () => {
    activeIndex = 0;
    renderResults();
  });

  input.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (visible.length) {
        activeIndex = (activeIndex + 1) % visible.length;
        syncActiveRow();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (visible.length) {
        activeIndex = (activeIndex + visible.length - 1) % visible.length;
        syncActiveRow();
      }
    } else if (e.key === "Home" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      activeIndex = 0;
      syncActiveRow();
    } else if (e.key === "End" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      activeIndex = Math.max(0, visible.length - 1);
      syncActiveRow();
    } else if (e.key === "PageDown") {
      e.preventDefault();
      activeIndex = Math.min(Math.max(0, visible.length - 1), activeIndex + 8);
      syncActiveRow();
    } else if (e.key === "PageUp") {
      e.preventDefault();
      activeIndex = Math.max(0, activeIndex - 8);
      syncActiveRow();
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (visible[activeIndex])
        executeItem(visible[activeIndex], {
          inNewTab: e.metaKey || e.ctrlKey,
        });
    }
  });

  renderCategories();
  renderResults();

  const body = h(
    "div",
    { class: "cp-root" },
    h(
      "div",
      { class: "cp-search-bar" },
      h("span", { class: "cp-search-icon", "aria-hidden": "true" }, "⚡"),
      input,
      countBadge,
    ),
    catStrip,
    listEl,
    h(
      "div",
      { class: "cp-footer" },
      h(
        "span",
        {},
        `↑↓ move · Enter run · ${state.platform === "darwin" ? "⌘Enter" : "Ctrl+Enter"} new tab · Esc close`,
      ),
      h("span", {}, "Prefixes: > actions · @ places · ? tools · + templates"),
    ),
  );

  dlg = openDialog({
    title: "⚡ Command Palette & Quick Jump",
    wide: true,
    body,
    initialFocus: input,
    buttons: [{ label: "Close", value: null }],
  });
  dlg.el.classList.add("cp-dialog");
  return dlg;
}

export function wireCommandPalette() {
  const btn = /** @type {HTMLElement | null} */ ($("#viewbar-palette"));
  const syncTitle = () => {
    if (btn)
      btn.title = `Open the Command Palette & Quick Jump${hintOf("app.commandPalette")}`;
  };
  syncTitle();
  on("settings", syncTitle);
  btn?.addEventListener("click", () => openCommandPalette());
  on("command-palette", (q) =>
    openCommandPalette(typeof q === "string" ? q : ""),
  );
}
