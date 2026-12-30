// Unified Name | Contents search toggle in the address bar and Smart Folders sidebar section.
// All DOM nodes are built with h() (never HTML strings or raw inline style attributes).
import { ApiError, call } from "./api.js";
import { promptBox } from "./dialogs.js";
import { h } from "./dom.js";
import { showMenu, toast } from "./menus.js";
import { busy, clearSearch, reportLoadError, saveSettings } from "./nav.js";
import { emit, inTrash, state } from "./state.js";

const SMART_FOLDERS_STORAGE_KEY = "fm.smartFolders.v1";

/** @type {"name" | "contents"} */
let searchMode = "name";
/** @type {WeakSet<Element>} */
const wiredSearchContainers = new WeakSet();

const BUILTIN_SMART_FOLDERS = [
  {
    id: "builtin-modified-today",
    label: "Modified Today",
    icon: "🕒",
    preset: "modified-today",
    title: "Files modified in the last 24 hours inside the current folder",
  },
  {
    id: "builtin-large-files",
    label: "Large Files (> 100 MB)",
    icon: "📦",
    preset: "large-files",
    minBytes: 100 * 1024 * 1024,
    title: "Files larger than 100 MB inside the current folder",
  },
  {
    id: "builtin-git-dirty",
    label: "Git Dirty Files",
    icon: "⎇",
    preset: "git-dirty",
    title: "Modified, staged, deleted, or untracked Git files in this folder",
  },
];

/** Returns the active search mode (`"name"` or `"contents"`). */
export function getSearchMode() {
  return searchMode;
}

/**
 * Sets the active search mode (`"name"` or `"contents"`).
 * @param {"name" | "contents"} mode
 */
export function setSearchMode(mode) {
  searchMode = mode === "contents" ? "contents" : "name";
  if (typeof document !== "undefined") {
    const btn = document.querySelector(".fm-search-mode-btn");
    if (btn) syncModeButton(btn);
  }
}

function syncModeButton(btn) {
  const isContents = searchMode === "contents";
  btn.textContent = isContents ? "Contents" : "Name";
  btn.setAttribute("aria-pressed", String(isContents));
  btn.classList.toggle("is-contents", isContents);
  btn.title = isContents
    ? "Searching file contents — click to switch to filename search"
    : "Searching filenames — click to switch to file content search";
  btn.setAttribute(
    "aria-label",
    isContents
      ? "Search mode: Contents. Click to switch to Name."
      : "Search mode: Name. Click to switch to Contents.",
  );
}

