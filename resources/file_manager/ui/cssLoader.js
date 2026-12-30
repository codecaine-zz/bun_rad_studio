// On-demand stylesheet loader for cold-boot CSS trimming.
// Avoids inline onload handlers in index.html so CSP and UI structure checks stay strict.

/** @type {Map<string, Promise<HTMLLinkElement | null>>} */
const pendingSheets = new Map();
let warmed = false;

/**
 * Ensures `<link rel="stylesheet" href="...">` is present and active in `document.head`.
 * Safe to call repeatedly; concurrent calls share the same promise.
 * @param {string} href
 * @returns {Promise<HTMLLinkElement | null>}
 */
export function ensureStylesheet(href) {
  if (typeof document === "undefined" || !document.head) {
    return Promise.resolve(null);
  }
  const existing = /** @type {HTMLLinkElement | null} */ (
    document.querySelector(`link[rel="stylesheet"][href="${href}"]`)
  );
  if (existing) {
    if (existing.media && existing.media !== "all") {
      existing.media = "all";
    }
    const cached = pendingSheets.get(href);
    if (cached) return cached;
    if (existing.sheet) return Promise.resolve(existing);
    const wait = new Promise((resolve) => {
      const done = () => resolve(existing);
      existing.addEventListener("load", done, { once: true });
      existing.addEventListener("error", done, { once: true });
      // Fallback in case the sheet finished loading before listeners attached or in JSDOM.
      setTimeout(done, 1500);
    });
    pendingSheets.set(href, wait);
    return wait;
  }
  const cached = pendingSheets.get(href);
  if (cached) return cached;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  const promise = new Promise((resolve) => {
    const done = () => resolve(link);
    link.addEventListener("load", done, { once: true });
    link.addEventListener("error", done, { once: true });
    setTimeout(done, 2500);
  });
  pendingSheets.set(href, promise);
  document.head.append(link);
  return promise;
}

/**
 * Synchronously activates the pre-declared non-blocking `/ui/themeEffects.css` link
 * whenever a non-Plain palette, immersion FX profile, or Quick-Cycle HUD is used.
 */
export function enableThemeEffectsCss() {
  if (typeof document === "undefined") return;
  const link = /** @type {HTMLLinkElement | null} */ (
    document.querySelector(
      'link[rel="stylesheet"][href="/ui/themeEffects.css"]',
    )
  );
  if (link) {
    if (link.media && link.media !== "all") link.media = "all";
    return;
  }
  ensureStylesheet("/ui/themeEffects.css").catch(() => {});
}

const DEFERRED_SHEETS = ["/ui/power.css", "/ui/player.css"];

/**
 * Warms deferred panel stylesheets after initial first paint so tools, player,
 * and Quick-Cycle HUD styles are ready before the user opens them.
 */
export function warmDeferredStylesheets() {
  if (
    warmed ||
    typeof window === "undefined" ||
    typeof document === "undefined"
  )
    return;
  warmed = true;
  const run = () => {
    for (const href of DEFERRED_SHEETS) {
      ensureStylesheet(href).catch(() => {});
    }
    enableThemeEffectsCss();
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout: 1500 });
  } else {
    setTimeout(run, 120);
  }
}
