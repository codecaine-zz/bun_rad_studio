// The toolbar (buttons), the address bar (clickable path or typed location), the search box and the banner.
import { ApiError, call } from "./api.js";
import { viewMenuItems } from "./contextmenu.js";
import { attachDropTarget } from "./dnd.js";
import { showHelp, showSettings } from "./extras.js";
import { showFavoritesMenu } from "./favorites.js";
import { initLiveWatchGit } from "./liveWatchGit.js";
import { showRecentsMenu } from "./recents.js";
import { showToolsDialog } from "./tools.js";
import { openPower, togglePower } from "./power.js";
import {
  canReadWithPhonon,
  canTranscribeWithAi,
  isPhononSupported,
} from "./toolCatalog.js";
import { lockSelection } from "./vault.js";
import { showOperationHistory } from "./opHistory.js";
import { $, buttonIconFor, clear, h } from "./dom.js";
import { showMenu, toast } from "./menus.js";
import {
  canGoUpIn,
  clearSearch,
  goBack,
  goForward,
  goTo,
  goUpIn,
  refresh,
  runSearch,
  visibleEntries,
} from "./nav.js";
import * as ops from "./ops.js";
import {
  activePane,
  hooks,
  inTrash as paneInTrashOf,
  isFolderView,
  left,
  setActivePane,
} from "./pane.js";
import { emit, inTrash, on, state } from "./state.js";
import { hintOf } from "./keymap.js";
import { selectAll, selectedEntries } from "./selection.js";
import { openNewTab } from "./tabs.js";
import { copyTerminalPaths } from "./fileurl.js";
import { themeMenuItems } from "./themeMenu.js";
import {
  baseName,
  collapseCrumbs,
  formatSize,
  isInside,
  parentOf,
  plural,
  splitPath,
} from "./util.js";

const mod = () => (state.platform === "darwin" ? "⌘" : "Ctrl+");
const copyFeedbackTimers = new WeakMap();

function flashCopyButton(btn) {
  if (!btn) return;
  const prev = copyFeedbackTimers.get(btn);
  if (prev) clearTimeout(prev.timer);
  const orig = prev ? prev.orig : btn.textContent || "📋";
  btn.textContent = "✓";
  btn.classList.add("copied");
  const timer = setTimeout(() => {
    btn.textContent = orig;
    btn.classList.remove("copied");
    copyFeedbackTimers.delete(btn);
  }, 1200);
  copyFeedbackTimers.set(btn, { timer, orig });
}

// ---------------------------------------------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------------------------------------------

