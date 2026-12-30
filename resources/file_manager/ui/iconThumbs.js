// Live visual thumbnails for image and PDF entries in Icons view.
// Uses an IntersectionObserver rooted at the pane's scroll wrapper, a max-4 concurrency queue,
// and a bounded 250-entry LRU cache keyed by `${path}|${mtimeMs}|${size}`.
import { rawUrl } from "./api.js";
import { h } from "./dom.js";
import { inTrash } from "./pane.js";
import { state } from "./state.js";
import { extensionOf } from "./util.js";

const THUMB_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "svg",
  "ico",
  "avif",
  "heic",
  "heif",
  "tif",
  "tiff",
  "pdf",
]);

export const MAX_THUMB_CONCURRENCY = 4;
export const MAX_THUMB_CACHE = 250;

/** @type {Map<string, "ok" | "err">} */
const thumbCache = new Map();

/**
 * @typedef {{
 *   pane: any,
 *   iconEl: HTMLElement,
 *   url: string,
 *   key: string,
 *   gen: number,
 * }} ThumbJob
 */

/** @type {ThumbJob[]} */
const queue = [];
/** @type {Set<ThumbJob>} */
const active = new Set();
/** @type {WeakMap<object, { observer: IntersectionObserver | null, gen: number, wrap: HTMLElement | null }>} */
const paneStates = new WeakMap();

/** @param {object} pane */
function stateFor(pane) {
  let st = paneStates.get(pane);
  if (!st) {
    st = { observer: null, gen: 0, wrap: null };
    paneStates.set(pane, st);
  }
  return st;
}

/** @param {any} entry */
export function thumbCacheKey(entry) {
  const path = String(entry?.path ?? "");
  const mtimeMs = Number(entry?.mtimeMs ?? 0);
  const size = Number(entry?.size ?? 0);
  return `${path}|${mtimeMs}|${size}`;
}

/** @param {string} key @returns {"ok" | "err" | undefined} */
function lruGet(key) {
  if (!thumbCache.has(key)) return undefined;
  const val = thumbCache.get(key);
  thumbCache.delete(key);
  if (val) thumbCache.set(key, val);
  return val;
}

/** @param {string} key @param {"ok" | "err"} val */
function lruSet(key, val) {
  if (thumbCache.has(key)) thumbCache.delete(key);
  else if (thumbCache.size >= MAX_THUMB_CACHE) {
    const oldest = thumbCache.keys().next().value;
    if (oldest !== undefined) thumbCache.delete(oldest);
  }
  thumbCache.set(key, val);
}

/** @param {any} entry @returns {"ok" | "err" | undefined} */
export function getThumbCacheState(entry) {
  return lruGet(thumbCacheKey(entry));
}

export function resetThumbCache() {
  thumbCache.clear();
}

/**
 * Returns true when an entry is eligible for a live thumbnail in Icons view.
 * @param {any} entry
 * @param {any} [pane]
 */
export function isThumbEligible(entry, pane) {
  if (!entry || entry.isDir || entry.broken) return false;
  if (state.settings?.view !== "icons") return false;
  if (pane && inTrash(pane)) return false;
  const path = String(entry.path || "");
  if (!path) return false;
  if (path.startsWith("archive://") || path.startsWith("remote://"))
    return false;
  const ext = extensionOf(entry.name || path).toLowerCase();
  return THUMB_EXTS.has(ext);
}

function pumpQueue() {
  if (typeof document === "undefined") {
    queue.length = 0;
    active.clear();
    return;
  }
  while (active.size < MAX_THUMB_CONCURRENCY && queue.length > 0) {
    const job = queue.shift();
    if (!job) break;
    const pst = paneStates.get(job.pane);
    if (!pst || pst.gen !== job.gen || !job.iconEl.isConnected) continue;
    if (lruGet(job.key) === "err") continue;
    if (job.iconEl.querySelector("img.fm-icon-thumb")) continue;
    startJob(job, pst);
  }
}

/**
 * @param {ThumbJob} job
 * @param {{ observer: IntersectionObserver | null, gen: number, wrap: HTMLElement | null }} pst
 */
