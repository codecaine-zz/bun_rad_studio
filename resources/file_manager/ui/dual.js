// The Dual view's second pane. It is a second copy of the normal file list, not a lighter one: it has its own folder,
// history, breadcrumbs, editable address input, search box, selection and column headings, and it is drawn, selected,
// renamed, dragged, sorted, jumped through by typing and right-clicked by the same code as the left list.
import { ApiError, call } from "./api.js";
import { attachDropTarget } from "./dnd.js";
import {
  configureDualTabs,
  initDualTabs,
  openNewRightTab,
  renderDualTabs,
  resetDualTabs,
  syncActiveRightTab,
  wireDualTabbarEvents,
} from "./dualTabs.js";
import { actionFor } from "./keymap.js";
import { $, clear, h } from "./dom.js";
import {
  isRenaming,
  makeListHead,
  renderList,
  syncSelection,
  wirePane,
  wirePaneExtras,
} from "./list.js";
import { menuIsOpen, showMenu, toast } from "./menus.js";
import { applyCachedFolderSizes, goTo, goUpIn, saveSettings } from "./nav.js";
import {
  copyPathOf,
  isFavorite,
  toggleFavorite,
  transferInto,
  trashSelection,
} from "./ops.js";
import {
  hooks,
  isFolderView,
  left,
  paneOf,
  right,
  setActivePane,
  sideNow,
} from "./pane.js";
import { selectedEntries } from "./selection.js";
import { emit, on, state } from "./state.js";
import { openNewTab } from "./tabs.js";
import {
  baseName,
  collapseCrumbs,
  isInside,
  parentOf,
  samePath,
  splitPath,
} from "./util.js";

export { openNewRightTab };

let built = false;
/** @type {Document | null} */
let builtDoc = null;
let loadNumber = 0;
let loading = 0;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let refreshTimer;
const rightHistory = [];
const rightFuture = [];
const dualCopyTimers = new WeakMap();

function resetRightPaneForNewDoc() {
  clearTimeout(refreshTimer);
  loadNumber++;
  rightHistory.length = 0;
  rightFuture.length = 0;
  right.location = { kind: "folder", path: "" };
  right.entries = [];
  right.total = 0;
  right.selection = new Set();
  right.focusKey = null;
  right.anchorKey = null;
  right.shown = 0;
  right.search = null;
  setActivePane("left");
  resetDualTabs();
  built = false;
  builtDoc = typeof document !== "undefined" ? document : null;
}

function flashDualCopyButton(btn) {
  if (!btn) return;
  const prev = dualCopyTimers.get(btn);
  if (prev) clearTimeout(prev.timer);
  const orig = prev ? prev.orig : btn.textContent || "📋";
  btn.textContent = "✓";
  btn.classList.add("copied");
  const timer = setTimeout(() => {
    btn.textContent = orig;
    btn.classList.remove("copied");
    dualCopyTimers.delete(btn);
  }, 1200);
  dualCopyTimers.set(btn, { timer, orig });
}

const mod = () => (state.platform === "darwin" ? "⌘" : "Ctrl+");
const byId = (id) => document.getElementById(id);
const leftFolder = () => (isFolderView(left) ? left.location.path : "");
/** "left" (the normal file list) or "right" (this pane): which one F5, F6 and the keys act on. */
export const dualActivePane = () => sideNow();

function applyActive() {
  const app = byId("app");
  if (app) app.dataset.dualActive = sideNow();
}

// ---------------------------------------------------------------------------------------------------------------
// Loading and drawing
// ---------------------------------------------------------------------------------------------------------------

/**
 * Opens `path` in the right pane. Resolves true when it worked; a problem is explained and leaves the old folder.
 * `keep` keeps the selection (for a refresh of the same folder); `select` selects one item after opening.
 */