/** Each button: id, icon, label, tooltip, what it does, and when it is enabled / shown. */
function buttonSpecs() {
  // In the Dual view these follow the active pane (the one last clicked), so the same buttons work on either folder.
  const sel = () => selectedEntries(activePane()).length;
  const folderView = () => isFolderView(activePane());
  const onLeft = () => activePane().side === "left";
  const paneTrash = () => paneInTrashOf(activePane());
  return [
    [
      {
        id: "back",
        icon: "←",
        label: "Back",
        get tip() {
          return `Go back${hintOf("nav.back")}`;
        },
        run: () => (onLeft() ? goBack() : hooks.goRightBack?.()),
        enabled: () =>
          onLeft()
            ? state.history.length > 0
            : Boolean(hooks.canGoRightBack?.()),
      },
      {
        id: "forward",
        icon: "→",
        label: "Forward",
        get tip() {
          return `Go forward${hintOf("nav.forward")}`;
        },
        run: () => (onLeft() ? goForward() : hooks.goRightForward?.()),
        enabled: () =>
          onLeft()
            ? state.future.length > 0
            : Boolean(hooks.canGoRightForward?.()),
      },
      {
        id: "up",
        icon: "↑",
        label: "Up",
        get tip() {
          return `Go up one folder${hintOf("nav.up")}`;
        },
        run: () => goUpIn(activePane()),
        enabled: () => canGoUpIn(activePane()),
      },
      {
        id: "refresh",
        icon: "⟳",
        label: "Refresh",
        get tip() {
          return `Reload this folder${hintOf("nav.refresh")}`;
        },
        run: () => refresh(),
        enabled: () => true,
      },
    ],
    [
      {
        id: "newFolder",
        icon: "📁",
        label: "New folder",
        get tip() {
          return `Make a new folder${hintOf("file.newFolder")}`;
        },
        run: ops.newFolder,
        enabled: folderView,
        hide: paneTrash,
      },
      {
        id: "newFile",
        icon: "📄",
        label: "New file",
        get tip() {
          return `Make a new empty file${hintOf("file.newFile")}`;
        },
        run: ops.newFile,
        enabled: folderView,
        hide: paneTrash,
      },
      {
        id: "newSqlite",
        icon: "🪶",
        label: "New SQLite",
        get tip() {
          return `Make a new SQLite database file${hintOf("file.newSqlite")}`;
        },
        run: ops.newSqlite,
        enabled: folderView,
        hide: paneTrash,
      },
      {
        id: "newTemplate",
        icon: "✨",
        label: "Template",
        get tip() {
          return `Make a new file from a starter template${hintOf("file.newTemplate")}`;
        },
        run: () => emit("new-template-dialog"),
        enabled: folderView,
        hide: paneTrash,
      },
    ],
    [
      {
        id: "selectAll",
        icon: "☑️",
        label: "Select all",
        get tip() {
          return `Select every item in this folder${hintOf("file.selectAll")}`;
        },
        run: () => selectAll(),
        enabled: () => !paneTrash() && visibleEntries(activePane()).length > 0,
        hide: paneTrash,
      },
      {
        id: "toTerminal",
        icon: "⌨️",
        label: "To Terminal",
        get tip() {
          return `Copy the selected items' paths, quoted for a terminal${hintOf("file.copyTerminalPaths")}. Use Insert paths in Terminal from the right-click menu to type them into the built-in terminal.`;
        },
        run: () => {
          const items = selectedEntries();
          void copyTerminalPaths(items);
        },
        enabled: () => sel() > 0,
      },
    ],
    [
      {
        id: "cut",
        icon: "✂️",
        label: "Cut",
        get tip() {
          return `Cut${hintOf("file.cut")}`;
        },
        run: ops.cutSelection,
        enabled: () => sel() > 0,
        hide: paneTrash,
      },
      {
        id: "copy",
        icon: "📋",
        label: "Copy",
        get tip() {
          return `Copy${hintOf("file.copy")}`;
        },
        run: ops.copySelection,
        enabled: () => sel() > 0,
        hide: paneTrash,
      },
      {
        id: "paste",
        icon: "📥",
        label: "Paste",
        get tip() {
          return `Paste${hintOf("file.paste")}`;
        },
        run: ops.paste,
        enabled: () => !!state.clipboard && folderView(),
        hide: paneTrash,
      },
    ],
    [
      {
        id: "rename",
        icon: "✏️",
        label: "Rename",
        get tip() {
          return `Rename${hintOf("file.rename")}`;
        },
        run: ops.renameSelection,
        enabled: () => sel() > 0,
        hide: paneTrash,
      },
      {
        id: "delete",
        icon: "🗑️",
        label: "Delete",
        get tip() {
          return `Move to the Recycle Bin (${state.platform === "darwin" ? "⌫, ⌘⌫ or Fn+Delete" : state.settings?.backspaceDeletes !== false ? "Delete or Backspace" : "Delete"}). You can undo this.`;
        },
        run: ops.trashSelection,
        enabled: () => sel() > 0,
        hide: paneTrash,
      },
      {
        id: "restore",
        icon: "↩️",
        label: "Restore",
        tip: "Put the selected items back where they were",
        run: ops.restoreFromBin,
        enabled: () => sel() > 0,
        show: paneTrash,
        primary: true,
      },
      {
        id: "deleteForever",
        icon: "❌",
        label: "Delete forever",
        tip: "Delete the selected items permanently",
        run: ops.trashSelection,
        enabled: () => sel() > 0,
        show: paneTrash,
      },
      {
        id: "empty",
        icon: "🧹",
        label: "Empty bin",
        tip: "Delete everything in the Recycle Bin",
        run: ops.emptyBin,
        enabled: () => state.trashCount > 0,
        show: paneTrash,
      },
    ],
    [
      {
        id: "undo",
        icon: "↶",
        label: "Undo",
        tip: `Undo the last action (${mod()}Z)`,
        run: ops.undo,
        enabled: () => state.undoStack.length > 0,
      },
      {
        id: "activity",
        icon: "🕘",
        label: "Activity",
        get tip() {
          return `See what was copied, moved or renamed, and what did not finish${hintOf("app.activity")}`;
        },
        run: showOperationHistory,
        enabled: () => true,
      },
    ],
    [
      {
        id: "view",
        icon: "▦",
        label: "View",
        tip: "Change how files are shown and sorted",
        run: (btn) => showMenu(viewMenuItems(), { anchor: btn, label: "View" }),
        enabled: () => true,
        menu: true,
      },
      {
        id: "favorites",
        icon: "⭐",
        label: "Favorites",
        get tip() {
          return `Jump to your favorite folders, or add this one${hintOf("nav.favorites")}`;
        },
        run: (btn) => showFavoritesMenu(btn),
        enabled: () => true,
        menu: true,
      },
      {
        id: "recent",
        icon: "🕘",
        label: "Recent",
        get tip() {
          return `Open a file you used lately, or turn recent files on, off or clear them${hintOf("nav.recents")}`;
        },
        run: (btn) => showRecentsMenu(btn),
        enabled: () => true,
        menu: true,
      },
      {
        id: "info",
        icon: "ℹ️",
        label: "Details",
        get tip() {
          return `Show or hide the details panel${hintOf("view.info")}`;
        },
        run: () => emit("toggle-info"),
        enabled: () => true,
        toggle: () => state.settings.showInfoPanel,
      },
      {
        id: "lock",
        icon: "🔒",
        label: "Lock",
        get tip() {
          return `Protect the selected files or folders with a password (encrypt), or unlock a selected .radenc file. A lost password can't be recovered.${hintOf("file.lock")}`;
        },
        run: lockSelection,
        enabled: () => sel() > 0,
        hide: inTrash,
      },
      {
        id: "ollama",
        icon: "🤖",
        label: "Ollama AI",
        tip: "Open Built-In Ollama AI Assistant & Full Capability Router: chat, deep thinking, vision, SystemOne decision, cross-platform text-to-audio speech, meaning search, web search, and 1-click auto-install",
        run: () => openPower("ollama"),
        enabled: () => true,
      },
      {
        id: "bionic",
        icon: "🧬",
        label: "Bionic AI",
        tip: "Open Built-In LM Studio Bionic AI Studio: Apple Silicon MLX/oMLX/Splash LLMs & VLMs, @Skill Agent Hub, Bionic Projects, Phonon 40M Multilingual 24kHz TTS, ExecuTorch Whisper ASR, and Nomic Embeddings",
        run: () => openPower("bionic"),
        enabled: () => true,
      },
      ...(isPhononSupported()
        ? [
            {
              id: "phonon",
              icon: "🗣️",
              label: "Ollama TTS",
              tip: "Open Ollama Text-to-Speech (Phonon Voice Reader): read text & documents out loud, convert to plain text, set default voice, and save as any audio file",
              run: () => {
                const readable = selectedEntries().filter(
                  (e) => !e.isDir && canReadWithPhonon(e),
                );
                openPower(
                  "phonon",
                  readable.length
                    ? { paths: readable.map((e) => e.path) }
                    : undefined,
                );
              },
              enabled: () => true,
            },
          ]
        : []),
      {
        id: "transcribe",
        icon: "🎙️",
        label: "Audio to Text",
        tip: "Open Audio-to-Text AI Studio: transcribe audio & video files or live microphone speech into Markdown, TXT, SRT, VTT, LRC, or JSON with timestamps and AI summaries",
        run: () => {
          const media = selectedEntries().filter(
            (e) => !e.isDir && canTranscribeWithAi(e),
          );
          openPower(
            "transcribe",
            media.length ? { paths: media.map((e) => e.path) } : undefined,
          );
        },
        enabled: () => true,
      },
      {
        id: "tools",
        icon: "🧰",
        label: "Convert",
        get tip() {
          return `Convert, shrink or combine pictures, video, sound and documents, and set up the helper programs${hintOf("file.convert")}`;
        },
        run: showToolsDialog,
        enabled: () => !inTrash(),
      },
      {
        id: "power",
        icon: "🔎",
        label: "Find & more",
        get tip() {
          return `Power tools: advanced find, watch folders and run commands, hashes and encryption, IP lookup and network checks${hintOf("nav.findTool")}`;
        },
        run: () => togglePower(),
        enabled: () => true,
        toggle: () => state.powerOpen === true,
      },
      {
        id: "databases",
        icon: "🗄️",
        label: "Databases",
        tip: "Open the Databases tool: saved connections and the SQLite, MySQL, PostgreSQL and Redis studios",
        run: () => openPower("databases"),
        enabled: () => true,
      },
      {
        id: "games",
        icon: "🕹️",
        label: "Games",
        tip: "Open Codecaine Games: play all 24 built-in Codecaine arcade, puzzle, card and casino games",
        run: () => openPower("games"),
        enabled: () => true,
      },
      {
        id: "terminal",
        icon: "⌨️",
        label: "Terminal",
        get tip() {
          return `Show or hide a terminal in this folder${hintOf("terminal.toggle")}`;
        },
        run: () => emit("toggle-terminal"),
        enabled: () => true,
        toggle: () => state.terminalOpen,
      },
      {
        id: "themes",
        icon: "🎨",
        label: "Themes",
        get tip() {
          return `Change the colors: standard light or dark, themes you used lately, or all of them${hintOf("app.themes")}`;
        },
        run: async (btn) =>
          showMenu(await themeMenuItems(), { anchor: btn, label: "Themes" }),
        enabled: () => true,
        menu: true,
      },
      {
        id: "settings",
        icon: "⚙️",
        label: "Settings",
        get tip() {
          return `Colors, text size and more${hintOf("app.settings")}`;
        },
        run: showSettings,
        enabled: () => true,
      },
      {
        id: "help",
        icon: "❓",
        label: "Help",
        get tip() {
          return `Help and keyboard shortcuts${hintOf("app.help")}`;
        },
        run: showHelp,
        enabled: () => true,
      },
    ],
  ];
}

