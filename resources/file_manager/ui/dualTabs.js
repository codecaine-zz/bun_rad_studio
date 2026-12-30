// Independent folder tabs for the Dual view's right pane.
// Kept free of static imports from dual.js to prevent circular module dependencies.
import { attachDropTarget } from "./dnd.js";
import { activeIconPackStyle, clear, debounce, h, iconFor } from "./dom.js";
import { showMenu } from "./menus.js";
import { goTo, saveSettings } from "./nav.js";
import { right, setActivePane } from "./pane.js";
import { state } from "./state.js";
import { baseName } from "./util.js";

const MAX_DUAL_TABS = 24;

/**
 * @typedef {{
 *   id: number,
 *   path: string,
 *   history: string[],
 *   future: string[],
 *   selection: string[],
 *   focusKey: string | null,
 *   anchorKey: string | null,
 *   searchQuery: string,
 * }} DualTab
 */

/** @type {DualTab[]} */
let tabs = [];
let activeTabId = 0;
let nextTabSeq = 1;
let initialized = false;
let restoring = false;
let lastPersistedKey = "";
/** @type {Document | null} */
let mountedDoc = null;
let persistEpoch = 0;
let scheduledEpoch = 0;
/** @type {Document | null} */
let scheduledDoc = null;

function ensureCurrentDoc() {
  const curDoc = typeof document !== "undefined" ? document : null;
  if (mountedDoc && curDoc && curDoc !== mountedDoc) {
    resetDualTabs();
  }
  if (curDoc) mountedDoc = curDoc;
}

/**
 * @type {{
 *   loadFolder: ((path: string, opts?: { keep?: boolean, select?: string | null, push?: boolean }) => Promise<boolean>) | null,
 *   getHistory: (() => { history: string[], future: string[] }) | null,
 *   setHistory: ((history: string[], future: string[]) => void) | null,
 * }}
 */
const bridge = {
  loadFolder: null,
  getHistory: null,
  setHistory: null,
};

/**
 * Connects dual.js loader and history helpers without creating a circular import.
 * @param {Partial<typeof bridge>} handlers
 */
export function configureDualTabs(handlers) {
  if (handlers.loadFolder !== undefined)
    bridge.loadFolder = handlers.loadFolder;
  if (handlers.getHistory !== undefined)
    bridge.getHistory = handlers.getHistory;
  if (handlers.setHistory !== undefined)
    bridge.setHistory = handlers.setHistory;
}

const byId = (id) => document.getElementById(id);

/** @param {string} path */
function tabLabel(path) {
  return baseName(path || state.home || "", state.sep) || path || "Folder";
}

function serializeDualSessionTabs() {
  const dualSessionTabs = tabs
    .slice(0, MAX_DUAL_TABS)
    .filter((t) => Boolean(t.path))
    .map((t) => ({ kind: "folder", path: t.path }));
  const idx = tabs.findIndex((t) => t.id === activeTabId);
  const dualActiveTabIndex =
    dualSessionTabs.length > 0
      ? Math.max(0, Math.min(idx < 0 ? 0 : idx, dualSessionTabs.length - 1))
      : 0;
  return { dualSessionTabs, dualActiveTabIndex };
}

const persistDualTabs = debounce(() => {
  if (
    restoring ||
    typeof document === "undefined" ||
    scheduledEpoch !== persistEpoch ||
    (scheduledDoc && document !== scheduledDoc)
  ) {
    return;
  }
  const epoch = scheduledEpoch;
  const targetDoc = scheduledDoc;
  const payload = serializeDualSessionTabs();
  if (payload.dualSessionTabs.length === 0) return;
  const key = JSON.stringify(payload);
  if (key === lastPersistedKey) return;
  lastPersistedKey = key;
  const settings = /** @type {Record<string, any>} */ (state.settings);
  settings.dualSessionTabs = payload.dualSessionTabs;
  settings.dualActiveTabIndex = payload.dualActiveTabIndex;
  saveSettings(payload)
    .then((saved) => {
      if (
        typeof document === "undefined" ||
        epoch !== persistEpoch ||
        (targetDoc && document !== targetDoc) ||
        key !== lastPersistedKey
      ) {
        return;
      }
      const s = /** @type {Record<string, any>} */ (state.settings);
      if (!Array.isArray(saved?.dualSessionTabs)) {
        s.dualSessionTabs = payload.dualSessionTabs;
        s.dualActiveTabIndex = payload.dualActiveTabIndex;
      }
    })
    .catch(() => {
      if (
        typeof document === "undefined" ||
        epoch !== persistEpoch ||
        (targetDoc && document !== targetDoc) ||
        key !== lastPersistedKey
      ) {
        return;
      }
      const s = /** @type {Record<string, any>} */ (state.settings);
      s.dualSessionTabs = payload.dualSessionTabs;
      s.dualActiveTabIndex = payload.dualActiveTabIndex;
    });
}, 350);