export async function loadRight(
  path,
  { keep = false, select = null, push = true } = {},
) {
  clearTimeout(refreshTimer);
  const mine = ++loadNumber;
  loading++;
  try {
    const res = await call("list", {
      path,
      showHidden: state.settings.showHidden,
    });
    if (mine !== loadNumber) return false;
    const prevPath = right.location.path;
    const moved = res.path !== prevPath;
    if (push && moved && prevPath) {
      if (rightHistory.at(-1) !== prevPath) rightHistory.push(prevPath);
      if (rightHistory.length > 100) rightHistory.shift();
      rightFuture.length = 0;
    }
    right.location = { kind: "folder", path: res.path };
    applyCachedFolderSizes(res.entries);
    right.entries = res.entries;
    right.total = res.total;
    right.search = null;
    const searchInput = /** @type {HTMLInputElement | null} */ (
      byId("dual-search")
    );
    if (searchInput && moved) searchInput.value = "";
    if (select) right.selection = new Set([select]);
    else if (keep && !moved)
      right.selection = new Set(
        [...right.selection].filter((k) =>
          res.entries.some((e) => e.path === k),
        ),
      );
    else right.selection = new Set();
    if (select) right.focusKey = select;
    else if (!right.selection.has(right.focusKey)) right.focusKey = null;
    right.anchorKey = select ?? null;
    if (moved || !keep) right.shown = 0;
    if (moved && state.settings.dualPath !== res.path)
      saveSettings({ dualPath: res.path }).catch(() => {});
    syncActiveRightTab(res.path, rightHistory, rightFuture);
    drawRight();
    return true;
  } catch (err) {
    if (mine === loadNumber)
      toast(
        err instanceof ApiError
          ? err.message
          : "That folder couldn't be opened.",
        { kind: "error" },
      );
    return false;
  } finally {
    loading--;
  }
}

hooks.loadRight = loadRight;
hooks.goRightBack = () => goRightBack();
hooks.goRightForward = () => goRightForward();
hooks.canGoRightBack = () => rightHistory.length > 0;
hooks.canGoRightForward = () => rightFuture.length > 0;

configureDualTabs({
  loadFolder: loadRight,
  getHistory: () => ({ history: rightHistory, future: rightFuture }),
  setHistory: (history, future) => {
    rightHistory.length = 0;
    rightHistory.push(...history);
    rightFuture.length = 0;
    rightFuture.push(...future);
  },
});

export async function goRightBack() {
  const target = rightHistory.pop();
  if (!target) return false;
  if (right.location.path) rightFuture.push(right.location.path);
  return await loadRight(target, { push: false });
}

export async function goRightForward() {
  const target = rightFuture.pop();
  if (!target) return false;
  if (right.location.path) rightHistory.push(right.location.path);
  return await loadRight(target, { push: false });
}

/** Exchanges the folders open in the left and right panes. */
export async function swapDualPanes() {
  const lPath = leftFolder();
  const rPath = right.location.path;
  if (!lPath || !rPath) {
    toast("Open a folder in both panes first to swap them.", { kind: "info" });
    return false;
  }
  if (samePath(lPath, rPath, state.sep === "\\")) {
    toast("Both panes are already showing the same folder.", { kind: "info" });
    return false;
  }
  await Promise.all([goTo(rPath), loadRight(lPath)]);
  toast("Swapped left and right pane folders.", { kind: "success" });
  return true;
}

export async function runRightSearch(query, { keep = false } = {}) {
  const text = String(query ?? "").trim();
  if (!text) {
    if (!right.search) return false;
    right.search = null;
    right.shown = 0;
    drawRight();
    return true;
  }
  if (!right.location.path) return false;
  const mine = ++loadNumber;
  try {
    const res = await call("search", {
      path: right.location.path,
      query: text,
      showHidden: state.settings.showHidden,
    });
    if (mine !== loadNumber) return false;
    right.search = {
      query: text,
      root: right.location.path,
      entries: res.entries,
      truncated: res.truncated,
      skipped: res.skipped,
    };
    right.shown = 0;
    if (keep) {
      right.selection = new Set(
        [...right.selection].filter((k) =>
          res.entries.some((e) => e.path === k),
        ),
      );
      if (!right.selection.has(right.focusKey)) right.focusKey = null;
    } else {
      right.selection = new Set();
      right.focusKey = null;
    }
    drawRight();
    return true;
  } catch (err) {
    toast(
      err instanceof ApiError
        ? err.message
        : "Search failed in the right pane.",
      { kind: "error" },
    );
    return false;
  }
}

function drawRight() {
  renderList(right);
  renderCrumbs();
  syncButtons();
  emit("right-view");
}

/** @type {ReturnType<typeof setTimeout> | undefined} */
let hideRightAddrTimer;