const buttons = new Map();
const rovingWired = new WeakSet();

function toolbarFocusableItems(bar) {
  if (!bar) return [];
  const items = /** @type {HTMLButtonElement[]} */ ([
    ...bar.querySelectorAll(".tool"),
  ]).filter(
    (btn) =>
      !btn.hidden &&
      !btn.disabled &&
      !btn.classList.contains("overflowed") &&
      !btn.closest("[hidden]"),
  );
  const more = /** @type {HTMLButtonElement | null} */ ($("#tool-more"));
  if (more && !more.hidden && !more.disabled && !more.closest("[hidden]")) {
    items.push(more);
  }
  return items;
}

export function syncToolbarRovingTabindex() {
  if (
    typeof HTMLElement === "undefined" ||
    "focusGroup" in HTMLElement.prototype
  ) {
    return;
  }
  const bar = $("#toolbar");
  if (!bar) return;
  const items = toolbarFocusableItems(bar);
  if (!items.length) return;
  const active =
    items.find((b) => b === document.activeElement) ??
    items.find((b) => b.getAttribute("tabindex") === "0") ??
    items[0];
  for (const btn of bar.querySelectorAll(".tool")) {
    btn.setAttribute("tabindex", btn === active ? "0" : "-1");
  }
  const more = $("#tool-more");
  if (more) {
    more.setAttribute("tabindex", more === active ? "0" : "-1");
  }
}

