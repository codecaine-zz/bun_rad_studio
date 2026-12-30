// Keyboard shortcuts. They work whenever you are not typing in a text box and no dialog or menu is open.
import { codeHasUnsaved, openFolderInCode, openInCode } from "./toolCatalog.js";
import { looksLikeText } from "./codeLang.js";
import { showBackgroundMenu, showEntryMenu } from "./contextmenu.js";
import { confirmBox } from "./dialogs.js";
import { showFavoritesMenu } from "./favorites.js";
import { showHelp, showProperties, showSettings } from "./extras.js";
import { showMoreInfo } from "./fileinfo.js";
import { copyFileUrls, copyTerminalPaths } from "./fileurl.js";
import { focusPowerFilter, openPower, togglePowerExpanded } from "./power.js";
import { menuIsOpen, toast } from "./menus.js";
import { openQuickLook, quickLookIsOpen } from "./quicklook.js";
import {
  calculateFolderSizes,
  canGoUpIn,
  clearSearch,
  goBack,
  goForward,
  goToIn,
  goUpIn,
  refresh,
  saveSettings,
  visibleEntries,
} from "./nav.js";
import { showOpenWith } from "./openwith.js";
import { showOperationHistory } from "./opHistory.js";
import * as ops from "./ops.js";
import { showRecentsMenu } from "./recents.js";
import {
  clearSelection,
  focusIndex,
  focusedIndex,
  invertSelection,
  selectAll,
  selectedEntries,
  toggleKey,
} from "./selection.js";
import { showShortcutsDialog } from "./shortcutsDialog.js";
import { editAddress, focusSearch } from "./toolbar.js";
import { showToolsDialog } from "./tools.js";
import { iconsPerLine, isRenaming, spatialVerticalTarget } from "./list.js";
import { activePane, currentPath } from "./pane.js";
import { emit, state } from "./state.js";
import { actionFor } from "./keymap.js";
import { isModifier, typeaheadFind } from "./util.js";
import {
  closeTab,
  cycleTab,
  duplicateTab,
  openNewTab,
  reopenClosedTab,
} from "./tabs.js";
import { lockSelection } from "./vault.js";
import {
  focusRightSearch,
  goRightBack,
  goRightForward,
  openRightAddressEdit,
} from "./dual.js";

/** On Windows and Linux, Backspace goes up a folder. Someone on a Mac keyboard pressed their Delete key: say once how to change it. */
function hintBackspace(action, key) {
  if (
    action !== "nav.up" ||
    key !== "Backspace" ||
    state.platform === "darwin" ||
    state.settings.backspaceDeletes
  )
    return;
  try {
    if (localStorage.getItem("fm_backspace_hint")) return;
    localStorage.setItem("fm_backspace_hint", "1");
  } catch {
    /* no storage: the hint just shows every time */
  }
  toast(
    "Backspace goes up one folder. On a Mac keyboard, the Delete key is Backspace: turn on “My keyboard's Delete key is Backspace” in Settings to delete with it.",
    { kind: "info", timeout: 9000 },
  );
}

let typed = "";
/** @type {ReturnType<typeof setTimeout> | number} */
let typedTimer = 0;

function pageSize() {
  const pane = activePane();
  const list = document.getElementById(pane.ids.list);
  const row = /** @type {HTMLElement | null} */ (list.querySelector(".row"));
  if (!row) return 10;
  const lines = Math.max(
    1,
    Math.floor(
      list.parentElement.clientHeight / Math.max(20, row.offsetHeight),
    ),
  );
  return lines * iconsPerLine(pane);
}

function openFocused() {
  const pane = activePane();
  const entries = visibleEntries(pane);
  const focused =
    entries.find((e) => e.path === pane.focusKey) ?? selectedEntries()[0];
  if (!focused) return;
  const selected = selectedEntries();
  if (
    selected.length > 1 &&
    selected.every((e) => !e.isDir) &&
    selected.length <= 5
  ) {
    // Several pictures or videos open in one viewer (the arrow keys move between them) instead of replacing each other.
    const viewable = selected.filter((e) => ops.mediaOpensInManager(e));
    selected
      .filter((e) => !viewable.includes(e))
      .forEach((e) => ops.openEntry(e));
    if (viewable.length)
      ops.openEntry(viewable.includes(focused) ? focused : viewable[0]);
  } else ops.openEntry(focused);
}

function showMenuForSelection() {
  const pane = activePane();
  const items = selectedEntries();
  const list = document.getElementById(pane.ids.list);
  const row = pane.focusKey
    ? list.querySelector(`[data-key="${CSS.escape(pane.focusKey)}"]`)
    : null;
  const rect = (row ?? list).getBoundingClientRect();
  const point = { x: rect.left + 40, y: rect.top + Math.min(rect.height, 30) };
  if (items.length) showEntryMenu(items, point);
  else showBackgroundMenu(point);
}