export function openRightAddressEdit() {
  clearTimeout(hideRightAddrTimer);
  const crumbs = byId("dual-crumbs");
  const input = /** @type {HTMLInputElement | null} */ (
    byId("dual-address-input")
  );
  if (!crumbs || !input) return;
  crumbs.hidden = true;
  input.hidden = false;
  input.value = right.location.path || state.home || "";
  input.focus();
  input.select();
}

export function focusRightSearch() {
  const s = /** @type {HTMLInputElement | null} */ (byId("dual-search"));
  if (!s) return;
  s.focus();
  s.select();
}

function closeRightAddressEdit() {
  clearTimeout(hideRightAddrTimer);
  const crumbs = byId("dual-crumbs");
  const input = byId("dual-address-input");
  if (!crumbs || !input) return;
  input.hidden = true;
  crumbs.hidden = false;
}

async function submitRightAddress() {
  const input = /** @type {HTMLInputElement | null} */ (
    byId("dual-address-input")
  );
  if (!input) return;
  const raw = input.value.trim();
  closeRightAddressEdit();
  if (!raw) return;
  try {
    const r = await call("typedpath", {
      text: raw,
      cwd: right.location.path || state.home,
    });
    if (!r.exists)
      return toast(`There is no folder at ${r.path}.`, { kind: "error" });
    if (r.isDir) await loadRight(r.path);
    else
      await loadRight(parentOf(r.path, state.sep) ?? r.path, {
        select: r.path,
      });
  } catch (err) {
    toast(
      err instanceof ApiError ? err.message : "Couldn't open that location.",
      { kind: "error" },
    );
  }
}

async function showRightCrumbSiblings(parentPath, currentChildPath, anchor) {
  try {
    const res = await call("list", {
      path: parentPath,
      showHidden: state.settings.showHidden,
    });
    const folders = (res.entries ?? []).filter((e) => e.isDir).slice(0, 30);
    if (!folders.length) return toast("No subfolders inside that location.");
    showMenu(
      folders.map((f) => ({
        label: f.name,
        icon: "📁",
        checked:
          samePath(f.path, currentChildPath, state.sep === "\\") ||
          isInside(
            right.location.path || "",
            f.path,
            state.sep,
            state.sep === "\\",
          ),
        action: () => loadRight(f.path),
      })),
      { anchor, label: "Subfolders" },
    );
  } catch {
    toast("Couldn't list subfolders for that path.", { kind: "error" });
  }
}

function renderCrumbs() {
  const box = byId("dual-crumbs");
  if (!box) return;
  clear(box);
  const parts = collapseCrumbs(splitPath(right.location.path, state.sep), 3);
  parts.forEach((c, i) => {
    const last = i === parts.length - 1;
    const el = h(
      "button",
      {
        type: "button",
        class: `crumb${last ? " current" : ""}`,
        title: c.path,
        "aria-current": last ? "page" : null,
        onclick: () => loadRight(c.path),
        onauxclick: (e) => {
          if (e.button === 1) {
            e.preventDefault();
            void openNewTab(c.path);
          }
        },
        oncontextmenu: (e) => {
          e.preventDefault();
          e.stopPropagation();
          showMenu(
            [
              {
                label: "Open in right pane",
                icon: "📂",
                action: () => loadRight(c.path),
              },
              {
                label: isFavorite(c.path)
                  ? "Remove from Favorites"
                  : "Add to Favorites",
                icon: "⭐",
                action: () => toggleFavorite(c.path),
              },
              {
                label: "Copy path",
                icon: "🔗",
                action: () => copyPathOf([{ path: c.path }]),
              },
            ],
            { x: e.clientX, y: e.clientY, label: c.name },
          );
        },
      },
      c.root && state.sep === "/" ? "💻 Computer" : c.name,
    );
    attachDropTarget(el, { getPath: () => c.path });
    box.append(el);
    if (!last) {
      const nextPart = parts[i + 1];
      const sepName =
        c.name && c.name !== "…"
          ? c.name
          : baseName(c.path, state.sep) || c.path;
      const sepBtn = h(
        "button",
        {
          type: "button",
          class: "crumb-sep",
          title: `Show folders inside ${sepName}`,
          "aria-label": `Show folders inside ${sepName}`,
          onclick: (e) => {
            e.stopPropagation();
            showRightCrumbSiblings(c.path, nextPart?.path ?? "", sepBtn);
          },
        },
        "›",
      );
      box.append(sepBtn);
    }
  });
  const back = /** @type {HTMLButtonElement | null} */ (byId("dual-back"));
  if (back) back.disabled = rightHistory.length === 0;
  const fwd = /** @type {HTMLButtonElement | null} */ (byId("dual-forward"));
  if (fwd) fwd.disabled = rightFuture.length === 0;
  const up = /** @type {HTMLButtonElement | null} */ (byId("dual-up"));
  if (up) up.disabled = !parentOf(right.location.path, state.sep);
}