export function wireToolbarRovingTabindex() {
  if (
    typeof HTMLElement === "undefined" ||
    "focusGroup" in HTMLElement.prototype
  ) {
    return;
  }
  const bar = $("#toolbar");
  if (!bar) return;
  const host = bar.closest("#toolbar-row") ?? bar;
  syncToolbarRovingTabindex();
  if (rovingWired.has(host)) return;
  rovingWired.add(host);

  host.addEventListener("focusin", (e) => {
    const target = /** @type {HTMLButtonElement | null} */ (
      e.target instanceof HTMLElement ? e.target : null
    );
    if (!target) return;
    const items = toolbarFocusableItems(bar);
    if (!items.includes(target)) return;
    for (const btn of items) {
      btn.setAttribute("tabindex", btn === target ? "0" : "-1");
    }
  });

  host.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const target = /** @type {HTMLButtonElement | null} */ (
      e.target instanceof HTMLElement ? e.target : null
    );
    if (!target) return;
    const items = toolbarFocusableItems(bar);
    const idx = items.indexOf(target);
    if (idx < 0 || !items.length) return;

    const isRtl =
      typeof getComputedStyle === "function" &&
      getComputedStyle(bar).direction === "rtl";

    let nextIdx = -1;
    if (e.key === "ArrowRight") {
      nextIdx = isRtl
        ? (idx - 1 + items.length) % items.length
        : (idx + 1) % items.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = isRtl
        ? (idx + 1) % items.length
        : (idx - 1 + items.length) % items.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = items.length - 1;
    } else {
      return;
    }

    e.preventDefault();
    const nextBtn = items[nextIdx];
    if (!nextBtn) return;
    for (const btn of items) {
      btn.setAttribute("tabindex", btn === nextBtn ? "0" : "-1");
    }
    nextBtn.focus();
  });
}

