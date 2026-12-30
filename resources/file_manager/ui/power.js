// The "Power tools" panel: a tab per tool (Find, Watch, Crypto, IP info, Network, Replace, Calculator, Timer, Code ...).
// Each tool lives in its own module and registers itself with registerPowerTab(); this file only owns the frame:
// the tab strip, keyboard use, and handing each tab a container to draw into. WHERE the panel sits (filling the
// window in the Tools view, or beside the files in the Split view) is decided by workspace.js, which plugs in
// through setPowerHost(); without one (a page that only mounts this file) the panel simply shows and hides.
import { call } from "./api.js";
import { copyToClipboard } from "./copyclip.js";
import { $, clear, h } from "./dom.js";
import { hintOf, matchesAction } from "./keymap.js";
import { showMenu, toast } from "./menus.js";
import { emit, on, state } from "./state.js";

/** The groups the tab strip is arranged in, in this order. A tab can name one with `group`. */
const GROUPS = [
  ["files", "Files and text"],
  ["data", "Databases"],
  ["media", "Pictures and media"],
  ["automate", "Automate"],
  ["security", "Security"],
  ["network", "Network"],
  ["handy", "Handy"],
  ["more", "More"],
];
const DEFAULT_GROUP = {
  find: "files",
  compare: "files",
  projects: "files",
  sd: "files",
  code: "files",
  dev: "files",
  databases: "data",
  paint: "media",
  phonon: "media",
  transcribe: "media",
  watch: "automate",
  actions: "automate",
  rad: "automate",
  serve: "automate",
  ollama: "automate",
  bionic: "automate",
  crypto: "security",
  vault: "security",
  ip: "network",
  net: "network",
  calc: "handy",
  timer: "handy",
  qr: "handy",
};
const EMBEDDED_IDS = new Set([
  "calc",
  "timer",
  "paint",
  "balatro",
  "blackjack",
  "breakout",
  "codecaine_bros",
  "connect4",
  "dr_codecaine",
  "flappy_bird",
  "frogger",
  "lolo",
  "math_munchers",
  "maze_generator",
  "minesweeper",
  "pacman",
  "poker",
  "pong",
  "rat_screw",
  "rodents_revenge",
  "skifree",
  "snake",
  "tetris",
  "tictactoe",
  "typing",
  "word_search",
  "yahtzee",
  "jezzball",
  "chips_challenge",
  "pipe_dream",
  "solitaire",
  "pinball",
  "asteroids",
  "space_invaders",
  "bomberman",
  "missile_command",
  "qbert",
  "centipede",
  "artillery",
  "pool",
  "lunar_lander",
  "cyber2048",
  "sokoban",
  "reversi_checkers",
  "uno",
  "bowling",
  "darts",
  "bejeweled",
  "balloon_fight",
  "marble_madness",
  "mappy",
  "cyber_maker",
]);
const HOSTED_IDS = new Set(["api", "bundler", "env"]);

/** @type {Array<{ id: string, label: string, icon: string, tip: string, group?: string, css?: string[], mount: ((root: HTMLElement) => ({ show?: (opts?: any) => void, hide?: () => void } | void)) | null, lazyLoad?: (() => Promise<any>) | null }>} */
const tabs = [];
const mounted = new Map();
let activeId = null;
/** @type {{ open: (tabId?: string, opts?: any) => void, leave: () => void } | null} */
let host = null;
let pendingLoad = Promise.resolve();

/** Resolves once any in-flight lazy Power Tool module has finished loading and mounting. */
export const whenPowerReady = () => pendingLoad;

/** @type {Map<string, Promise<void>>} */
const stylesheetPromises = new Map();

/**
 * Inserts a tool stylesheet into `<head>` before `/ui/themeEffects.css` once (preserving cascade specificity).
 * Resolves immediately under JSDOM; in real browsers awaits `load`/`error` with a 300ms safety timeout.
 */
export function ensureStylesheet(href) {
  if (!href || typeof document === "undefined" || !document.head)
    return Promise.resolve();
  const cached = stylesheetPromises.get(href);
  if (cached) return cached;
  const escaped = href.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  if (
    document.head.querySelector(`link[rel="stylesheet"][href="${escaped}"]`)
  ) {
    const done = Promise.resolve();
    stylesheetPromises.set(href, done);
    return done;
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  const anchor = document.head.querySelector(
    'link[rel="stylesheet"][href="/ui/themeEffects.css"]',
  );
  if (anchor && anchor.parentNode === document.head)
    document.head.insertBefore(link, anchor);
  else document.head.append(link);

  const isJsdom = /jsdom/i.test(globalThis.navigator?.userAgent ?? "");
  if (isJsdom) {
    const done = Promise.resolve();
    stylesheetPromises.set(href, done);
    return done;
  }
  const ready = new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, 300);
    link.addEventListener("load", finish, { once: true });
    link.addEventListener("error", finish, { once: true });
  });
  stylesheetPromises.set(href, ready);
  return ready;
}

const groupOf = (t) =>
  GROUPS.some(([g]) => g === t.group)
    ? t.group
    : (DEFAULT_GROUP[t.id] ?? "more");