function schedulePersist() {
  if (restoring) return;
  scheduledEpoch = persistEpoch;
  scheduledDoc = typeof document !== "undefined" ? document : null;
  persistDualTabs();
}

/** @param {string} [fallbackPath] */
function ensureTab(fallbackPath = "") {
  if (tabs.length > 0) return;
  const p =
    fallbackPath ||
    right.location.path ||
    state.settings.dualPath ||
    state.home ||
    "";
  const id = nextTabSeq++;
  tabs = [
    {
      id,
      path: p,
      history: [],
      future: [],
      selection: [],
      focusKey: null,
      anchorKey: null,
      searchQuery: "",
    },
  ];
  activeTabId = id;
}

function snapshotActiveTab() {
  const cur = tabs.find((t) => t.id === activeTabId);
  if (!cur) return;
  if (right.location.path) cur.path = right.location.path;
  if (bridge.getHistory) {
    const hState = bridge.getHistory();
    cur.history = [...hState.history];
    cur.future = [...hState.future];
  }
  cur.selection = [...right.selection];
  cur.focusKey = right.focusKey ?? null;
  cur.anchorKey = right.anchorKey ?? null;
  const searchEl = /** @type {HTMLInputElement | null} */ (byId("dual-search"));
  cur.searchQuery = searchEl ? searchEl.value : right.search?.query || "";
}

/**
 * Restores persisted right-pane tabs from `state.settings.dualSessionTabs` once,
 * or seeds a single tab at `initialPath`.
 * @param {string} [initialPath]
 * @returns {string} The active tab path to open.
 */
export function initDualTabs(initialPath = "") {
  ensureCurrentDoc();
  if (initialized && tabs.length > 0) {
    const cur = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
    return cur.path || initialPath || state.home || "";
  }
  initialized = true;
  const settings = /** @type {Record<string, any>} */ (state.settings);
  const saved = Array.isArray(settings.dualSessionTabs)
    ? settings.dualSessionTabs
    : [];
  const valid = saved
    .slice(0, MAX_DUAL_TABS)
    .map((entry) =>
      typeof entry === "string"
        ? entry.trim()
        : entry && typeof entry.path === "string"
          ? entry.path.trim()
          : "",
    )
    .filter(Boolean);
  if (valid.length > 0) {
    restoring = true;
    try {
      tabs = valid.map((path) => ({
        id: nextTabSeq++,
        path,
        history: [],
        future: [],
        selection: [],
        focusKey: null,
        anchorKey: null,
        searchQuery: "",
      }));
      const rawIdx =
        typeof settings.dualActiveTabIndex === "number" &&
        Number.isFinite(settings.dualActiveTabIndex)
          ? Math.floor(settings.dualActiveTabIndex)
          : 0;
      const clamped = Math.max(0, Math.min(rawIdx, tabs.length - 1));
      activeTabId = tabs[clamped].id;
      lastPersistedKey = JSON.stringify(serializeDualSessionTabs());
      return tabs[clamped].path;
    } finally {
      restoring = false;
    }
  }
  ensureTab(initialPath);
  return tabs[0].path;
}

/**
 * Keeps the active tab record synchronized when the right pane navigates.
 * @param {string} path
 * @param {string[]} [history]
 * @param {string[]} [future]
 */
export function syncActiveRightTab(path, history, future) {
  ensureCurrentDoc();
  if (!initialized) initDualTabs(path);
  else ensureTab(path);
  const cur = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  if (!cur) return;
  const changed = cur.path !== path;
  if (path) cur.path = path;
  if (Array.isArray(history)) cur.history = [...history];
  if (Array.isArray(future)) cur.future = [...future];
  renderDualTabs();
  if (changed) schedulePersist();
}

/** @returns {Array<DualTab & { active: boolean }>} */
export function getRightTabs() {
  ensureCurrentDoc();
  return tabs.map((t) => ({
    ...t,
    history: [...t.history],
    future: [...t.future],
    selection: [...t.selection],
    active: t.id === activeTabId,
  }));
}