export function buildToolbar() {
  const bar = $("#toolbar");
  clear(bar);
  for (const group of buttonSpecs()) {
    const g = h("div", { class: "tool-group", role: "group" });
    for (const spec of group) {
      const btn = h(
        "button",
        {
          type: "button",
          class: `tool${spec.primary ? " primary" : ""}`,
          id: `tool-${spec.id}`,
          title: spec.tip,
          "aria-label": spec.label,
          onclick: () => spec.run(btn),
        },
        h(
          "span",
          {
            class: "ti",
            "aria-hidden": "true",
            dataset: { btnIcon: spec.id, defaultIcon: spec.icon },
          },
          buttonIconFor(spec.id, undefined, spec.icon),
        ),
        h("span", { class: "tl" }, spec.label),
        spec.menu
          ? h("span", { class: "caret", "aria-hidden": "true" }, "▾")
          : null,
      );
      buttons.set(spec.id, { btn, spec });
      g.append(btn);
    }
    bar.append(g);
  }
  updateToolbar();
  wireToolbarRovingTabindex();
}

export function updateToolbar() {
  for (const { btn, spec } of buttons.values()) {
    const hidden = Boolean(
      (spec.hide?.() ?? false) || (spec.show ? !spec.show() : false),
    );
    if (btn.hidden !== hidden) btn.hidden = hidden;
    const disabled = !spec.enabled();
    if (btn.disabled !== disabled) btn.disabled = disabled;
    if (spec.toggle) {
      const pressed = String(!!spec.toggle());
      if (btn.getAttribute("aria-pressed") !== pressed)
        btn.setAttribute("aria-pressed", pressed);
    }
    let nextTitle = spec.tip;
    if (spec.id === "delete" && state.settings.deleteTo === "graveyard") {
      nextTitle =
        "Bury in the Rip graveyard (Delete, or Alt+Delete). You can undo this, and bring it back from Find & more → Graveyard.";
    } else if (spec.id === "undo") {
      const top = state.undoStack.at(-1);
      nextTitle = top
        ? `Undo: ${top.label} (${mod()}Z)`
        : `Nothing to undo (${mod()}Z)`;
    }
    if (btn.title !== nextTitle) btn.title = nextTitle;
  }
  document.querySelectorAll(".tool-group").forEach((g) => {
    const groupEl = /** @type {HTMLElement} */ (g);
    const groupHidden = ![...groupEl.children].some(
      (c) => !(/** @type {HTMLElement} */ (c).hidden),
    );
    if (groupEl.hidden !== groupHidden) groupEl.hidden = groupHidden;
  });
  syncToolbarRovingTabindex();
  updateAddressButtons();
}

// ---------------------------------------------------------------------------------------------------------------
// Address bar
// ---------------------------------------------------------------------------------------------------------------

const crumbsEl = () => /** @type {HTMLElement | null} */ ($("#crumbs"));
const addressInput = () =>
  /** @type {HTMLInputElement | null} */ ($("#address-input"));