function loadLocalSmartFolders() {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(SMART_FOLDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistLocalSmartFolders(list) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(SMART_FOLDERS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota or sandbox errors.
  }
}

/** Returns user-saved smart folder definitions from `state.settings.smartFolders` (or localStorage fallback). */
export function getSavedSmartFolders() {
  const settings = /** @type {Record<string, any>} */ (state.settings);
  if (
    Array.isArray(settings?.smartFolders) &&
    settings.smartFolders.length > 0
  ) {
    return settings.smartFolders;
  }
  return loadLocalSmartFolders();
}

/** Saves a smart folder definition and notifies sidebar listeners. */
export function saveSmartFolder(spec) {
  const current = getSavedSmartFolders();
  const id =
    spec.id ||
    `sf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = {
    id,
    label: String(
      spec.label || spec.query || spec.preset || "Smart Folder",
    ).trim(),
    ...(spec.preset ? { preset: spec.preset } : {}),
    ...(spec.query ? { query: String(spec.query).trim() } : {}),
    ...(spec.mode ? { mode: spec.mode } : {}),
    ...(typeof spec.minBytes === "number" ? { minBytes: spec.minBytes } : {}),
    ...(typeof spec.maxAgeHours === "number"
      ? { maxAgeHours: spec.maxAgeHours }
      : {}),
    ...(spec.ext ? { ext: spec.ext } : {}),
    ...(spec.showHidden ? { showHidden: true } : {}),
  };
  const next = [...current.filter((item) => item?.id !== id), entry];
  const settings = /** @type {Record<string, any>} */ (state.settings);
  settings.smartFolders = next;
  persistLocalSmartFolders(next);
  saveSettings({ smartFolders: next }).catch(() => {});
  emit("settings", { smartFolders: next });
  return entry;
}

/** Removes a saved smart folder by `id` and notifies sidebar listeners. */
export function removeSmartFolder(id) {
  const current = getSavedSmartFolders();
  const next = current.filter((item) => item?.id !== id);
  const settings = /** @type {Record<string, any>} */ (state.settings);
  settings.smartFolders = next;
  persistLocalSmartFolders(next);
  saveSettings({ smartFolders: next }).catch(() => {});
  emit("settings", { smartFolders: next });
}

function resetSearchSelection() {
  state.selection = new Set();
  state.focusKey = null;
  state.anchorKey = null;
  state.shown = 0;
}

/** Runs `search/contents` and populates `state.search`. */
export async function runContentSearch(query, { root = null } = {}) {
  const text = String(query || "").trim();
  if (!text) return clearSearch();
  if (inTrash()) return false;
  const targetRoot =
    root || state.search?.root || state.location?.path || state.home;
  if (!targetRoot) return false;
  return busy(async () => {
    try {
      const res = await call("search/contents", {
        path: targetRoot,
        query: text,
        showHidden: Boolean(state.settings?.showHidden),
      });
      state.search = {
        query: text,
        root: targetRoot,
        entries: Array.isArray(res?.entries) ? res.entries : [],
        truncated: Boolean(res?.truncated),
        skipped: Number(res?.skipped) || 0,
        mode: "contents",
      };
      resetSearchSelection();
      emit("view");
      emit("selection");
      return true;
    } catch (err) {
      reportLoadError(err);
      return false;
    }
  });
}

/** Runs `smartfolder/run` for a built-in preset or saved smart folder query and populates `state.search`. */
export async function runSmartFolderPreset(spec, { root = null } = {}) {
  if (inTrash()) {
    toast("Exit the Recycle Bin to run a Smart Folder.", { kind: "info" });
    return false;
  }
  const targetRoot =
    root || state.search?.root || state.location?.path || state.home;
  if (!targetRoot) return false;
  return busy(async () => {
    try {
      const payload = {
        path: targetRoot,
        ...(spec.preset ? { preset: spec.preset } : {}),
        ...(spec.label ? { label: spec.label } : {}),
        ...(spec.query ? { query: spec.query } : {}),
        ...(spec.mode ? { mode: spec.mode } : {}),
        ...(typeof spec.minBytes === "number"
          ? { minBytes: spec.minBytes }
          : {}),
        ...(typeof spec.maxAgeHours === "number"
          ? { maxAgeHours: spec.maxAgeHours }
          : {}),
        ...(spec.ext ? { ext: spec.ext } : {}),
        showHidden: Boolean(spec.showHidden ?? state.settings?.showHidden),
      };
      const res = await call("smartfolder/run", payload);
      state.search = {
        query:
          res?.label ||
          spec.label ||
          spec.preset ||
          spec.query ||
          "Smart Folder",
        root: targetRoot,
        entries: Array.isArray(res?.entries) ? res.entries : [],
        truncated: Boolean(res?.truncated),
        skipped: 0,
        mode: "smartfolder",
        smartSpec: spec,
      };
      resetSearchSelection();
      emit("view");
      emit("selection");
      return true;
    } catch (err) {
      if (err instanceof ApiError) reportLoadError(err);
      else toast("Couldn't run Smart Folder.", { kind: "error" });
      return false;
    }
  });
}

/** Prompts the user for a name and saves the current search or preset as a Smart Folder. */
export async function promptSaveSmartFolder(defaultSpec = null) {
  const input =
    typeof document !== "undefined" ? document.getElementById("search") : null;
  const typed = input instanceof HTMLInputElement ? input.value.trim() : "";
  const spec = defaultSpec || {
    query: typed || state.search?.query || "",
    mode: searchMode,
    showHidden: Boolean(state.settings?.showHidden),
  };
  if (
    !spec.preset &&
    !spec.query &&
    !spec.ext &&
    !spec.minBytes &&
    !spec.maxAgeHours
  ) {
    toast("Type a search query first to save it as a Smart Folder.", {
      kind: "info",
    });
    return null;
  }
  const suggested =
    spec.label ||
    (spec.query
      ? spec.mode === "contents"
        ? `Text: ${spec.query}`
        : `Find: ${spec.query}`
      : "My Smart Folder");
  return promptBox({
    title: "Save Smart Folder",
    label: "Smart Folder name",
    value: suggested,
    confirmLabel: "Save",
    submit: (name) => {
      const trimmed = String(name || "").trim();
      if (!trimmed) {
        throw new ApiError(
          "Enter a name for the Smart Folder.",
          "BAD_REQUEST",
          400,
        );
      }
      const saved = saveSmartFolder({ ...spec, label: trimmed });
      toast(`Saved Smart Folder “${saved.label}”.`, { kind: "success" });
      return saved;
    },
  });
}

/**
 * Mounts the compact `Name | Contents` search toggle (and Save Smart Folder button) inside
 * `#addressbar .search`, intercepting Enter / `#search-go` when Contents mode is active.
 */
export function wireSmartSearch() {
  if (typeof document === "undefined") return;
  const searchBox = document.querySelector("#addressbar .search");
  if (!searchBox || wiredSearchContainers.has(searchBox)) return;
  wiredSearchContainers.add(searchBox);

  const input = searchBox.querySelector("#search");
  const goBtn = searchBox.querySelector("#search-go");

  const modeBtn = h("button", {
    type: "button",
    class: "icon-btn fm-search-mode-btn",
    style: {
      fontSize: "11px",
      fontWeight: "600",
      padding: "2px 7px",
      width: "auto",
      whiteSpace: "nowrap",
      borderRadius: "6px",
      border: "1px solid var(--border)",
      cursor: "pointer",
      flexShrink: "0",
    },
    onclick: () => {
      setSearchMode(searchMode === "name" ? "contents" : "name");
      if (input instanceof HTMLInputElement) input.focus();
    },
    oncontextmenu: (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      showMenu(
        [
          {
            label: "Search by Name",
            checked: searchMode === "name",
            action: () => setSearchMode("name"),
          },
          {
            label: "Search by Contents",
            checked: searchMode === "contents",
            action: () => setSearchMode("contents"),
          },
          { separator: true },
          {
            label: "Save Smart Folder…",
            icon: "★",
            action: () => void promptSaveSmartFolder(),
          },
        ],
        { anchor: modeBtn, label: "Search mode" },
      );
    },
  });
  syncModeButton(modeBtn);

  const saveBtn = h(
    "button",
    {
      type: "button",
      class: "icon-btn fm-search-save-btn",
      title: "Save Smart Folder…",
      "aria-label": "Save Smart Folder…",
      style: {
        fontSize: "12px",
        padding: "2px 5px",
        width: "auto",
        flexShrink: "0",
      },
      onclick: () => void promptSaveSmartFolder(),
    },
    "★",
  );

  if (goBtn && goBtn.parentElement === searchBox) {
    searchBox.insertBefore(modeBtn, goBtn);
    searchBox.insertBefore(saveBtn, goBtn);
  } else {
    searchBox.append(modeBtn, saveBtn);
  }

  if (input) {
    input.addEventListener(
      "keydown",
      (ev) => {
        const ke = /** @type {KeyboardEvent} */ (ev);
        if (ke.isComposing || ke.keyCode === 229) return;
        if (ke.key !== "Enter" || searchMode !== "contents") return;
        const val = input instanceof HTMLInputElement ? input.value.trim() : "";
        if (!val) return;
        ke.preventDefault();
        ke.stopImmediatePropagation();
        void runContentSearch(val).then(() => {
          const listEl = document.getElementById("list");
          listEl?.focus?.();
        });
      },
      true,
    );
  }

  if (goBtn) {
    goBtn.addEventListener(
      "click",
      (ev) => {
        if (searchMode !== "contents") return;
        const val = input instanceof HTMLInputElement ? input.value.trim() : "";
        if (!val) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        void runContentSearch(val);
      },
      true,
    );
  }
}

/**
 * Builds the sidebar **Smart Folders** `<section>` element containing built-in presets
 * and user-saved smart folders.
 * @param {(opts: any) => HTMLElement} sideItem
 */
export function smartFoldersSection(sideItem) {
  const activeQuery =
    state.search?.mode === "smartfolder" ? state.search.query : "";
  const items = BUILTIN_SMART_FOLDERS.map((preset) =>
    sideItem({
      icon: preset.icon,
      label: preset.label,
      title: preset.title,
      active: activeQuery === preset.label,
      onClick: () => void runSmartFolderPreset(preset),
    }),
  );

  for (const saved of getSavedSmartFolders()) {
    if (!saved || typeof saved !== "object" || !saved.label) continue;
    items.push(
      sideItem({
        icon: saved.mode === "contents" ? "🔎" : "⚡",
        label: saved.label,
        title: saved.query
          ? `Saved Smart Folder (${saved.mode === "contents" ? "Contents" : "Name"}: ${saved.query})`
          : `Saved Smart Folder: ${saved.label}`,
        active: activeQuery === saved.label,
        onClick: () => void runSmartFolderPreset(saved),
        onMenu: (pt) =>
          showMenu(
            [
              {
                label: "Run Smart Folder",
                icon: "▶️",
                action: () => void runSmartFolderPreset(saved),
              },
              {
                label: "Remove Smart Folder",
                icon: "🗑️",
                danger: true,
                action: () => {
                  removeSmartFolder(saved.id);
                  toast(`Removed Smart Folder “${saved.label}”.`, {
                    kind: "info",
                  });
                },
              },
            ],
            { ...pt, label: saved.label },
          ),
      }),
    );
  }

  return h(
    "section",
    { class: "side-section fm-smart-folders" },
    h("h2", { class: "side-title" }, "Smart Folders"),
    ...items,
  );
}