/** The buttons under the right pane: which ones make sense for what is selected on each side. */
function syncButtons() {
  if (!built || !byId("dual-copy-left")) return;
  const chosen = selectedEntries(right).length;
  const leftChosen = selectedEntries(left).length;
  for (const id of ["dual-copy-left", "dual-move-left"]) {
    const btn = /** @type {HTMLButtonElement | null} */ (byId(id));
    if (btn) btn.disabled = !chosen || !leftFolder();
  }
  for (const id of ["dual-copy-right", "dual-move-right"]) {
    const btn = /** @type {HTMLButtonElement | null} */ (byId(id));
    if (btn) btn.disabled = !leftChosen || !right.location.path;
  }
  const trash = /** @type {HTMLButtonElement | null} */ (byId("dual-trash"));
  if (trash) {
    trash.disabled = !chosen;
    trash.title =
      state.settings.deleteTo === "graveyard"
        ? "Bury what is selected here in the Rip graveyard (Delete). You can undo this."
        : "Move what is selected here to the Recycle Bin (Delete). You can undo this.";
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Copy and move between the panes
// ---------------------------------------------------------------------------------------------------------------

/** Takes the selection of one pane to the folder of the other. `from` is "left" or "right". */
export async function transferBetween(from, mode) {
  const dest = from === "left" ? right.location.path : leftFolder();
  const pane = paneOf(from);
  const sources = selectedEntries(pane).map((e) => e.path);
  if (!dest)
    return toast(
      from === "left"
        ? "The right pane has no folder open yet."
        : "Open a folder in the left pane first. Search results and the Recycle Bin can't receive files.",
    );
  if (!sources.length)
    return toast(`Select something in the ${from} pane first.`);
  await transferInto(dest, sources, mode, pane);
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    if (
      typeof document === "undefined" ||
      state.workspace !== "dual" ||
      !right.location.path ||
      loading
    )
      return;
    // Never rebuild the list under someone who is typing a new name.
    if (isRenaming(right)) return scheduleRefresh();
    if (right.search?.query) {
      runRightSearch(right.search.query, { keep: true });
    } else {
      loadRight(right.location.path, { keep: true });
    }
  }, 150);
}

// ---------------------------------------------------------------------------------------------------------------
// Building the pane
// ---------------------------------------------------------------------------------------------------------------

function actionButton(id, icon, label, tip, run) {
  return h(
    "button",
    { type: "button", class: "dual-btn", id, title: tip, onclick: run },
    h("span", { "aria-hidden": "true" }, icon),
    h("span", { class: "dual-btn-label" }, label),
  );
}