function startJob(job, pst) {
  active.add(job);
  const img = h("img", {
    class: "fm-icon-thumb",
    alt: "",
    decoding: "async",
    loading: "lazy",
  });
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    active.delete(job);
    pumpQueue();
  };
  img.addEventListener("load", () => {
    if (typeof document === "undefined") {
      active.delete(job);
      return;
    }
    lruSet(job.key, "ok");
    if (pst.gen === job.gen && img.isConnected && job.iconEl.isConnected) {
      job.iconEl.classList.add("has-thumb");
    }
    finish();
  });
  img.addEventListener("error", () => {
    if (typeof document === "undefined") {
      active.delete(job);
      return;
    }
    lruSet(job.key, "err");
    if (job.iconEl.isConnected) job.iconEl.classList.remove("has-thumb");
    img.remove();
    finish();
  });
  job.iconEl.append(img);
  img.src = job.url;
  if (img.complete && img.naturalWidth > 0) {
    lruSet(job.key, "ok");
    job.iconEl.classList.add("has-thumb");
    finish();
  }
}

/** @param {ThumbJob} job */
function enqueue(job) {
  if (typeof document === "undefined") return;
  if (job.iconEl.dataset.thumbQueued === job.key) return;
  if (lruGet(job.key) === "err") return;
  if (job.iconEl.querySelector("img.fm-icon-thumb")) return;
  job.iconEl.dataset.thumbQueued = job.key;
  queue.push(job);
  pumpQueue();
}

/**
 * Disconnects any active thumbnail observer and drops pending jobs for `pane`.
 * @param {object} pane
 */
export function clearIconThumbs(pane) {
  const st = stateFor(pane);
  st.gen++;
  if (st.observer) {
    st.observer.disconnect();
    st.observer = null;
  }
  st.wrap = null;
  for (let i = queue.length - 1; i >= 0; i--) {
    if (queue[i].pane === pane) queue.splice(i, 1);
  }
  for (const job of [...active]) {
    if (job.pane === pane) active.delete(job);
  }
}

/**
 * Attaches live thumbnail loading for eligible Icons view rows inside `container`.
 * @param {any} pane
 * @param {HTMLElement | null} container
 * @param {HTMLElement | null} wrap
 * @param {any[]} entries
 * @param {{ reset?: boolean }} [opts]
 */
export function observeIconThumbs(
  pane,
  container,
  wrap,
  entries,
  { reset = false } = {},
) {
  if (reset) clearIconThumbs(pane);
  if (
    typeof document === "undefined" ||
    !container ||
    state.settings?.view !== "icons" ||
    inTrash(pane)
  ) {
    return;
  }
  const st = stateFor(pane);
  const byPath = new Map();
  for (const e of entries) {
    if (e?.path) byPath.set(e.path, e);
  }
  /** @type {WeakMap<Element, ThumbJob>} */
  const rowJobs = new WeakMap();

  const hasIO = typeof IntersectionObserver === "function";
  if (hasIO && (!st.observer || st.wrap !== wrap)) {
    if (st.observer) st.observer.disconnect();
    st.wrap = wrap;
    const gen = st.gen;
    st.observer = new IntersectionObserver(
      (records) => {
        if (typeof document === "undefined" || st.gen !== gen) return;
        for (const rec of records) {
          if (!rec.isIntersecting) continue;
          const el = rec.target;
          st.observer?.unobserve(el);
          const job = rowJobs.get(el);
          if (job) enqueue(job);
        }
      },
      { root: wrap || null, rootMargin: "160px" },
    );
  }

  const rows = container.querySelectorAll(".row");
  rows.forEach((row) => {
    if (!(row instanceof HTMLElement)) return;
    const keyPath = row.dataset.key;
    if (!keyPath) return;
    const entry = byPath.get(keyPath);
    if (!isThumbEligible(entry, pane)) return;
    const iconEl = row.querySelector(".c-icon");
    if (!(iconEl instanceof HTMLElement)) return;
    const cacheKey = thumbCacheKey(entry);
    if (iconEl.dataset.thumbKey === cacheKey) return;
    iconEl.dataset.thumbKey = cacheKey;
    if (lruGet(cacheKey) === "err") return;
    /** @type {ThumbJob} */
    const job = {
      pane,
      iconEl,
      url: `${rawUrl(entry.path)}&thumb=1`,
      key: cacheKey,
      gen: st.gen,
    };
    if (hasIO && st.observer) {
      rowJobs.set(row, job);
      st.observer.observe(row);
    } else {
      enqueue(job);
    }
  });
}
