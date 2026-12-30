// Lazy boot shim for `millerColumnsFull.js`.
// Loads the full Miller Columns browser only when Columns view is active or requested.
import { saveSettings } from "./nav.js";
import { activePane } from "./pane.js";
import { emit, on, state } from "./state.js";

const COLUMNS_STORAGE_KEY = "fm_columns_view";

/** @type {typeof import("./millerColumnsFull.js") | null} */
let loaded = null;
/** @type {Promise<typeof import("./millerColumnsFull.js")> | null} */
let pending = null;
let wired = false;

function readStoredColumnsFlag() {
  try {
    const ls =
      typeof window !== "undefined" && window.localStorage
        ? window.localStorage
        : typeof localStorage !== "undefined"
          ? localStorage
          : null;
    return ls?.getItem(COLUMNS_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeStoredColumnsFlag(active) {
  try {
    const ls =
      typeof window !== "undefined" && window.localStorage
        ? window.localStorage
        : typeof localStorage !== "undefined"
          ? localStorage
          : null;
    ls?.setItem(COLUMNS_STORAGE_KEY, active ? "1" : "0");
  } catch {}
}

function loadMiller() {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import("./millerColumnsFull.js")
      .then((mod) => {
        loaded = mod;
        if (wired) mod.wireMillerColumns();
        return mod;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

/** Returns true when Miller Columns view is currently active. */
export function isColumnsView() {
  if (loaded) return loaded.isColumnsView();
  return state.settings.view === "columns";
}

/** Switches file list view mode (`"details" | "list" | "icons" | "columns"`), persisting Columns cleanly. */
export function setViewMode(view) {
  if (loaded) return loaded.setViewMode(view);
  if (view === "columns") {
    writeStoredColumnsFlag(true);
    state.settings.view = "columns";
    emit("settings", { view: "columns" });
    loadMiller()
      .then((mod) => mod.setViewMode("columns"))
      .catch(() => {});
    return;
  }
  writeStoredColumnsFlag(false);
  return saveSettings({ view });
}

/** Returns the active virtual mount descriptor for `pane` (or null). */
export function getPaneMount(pane = activePane()) {
  if (loaded) return loaded.getPaneMount(pane);
  return null;
}

export function renderMillerColumns(pane) {
  if (loaded) return loaded.renderMillerColumns(pane);
  loadMiller()
    .then((mod) => mod.renderMillerColumns(pane))
    .catch(() => {});
}

export function unmountPane(pane = activePane()) {
  if (loaded) return loaded.unmountPane(pane);
}

export async function mountArchiveInPane(...args) {
  const mod = await loadMiller();
  return mod.mountArchiveInPane(...args);
}

export async function mountRemoteInPane(...args) {
  const mod = await loadMiller();
  return mod.mountRemoteInPane(...args);
}

/** Wires Miller Columns event subscriptions once (safe to call from `wireChrome()`). */
export function wireMillerColumns() {
  if (wired || typeof document === "undefined") return;
  wired = true;
  if (readStoredColumnsFlag() || state.settings.view === "columns") {
    state.settings.view = "columns";
    loadMiller().catch(() => {});
    return;
  }
  on("settings", (change) => {
    if (!loaded && change?.view === "columns") {
      loadMiller().catch(() => {});
    }
  });
}