/** @param {DualTab} tab */
async function activateTab(tab) {
  activeTabId = tab.id;
  if (bridge.setHistory) bridge.setHistory(tab.history, tab.future);
  renderDualTabs();
  scrollActiveTabIntoView();
  if (bridge.loadFolder && tab.path) {
    await bridge.loadFolder(tab.path, { push: false });
  }
  if (typeof document !== "undefined") {
    scrollActiveTabIntoView();
  }
  schedulePersist();
}

function scrollActiveTabIntoView() {
  if (typeof document === "undefined") return;
  const bar = byId("dual-tabbar");
  const activeBtn = bar?.querySelector(
    `.dual-tab-select[aria-selected="true"]`,
  );
  activeBtn?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

/**
 * Switches the right pane to the tab with `id`.
 * @param {number} id
 */
export async function switchRightTab(id) {
  ensureCurrentDoc();
  ensureTab();
  if (id === activeTabId) return true;
  const target = tabs.find((t) => t.id === id);
  if (!target) return false;
  snapshotActiveTab();
  await activateTab(target);
  return true;
}

/**
 * Opens a new independent right-pane tab for `path`.
 * @param {string} [path]
 * @returns {Promise<number>} The created tab's id.
 */
export async function openNewRightTab(path) {
  ensureCurrentDoc();
  if (!initialized) initDualTabs();
  else ensureTab();
  snapshotActiveTab();
  const targetPath =
    typeof path === "string" && path.trim()
      ? path.trim()
      : right.location.path || state.settings.dualPath || state.home || "";
  const id = nextTabSeq++;
  /** @type {DualTab} */
  const tab = {
    id,
    path: targetPath,
    history: [],
    future: [],
    selection: [],
    focusKey: null,
    anchorKey: null,
    searchQuery: "",
  };
  tabs.push(tab);
  await activateTab(tab);
  return id;
}

/**
 * Duplicates the given right-pane tab (defaults to the active tab).
 * @param {number} [id]
 * @returns {Promise<number | null>}
 */
export async function duplicateRightTab(id = activeTabId) {
  ensureCurrentDoc();
  ensureTab();
  snapshotActiveTab();
  const src = tabs.find((t) => t.id === id) ?? tabs[0];
  if (!src) return null;
  const nextId = nextTabSeq++;
  /** @type {DualTab} */
  const copy = {
    id: nextId,
    path: src.path,
    history: [...src.history],
    future: [...src.future],
    selection: [...src.selection],
    focusKey: src.focusKey,
    anchorKey: src.anchorKey,
    searchQuery: "",
  };
  const idx = tabs.indexOf(src);
  tabs.splice(idx + 1, 0, copy);
  await activateTab(copy);
  return nextId;
}

/**
 * Closes the right-pane tab with `id` (always keeps at least one tab open).
 * @param {number} [id]
 */
export async function closeRightTab(id = activeTabId) {
  ensureCurrentDoc();
  ensureTab();
  if (tabs.length <= 1) return false;
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx < 0) return false;
  const closingActive = tabs[idx].id === activeTabId;
  if (closingActive) snapshotActiveTab();
  tabs.splice(idx, 1);
  if (closingActive) {
    const next = tabs[Math.min(idx, tabs.length - 1)];
    if (next) await activateTab(next);
  } else {
    renderDualTabs();
    schedulePersist();
  }
  return true;
}

/**
 * Closes every right-pane tab except `keepId`.
 * @param {number} [keepId]
 */
export async function closeOtherRightTabs(keepId = activeTabId) {
  ensureCurrentDoc();
  ensureTab();
  if (tabs.length <= 1) return false;
  const keep =
    tabs.find((t) => t.id === keepId) ??
    tabs.find((t) => t.id === activeTabId) ??
    tabs[0];
  if (!keep) return false;
  snapshotActiveTab();
  tabs = [keep];
  if (activeTabId !== keep.id) {
    await activateTab(keep);
  } else {
    renderDualTabs();
    schedulePersist();
  }
  return true;
}

