// Folder tabs for the main file pane: open multiple folders at once, switch between them, duplicate, or close tabs.
import {
  $,
  activeIconPackStyle,
  debounce,
  h,
  clear,
  announce,
  iconFor,
  placeIconFor,
} from "./dom.js";
import { attachDropTarget } from "./dnd.js";
import { showMenu } from "./menus.js";
import { state, on, emit, currentPath, inTrash } from "./state.js";
import { goTo, saveSettings, showTrash } from "./nav.js";
import { copyPathOf, isFavorite, toggleFavorite } from "./ops.js";
import { hooks, setActivePane } from "./pane.js";
import { selectKeys } from "./selection.js";
import { hintOf } from "./keymap.js";
import { baseName } from "./util.js";

const MAX_CLOSED_TABS = 12;
const MAX_SESSION_TABS = 24;

let nextTabSeq = 1;
let tabSwitchSeq = 0;
let restoringSession = false;
let sessionRestoreAttempted = false;
let lastPersistedSessionKey = "";

function getStartupPathOverride() {
  if (typeof document === "undefined") return "";
  const raw =
    document.querySelector('meta[name="fm-start"]')?.getAttribute("content") ??
    "";
  if (!raw || /^__FM_.*__$/.test(raw)) return "";
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function serializeSessionTabs() {
  const sessionTabs = [];
  for (const t of state.tabs) {
    if (sessionTabs.length >= MAX_SESSION_TABS) break;
    if (t.location?.kind === "trash") {
      const entry = { kind: "trash" };
      if (t.quickFilter) entry.quickFilter = t.quickFilter;
      if (t.kindFilter && t.kindFilter !== "all")
        entry.kindFilter = t.kindFilter;
      if (typeof t.scrollTop === "number" && t.scrollTop > 0)
        entry.scrollTop = Math.round(t.scrollTop);
      sessionTabs.push(entry);
    } else if (t.location?.path) {
      const entry = { kind: "folder", path: t.location.path };
      if (t.quickFilter) entry.quickFilter = t.quickFilter;
      if (t.kindFilter && t.kindFilter !== "all")
        entry.kindFilter = t.kindFilter;
      if (typeof t.scrollTop === "number" && t.scrollTop > 0)
        entry.scrollTop = Math.round(t.scrollTop);
      sessionTabs.push(entry);
    }
  }
  const activeIdx = state.tabs.findIndex((t) => t.id === state.activeTabId);
  const activeTabIndex =
    sessionTabs.length > 0
      ? Math.max(
          0,
          Math.min(activeIdx < 0 ? 0 : activeIdx, sessionTabs.length - 1),
        )
      : 0;
  return { sessionTabs, activeTabIndex };
}

const persistSessionTabs = debounce(() => {
  if (restoringSession || typeof document === "undefined") return;
  const payload = serializeSessionTabs();
  if (payload.sessionTabs.length === 0) return;
  const key = JSON.stringify(payload);
  if (key === lastPersistedSessionKey) return;
  lastPersistedSessionKey = key;
  saveSettings(payload).catch(() => {});
}, 350);

function schedulePersistTabs() {
  if (restoringSession) return;
  if (
    !sessionRestoreAttempted &&
    Array.isArray(state.settings?.sessionTabs) &&
    state.settings.sessionTabs.length > 1
  ) {
    return;
  }
  persistSessionTabs();
}

function cloneLoc(loc) {
  return loc?.kind === "trash"
    ? { kind: "trash" }
    : { kind: "folder", path: loc?.path || state.home || "" };
}

function cloneSearch(s) {
  return s && typeof s === "object"
    ? { ...s, entries: Array.isArray(s.entries) ? [...s.entries] : [] }
    : null;
}

function tabLabel(loc) {
  if (loc?.kind === "trash") return "Recycle Bin";
  const p = loc?.path || state.home || "";
  return baseName(p, state.sep) || p || "Folder";
}

function tabTitle(loc) {
  if (loc?.kind === "trash") return "Recycle Bin — switch to this tab";
  return `${loc?.path || state.home || "Folder"} — click to switch to this folder tab (middle-click to close)`;
}

function ensureInitialTab() {
  if (state.tabs.length > 0) return;
  const id = nextTabSeq++;
  state.tabs.push({
    id,
    location: cloneLoc(state.location),
    search: cloneSearch(state.search),
    history: [...state.history],
    future: [...state.future],
    selection: [...state.selection],
    quickFilter: state.quickFilter || "",
    kindFilter: state.kindFilter || "all",
    tagFilter: state.tagFilter || "",
    scrollTop: 0,
  });
  state.activeTabId = id;
}

function saveCurrentTabSnapshot() {
  ensureInitialTab();
  const cur =
    state.tabs.find((t) => t.id === state.activeTabId) ?? state.tabs[0];
  if (!cur) return;
  cur.location = cloneLoc(state.location);
  cur.search = cloneSearch(state.search);
  cur.history = [...state.history];
  cur.future = [...state.future];
  cur.selection = [...state.selection];
  cur.quickFilter = state.quickFilter || "";
  cur.kindFilter = state.kindFilter || "all";
  cur.tagFilter = state.tagFilter || "";
  const wrap = $("#list-wrap");
  if (wrap) cur.scrollTop = wrap.scrollTop || 0;
}

async function activateTabObject(tab) {
  const seq = ++tabSwitchSeq;
  state.activeTabId = tab.id;
  state.history = [...(tab.history ?? [])];
  state.future = [...(tab.future ?? [])];
  state.quickFilter = tab.quickFilter || "";
  state.kindFilter = tab.kindFilter || "all";
  state.tagFilter = tab.tagFilter || "";
  const qfInput = /** @type {HTMLInputElement | null} */ ($("#quick-filter"));
  if (qfInput && qfInput.value !== state.quickFilter)
    qfInput.value = state.quickFilter;
  const qfClear = /** @type {HTMLElement | null} */ ($("#quick-filter-clear"));
  if (qfClear) qfClear.hidden = !state.quickFilter;
  setActivePane("left");
  if (tab.location?.kind === "trash") {
    await showTrash({ push: false });
    if (seq !== tabSwitchSeq) return false;
  } else {
    const target = tab.location?.path || currentPath() || state.home;
    const ok = target ? await goTo(target, { push: false }) : false;
    if (seq !== tabSwitchSeq) return false;
    if (!ok && state.home && target !== state.home) {
      await goTo(state.home, { push: false });
      if (seq !== tabSwitchSeq) return false;
    }
    if (tab.search) {
      state.search = cloneSearch(tab.search);
      state.shown = 0;
      const searchBox = /** @type {HTMLInputElement | null} */ ($("#search"));
      if (searchBox) searchBox.value = tab.search.query || "";
    } else {
      state.search = null;
      const searchBox = /** @type {HTMLInputElement | null} */ ($("#search"));
      if (searchBox) searchBox.value = "";
    }
  }
  state.quickFilter = tab.quickFilter || "";
  state.kindFilter = tab.kindFilter || "all";
  state.tagFilter = tab.tagFilter || "";
  if (qfInput && qfInput.value !== state.quickFilter)
    qfInput.value = state.quickFilter;
  if (qfClear) qfClear.hidden = !state.quickFilter;
  emit("view");
  selectKeys(Array.isArray(tab.selection) ? tab.selection : []);
  const wrap = $("#list-wrap");
  if (wrap && typeof tab.scrollTop === "number") wrap.scrollTop = tab.scrollTop;
  renderTabs();
  const activeBtn = $("#tabbar")?.querySelector(
    `.fm-tab[data-tab-id="${tab.id}"] .fm-tab-select`,
  );
  activeBtn?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  schedulePersistTabs();
  return true;
}

export async function switchTab(tabId) {
  ensureInitialTab();
  if (tabId === state.activeTabId) return;
  const target = state.tabs.find((t) => t.id === tabId);
  if (!target) return;
  saveCurrentTabSnapshot();
  await activateTabObject(target);
  announce(`Switched to ${tabLabel(target.location)} tab.`);
}

export async function openNewTab(folderPath) {
  ensureInitialTab();
  saveCurrentTabSnapshot();
  const loc =
    typeof folderPath === "string" && folderPath.trim()
      ? { kind: "folder", path: folderPath.trim() }
      : inTrash()
        ? { kind: "trash" }
        : { kind: "folder", path: currentPath() || state.home };
  const id = nextTabSeq++;
  const tab = {
    id,
    location: loc,
    history: [],
    future: [],
    selection: [],
    quickFilter: "",
    kindFilter: "all",
    tagFilter: "",
    scrollTop: 0,
  };
  state.tabs.push(tab);
  await activateTabObject(tab);
  announce(`Opened new tab for ${tabLabel(loc)}.`);
}

export async function duplicateTab(tabId = state.activeTabId) {
  ensureInitialTab();
  saveCurrentTabSnapshot();
  const src = state.tabs.find((t) => t.id === tabId) ?? state.tabs[0];
  if (!src) return;
  const id = nextTabSeq++;
  const copy = {
    id,
    location: cloneLoc(src.location),
    search: cloneSearch(src.search),
    history: [...(src.history ?? [])],
    future: [...(src.future ?? [])],
    selection: [...(src.selection ?? [])],
    quickFilter: src.quickFilter || "",
    kindFilter: src.kindFilter || "all",
    tagFilter: src.tagFilter || "",
    scrollTop: src.scrollTop ?? 0,
  };
  const idx = state.tabs.indexOf(src);
  state.tabs.splice(idx + 1, 0, copy);
  await activateTabObject(copy);
  announce(`Duplicated ${tabLabel(copy.location)} tab.`);
}

export async function closeTab(tabId = state.activeTabId) {
  ensureInitialTab();
  if (state.tabs.length <= 1) {
    announce("At least one folder tab stays open.");
    return;
  }
  const idx = state.tabs.findIndex((t) => t.id === tabId);
  if (idx < 0) return;
  const closingActive = state.tabs[idx].id === state.activeTabId;
  if (closingActive) saveCurrentTabSnapshot();
  const closedTab = state.tabs[idx];
  const closedLabel = tabLabel(closedTab.location);
  if (!Array.isArray(state.closedTabs)) state.closedTabs = [];
  state.closedTabs.push({
    location: cloneLoc(closedTab.location),
    search: cloneSearch(closedTab.search),
    history: [...(closedTab.history ?? [])],
    future: [...(closedTab.future ?? [])],
    selection: [...(closedTab.selection ?? [])],
    quickFilter: closedTab.quickFilter || "",
    kindFilter: closedTab.kindFilter || "all",
    tagFilter: closedTab.tagFilter || "",
    scrollTop: closedTab.scrollTop ?? 0,
  });
  if (state.closedTabs.length > MAX_CLOSED_TABS)
    state.closedTabs.splice(0, state.closedTabs.length - MAX_CLOSED_TABS);
  state.tabs.splice(idx, 1);
  if (closingActive) {
    const next = state.tabs[Math.min(idx, state.tabs.length - 1)];
    if (next) await activateTabObject(next);
  } else {
    renderTabs();
    schedulePersistTabs();
  }
  announce(`Closed ${closedLabel} tab.`);
}

export async function closeOtherTabs(keepTabId = state.activeTabId) {
  ensureInitialTab();
  if (state.tabs.length <= 1) return;
  const keep =
    state.tabs.find((t) => t.id === keepTabId) ??
    state.tabs.find((t) => t.id === state.activeTabId) ??
    state.tabs[0];
  if (!keep) return;
  saveCurrentTabSnapshot();
  if (!Array.isArray(state.closedTabs)) state.closedTabs = [];
  for (const t of state.tabs) {
    if (t.id !== keep.id) {
      state.closedTabs.push({
        location: cloneLoc(t.location),
        search: cloneSearch(t.search),
        history: [...(t.history ?? [])],
        future: [...(t.future ?? [])],
        selection: [...(t.selection ?? [])],
        quickFilter: t.quickFilter || "",
        kindFilter: t.kindFilter || "all",
        tagFilter: t.tagFilter || "",
        scrollTop: t.scrollTop ?? 0,
      });
    }
  }
  if (state.closedTabs.length > MAX_CLOSED_TABS)
    state.closedTabs.splice(0, state.closedTabs.length - MAX_CLOSED_TABS);
  state.tabs = [keep];
  if (state.activeTabId !== keep.id) {
    await activateTabObject(keep);
  } else {
    renderTabs();
    schedulePersistTabs();
  }
  announce(`Closed other tabs; kept ${tabLabel(keep.location)}.`);
}

export async function closeTabsToRight(tabId = state.activeTabId) {
  ensureInitialTab();
  const idx = state.tabs.findIndex((t) => t.id === tabId);
  if (idx < 0 || idx >= state.tabs.length - 1) return;
  saveCurrentTabSnapshot();
  if (!Array.isArray(state.closedTabs)) state.closedTabs = [];
  const removed = state.tabs.slice(idx + 1);
  for (const t of removed) {
    state.closedTabs.push({
      location: cloneLoc(t.location),
      search: cloneSearch(t.search),
      history: [...(t.history ?? [])],
      future: [...(t.future ?? [])],
      selection: [...(t.selection ?? [])],
      quickFilter: t.quickFilter || "",
      kindFilter: t.kindFilter || "all",
      tagFilter: t.tagFilter || "",
      scrollTop: t.scrollTop ?? 0,
    });
  }
  if (state.closedTabs.length > MAX_CLOSED_TABS)
    state.closedTabs.splice(0, state.closedTabs.length - MAX_CLOSED_TABS);
  state.tabs = state.tabs.slice(0, idx + 1);
  if (!state.tabs.some((t) => t.id === state.activeTabId)) {
    const keep = state.tabs[state.tabs.length - 1];
    if (keep) await activateTabObject(keep);
  } else {
    renderTabs();
    schedulePersistTabs();
  }
  announce(
    `Closed ${removed.length} tab${removed.length === 1 ? "" : "s"} to the right.`,
  );
}

export async function cycleTab(delta = 1) {
  ensureInitialTab();
  if (state.tabs.length <= 1) return;
  const idx = state.tabs.findIndex((t) => t.id === state.activeTabId);
  const nextIdx =
    ((idx < 0 ? 0 : idx) + delta + state.tabs.length) % state.tabs.length;
  await switchTab(state.tabs[nextIdx].id);
}

/** Reopens the most recently closed folder tab from `state.closedTabs`. */
export async function reopenClosedTab() {
  ensureInitialTab();
  if (!Array.isArray(state.closedTabs) || state.closedTabs.length === 0) {
    announce("No recently closed tabs to reopen.");
    return null;
  }
  saveCurrentTabSnapshot();
  const popped = state.closedTabs.pop();
  const id = nextTabSeq++;
  const restored = {
    id,
    location: cloneLoc(popped.location),
    search: cloneSearch(popped.search),
    history: [...(popped.history ?? [])],
    future: [...(popped.future ?? [])],
    selection: [...(popped.selection ?? [])],
    quickFilter: popped.quickFilter || "",
    kindFilter: popped.kindFilter || "all",
    tagFilter: popped.tagFilter || "",
    scrollTop: popped.scrollTop ?? 0,
  };
  state.tabs.push(restored);
  await activateTabObject(restored);
  announce(`Reopened ${tabLabel(restored.location)} tab.`);
  return restored;
}

/** Restores saved `sessionTabs` from `state.settings` on initial boot unless an explicit startup path override differs. */
export async function restoreSessionTabs() {
  sessionRestoreAttempted = true;
  if (state.tabs.length > 1) return false;
  const saved = Array.isArray(state.settings?.sessionTabs)
    ? state.settings.sessionTabs
    : [];
  if (saved.length <= 1) return false;
  const valid = saved
    .slice(0, MAX_SESSION_TABS)
    .filter(
      (t) =>
        t &&
        (t.kind === "trash" ||
          (t.kind === "folder" && typeof t.path === "string" && t.path.trim())),
    );
  if (valid.length <= 1) return false;
  const rawIdx =
    typeof state.settings?.activeTabIndex === "number" &&
    Number.isFinite(state.settings.activeTabIndex)
      ? Math.floor(state.settings.activeTabIndex)
      : 0;
  const activeIdx = Math.max(0, Math.min(rawIdx, valid.length - 1));
  const activeSaved = valid[activeIdx];
  const startupOverride = getStartupPathOverride();
  if (
    startupOverride &&
    (activeSaved.kind !== "folder" || activeSaved.path !== startupOverride)
  ) {
    return false;
  }
  restoringSession = true;
  try {
    state.tabs = valid.map((t) => ({
      id: nextTabSeq++,
      location:
        t.kind === "trash"
          ? { kind: "trash" }
          : { kind: "folder", path: t.path },
      search: null,
      history: [],
      future: [],
      selection: [],
      quickFilter: typeof t.quickFilter === "string" ? t.quickFilter : "",
      kindFilter:
        typeof t.kindFilter === "string" && t.kindFilter ? t.kindFilter : "all",
      tagFilter: "",
      scrollTop: typeof t.scrollTop === "number" ? t.scrollTop : 0,
    }));
    const target = state.tabs[activeIdx] ?? state.tabs[0];
    state.activeTabId = target.id;
    lastPersistedSessionKey = JSON.stringify(serializeSessionTabs());
    await activateTabObject(target);
    return true;
  } finally {
    restoringSession = false;
  }
}

export function renderTabs() {
  const bar = $("#tabbar");
  if (!bar) return;
  bar.removeAttribute("role");
  ensureInitialTab();
  const active =
    state.tabs.find((t) => t.id === state.activeTabId) ?? state.tabs[0];
  let locationChanged = false;
  if (active && (state.location.kind === "trash" || state.location.path)) {
    const prevKey =
      active.location?.kind === "trash"
        ? "trash"
        : `folder:${active.location?.path || ""}`;
    const nextKey =
      state.location.kind === "trash"
        ? "trash"
        : `folder:${state.location.path || ""}`;
    locationChanged = prevKey !== nextKey;
    active.location = cloneLoc(state.location);
    active.history = [...state.history];
    active.future = [...state.future];
  }
  clear(bar);
  const tablist = h("div", {
    class: "fm-tablist",
    role: "tablist",
    focusgroup: "tablist nomemory",
    "aria-label": "Open folder tabs",
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: "0.28rem",
      flex: "0 0 auto",
    },
  });
  for (const tab of state.tabs) {
    const isCurrent = tab.id === state.activeTabId;
    const label = tabLabel(tab.location);
    const isTrash = tab.location?.kind === "trash";
    const defaultIcon = isTrash ? "🗑️" : "📁";
    const icon = isTrash
      ? placeIconFor("recycle", "Recycle Bin", undefined, defaultIcon)
      : activeIconPackStyle() === "default"
        ? defaultIcon
        : iconFor(label, true);
    const item = h(
      "div",
      {
        class: `fm-tab${isCurrent ? " active" : ""}`,
        role: "presentation",
        dataset: { tabId: String(tab.id), path: tab.location?.path || "" },
        oncontextmenu: (e) => {
          e.preventDefault();
          e.stopPropagation();
          const folderPath = !isTrash ? tab.location?.path || "" : "";
          const tabIdx = state.tabs.findIndex((t) => t.id === tab.id);
          showMenu(
            [
              {
                label: "Switch to tab",
                icon: "📂",
                disabled: isCurrent,
                action: () => switchTab(tab.id),
              },
              {
                label: "Duplicate tab",
                icon: "⧉",
                action: () => duplicateTab(tab.id),
              },
              ...(folderPath
                ? [
                    {
                      label: "Open in Dual Pane (Right)",
                      icon: "♊",
                      action: () => {
                        emit("workspace-go", "dual");
                        void hooks.loadRight?.(folderPath);
                      },
                    },
                    {
                      label: isFavorite(folderPath)
                        ? "Remove from Favorites"
                        : "Add to Favorites",
                      icon: "⭐",
                      action: () => toggleFavorite(folderPath),
                    },
                    {
                      label: "Copy folder path",
                      icon: "🔗",
                      action: () => copyPathOf([{ path: folderPath }]),
                    },
                  ]
                : []),
              { separator: true },
              {
                label: "Reopen closed tab",
                icon: "↺",
                disabled: !(state.closedTabs && state.closedTabs.length > 0),
                action: () => reopenClosedTab(),
              },
              {
                label: "Close tab",
                icon: "✕",
                disabled: state.tabs.length <= 1,
                action: () => closeTab(tab.id),
              },
              {
                label: "Close other tabs",
                icon: "🧹",
                disabled: state.tabs.length <= 1,
                action: () => closeOtherTabs(tab.id),
              },
              {
                label: "Close tabs to the right",
                icon: "⇥",
                disabled: tabIdx < 0 || tabIdx >= state.tabs.length - 1,
                action: () => closeTabsToRight(tab.id),
              },
            ],
            { x: e.clientX, y: e.clientY, label: `${label} tab` },
          );
        },
      },
      h(
        "button",
        {
          type: "button",
          class: "fm-tab-select",
          role: "tab",
          "aria-selected": isCurrent ? "true" : "false",
          tabindex: isCurrent ? "0" : "-1",
          focusgroupstart: isCurrent,
          title: tabTitle(tab.location),
          "aria-label": `${label} tab`,
          onclick: () => switchTab(tab.id),
          onmousedown: (e) => {
            if (e.button === 1) e.preventDefault();
          },
          onauxclick: (e) => {
            if (e.button === 1 && state.tabs.length > 1) {
              e.preventDefault();
              closeTab(tab.id);
            }
          },
        },
        h(
          "span",
          {
            class: "fm-tab-icon",
            "aria-hidden": "true",
            dataset: {
              tabIcon: isTrash ? "recycle" : "folder",
              tabName: label,
              defaultIcon,
            },
          },
          icon,
        ),
        h("span", { class: "fm-tab-label" }, label),
      ),
      state.tabs.length > 1
        ? h(
            "button",
            {
              type: "button",
              class: "fm-tab-close",
              title: `Close the ${label} tab${hintOf("nav.closeTab")}`,
              "aria-label": `Close ${label} tab`,
              onclick: (e) => {
                e.stopPropagation();
                closeTab(tab.id);
              },
            },
            "×",
          )
        : null,
    );
    if (!isTrash && tab.location?.path) {
      attachDropTarget(item, { getPath: () => tab.location.path });
    }
    tablist.append(item);
  }
  bar.append(
    tablist,
    h(
      "button",
      {
        type: "button",
        class: "fm-tab-btn fm-tab-dup",
        title: `Duplicate the current folder tab so you can browse from here in a second tab${hintOf("nav.duplicateTab")}`,
        "aria-label": "Duplicate current folder tab",
        onclick: () => duplicateTab(),
      },
      "⧉",
    ),
    h(
      "button",
      {
        type: "button",
        class: "fm-tab-btn fm-tab-add",
        title: `Open a new folder tab in the current folder${hintOf("nav.newTab")}`,
        "aria-label": "Open a new folder tab",
        onclick: () => openNewTab(),
      },
      "+",
    ),
  );
  if (locationChanged) schedulePersistTabs();
}