export function updateAddressButtons() {
  const pinBtn = /** @type {HTMLElement | null} */ ($("#pin-folder"));
  const copyBtn = /** @type {HTMLElement | null} */ ($("#copy-address"));
  const folderOk = !inTrash() && !state.search && Boolean(state.location.path);
  if (pinBtn) {
    pinBtn.hidden = !folderOk;
    const pinned = folderOk && ops.isFavorite(state.location.path);
    pinBtn.setAttribute("aria-pressed", String(pinned));
    pinBtn.classList.toggle("pinned", pinned);
    pinBtn.textContent = pinned ? "★" : "☆";
    pinBtn.title = `${pinned ? "Remove this folder from Favorites" : "Pin this folder to Favorites"}${hintOf("file.toggleFavorite")}`;
  }
  if (copyBtn) {
    copyBtn.hidden = !folderOk;
    copyBtn.title = `Copy current folder path${hintOf("file.copyPath")}`;
  }
  const editBtn = /** @type {HTMLElement | null} */ ($("#edit-address"));
  if (editBtn) {
    editBtn.title = `Type a location${hintOf("nav.address")}`;
  }
}

async function showChildFoldersMenu(folderPath, anchorOrPoint) {
  try {
    const res = await call("list", {
      path: folderPath,
      showHidden: state.settings.showHidden,
    });
    const dirs = (res.entries ?? []).filter((e) => e.isDir).slice(0, 40);
    if (!dirs.length) {
      toast(
        `No subfolders inside "${baseName(folderPath, state.sep) || folderPath}".`,
        { kind: "info" },
      );
      return;
    }
    const items = dirs.map((d) => ({
      label: d.name,
      icon: "📂",
      checked: isInside(
        state.location.path || "",
        d.path,
        state.sep,
        state.sep === "\\",
      ),
      action: () => goTo(d.path),
    }));
    showMenu(items, {
      ...(anchorOrPoint instanceof Element
        ? { anchor: anchorOrPoint }
        : anchorOrPoint),
      label: `Subfolders of ${baseName(folderPath, state.sep) || folderPath}`,
    });
  } catch {
    toast("Couldn't list subfolders.", { kind: "error" });
  }
}

export function renderAddress() {
  const box = clear(crumbsEl());
  updateAddressButtons();
  if (inTrash()) {
    box.append(h("span", { class: "crumb current static" }, "🗑️ Recycle Bin"));
    return;
  }
  if (state.search) {
    box.append(
      h(
        "span",
        { class: "crumb current static" },
        `🔍 Search results for “${state.search.query}”`,
      ),
      h(
        "span",
        { class: "crumb-note" },
        ` in ${baseName(state.search.root, state.sep) || state.search.root}`,
      ),
    );
    return;
  }
  const parts = collapseCrumbs(splitPath(state.location.path, state.sep), 4);
  parts.forEach((c, i) => {
    const last = i === parts.length - 1;
    const label = c.root && state.sep === "/" ? "💻 Computer" : c.name;
    const el = h(
      "button",
      {
        type: "button",
        class: `crumb${last ? " current" : ""}`,
        title: c.path,
        "aria-current": last ? "page" : null,
        onclick: () => goTo(c.path),
        onauxclick: (e) => {
          if (e.button === 1) {
            e.preventDefault();
            void openNewTab(c.path);
          }
        },
        oncontextmenu: (e) => {
          e.preventDefault();
          e.stopPropagation();
          const parent = parentOf(c.path, state.sep);
          void showChildFoldersMenu(parent || c.path, {
            x: e.clientX,
            y: e.clientY,
          });
        },
      },
      label,
    );
    attachDropTarget(el, { getPath: () => c.path });
    box.append(el);
    if (!last) {
      const labelForSep =
        c.name && c.name !== "…"
          ? c.name
          : baseName(c.path, state.sep) || c.path;
      const sepEl = h(
        "button",
        {
          type: "button",
          class: "crumb-sep",
          title: `Browse folders inside ${labelForSep}`,
          "aria-label": `Browse folders inside ${labelForSep}`,
          onclick: (e) => {
            e.stopPropagation();
            void showChildFoldersMenu(c.path, sepEl);
          },
        },
        "›",
      );
      box.append(sepEl);
    }
  });
}

/** @type {ReturnType<typeof setTimeout> | number} */
let hideAddrTimer = 0;