/** The tools in the order the tab strip shows them within a group; a tool not listed comes after these. */
const TOOL_ORDER = [
  "find",
  "compare",
  "sd",
  "code",
  "dev",
  "projects",
  "bundler",
  "watch",
  "actions",
  "rad",
  "cliutils",
  "serve",
  "ollama",
  "bionic",
  "crypto",
  "vault",
  "env",
  "ip",
  "net",
  "subs",
  "downloads",
  "api",
  "calc",
  "timer",
  "qr",
  "imagestudio",
  "paint",
  "player",
  "mediastudio",
  "phonon",
  "transcribe",
  "databases",
  "tasks",
  "sysinfo",
  "games",
];

/** The tabs in the order they are shown: grouped, then in a steady order within a group. */
function orderedTabs() {
  const rank = (t) =>
    TOOL_ORDER.includes(t.id) ? TOOL_ORDER.indexOf(t.id) : TOOL_ORDER.length;
  return GROUPS.flatMap(([g]) =>
    tabs.filter((t) => groupOf(t) === g).sort((a, b) => rank(a) - rank(b)),
  );
}

function matchingTabs() {
  const filter = /** @type {HTMLInputElement | null} */ ($("#power-filter"));
  const words = (filter?.value ?? "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return orderedTabs().filter((t) => {
    const text =
      `${t.label} ${t.tip} ${GROUPS.find(([g]) => g === groupOf(t))?.[1] ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

export function isPowerExpanded() {
  return !!document.getElementById("app")?.classList.contains("power-max");
}

function syncExpandButtons(on) {
  const hint = hintOf("app.expandTool");
  const btn = /** @type {HTMLElement | null} */ ($("#power-expand"));
  if (btn) {
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "⛶ Restore" : "⛶ Expand";
    btn.title = on
      ? `Restore the File Manager bars and tabs (Esc)${hint}`
      : `Fill the whole window with this tool (press Esc to restore)${hint}`;
  }
  const restoreBtn = /** @type {HTMLElement | null} */ ($("#power-restore"));
  if (restoreBtn)
    restoreBtn.title = `Restore the File Manager bars and tabs (Esc)${hint}`;
  const maxBar = /** @type {HTMLElement | null} */ ($("#power-max-bar"));
  if (maxBar) maxBar.hidden = !on;
  if (typeof document !== "undefined") {
    for (const b of /** @type {NodeListOf<HTMLElement>} */ (
      document.querySelectorAll(".embed-expand")
    )) {
      b.setAttribute("aria-pressed", String(on));
      b.textContent = on ? "⛶ Restore" : "⛶ Expand";
      b.title = on
        ? `Restore the File Manager bars and tabs (Esc)${hint}`
        : `Fill the whole window with this app (press Esc to restore)${hint}`;
    }
  }
}

export function setPowerExpanded(expanded) {
  const app =
    typeof document === "undefined" ? null : document.getElementById("app");
  if (!app) return;
  const on = Boolean(expanded) && powerIsOpen();
  if (on && app.classList.contains("term-max")) {
    document.getElementById?.("terminal-expand")?.click?.();
  }
  app.classList.toggle("power-max", on);
  syncExpandButtons(on);
  emit("power-max", on);
  const frames =
    mounted.get(activeId)?.root?.querySelectorAll?.("iframe") ?? [];
  const frame = [...frames].find((f) => !f.closest("[hidden]"));
  if (frame) {
    try {
      frame.focus();
      const childWin = frame.contentWindow?.frames?.length
        ? frame.contentWindow.frames[0]
        : frame.contentWindow;
      childWin?.focus?.();
      frame.contentWindow?.dispatchEvent?.(new Event("resize"));
    } catch {
      /* cross-origin frame */
    }
  } else if (on) {
    focusPowerPane(activeId);
  }
}

export function togglePowerExpanded() {
  const app =
    typeof document === "undefined" ? null : document.getElementById("app");
  if (app?.classList.contains("db-studio-max")) {
    /** @type {HTMLElement | null} */ (
      app.querySelector(".db-studio:not([hidden]) .db-expand")
    )?.click();
    return;
  }
  if (app?.classList.contains("term-max")) {
    document.getElementById?.("terminal-expand")?.click?.();
    return;
  }
  const activeEl =
    typeof document === "undefined" ? null : document.activeElement;
  const termExpandBtn =
    typeof document === "undefined"
      ? null
      : document.getElementById?.("terminal-expand");
  if (
    termExpandBtn &&
    !isPowerExpanded() &&
    (!powerIsOpen() ||
      (state.terminalOpen && !activeEl?.closest?.("#power-panel")))
  ) {
    termExpandBtn.click();
    return;
  }
  if (isPowerExpanded()) {
    setPowerExpanded(false);
    return;
  }
  if (!powerIsOpen()) openPower();
  setPowerExpanded(true);
}

/** Opens the Tools panel if needed, restores the filter bar if compact/expanded, and focuses the tool filter input. */
export function focusPowerFilter() {
  if (!powerIsOpen()) openPower();
  if (isPowerExpanded()) setPowerExpanded(false);
  if (isPowerCompact()) setPowerCompact(false);
  const filter = /** @type {HTMLInputElement | null} */ ($("#power-filter"));
  if (!filter) return;
  filter.focus();
  filter.select?.();
}

export function isPowerCompact() {
  return !!document.getElementById("app")?.classList.contains("power-compact");
}

export function setPowerCompact(compact) {
  const app =
    typeof document === "undefined" ? null : document.getElementById("app");
  if (!app) return;
  const on = Boolean(compact);
  app.classList.toggle("power-compact", on);
  const btn = /** @type {HTMLElement | null} */ ($("#power-compact"));
  if (btn) {
    btn.setAttribute("aria-pressed", String(on));
    btn.title = on
      ? "Show the tool filter bar and app notes again"
      : "Hide the tool filter bar and app notes for extra room";
  }
  emit("power-compact", on);
}

export function togglePowerCompact() {
  setPowerCompact(!isPowerCompact());
}

/** The browser address for any tool: embedded apps and hosted studios use the alternate loopback origin; File Manager tools use ?tool=<id>&max=1. */
export async function resolveToolBrowserUrl(id = activeId) {
  const target = id || activeId;
  if (!target) return "";
  const other = location.hostname === "localhost" ? "127.0.0.1" : "localhost";
  const altOrigin = `${location.protocol}//${other}${location.port ? `:${location.port}` : ""}`;
  if (EMBEDDED_IDS.has(target)) return `${altOrigin}/app/${target}/`;
  if (HOSTED_IDS.has(target)) {
    const existing = $(
      `#power-pane-${target} iframe.embed-frame`,
    )?.getAttribute("src");
    if (existing) return existing;
    const r = await call("studios/open", { id: target });
    return `${altOrigin}/app/hosted/${target}/?s=${encodeURIComponent(r.secret)}`;
  }
  return `${location.origin}/?tool=${encodeURIComponent(target)}&max=1`;
}

/** Opens the specified (or currently active) tool in its own standalone desktop window. */
export async function openToolInWindow(id = activeId) {
  const target = id || activeId;
  if (!target) return;
  try {
    const res = await call("studios/window", {
      id: target,
      path: state.path || "",
    });
    toast(`Opened ${res.title || "tool"} in a separate window.`);
    return res;
  } catch (err) {
    toast(err?.message || "Couldn't open a separate window.", {
      kind: "error",
    });
    return null;
  }
}

/** Opens the specified (or currently active) tool in the user's system web browser. */
export async function openToolInBrowser(id = activeId, customUrl = "") {
  const target = id || activeId;
  if (!target && !customUrl) return;
  try {
    const url = customUrl || (await resolveToolBrowserUrl(target));
    const res = await call("studios/browser", { id: target, url });
    toast("Opened in your web browser.");
    return res;
  } catch (err) {
    toast(err?.message || "Couldn't open your web browser.", { kind: "error" });
    return null;
  }
}

/**
 * Adds a tool to the panel. `mount(root)` runs once, the first time the tab is opened, and may return
 * `{ show(opts), hide() }` hooks that run each time the tab is shown or left.
 * If a lazy stub with the same `id` was registered earlier, it is upgraded in place.
 */
export function registerPowerTab(tab) {
  const existing = tabs.find((t) => t.id === tab.id);
  if (existing) {
    Object.assign(existing, tab, {
      css: tab.css ?? existing.css,
      lazyLoad: null,
    });
  } else {
    tabs.push(tab);
  }
  renderTabs();
  emit("power-tabs");
}

/**
 * Registers lightweight tab metadata whose JS module and CSS stylesheet load only when the user opens the tab.
 */
export function registerLazyPowerTab({
  id,
  label,
  icon,
  tip,
  group = undefined,
  css = [],
  load,
}) {
  const existing = tabs.find((t) => t.id === id);
  if (existing) {
    if (typeof existing.mount === "function") {
      if (css.length && (!existing.css || !existing.css.length))
        existing.css = css;
      return;
    }
    Object.assign(existing, {
      label,
      icon,
      tip,
      group,
      css,
      lazyLoad: load,
      mount: null,
    });
  } else {
    tabs.push({
      id,
      label,
      icon,
      tip,
      group,
      css,
      lazyLoad: load,
      mount: null,
    });
  }
  renderTabs();
  emit("power-tabs");
}

/** A read-only list of the tools, as the tab strip shows them: { id, label, icon, tip, group, groupLabel }. */
export function listPowerTabs() {
  return orderedTabs().map((t) => ({
    id: t.id,
    label: t.label,
    icon: t.icon,
    tip: t.tip,
    group: groupOf(t),
    groupLabel: GROUPS.find(([g]) => g === groupOf(t))?.[1] ?? "More",
  }));
}

export const powerIsOpen = () => {
  const p = /** @type {HTMLElement | null} */ ($("#power-panel"));
  return !!p && !p.hidden;
};
export const activePowerTab = () => activeId;

/** Moves keyboard focus into the active tool's content (or visible iframe) so shortcuts work immediately. */
export function focusPowerPane(id = activeId) {
  const entry = mounted.get(id);
  if (!entry || entry.root.hidden) return false;
  const active =
    typeof document !== "undefined" ? document.activeElement : null;
  if (active && entry.root.contains(active) && active !== entry.root) {
    if (active.tagName === "IFRAME") {
      try {
        /** @type {HTMLIFrameElement} */ (active).contentWindow?.focus?.();
      } catch {
        /* cross-origin frame */
      }
    }
    return true;
  }
  const frames = entry.root.querySelectorAll?.("iframe") ?? [];
  const frame = [...frames].find((f) => !f.closest?.("[hidden]"));
  if (frame) {
    try {
      frame.focus?.();
      frame.contentWindow?.focus?.();
    } catch {
      /* cross-origin frame */
    }
    return true;
  }
  if (typeof entry.hooks?.focus === "function") {
    entry.hooks.focus();
    return true;
  }
  entry.root.focus?.({ preventScroll: true });
  return true;
}

/** Forgets which tools were opened and where the panel lives (tools stay registered). For tests that start the page more than once in one process. */
export function resetPower() {
  for (const entry of mounted.values()) {
    try {
      entry.hooks?.hide?.();
    } catch {}
    try {
      entry.hooks?.dispose?.();
    } catch {}
  }
  mounted.clear();
  activeId = null;
  host = null;
  if (typeof document !== "undefined") {
    const app = document.getElementById("app");
    app?.classList.remove("power-max", "power-compact", "power-open");
  }
}

/** Lets the workspace decide where the panel goes: `open(tabId, opts)` must end by calling revealPower(). */
export function setPowerHost(next) {
  host = next;
}

function updateScrollButtons() {
  const strip = $("#power-tabs");
  if (!strip) return;
  const more = strip.scrollWidth > strip.clientWidth + 1;
  const left = /** @type {HTMLElement | null} */ ($("#power-scroll-left"));
  const right = /** @type {HTMLElement | null} */ ($("#power-scroll-right"));
  if (left) left.hidden = !more || strip.scrollLeft <= 0;
  if (right)
    right.hidden =
      !more || strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
}

/** Scrolls the tab strip, if it needs it, so the chosen tab is fully showing. */
function keepTabInView(id) {
  const strip = $("#power-tabs");
  const tab = /** @type {HTMLElement | null} */ ($(`#power-tab-${id}`));
  if (!strip || !tab) return;
  const left = tab.offsetLeft;
  const right = left + tab.offsetWidth;
  if (left < strip.scrollLeft) strip.scrollLeft = Math.max(0, left - 8);
  else if (right > strip.scrollLeft + strip.clientWidth)
    strip.scrollLeft = right - strip.clientWidth + 8;
  updateScrollButtons();
}

function renderTabs() {
  const strip = typeof document === "undefined" ? null : $("#power-tabs");
  if (!strip) return;
  clear(strip);
  const matches = matchingTabs();
  const filtering = !!(
    /** @type {HTMLInputElement | null} */ ($("#power-filter"))?.value.trim()
  );
  strip.classList.toggle("filtered", filtering);
  const clearFilter = /** @type {HTMLElement | null} */ (
    $("#power-filter-clear")
  );
  if (clearFilter) clearFilter.hidden = !filtering;
  const status = $("#power-filter-status");
  if (status)
    status.textContent = filtering
      ? matches.length
        ? `${matches.length} tool${matches.length === 1 ? "" : "s"} found. Enter opens the first.`
        : "No tools match. Try another word or Clear."
      : "";
  const focusId = matches.some((t) => t.id === activeId)
    ? activeId
    : matches[0]?.id;
  const pane = mounted.get(activeId)?.root;
  if (pane) {
    if (matches.some((t) => t.id === activeId)) {
      pane.setAttribute("aria-labelledby", `power-tab-${activeId}`);
      pane.removeAttribute("aria-label");
    } else {
      pane.removeAttribute("aria-labelledby");
      pane.setAttribute(
        "aria-label",
        tabs.find((t) => t.id === activeId)?.label || "Tool",
      );
    }
  }
  let previous = null;
  for (const t of matches) {
    const group = groupOf(t);
    if (previous !== null && previous !== group)
      strip.append(h("span", { class: "power-sep", "aria-hidden": "true" }));
    previous = group;
    const pinned = (state.settings?.favoriteTools ?? []).includes(t.id);
    strip.append(
      h(
        "button",
        {
          type: "button",
          role: "tab",
          id: `power-tab-${t.id}`,
          class: `power-tab${t.id === activeId ? " active" : ""}${pinned ? " is-pinned" : ""}`,
          "aria-selected": String(t.id === activeId),
          "aria-controls": `power-pane-${t.id}`,
          tabindex: t.id === focusId ? "0" : "-1",
          title: `${t.label}: ${t.tip}`,
          onclick: () => {
            selectTab(t.id);
            focusPowerPane(t.id);
          },
          oncontextmenu: (e) => {
            e.preventDefault();
            const isPinned = (state.settings?.favoriteTools ?? []).includes(
              t.id,
            );
            showMenu(
              [
                {
                  label: isPinned ? "Unpin tool" : "Pin tool to quick bar",
                  icon: isPinned ? "☆" : "⭐",
                  action: () => toggleFavoriteTool(t.id),
                },
                {
                  label: "Open in separate window",
                  icon: "🪟",
                  action: () => void openToolInWindow(t.id),
                },
                {
                  label: "Open in web browser",
                  icon: "🌐",
                  action: () => void openToolInBrowser(t.id),
                },
              ],
              { x: e.clientX, y: e.clientY, label: t.label },
            );
          },
        },
        h("span", { class: "pt-icon", "aria-hidden": "true" }, t.icon),
        h("span", { class: "pt-label" }, t.label),
      ),
    );
  }
  syncPinButton();
  renderQuickStrip();
  updateScrollButtons();
}

let toolPrefsRev = 0;

function saveToolPrefs(patch) {
  if (!state.settings) return;
  const rev = ++toolPrefsRev;
  Object.assign(state.settings, patch);
  emit("settings", patch);
  call("settings", { set: patch })
    .then((r) => {
      if (r?.settings && rev === toolPrefsRev) {
        state.settings = r.settings;
        emit("settings", patch);
      }
    })
    .catch(() => {});
}

export function toggleFavoriteTool(id = activeId) {
  const target = id || activeId;
  if (!target || !state.settings) return;
  const cur = Array.isArray(state.settings.favoriteTools)
    ? [...state.settings.favoriteTools]
    : [];
  const idx = cur.indexOf(target);
  const pinned = idx < 0;
  if (pinned) cur.push(target);
  else cur.splice(idx, 1);
  saveToolPrefs({ favoriteTools: cur.slice(0, 24) });
  const label = tabs.find((t) => t.id === target)?.label || target;
  toast(pinned ? `Pinned ${label} to quick tools.` : `Unpinned ${label}.`);
  syncPinButton();
  renderQuickStrip();
}

function recordRecentTool(id) {
  if (!id || !state.settings) return;
  const cur = Array.isArray(state.settings.recentTools)
    ? state.settings.recentTools
    : [];
  if (cur[0] === id) return;
  const next = [id, ...cur.filter((x) => x !== id)].slice(0, 8);
  const rev = ++toolPrefsRev;
  state.settings.recentTools = next;
  call("settings", { set: { recentTools: next } })
    .then((r) => {
      if (r?.settings && rev === toolPrefsRev) {
        state.settings = r.settings;
      }
    })
    .catch(() => {});
}

function syncPinButton() {
  const pinBtn = typeof document === "undefined" ? null : $("#power-pin");
  if (!pinBtn) return;
  const pinned =
    !!activeId && (state.settings?.favoriteTools ?? []).includes(activeId);
  pinBtn.setAttribute("aria-pressed", String(pinned));
  pinBtn.textContent = pinned ? "★ Pinned" : "☆ Pin";
  const label = tabs.find((t) => t.id === activeId)?.label || "current tool";
  /** @type {HTMLElement} */ (pinBtn).title = pinned
    ? `Unpin ${label} from your quick tools`
    : `Pin ${label} to your quick tools bar and Home`;
}

function renderQuickStrip() {
  const bar =
    typeof document === "undefined"
      ? null
      : /** @type {HTMLElement | null} */ ($("#power-quick-strip"));
  if (!bar) return;
  const favIds = (state.settings?.favoriteTools ?? []).filter((id) =>
    tabs.some((t) => t.id === id),
  );
  const recentIds = (state.settings?.recentTools ?? [])
    .filter((id) => !favIds.includes(id) && tabs.some((t) => t.id === id))
    .slice(0, 5);
  if (!favIds.length && recentIds.length < 2) {
    clear(bar);
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  const chip = (id, isFav) => {
    const t = tabs.find((x) => x.id === id);
    if (!t) return null;
    return h(
      "button",
      {
        type: "button",
        class: `power-quick-chip${id === activeId ? " active" : ""}${isFav ? " fav" : ""}`,
        title: `${isFav ? "Pinned tool" : "Recent tool"}: ${t.label} (${t.tip})`,
        onclick: () => {
          selectTab(t.id);
          focusPowerPane(t.id);
        },
        oncontextmenu: (e) => {
          e.preventDefault();
          const nowPinned = (state.settings?.favoriteTools ?? []).includes(
            t.id,
          );
          showMenu(
            [
              {
                label: nowPinned ? "Unpin tool" : "Pin tool to quick bar",
                icon: nowPinned ? "☆" : "⭐",
                action: () => toggleFavoriteTool(t.id),
              },
            ],
            { x: e.clientX, y: e.clientY, label: t.label },
          );
        },
      },
      h("span", { "aria-hidden": "true" }, isFav ? `★ ${t.icon}` : t.icon),
      ` ${t.label}`,
    );
  };
  const nodes = [];
  if (favIds.length) {
    nodes.push(h("span", { class: "power-quick-label" }, "Pinned:"));
    for (const id of favIds) {
      const c = chip(id, true);
      if (c) nodes.push(c);
    }
  }
  if (recentIds.length) {
    nodes.push(h("span", { class: "power-quick-label" }, "Recent:"));
    for (const id of recentIds) {
      const c = chip(id, false);
      if (c) nodes.push(c);
    }
  }
  bar.replaceChildren(...nodes);
}

function mountRegisteredTab(tab, entry) {
  if (entry.mounted || typeof tab.mount !== "function") return;
  clear(entry.root);
  let hooks;
  try {
    hooks = tab.mount(entry.root) ?? {};
  } catch (err) {
    console.error(`The ${tab.label} tool failed to start`, err);
    entry.root.replaceChildren(
      h(
        "p",
        { class: "power-error", role: "alert" },
        `The ${tab.label} tool couldn't start.`,
      ),
    );
    hooks = {};
  }
  entry.hooks = hooks;
  entry.mounted = true;
}

function selectTab(id, opts) {
  const tab = tabs.find((t) => t.id === id);
  if (!tab) return;
  if (!matchingTabs().some((t) => t.id === id)) {
    const filter = /** @type {HTMLInputElement | null} */ ($("#power-filter"));
    if (filter) filter.value = "";
  }
  const cssReady =
    Array.isArray(tab.css) && tab.css.length > 0
      ? Promise.all(tab.css.map((href) => ensureStylesheet(href))).then(
          () => {},
        )
      : Promise.resolve();
  if (Array.isArray(tab.css) && tab.css.length > 0) {
    pendingLoad = pendingLoad.then(
      () => cssReady,
      () => cssReady,
    );
  }
  const body = $("#power-body");
  if (activeId && activeId !== id) mounted.get(activeId)?.hooks?.hide?.();
  const changed = activeId !== id;
  activeId = id;
  for (const entry of mounted.values()) entry.root.hidden = entry.id !== id;
  let entry = mounted.get(id);
  if (!entry) {
    const root = h("div", {
      class: "power-pane",
      id: `power-pane-${id}`,
      role: "tabpanel",
      tabindex: "-1",
      "aria-labelledby": `power-tab-${id}`,
    });
    body.append(root);
    entry = {
      id,
      root,
      hooks: {},
      mounted: false,
      loading: null,
      latestOpts: opts,
    };
    mounted.set(id, entry);
  } else {
    entry.latestOpts = opts;
  }
  entry.root.hidden = false;
  if (changed) recordRecentTool(id);
  syncExpandButtons(isPowerExpanded());
  renderTabs();
  keepTabInView(id);

  if (typeof tab.mount === "function") {
    mountRegisteredTab(tab, entry);
    try {
      entry.hooks?.show?.(opts);
    } catch (err) {
      console.error(`The ${tab.label} tool failed to show`, err);
    }
  } else if (typeof tab.lazyLoad === "function" && !entry.loading) {
    entry.root.replaceChildren(
      h(
        "p",
        { class: "power-loading pw-hint", role: "status" },
        `Loading ${tab.label}…`,
      ),
    );
    const loadTask = Promise.all([
      Promise.resolve().then(() => tab.lazyLoad()),
      cssReady,
    ])
      .then(() => {
        entry.loading = null;
        if (!mounted.has(id) || mounted.get(id) !== entry) return;
        const currentTab = tabs.find((t) => t.id === id);
        if (!currentTab || typeof currentTab.mount !== "function") {
          entry.root.replaceChildren(
            h(
              "p",
              { class: "power-error", role: "alert" },
              `The ${tab.label} tool couldn't start.`,
            ),
          );
          return;
        }
        mountRegisteredTab(currentTab, entry);
        if (activeId === id && powerIsOpen()) {
          try {
            entry.hooks?.show?.(entry.latestOpts);
          } catch (err) {
            console.error(`The ${currentTab.label} tool failed to show`, err);
          }
          const activeEl =
            typeof document !== "undefined" ? document.activeElement : null;
          if (
            !activeEl ||
            activeEl === entry.root ||
            entry.root.contains(activeEl)
          ) {
            focusPowerPane(id);
          }
        }
      })
      .catch((err) => {
        entry.loading = null;
        console.error(`The ${tab.label} tool failed to load`, err);
        if (mounted.get(id) === entry) {
          entry.root.replaceChildren(
            h(
              "p",
              { class: "power-error", role: "alert" },
              `The ${tab.label} tool couldn't be loaded.`,
            ),
          );
        }
      });
    entry.loading = loadTask;
    pendingLoad = pendingLoad.then(
      () => loadTask,
      () => loadTask,
    );
  }
  if (changed) emit("power-tab", id);
}

/** Shows the panel (the workspace has already put it in place), on `tabId` or the one used last. */
export function revealPower(tabId, opts, { focus = true } = {}) {
  const panel = /** @type {HTMLElement | null} */ ($("#power-panel"));
  if (!panel) return;
  panel.hidden = false;
  document.getElementById("app").classList.add("power-open");
  state.powerOpen = true;
  const wanted = tabs.some((t) => t.id === tabId)
    ? tabId
    : (activeId ?? orderedTabs()[0]?.id);
  selectTab(wanted, opts);
  emit("power");
  if (focus) focusPowerPane(activeId);
}

/** Hides the panel without going anywhere else; the workspace uses this when you leave the Tools or Split view. */
export function concealPower() {
  const panel = /** @type {HTMLElement | null} */ ($("#power-panel"));
  if (!panel || panel.hidden) return;
  if (activeId) mounted.get(activeId)?.hooks?.hide?.();
  setPowerExpanded(false);
  panel.hidden = true;
  document.getElementById("app").classList.remove("power-open");
  state.powerOpen = false;
  emit("power");
}

/** Opens the tools (on `tabId`, or the one used last). `opts` is passed to that tab's show() hook. */
export function openPower(tabId, opts) {
  if (!$("#power-panel")) return;
  ensureStylesheet("/ui/power.css").catch(() => {});
  if (powerIsOpen()) {
    // Already visible (the Tools or Split view): just change tab.
    selectTab(tabs.some((t) => t.id === tabId) ? tabId : activeId, opts);
    emit("power");
    focusPowerPane(activeId);
  } else if (host) host.open(tabId, opts);
  else revealPower(tabId, opts);
}

/** Leaves the tools: back to the files. */
export function closePower() {
  if (!powerIsOpen()) return;
  setPowerExpanded(false);
  if (host) host.leave();
  else concealPower();
  /** @type {HTMLElement | null} */ ($("#list"))?.focus();
}

export function togglePower(tabId) {
  if (powerIsOpen() && (!tabId || tabId === activeId)) closePower();
  else openPower(tabId);
}

/** Wires the close and scroll buttons and arrow-key movement along the tab strip. */
export function wirePower() {
  const effectiveTargetId = () =>
    mounted.get(activeId)?.hooks?.targetId?.() || activeId;
  const activeDbBtn = (role) =>
    activeId === "databases"
      ? /** @type {HTMLElement | null} */ (
          document.querySelector(
            `.db-studio:not([hidden]) [data-role="${role}"]`,
          )
        )
      : null;
  $("#power-close")?.addEventListener("click", closePower);
  $("#power-pin")?.addEventListener("click", () =>
    toggleFavoriteTool(activeId),
  );
  $("#power-compact")?.addEventListener("click", togglePowerCompact);
  on("toggle-favorite-tool", (toolId) => toggleFavoriteTool(toolId));
  on("settings", () => {
    renderTabs();
  });
  $("#power-expand")?.addEventListener("click", togglePowerExpanded);
  $("#power-restore")?.addEventListener("click", () => setPowerExpanded(false));
  $("#power-window")?.addEventListener("click", () => {
    const b = activeDbBtn("db-window");
    if (b) b.click();
    else void openToolInWindow(effectiveTargetId());
  });
  $("#power-max-window")?.addEventListener("click", () => {
    const b = activeDbBtn("db-window");
    if (b) b.click();
    else void openToolInWindow(effectiveTargetId());
  });
  $("#power-browser")?.addEventListener("click", () => {
    const b = activeDbBtn("db-browser");
    if (b) b.click();
    else void openToolInBrowser(effectiveTargetId());
  });
  $("#power-max-browser")?.addEventListener("click", () => {
    const b = activeDbBtn("db-browser");
    if (b) b.click();
    else void openToolInBrowser(effectiveTargetId());
  });
  $("#power-max-close")?.addEventListener("click", () => {
    const closeGameBtn = document.getElementById("games-close-game");
    const dbBackBtn = activeDbBtn("db-back");
    if (activeId === "games" && closeGameBtn && !closeGameBtn.hidden) {
      closeGameBtn.click();
      setPowerExpanded(false);
    } else if (dbBackBtn) {
      dbBackBtn.click();
      setPowerExpanded(false);
    } else {
      closePower();
    }
  });
  const strip = $("#power-tabs");
  const filter = /** @type {HTMLInputElement | null} */ ($("#power-filter"));
  const clearFilter = () => {
    if (!filter) return;
    filter.value = "";
    renderTabs();
    keepTabInView(activeId);
    filter.focus();
  };
  filter?.addEventListener("input", renderTabs);
  filter?.addEventListener("search", renderTabs);
  $("#power-filter-clear")?.addEventListener("click", clearFilter);
  filter?.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      clearFilter();
    } else if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      const first = matchingTabs()[0];
      if (!first) return;
      if (e.key === "Enter") selectTab(first.id);
      /** @type {HTMLElement | null} */ ($(`#power-tab-${first.id}`))?.focus();
    }
  });
  const scrollBy = (dir) =>
    strip?.scrollBy?.({
      left: dir * Math.max(120, strip.clientWidth * 0.6),
      behavior: "smooth",
    });
  $("#power-scroll-left")?.addEventListener("click", () => scrollBy(-1));
  $("#power-scroll-right")?.addEventListener("click", () => scrollBy(1));
  strip?.addEventListener("scroll", updateScrollButtons, { passive: true });
  if (strip && typeof ResizeObserver === "function")
    new ResizeObserver(updateScrollButtons).observe(strip);
  strip?.addEventListener("keydown", (e) => {
    const all = matchingTabs();
    const targetEl = /** @type {Element | null} */ (e.target);
    const i = all.findIndex(
      (t) => `power-tab-${t.id}` === targetEl?.closest("[role=tab]")?.id,
    );
    let next = null;
    if (e.key === "ArrowRight") next = all[(i + 1) % all.length];
    else if (e.key === "ArrowLeft")
      next = all[(i + all.length - 1) % all.length];
    else if (e.key === "Home") next = all[0];
    else if (e.key === "End") next = all.at(-1);
    if (next) {
      e.preventDefault();
      selectTab(next.id);
      /** @type {HTMLElement | null} */ ($(`#power-tab-${next.id}`))?.focus();
    }
  });
  let f11HandledOnDown = false;
  if (typeof window !== "undefined") {
    window.addEventListener?.("blur", () => {
      f11HandledOnDown = false;
    });
  }
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.defaultPrevented || document.querySelector(".modal-backdrop"))
        return;
      const isF11 =
        e.key === "F11" ||
        e.code === "F11" ||
        e.key === "\uF70E" ||
        e.key === "SunF36" ||
        e.keyCode === 122 ||
        e.which === 122;
      const isMacCtrlCmdF =
        e.ctrlKey &&
        e.metaKey &&
        !e.altKey &&
        (e.key === "f" || e.key === "F" || e.code === "KeyF");
      if (isF11 || isMacCtrlCmdF || matchesAction(e, "app.expandTool")) {
        if (isF11) f11HandledOnDown = true;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) togglePowerExpanded();
        return;
      }
      f11HandledOnDown = false;
      const targetEl = /** @type {Element | null} */ (e.target);
      const inCodeOrTerm =
        typeof targetEl?.closest === "function" &&
        !!targetEl.closest(".code-root, #terminal-panel");
      if (!inCodeOrTerm && matchesAction(e, "nav.filterTools")) {
        e.preventDefault();
        e.stopPropagation();
        focusPowerFilter();
        return;
      }
      if (e.key === "Escape" && !e.defaultPrevented && isPowerExpanded()) {
        e.preventDefault();
        e.stopPropagation();
        setPowerExpanded(false);
      }
    },
    true,
  );
  document.addEventListener(
    "keyup",
    (e) => {
      if (e.defaultPrevented || document.querySelector(".modal-backdrop"))
        return;
      const isF11 =
        e.key === "F11" ||
        e.code === "F11" ||
        e.key === "\uF70E" ||
        e.key === "SunF36" ||
        e.keyCode === 122 ||
        e.which === 122;
      if (!isF11) return;
      if (f11HandledOnDown) {
        f11HandledOnDown = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      togglePowerExpanded();
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    // Esc leaves the Tools view. In the Split view the tools sit beside the files, so Esc is left to whatever has focus.
    if (
      e.key === "Escape" &&
      !e.defaultPrevented &&
      state.workspace !== "split" &&
      powerIsOpen() &&
      activeId !== "databases" &&
      !document.getElementById("app")?.classList.contains("db-studio-open") &&
      !document.querySelector(".modal-backdrop") &&
      !(e.target instanceof HTMLInputElement && e.target.type === "search")
    ) {
      e.preventDefault();
      closePower();
    }
  });
  if (typeof window !== "undefined") {
    window.addEventListener("message", (e) => {
      if (!e.data || typeof e.data !== "object") return;
      const ownOrigin = typeof location !== "undefined" ? location.origin : "";
      const altOrigin =
        typeof location !== "undefined" &&
        (location.hostname === "127.0.0.1" || location.hostname === "localhost")
          ? `${location.protocol}//${location.hostname === "127.0.0.1" ? "localhost" : "127.0.0.1"}${location.port ? `:${location.port}` : ""}`
          : "";
      const isAllowedOrigin =
        !e.origin ||
        e.origin === ownOrigin ||
        (Boolean(altOrigin) && e.origin === altOrigin);
      const isLoopbackOrigin =
        !e.origin ||
        /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(String(e.origin));
      const frames = /** @type {HTMLIFrameElement[]} */ ([
        ...document.querySelectorAll("#power-panel iframe"),
      ]);
      const fromMountedFrame = frames.some((f) => {
        if (f.contentWindow === e.source) return true;
        try {
          if (
            e.source &&
            /** @type {Window} */ (e.source).parent === f.contentWindow
          )
            return true;
        } catch {
          /* cross-origin frame */
        }
        try {
          for (let i = 0; i < (f.contentWindow?.frames?.length ?? 0); i++) {
            if (f.contentWindow.frames[i] === e.source) return true;
          }
        } catch {
          /* cross-origin frame */
        }
        return false;
      });
      const fromPowerFrame =
        (e.source === window && isAllowedOrigin) ||
        (fromMountedFrame && isLoopbackOrigin);
      if (!fromPowerFrame) return;
      if (e.data.fmCloseApp) {
        const w = /** @type {any} */ (window);
        const quit = w.quitApp || w.closeApp || w.closeWindow;
        if (typeof quit === "function") void quit.call(window);
        return;
      }
      if (document.querySelector(".modal-backdrop")) return;
      if (e.data.fmToggleExpand) togglePowerExpanded();
      else if (e.data.fmEscapeExpand) {
        const app = document.getElementById("app");
        if (app?.classList.contains("db-studio-max"))
          /** @type {HTMLElement | null} */ (
            app.querySelector(".db-studio:not([hidden]) .db-expand")
          )?.click();
        else if (isPowerExpanded()) setPowerExpanded(false);
        else if (app?.classList.contains("focus-mode"))
          document.getElementById("focus-toggle")?.click();
      } else if (e.data.fmFilterTools) focusPowerFilter();
      else if (
        typeof e.data.fmCopyText === "string" &&
        e.data.fmCopyText.length > 0 &&
        e.data.fmCopyText.length <= 1_000_000
      ) {
        void copyToClipboard(e.data.fmCopyText, { quiet: true });
      }
    });
  }
  syncExpandButtons(isPowerExpanded());
  if (filter)
    filter.title = `Filter apps by name, description, or category${hintOf("nav.filterTools")}`;
  renderTabs();
}