function build() {
  const pane = $("#dual-pane");
  const addrInput = h("input", {
    id: "dual-address-input",
    type: "text",
    class: "address-input dual-address-input",
    title: "Type a folder location for the right pane and press Enter",
    "aria-label": "Type a folder location for the right pane and press Enter",
    spellcheck: "false",
    autocomplete: "off",
    hidden: true,
    onkeydown: (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Enter") {
        e.preventDefault();
        submitRightAddress();
        byId("dual-list")?.focus({ preventScroll: true });
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeRightAddressEdit();
        byId("dual-list")?.focus({ preventScroll: true });
      }
    },
    onblur: () => {
      clearTimeout(hideRightAddrTimer);
      hideRightAddrTimer = setTimeout(closeRightAddressEdit, 120);
    },
  });
  const searchInput = h("input", {
    id: "dual-search",
    type: "search",
    class: "search-input dual-search-input",
    placeholder: "Search right pane",
    title: "Search files and folders inside the right pane",
    "aria-label": "Search files and folders in the right pane",
    autocomplete: "off",
    spellcheck: "false",
    onkeydown: (e) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Enter") {
        e.preventDefault();
        runRightSearch(searchInput.value);
      } else if (e.key === "Escape" && searchInput.value) {
        e.preventDefault();
        searchInput.value = "";
        runRightSearch("");
      }
    },
    oninput: () => {
      if (!searchInput.value) runRightSearch("");
    },
  });
  const crumbsNav = h("nav", {
    id: "dual-crumbs",
    class: "dual-crumbs",
    "aria-label": "Where the right pane is",
    onclick: (e) => {
      if (e.target === crumbsNav) openRightAddressEdit();
    },
  });
  const tabbar = h("div", { id: "dual-tabbar", class: "dual-tabbar" });
  clear(pane).append(
    tabbar,
    h(
      "div",
      { class: "dual-head" },
      h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          id: "dual-back",
          title: "Go back to the previous folder in the right pane",
          "aria-label": "Back in the right pane",
          onclick: () => goRightBack(),
        },
        "←",
      ),
      h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          id: "dual-forward",
          title: "Go forward in the right pane",
          "aria-label": "Forward in the right pane",
          onclick: () => goRightForward(),
        },
        "→",
      ),
      h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          id: "dual-up",
          title: "Go up one folder in this pane",
          "aria-label": "Up one folder in the right pane",
          onclick: () => goUpIn(right),
        },
        "↑",
      ),
      crumbsNav,
      addrInput,
      h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          id: "dual-edit-address",
          title: "Type a folder location for the right pane",
          "aria-label": "Type a location in the right pane",
          onmousedown: (e) => {
            const inp = byId("dual-address-input");
            if (inp && !inp.hidden) e.preventDefault();
          },
          onclick: () => {
            const inp = byId("dual-address-input");
            if (inp && !inp.hidden) {
              closeRightAddressEdit();
              byId("dual-list")?.focus({ preventScroll: true });
            } else {
              openRightAddressEdit();
            }
          },
        },
        "✎",
      ),
      h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          id: "dual-copy-address",
          title: "Copy current right-pane folder path",
          "aria-label": "Copy right pane folder path",
          onclick: async (e) => {
            const btn = e.currentTarget;
            if (right.location.path) {
              await copyPathOf([{ path: right.location.path }]);
              flashDualCopyButton(btn);
            }
          },
        },
        "📋",
      ),
      h(
        "div",
        { class: "search dual-search-wrap", role: "search" },
        searchInput,
        h(
          "button",
          {
            type: "button",
            class: "icon-btn",
            id: "dual-search-go",
            title: "Search the right pane",
            "aria-label": "Search the right pane",
            onclick: () => runRightSearch(searchInput.value),
          },
          "🔍",
        ),
      ),
      h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          id: "dual-same",
          title: "Show the folder from the left pane here too",
          "aria-label": "Show the left folder in this pane",
          onclick: () => leftFolder() && loadRight(leftFolder()),
        },
        "⇄",
      ),
      h(
        "button",
        {
          type: "button",
          class: "icon-btn",
          id: "dual-swap",
          title: "Swap the left and right pane folders",
          "aria-label": "Swap left and right pane folders",
          onclick: () => swapDualPanes(),
        },
        "⇌",
      ),
    ),
    makeListHead(right.ids.head),
    h(
      "div",
      { class: "dual-listwrap", id: right.ids.wrap },
      h("div", {
        id: right.ids.list,
        class: "view-details",
        role: "listbox",
        tabindex: "0",
        "aria-multiselectable": "true",
        "aria-label": "Files and folders in the right pane",
      }),
      h("div", { id: right.ids.empty, class: "empty", hidden: true }),
    ),
    h(
      "div",
      { class: "dual-foot" },
      h("span", { id: right.ids.status, class: "dual-status" }),
      h(
        "span",
        {
          class: "dual-actions",
          role: "group",
          "aria-label": "Copy and move between the two panes",
        },
        actionButton(
          "dual-copy-right",
          "📋",
          "Copy →",
          `Copy what is selected on the left into this folder (${mod()}drag also copies). Same as F5 when the left side is active.`,
          () => transferBetween("left", "copy"),
        ),
        actionButton(
          "dual-move-right",
          "✂️",
          "Move →",
          "Move what is selected on the left into this folder. Same as F6 when the left side is active.",
          () => transferBetween("left", "move"),
        ),
        actionButton(
          "dual-copy-left",
          "📋",
          "← Copy",
          "Copy what is selected here into the folder on the left. Same as F5 when this side is active.",
          () => transferBetween("right", "copy"),
        ),
        actionButton(
          "dual-move-left",
          "✂️",
          "← Move",
          "Move what is selected here into the folder on the left. Same as F6 when this side is active.",
          () => transferBetween("right", "move"),
        ),
        actionButton(
          "dual-trash",
          "🗑️",
          "Delete",
          "Move what is selected here to the Recycle Bin (Delete). You can undo this.",
          () => {
            setActivePane("right");
            trashSelection();
          },
        ),
      ),
    ),
  );
  wirePane(right);
  wirePaneExtras(right);
  wireDualTabbarEvents(tabbar);
  renderDualTabs();

  const list = byId(right.ids.list);
  list.addEventListener("focusin", () => setActivePane("right"));
  $("#list").addEventListener("focusin", () => setActivePane("left"));
  $("#main").addEventListener("pointerdown", () => setActivePane("left"));
  pane.addEventListener("pointerdown", () => setActivePane("right"));
  built = true;
  builtDoc = typeof document !== "undefined" ? document : null;
}