export function renderDualTabs() {
  if (typeof document === "undefined") return;
  ensureCurrentDoc();
  const bar = byId("dual-tabbar");
  if (!bar) return;
  ensureTab();
  clear(bar);
  const tablist = h("div", {
    class: "dual-tablist",
    role: "tablist",
    "aria-label": "Right pane folder tabs",
  });
  for (const tab of tabs) {
    const isCurrent = tab.id === activeTabId;
    const label = tabLabel(tab.path);
    const icon =
      activeIconPackStyle() === "default" ? "📁" : iconFor(label, true);
    const item = h(
      "div",
      {
        class: `dual-tab${isCurrent ? " active" : ""}`,
        role: "presentation",
        dataset: { tabId: String(tab.id), path: tab.path || "" },
        oncontextmenu: (e) => {
          e.preventDefault();
          e.stopPropagation();
          showMenu(
            [
              {
                label: "New tab",
                icon: "+",
                action: () => void openNewRightTab(tab.path),
              },
              {
                label: "Duplicate tab",
                icon: "⧉",
                action: () => void duplicateRightTab(tab.id),
              },
              {
                label: "Open in left pane",
                icon: "⬅",
                disabled: !tab.path,
                action: () => {
                  if (!tab.path) return;
                  setActivePane("left");
                  void goTo(tab.path);
                },
              },
              { separator: true },
              {
                label: "Close tab",
                icon: "✕",
                disabled: tabs.length <= 1,
                action: () => void closeRightTab(tab.id),
              },
              {
                label: "Close other tabs",
                icon: "🧹",
                disabled: tabs.length <= 1,
                action: () => void closeOtherRightTabs(tab.id),
              },
            ],
            { x: e.clientX, y: e.clientY, label: `${label} right tab` },
          );
        },
      },
      h(
        "button",
        {
          type: "button",
          class: "dual-tab-select",
          role: "tab",
          "aria-selected": isCurrent ? "true" : "false",
          tabindex: isCurrent ? "0" : "-1",
          title: `${tab.path || "Folder"} — click to switch (middle-click to close)`,
          "aria-label": `${label} tab`,
          onclick: () => void switchRightTab(tab.id),
          onmousedown: (e) => {
            if (e.button === 1) e.preventDefault();
          },
          onauxclick: (e) => {
            if (e.button === 1 && tabs.length > 1) {
              e.preventDefault();
              void closeRightTab(tab.id);
            }
          },
        },
        h("span", { class: "dual-tab-icon", "aria-hidden": "true" }, icon),
        h("span", { class: "dual-tab-label" }, label),
      ),
      tabs.length > 1
        ? h(
            "button",
            {
              type: "button",
              class: "dual-tab-close",
              title: `Close the ${label} tab`,
              "aria-label": `Close ${label} tab`,
              onclick: (e) => {
                e.stopPropagation();
                void closeRightTab(tab.id);
              },
            },
            "×",
          )
        : null,
    );
    if (tab.path) {
      attachDropTarget(item, { getPath: () => tab.path });
    }
    tablist.append(item);
  }
  bar.append(
    tablist,
    h(
      "button",
      {
        type: "button",
        class: "fm-tab-btn dual-tab-add",
        title: "Open a new folder tab in the right pane",
        "aria-label": "Open a new right-pane folder tab",
        onclick: () => void openNewRightTab(),
      },
      "+",
    ),
  );
}

/**
 * Wires keyboard arrow navigation and double-click-to-add on `#dual-tabbar`.
 * @param {HTMLElement | null} bar
 */
export function wireDualTabbarEvents(bar) {
  if (!bar) return;
  bar.addEventListener("dblclick", (e) => {
    if (e.target === bar) void openNewRightTab();
  });
  bar.addEventListener("keydown", async (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    const tabEl =
      e.target instanceof Element ? e.target.closest(".dual-tab") : null;
    if (!(tabEl instanceof HTMLElement) || tabs.length <= 1) return;
    const curId = Number(tabEl.dataset.tabId);
    const idx = tabs.findIndex((t) => t.id === curId);
    if (idx < 0) return;
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const nextTab = tabs[nextIdx];
      await switchRightTab(nextTab.id);
      const btn = bar.querySelector(
        `.dual-tab[data-tab-id="${nextTab.id}"] .dual-tab-select`,
      );
      if (btn instanceof HTMLElement) btn.focus();
    }
  });
}

/** Resets in-memory right-pane tab state (for tests). */
export function resetDualTabs() {
  tabs = [];
  activeTabId = 0;
  initialized = false;
  restoring = false;
  lastPersistedKey = "";
  persistEpoch++;
  mountedDoc = typeof document !== "undefined" ? document : null;
}