function showAddressEditor() {
  if (inTrash() || state.search) return;
  clearTimeout(hideAddrTimer);
  const input = addressInput();
  crumbsEl().hidden = true;
  input.hidden = false;
  input.value = state.location.path;
  input.focus();
  input.select();
}

function hideAddressEditor() {
  clearTimeout(hideAddrTimer);
  addressInput().hidden = true;
  crumbsEl().hidden = false;
}

export const editAddress = showAddressEditor;

async function goToTyped(text) {
  try {
    const r = await call("typedpath", {
      text,
      cwd: state.location.path || state.home,
    });
    if (!r.exists) return toast(`"${text}" doesn't exist.`, { kind: "error" });
    if (r.isDir) await goTo(r.path);
    else await goTo(parentOf(r.path, state.sep) ?? r.path, { select: r.path });
  } catch (err) {
    toast(err instanceof ApiError ? err.message : "That isn't a location.", {
      kind: "error",
    });
  }
}

export function wireAddress() {
  const input = addressInput();
  $("#crumbs").addEventListener("click", (e) => {
    if (e.target === $("#crumbs")) showAddressEditor();
  });
  input.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") {
      e.preventDefault();
      const value = input.value;
      hideAddressEditor();
      goToTyped(value);
      /** @type {HTMLElement | null} */ ($("#list"))?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      hideAddressEditor();
      /** @type {HTMLElement | null} */ ($("#list"))?.focus();
    }
  });
  input.addEventListener("blur", () => {
    clearTimeout(hideAddrTimer);
    hideAddrTimer = setTimeout(hideAddressEditor, 120);
  });
  const editAddrBtn = $("#edit-address");
  editAddrBtn?.addEventListener("mousedown", (e) => {
    if (!addressInput().hidden) e.preventDefault();
  });
  editAddrBtn?.addEventListener("click", () => {
    if (!addressInput().hidden) {
      hideAddressEditor();
      /** @type {HTMLElement | null} */ ($("#list"))?.focus();
    } else {
      showAddressEditor();
    }
  });
  $("#pin-folder")?.addEventListener("click", () => {
    if (!inTrash() && state.location.path)
      void ops.toggleFavorite(state.location.path);
  });
  const copyAddrBtn = $("#copy-address");
  copyAddrBtn?.addEventListener("click", async () => {
    if (!inTrash() && state.location.path) {
      await ops.copyPathOf([{ path: state.location.path }]);
      flashCopyButton(copyAddrBtn);
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------------------------------------------

export function focusSearch() {
  const input = /** @type {HTMLInputElement | null} */ ($("#search"));
  if (!input || input.disabled) return;
  input.focus();
  input.select();
}

export function updateSearchBox() {
  const input = /** @type {HTMLInputElement | null} */ ($("#search"));
  if (!input) return;
  input.disabled = inTrash();
  const name = inTrash()
    ? ""
    : baseName(state.search?.root ?? state.location.path ?? "", state.sep) ||
      "this computer";
  input.placeholder = inTrash()
    ? "Search isn't available here"
    : `Search in ${name}`;
  input.setAttribute("aria-label", input.placeholder);
  input.title = input.placeholder;
  if (!state.search && document.activeElement !== input) input.value = "";
}

export function wireSearch() {
  const input = /** @type {HTMLInputElement | null} */ ($("#search"));
  if (!input) return;
  input.addEventListener("keydown", async (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (!input.value.trim()) return clearSearch();
      await runSearch(input.value);
      /** @type {HTMLElement | null} */ ($("#list"))?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      input.value = "";
      clearSearch();
      /** @type {HTMLElement | null} */ ($("#list"))?.focus();
    }
  });
  $("#search-go")?.addEventListener("click", () =>
    input.value.trim() ? runSearch(input.value) : input.focus(),
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Banner (search, Recycle Bin and big-folder notes)
// ---------------------------------------------------------------------------------------------------------------

export function renderBanner() {
  const banner = /** @type {HTMLElement | null} */ ($("#banner"));
  clear(banner);
  let content = null;
  if (state.search) {
    const s = state.search;
    const notes = [];
    if (s.truncated)
      notes.push("The search stopped early. Try a more specific name.");
    if (s.skipped)
      notes.push(`${plural(s.skipped, "folder")} couldn't be read.`);
    content = [
      h(
        "span",
        {},
        `${plural(s.entries.length, "match", "matches")} for “${s.query}”. ${notes.join(" ")}`,
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn",
          title: "Exit search results and return to the folder",
          onclick: clearSearch,
        },
        "Clear search",
      ),
    ];
  } else if (inTrash()) {
    const totalBytes = (state.trashItems ?? []).reduce(
      (sum, it) => sum + (Number(it.size) || 0),
      0,
    );
    const selCount = selectedEntries(left).length;
    const summaryPrefix = state.trashCount
      ? `${plural(state.trashCount, "item")} (${formatSize(totalBytes)}) in the Recycle Bin. `
      : "";
    content = [
      h(
        "span",
        {},
        `${summaryPrefix}Deleted items stay here until you empty the Recycle Bin. Select an item and press Restore to get it back.`,
      ),
      state.trashCount
        ? h(
            "div",
            { class: "banner-actions" },
            selCount > 0
              ? h(
                  "button",
                  {
                    type: "button",
                    class: "btn primary",
                    title:
                      "Restore the selected items back to their original folders",
                    onclick: () => {
                      setActivePane("left");
                      void ops.restoreFromBin();
                    },
                  },
                  selCount > 1
                    ? `↩ Restore selected (${selCount})`
                    : "↩ Restore selected",
                )
              : null,
            h(
              "button",
              {
                type: "button",
                class: "btn",
                title: "Permanently delete all items in the Recycle Bin",
                onclick: ops.emptyBin,
              },
              "Empty Recycle Bin",
            ),
          )
        : null,
    ];
  } else if (state.truncated) {
    content = [
      h(
        "span",
        {},
        `This folder has ${state.total.toLocaleString()} items. Only the first 50,000 are listed.`,
      ),
    ];
  }
  banner.hidden = !content;
  if (content) banner.append(...content.filter(Boolean));
}

export function wireToolbar() {
  buildToolbar();
  wireAddress();
  wireSearch();
  initLiveWatchGit();
  const vbOllama = $("#viewbar-ollama");
  if (vbOllama) {
    vbOllama.addEventListener("click", () => {
      openPower("ollama");
    });
  }
  const vbBionic = $("#viewbar-bionic");
  if (vbBionic) {
    vbBionic.addEventListener("click", () => {
      openPower("bionic");
    });
  }
  const vbPhonon = /** @type {HTMLElement | null} */ ($("#viewbar-phonon"));
  if (vbPhonon) {
    if (!isPhononSupported()) {
      vbPhonon.hidden = true;
      vbPhonon.remove();
    } else {
      vbPhonon.addEventListener("click", () => {
        const readable = selectedEntries().filter(
          (e) => !e.isDir && canReadWithPhonon(e),
        );
        openPower(
          "phonon",
          readable.length ? { paths: readable.map((e) => e.path) } : undefined,
        );
      });
    }
  }
  const vbTranscribe = $("#viewbar-transcribe");
  if (vbTranscribe) {
    vbTranscribe.addEventListener("click", () => {
      const media = selectedEntries().filter(
        (e) => !e.isDir && canTranscribeWithAi(e),
      );
      openPower(
        "transcribe",
        media.length ? { paths: media.map((e) => e.path) } : undefined,
      );
    });
  }
  const refreshAll = () => {
    if (inTrash()) renderBanner();
    updateToolbar();
  };
  on("selection", refreshAll);
  on("pane", refreshAll);
  on("right-view", refreshAll);
  on("clipboard", refreshAll);
  on("undo", refreshAll);
  on("settings", refreshAll);
  on("terminal", refreshAll);
  on("power", refreshAll);
  on("busy", refreshAll);
  on("view", () => {
    renderAddress();
    renderBanner();
    updateSearchBox();
    updateToolbar();
  });
  on("places", () => {
    renderBanner();
    updateToolbar();
  });
  window.addEventListener("contextmenu", (e) => {
    if (
      e.target instanceof Element &&
      e.target.closest("#toolbar, #addressbar")
    )
      e.preventDefault();
  });
}