/** Called each time the Dual view is shown: builds the pane the first time, then freshens its folder. */
export function enterDual() {
  if (builtDoc && typeof document !== "undefined" && document !== builtDoc) {
    resetRightPaneForNewDoc();
  }
  if (!built || !byId(right.ids.list)) build();
  applyActive();
  syncButtons();
  if (right.location.path) {
    renderDualTabs();
    loadRight(right.location.path, { keep: true });
  } else {
    const startPath = initDualTabs(state.settings.dualPath || state.home);
    renderDualTabs();
    loadRight(startPath || state.home).then(
      (ok) => ok || loadRight(state.home),
    );
  }
}

/** F5 and F6 copy and move to the other pane, Tab switches panes, and the right pane follows changes made elsewhere. */
export function wireDual() {
  resetRightPaneForNewDoc();
  const pageDoc = typeof document !== "undefined" ? document : null;
  const sameDoc = () =>
    !pageDoc || (typeof document !== "undefined" && document === pageDoc);
  const live = () => sameDoc() && state.workspace === "dual" && built;
  on(
    "view",
    () =>
      sameDoc() &&
      state.workspace === "dual" &&
      right.location.path &&
      scheduleRefresh(),
  );
  on("selection", () => {
    if (!live()) return;
    syncSelection(right);
    syncButtons();
  });
  on("pane", () => {
    applyActive();
    syncButtons();
  });
  on("clipboard", () => live() && renderList(right));
  on("dual-transfer", (mode) => live() && transferBetween(sideNow(), mode));
  on("dual-search-clear", () => {
    const s = /** @type {HTMLInputElement | null} */ (byId("dual-search"));
    if (s) s.value = "";
    runRightSearch("");
  });
  on("settings", (change) => {
    const keys = Object.keys(change ?? {});
    if (!live()) return;
    if (
      keys.some((k) =>
        [
          "view",
          "sortBy",
          "sortDir",
          "foldersFirst",
          "columns",
          "groupBy",
          "tags",
          "notes",
        ].includes(k),
      )
    )
      renderList(right);
    if (keys.includes("deleteTo")) syncButtons();
  });
  document.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (
      !live() ||
      e.defaultPrevented ||
      menuIsOpen() ||
      document.querySelector(".modal-backdrop")
    )
      return;
    const t = e.target instanceof Element ? e.target : null;
    if (
      !t ||
      t.closest("#terminal-panel") ||
      t.matches("input, textarea, select")
    )
      return;
    const onList = t.id === "list" || t.id === "dual-list";
    if (
      e.key === "Tab" &&
      !e.shiftKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      onList
    ) {
      e.preventDefault();
      byId(t.id === "list" ? "dual-list" : "list")?.focus();
    } else {
      const act = actionFor(e, ["dual.copy", "dual.move"]);
      if (!act) return;
      e.preventDefault();
      transferBetween(sideNow(), act === "dual.copy" ? "copy" : "move");
    }
  });
}