function navigate(e, key) {
  const pane = activePane();
  const perLine = iconsPerLine(pane);
  const isGrid =
    state.settings.view === "icons" || state.settings.view === "list";
  const i = focusedIndex(pane);
  const count = visibleEntries(pane).length;
  const opts = {
    extend: e.shiftKey,
    keepSelection: isModifier(e, state.platform) && !e.shiftKey,
    pane,
  };
  let target = null;
  if (key === "ArrowDown")
    target = i < 0 ? 0 : spatialVerticalTarget(pane, i, 1);
  else if (key === "ArrowUp")
    target = i < 0 ? 0 : spatialVerticalTarget(pane, i, -1);
  else if (key === "ArrowRight" && (perLine > 1 || isGrid))
    target = i < 0 ? 0 : i + 1;
  else if (key === "ArrowLeft" && (perLine > 1 || isGrid))
    target = i < 0 ? 0 : i - 1;
  else if (key === "Home") target = 0;
  else if (key === "End") target = count - 1;
  else if (key === "PageDown") target = i < 0 ? 0 : i + pageSize();
  else if (key === "PageUp") target = i < 0 ? 0 : i - pageSize();
  if (target === null) return false;
  focusIndex(target, opts);
  return true;
}

/** Closes the window, but first asks when the Code editor has changes that aren't saved. */
let closing = false;
async function closeWindow() {
  if (state.settings.shortcutsCantClose) {
    toast(
      "Shortcut keys can't close this window (Settings → “Only close the window with its close button”). Use the window's close button.",
    );
    return;
  }
  if (closing) return;
  closing = true;
  try {
    if (
      codeHasUnsaved() &&
      !(await confirmBox({
        title: "Close with unsaved changes?",
        message:
          "Some files in the Code editor have changes that aren't saved. Closing now loses them.",
        confirmLabel: "Close anyway",
        cancelLabel: "Go back",
        danger: true,
      }))
    )
      return;
    /** @type {any} */ (window).closeApp();
  } finally {
    closing = false;
  }
}

/** Ctrl/Cmd+E: opens the chosen file (or folder, or the folder on screen) in the Code editor. */
function editInCode() {
  const picked = selectedEntries();
  const one = picked.length === 1 ? picked[0] : null;
  if (one && !one.isDir)
    return looksLikeText(one.name) ? openInCode(one.path) : ops.openEntry(one);
  if (one) return openFolderInCode(one.path);
  if (currentPath()) openFolderInCode(currentPath());
}

const PROPERTIES = () => {
  const items = selectedEntries();
  return void showProperties(
    items.length ? items.map((x) => x.path) : [currentPath()],
  );
};
const MORE_INFO = () => {
  const items = selectedEntries();
  return void showMoreInfo(
    items.length ? items.map((x) => x.path) : [currentPath()],
  );
};