export function wireTabs() {
  const bar = $("#tabbar");
  bar?.removeAttribute("role");
  bar?.addEventListener("dblclick", (e) => {
    if (e.target === bar) void openNewTab();
  });
  bar?.addEventListener("keydown", async (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (
      typeof HTMLElement !== "undefined" &&
      "focusGroup" in HTMLElement.prototype
    )
      return;
    const tabEl =
      e.target instanceof Element ? e.target.closest(".fm-tab") : null;
    if (!tabEl || state.tabs.length <= 1) return;
    const curId = Number(tabEl.dataset.tabId);
    const idx = state.tabs.findIndex((t) => t.id === curId);
    if (idx < 0) return;
    let nextIdx = -1;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % state.tabs.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + state.tabs.length) % state.tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = state.tabs.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      const nextTab = state.tabs[nextIdx];
      await switchTab(nextTab.id);
      /** @type {HTMLElement | null} */ (
        bar.querySelector(`.fm-tab[data-tab-id="${nextTab.id}"] .fm-tab-select`)
      )?.focus();
    }
  });
  on("view", () => {
    if (
      !sessionRestoreAttempted &&
      state.tabs.length <= 1 &&
      Array.isArray(state.settings?.sessionTabs) &&
      state.settings.sessionTabs.length > 1
    ) {
      void restoreSessionTabs();
      return;
    }
    sessionRestoreAttempted = true;
    renderTabs();
  });
  renderTabs();
}
