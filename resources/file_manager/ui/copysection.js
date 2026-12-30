// Lazy boot shim for `copysectionFull.js`.
// Defers scanning and Copy-button injection until after first paint.

/** @type {typeof import("./copysectionFull.js") | null} */
let loaded = null;
/** @type {Promise<typeof import("./copysectionFull.js")> | null} */
let pending = null;
let startedWanted = false;
/** @type {Array<{ el: Element, getData: () => { text?: string, tsv?: string, markdown?: string, json?: string } | null, title?: string, cancelled: boolean, unsub?: Function }>} */
const queuedSources = [];

function loadCopySections() {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import("./copysectionFull.js")
      .then((mod) => {
        loaded = mod;
        while (queuedSources.length) {
          const item = queuedSources.shift();
          if (!item || item.cancelled) continue;
          item.unsub = mod.registerCopySource(
            item.el,
            item.getData,
            item.title,
          );
        }
        if (startedWanted) mod.startCopySections();
        return mod;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

export function startCopySections() {
  startedWanted = true;
  if (loaded) return loaded.startCopySections();
  const boot = () => {
    if (startedWanted) loadCopySections().catch(() => {});
  };
  if (
    typeof window !== "undefined" &&
    typeof window.requestIdleCallback === "function"
  ) {
    window.requestIdleCallback(boot, { timeout: 1200 });
  } else {
    setTimeout(boot, 80);
  }
}

export function stopCopySections() {
  startedWanted = false;
  if (loaded) return loaded.stopCopySections();
}

export function scanCopySections(root) {
  if (loaded) return loaded.scanCopySections(root);
  loadCopySections()
    .then((mod) => mod.scanCopySections(root))
    .catch(() => {});
}

export const copySectionCount = () => (loaded ? loaded.copySectionCount() : 0);

/**
 * @param {Element} el
 * @param {() => { text?: string, tsv?: string, markdown?: string, json?: string } | null} getData
 * @param {string} [title]
 */
export function registerCopySource(el, getData, title) {
  if (loaded) return loaded.registerCopySource(el, getData, title);
  const item = { el, getData, title, cancelled: false, unsub: undefined };
  queuedSources.push(item);
  return () => {
    item.cancelled = true;
    item.unsub?.();
  };
}

export function copySectionNow(el, opts = {}) {
  if (loaded) return loaded.copySectionNow(el, opts);
  return loadCopySections().then((mod) => mod.copySectionNow(el, opts));
}