/** What each changeable shortcut does. The keys come from the table in shortcuts.js (and the person's changes), not from here. */
const FILE_ACTIONS = {
  "app.help": () => showHelp(),
  "app.commandPalette": () => emit("command-palette", ""),
  "app.shortcuts": () => void showShortcutsDialog(),
  "app.activity": () => void showOperationHistory(),
  "nav.refresh": () => void refresh(),
  "file.rename": () => void ops.renameSelection(),
  "file.properties": PROPERTIES,
  "file.moreInfo": MORE_INFO,
  "app.settings": () => showSettings(),
  "app.themes": () => emit("theme-picker"),
  "app.randomTheme": () => emit("theme-random", { mode: "any" }),
  "app.randomFxTheme": () => emit("theme-random", { mode: "fx" }),
  "app.randomPlainTheme": () => emit("theme-random", { mode: "plain" }),
  "app.randomUltraTheme": () => emit("theme-random", { mode: "ultra" }),
  "app.toggleThemeFx": () => emit("theme-toggle-fx", {}),
  "app.expandTool": () => togglePowerExpanded(),
  "nav.findTool": () => openPower("find"),
  "nav.filterTools": () => focusPowerFilter(),
  "file.bury": () => void ops.burySelection(),
  "nav.back": () =>
    void (activePane().side === "left" ? goBack() : goRightBack()),
  "nav.forward": () =>
    void (activePane().side === "left" ? goForward() : goRightForward()),
  "nav.up": () => void (canGoUpIn(activePane()) ? goUpIn(activePane()) : null),
  "nav.home": () => void (state.home ? goToIn(activePane(), state.home) : null),
  "nav.address": () =>
    activePane().side === "right" ? openRightAddressEdit() : editAddress(),
  "nav.favorites": () => showFavoritesMenu({ x: 40, y: 90 }),
  "nav.recents": () =>
    showRecentsMenu(document.getElementById("tool-recent") ?? { x: 80, y: 90 }),
  "nav.newTab": () => void openNewTab(),
  "nav.duplicateTab": () => void duplicateTab(),
  "nav.closeTab": () => void closeTab(),
  "nav.reopenTab": () => void reopenClosedTab(),
  "file.editInCode": () => editInCode(),
  "nav.search": () =>
    activePane().side === "right" ? focusRightSearch() : focusSearch(),
  "nav.quickFilter": () => emit("focus-quick-filter"),
  "file.selectAll": () => selectAll(),
  "file.selectByPattern": () => emit("select-pattern-dialog"),
  "file.invertSelection": () => invertSelection(),
  "file.copy": () => ops.copySelection(),
  "file.cut": () => ops.cutSelection(),
  "file.paste": () => void ops.paste(),
  "file.duplicate": () => void ops.duplicateSelection(),
  "file.undo": () => void ops.undo(),
  "file.extract": () => void ops.extractSelection(),
  "file.zip": () => void ops.zipSelection(),
  "file.convert": () => void showToolsDialog(),
  "file.lock": () => void lockSelection(),
  "file.openWith": () => {
    const items = selectedEntries().filter((x) => !x.isDir);
    if (items.length) void showOpenWith(items);
    else
      toast("Select a file to choose which program opens it.", {
        kind: "info",
      });
  },
  "file.copyTerminalPaths": () => {
    const items = selectedEntries();
    const here = currentPath();
    if (items.length) void copyTerminalPaths(items);
    else if (here) void copyTerminalPaths([{ path: here }]);
  },
  "file.insertTerminalPaths": () => {
    const items = selectedEntries();
    const here = currentPath();
    if (items.length)
      emit(
        "terminal-insert-paths",
        items.map((x) => x.path),
      );
    else if (here) emit("terminal-insert-paths", [here]);
  },
  "file.openApp": () => {
    const items = selectedEntries().filter((x) => x.program);
    if (items.length) items.forEach((x) => void ops.openApplication(x));
    else
      toast("Select an application or program to open it.", { kind: "info" });
  },
  "file.copyPath": () => {
    const items = selectedEntries();
    const here = currentPath();
    if (items.length) void ops.copyPathOf(items);
    else if (here) void ops.copyPathOf([{ path: here }]);
  },
  "file.copyNames": () => {
    const items = selectedEntries();
    const here = currentPath();
    if (items.length) void ops.copyNamesOf(items);
    else if (here) void ops.copyNamesOf([{ path: here }]);
  },
  "file.copyFileUrl": () => {
    const items = selectedEntries();
    const here = currentPath();
    if (items.length) void copyFileUrls(items);
    else if (here) void copyFileUrls([{ path: here }]);
  },
  "file.reveal": () => {
    const items = selectedEntries();
    const target = items[0]?.path ?? currentPath();
    if (target) void ops.revealEntry({ path: target });
  },
  "file.toggleFavorite": () => {
    const items = selectedEntries();
    const folder =
      items.length === 1 && items[0].isDir ? items[0].path : currentPath();
    if (folder) void ops.toggleFavorite(folder);
  },
  "file.newFolder": () => void ops.newFolder(),
  "file.newFolderWithSelection": () => void ops.newFolderWithSelection(),
  "file.newDatedFolder": () => void ops.newDatedFolder(),
  "file.newFile": () => void ops.newFile(),
  "file.pasteTextAsFile": () => void ops.pasteTextAsFile(),
  "file.newDatedNote": () => void ops.newDatedNote(),
  "file.newSqlite": () => void ops.newSqlite(),
  "file.newTemplate": () => emit("new-template-dialog"),
  "file.deleteForever": () => void ops.deleteForever(),
  "file.trash": () => void ops.trashSelection(),
  "view.hidden": () =>
    void saveSettings({ showHidden: !state.settings.showHidden }),
  "view.folderSizes": () => void calculateFolderSizes(activePane()),
  "view.info": () => emit("toggle-info"),
  "view.details": () => void saveSettings({ view: "details" }),
  "view.list": () => void saveSettings({ view: "list" }),
  "view.icons": () => void saveSettings({ view: "icons" }),
};
/** Work wherever you are, even with a button focused. */
const EVERYWHERE = [
  "app.help",
  "app.commandPalette",
  "app.shortcuts",
  "nav.refresh",
  "file.rename",
  "file.properties",
  "file.moreInfo",
  "app.expandTool",
  "app.randomTheme",
  "app.randomFxTheme",
  "app.randomPlainTheme",
  "app.randomUltraTheme",
  "app.toggleThemeFx",
];
/** Also work inside the tools panel, the Home page and the other panes. */
const IN_PANES = [
  "app.commandPalette",
  "nav.findTool",
  "nav.filterTools",
  "app.settings",
  "app.shortcuts",
  "app.activity",
  "app.themes",
  "app.expandTool",
  "app.randomTheme",
  "app.randomFxTheme",
  "app.randomPlainTheme",
  "app.randomUltraTheme",
  "app.toggleThemeFx",
];
const IN_LISTS = Object.keys(FILE_ACTIONS).filter(
  (id) => !EVERYWHERE.includes(id),
);

