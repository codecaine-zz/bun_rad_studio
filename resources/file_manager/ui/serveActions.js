// Lazy boot shim for `serveActionsFull.js`.
// Keeps menu item builders and lightweight hint caching synchronous while lazy-loading server action code.
import { ApiError, call } from "./api.js";
import { openPower } from "./power.js";

const HINT_MS = 10_000;
/** What was found out about folders (do they hold PHP?), so the right-click menu can say so without waiting. */
const hints = new Map();

/** @type {typeof import("./serveActionsFull.js") | null} */
let loaded = null;
/** @type {Promise<typeof import("./serveActionsFull.js")> | null} */
let pending = null;

function loadServeActions() {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import("./serveActionsFull.js")
      .then((mod) => {
        loaded = mod;
        return mod;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

/** Finds out, in the background, what is in a folder. Called when the pointer rests on a folder or one is selected. */
export function primeHint(path) {
  if (loaded) return loaded.primeHint(path);
  if (typeof document === "undefined" || !path) return;
  const known = hints.get(path);
  if (known && Date.now() - known.at < HINT_MS) return;
  hints.set(path, {
    at: Date.now(),
    php: known?.php ?? false,
    blocked: known?.blocked ?? false,
    done: known?.done ?? false,
  });
  call("serve/detect", { path }).then(
    (r) =>
      hints.set(path, {
        at: Date.now(),
        php: !!(r.hasPhp || r.framework),
        blocked: false,
        done: true,
      }),
    (err) =>
      hints.set(path, {
        at: Date.now(),
        php: false,
        blocked:
          err instanceof ApiError &&
          ["PROTECTED", "NOT_FOUND", "NOT_A_FOLDER", "BAD_PATH"].includes(
            err.code,
          ),
        done: true,
      }),
  );
}

export const hintFor = (path) =>
  loaded ? loaded.hintFor(path) : hints.get(path);
export const forgetHints = () => {
  hints.clear();
  if (loaded) loaded.forgetHints();
};

export async function startServer(body, opts) {
  const mod = await loadServeActions();
  return mod.startServer(body, opts);
}

export async function stopServer(...args) {
  const mod = await loadServeActions();
  return mod.stopServer(...args);
}

export async function openServer(...args) {
  const mod = await loadServeActions();
  return mod.openServer(...args);
}

export async function startHere(...args) {
  const mod = await loadServeActions();
  return mod.startHere(...args);
}

export async function openWithLiveServer(...args) {
  const mod = await loadServeActions();
  return mod.openWithLiveServer(...args);
}

/** The start and stop entries for a folder: the folder you right-clicked, or the one you are in. */
export function folderServeItems(path) {
  if (loaded) return loaded.folderServeItems(path);
  primeHint(path);
  const hint = hintFor(path);
  if (hint?.blocked) return [];
  return [
    {
      label: "Start live server here",
      icon: "🌐",
      action: () => startHere(path, "static"),
    },
    hint?.php
      ? {
          label: "Start PHP server here",
          icon: "🐘",
          action: () => startHere(path, "php"),
        }
      : null,
  ].filter(Boolean);
}

export function serveMenuItems(entries) {
  if (entries.length !== 1) return [];
  const e = entries[0];
  if (e.isDir) return folderServeItems(e.path);
  if (/\.html?$/i.test(e.name))
    return [
      {
        label: "Open with live server",
        icon: "🌐",
        action: () => openWithLiveServer(e),
      },
    ];
  return [];
}

/** Opens the Serve tool, ready to start a server for `path`. */
export function openServeTool(path) {
  openPower("serve", path ? { path } : undefined);
}