export function wireKeys() {
  const win = /** @type {any} */ (window);
  if (typeof win.closeApp === "function") win.quitApp = closeWindow;
  document.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (
      e.defaultPrevented ||
      menuIsOpen() ||
      document.querySelector(".modal-backdrop") ||
      quickLookIsOpen() ||
      isRenaming()
    )
      return;
    const target = e.target;
    const typing =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement;
    if (typing) return;
    const mod = isModifier(e, state.platform);
    const key = e.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    const stop = () => e.preventDefault();

    // Closing the window (only where the desktop app gave the page a way to do that)
    if (
      mod &&
      (lower === "w" || lower === "q") &&
      typeof win.closeApp === "function"
    ) {
      stop();
      return void closeWindow();
    }
    if (
      e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      key === "Tab" &&
      state.tabs.length > 1
    ) {
      stop();
      return void cycleTab(e.shiftKey ? -1 : 1);
    }

    // Help, refresh, rename, properties (their keys can be changed in Settings)
    if (key === "?" && !mod) {
      stop();
      return showHelp();
    }
    const early = actionFor(e, EVERYWHERE);
    if (early) {
      stop();
      return void FILE_ACTIONS[early]();
    }

    // A focused button, tab or radio is used with Enter and Space, so leave those keys to it.
    if (
      (key === "Enter" || key === " ") &&
      target instanceof Element &&
      target.closest("button, [role=tab], [role=radio], a[href]")
    )
      return;
    // The other panes (tools, Home, the view switcher, the terminal) have their own keys; Dual pane controls still honor file/nav shortcuts.
    if (
      target instanceof Element &&
      target.closest(
        "#power-panel, #home, #viewbar, #splitter, #terminal-panel",
      )
    ) {
      const inPane = actionFor(e, IN_PANES);
      if (inPane) {
        stop();
        return void FILE_ACTIONS[inPane]();
      }
      return;
    }

    // Everything that can be given other keys in Settings (going places, changing things, the view). The order of the
    // table in shortcuts.js doesn't matter: no two actions may share a key, so at most one matches.
    const listAction = actionFor(e, IN_LISTS);
    if (listAction) {
      stop();
      hintBackspace(listAction, key);
      return void FILE_ACTIONS[listAction]();
    }

    if (
      target instanceof Element &&
      target.closest("#dual-pane") &&
      !target.closest("#dual-list")
    ) {
      return;
    }

    // Choosing and opening
    if (key === "Enter") {
      stop();
      return openFocused();
    }
    if (key === "Escape") {
      const pane = activePane();
      if (pane.search) {
        if (pane.side === "right") emit("dual-search-clear");
        else clearSearch();
      } else if (pane.selection.size > 0) {
        clearSelection();
      } else if (pane.side === "left" && state.quickFilter) {
        emit("quick-filter-clear");
      } else if (
        pane.side === "left" &&
        state.kindFilter &&
        state.kindFilter !== "all"
      ) {
        emit("kind-filter-clear");
      } else if (pane.side === "left" && state.tagFilter) {
        state.tagFilter = "";
        emit("view");
      } else if (state.clipboard?.mode === "cut") {
        state.clipboard = null;
        emit("clipboard");
        toast("Cut cancelled.", { timeout: 2000 });
      } else {
        clearSelection();
      }
      return;
    }
    if (
      key === "ContextMenu" ||
      (e.shiftKey && key === "F10") ||
      (mod && e.shiftKey && lower === "m")
    ) {
      stop();
      return showMenuForSelection();
    }
    if (key === " " && mod && activePane().focusKey) {
      stop();
      return toggleKey(activePane().focusKey);
    }
    if (key === " ") {
      stop();
      return openQuickLook();
    }

    // Moving through the list
    if (
      [
        "ArrowDown",
        "ArrowUp",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
        "PageDown",
        "PageUp",
      ].includes(key)
    ) {
      if (navigate(e, key)) stop();
      return;
    }

    // Typing a few letters jumps to the item with that name
    if (key.length === 1 && !mod && !e.altKey) {
      typed += key;
      clearTimeout(typedTimer);
      typedTimer = setTimeout(() => (typed = ""), 800);
      const pane = activePane();
      const hit = typeaheadFind(
        visibleEntries(pane),
        typed,
        focusedIndex(pane),
      );
      if (hit >= 0) focusIndex(hit);
      stop();
    }
  });
}
