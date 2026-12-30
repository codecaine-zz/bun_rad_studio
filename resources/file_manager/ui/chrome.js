// Friendlier chrome: the toolbar keeps to one tidy row (buttons that don't fit move into a "More" menu), and the status
// bar has quick buttons for how the file list looks (Details, List, Icons).
import {
  dateMetrics,
  showCalendarDialog,
  showClockMenu,
} from "./clockTools.js";
import { $, buttonIconFor, debounce } from "./dom.js";
import { showMenu } from "./menus.js";
import { setViewMode, wireMillerColumns } from "./millerColumns.js";
import { hintOf } from "./keymap.js";
import { mountJobsDrawer } from "./jobsDrawer.js";
import { activePowerTab, powerIsOpen } from "./power.js";
import { on, state } from "./state.js";
import { themeMenuItems } from "./themeMenu.js";

const VIEWS = [
  [
    "details",
    "☰",
    "Details",
    "Show a table with size and date, which you can sort by clicking a heading",
  ],
  ["list", "▤", "List", "Show a compact list of names"],
  ["icons", "▦", "Icons", "Show big icons"],
  [
    "columns",
    "▥",
    "Columns",
    "Show Finder-style multi-column browser with live preview",
  ],
];

/**
 * Hides items from the end, one at a time, until `fits()` says the rest fit. At least `keep` items stay.
 * Returns how many were hidden.
 * @template T
 * @param {T[]} items
 * @param {(item: T) => void} hide
 * @param {() => boolean} fits
 * @param {number} [keep]
 */
export function hideUntilFits(items, hide, fits, keep = 1) {
  let hidden = 0;
  while (!fits() && items.length - hidden > keep) {
    hide(items[items.length - 1 - hidden]);
    hidden++;
  }
  return hidden;
}

let isFitting = false;
let toolbarObserver = null;

/** Shows as many toolbar buttons as fit in one row, and puts the rest in the More menu. */
export function fitToolbar() {
  if (typeof document === "undefined" || isFitting) return; // a timer left over from a page that was torn down, or re-entrant call
  const bar = /** @type {HTMLElement | null} */ ($("#toolbar"));
  const more = /** @type {HTMLElement | null} */ ($("#tool-more"));
  if (!bar || !more) return;
  isFitting = true;
  try {
    const buttons = /** @type {HTMLButtonElement[]} */ ([
      ...bar.querySelectorAll(".tool"),
    ]);
    for (const b of buttons) b.classList.remove("overflowed");
    more.hidden = true;
    const barWidth = bar.clientWidth;
    const barScrollWidth = bar.scrollWidth;
    if (!barWidth || barScrollWidth <= barWidth + 1) return;

    more.hidden = false;
    const visibleButtons = buttons.filter((b) => !b.hidden);
    // Single read pass: measure toolbar width, More button width, and all visible button widths BEFORE mutating `.overflowed`.
    const availWidth = bar.clientWidth;
    const moreWidth =
      more.offsetWidth || more.getBoundingClientRect?.().width || 0;
    const widths = visibleButtons.map(
      (b) => b.offsetWidth || b.getBoundingClientRect?.().width || 0,
    );
    const hasMeasuredWidths = widths.some((w) => w > 0);

    if (hasMeasuredWidths) {
      const totalButtonsWidth = widths.reduce((sum, w) => sum + w, 0);
      const overhead = Math.max(0, barScrollWidth - totalButtonsWidth);
      const effectiveAvail =
        availWidth < barWidth
          ? availWidth
          : Math.max(0, availWidth - moreWidth);
      let used = totalButtonsWidth + overhead;
      const toOverflow = [];
      for (let i = visibleButtons.length - 1; i >= 1; i--) {
        if (used <= effectiveAvail + 1) break;
        toOverflow.push(visibleButtons[i]);
        used -= widths[i];
      }
      // Single write pass: mutate classes without interleaving layout reads.
      for (const b of toOverflow) b.classList.add("overflowed");
    } else {
      // Fallback for layout-less test environments (e.g., JSDOM) where individual button widths are 0.
      hideUntilFits(
        visibleButtons,
        (b) => b.classList.add("overflowed"),
        () => bar.scrollWidth <= bar.clientWidth + 1,
      );
    }
  } finally {
    toolbarObserver?.takeRecords?.();
    isFitting = false;
  }
}

/** Clicks a toolbar button that is hidden in More. A button that opens a menu anchors it to itself, so it is parked, unseen, where More is. */
function clickHidden(btn) {
  const more = $("#tool-more");
  if (!btn.querySelector(".caret") || !more) return btn.click();
  const box = more.getBoundingClientRect();
  const park = {
    position: "fixed",
    display: "flex",
    visibility: "hidden",
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  };
  // Its toolbar group may be hidden altogether, so the button steps out of it for a moment.
  const parent = btn.parentElement;
  const next = btn.nextSibling;
  document.body.append(btn);
  for (const [name, value] of Object.entries(park))
    btn.style.setProperty(name, value);
  try {
    btn.click();
  } finally {
    for (const name of Object.keys(park)) btn.style.removeProperty(name);
    parent.insertBefore(btn, next);
  }
}

/** The buttons that moved into More, as menu items, with a divider between the toolbar's groups. */
function overflowItems() {
  const items = [];
  let group = null;
  for (const btn of /** @type {NodeListOf<HTMLButtonElement>} */ (
    document.querySelectorAll("#toolbar .tool.overflowed")
  )) {
    if (btn.hidden) continue;
    if (group && btn.parentElement !== group) items.push({ separator: true });
    group = btn.parentElement;
    const label =
      btn.querySelector(".tl")?.textContent ??
      btn.getAttribute("aria-label") ??
      "";
    const pressed = btn.getAttribute("aria-pressed");
    items.push({
      label,
      icon: btn.querySelector(".ti")?.textContent ?? "",
      disabled: btn.disabled,
      checked: pressed === null ? undefined : pressed === "true",
      action: () => clickHidden(btn),
    });
  }
  return items;
}

let isFittingViewbar = false;
let viewbarObserver = null;
let queueViewbarRef = null;

const VIEWBAR_TIERS = ["compact", "tight", "icons", "minimal"];
const VIEWBAR_OVERFLOW_ORDER = [
  "viewbar-palette",
  "viewbar-transcribe",
  "viewbar-phonon",
  "viewbar-bionic",
  "viewbar-ollama",
  "viewbar-themes",
  "split-orient",
  "focus-toggle",
];
const VIEWBAR_STUDIO_TABS = ["ollama", "bionic", "phonon", "transcribe"];

/** Adapts `#viewbar` across progressive density tiers so it never scrolls horizontally, falling back to `#viewbar-more` only on ultra-narrow windows. */
export function fitViewbar() {
  if (typeof document === "undefined" || isFittingViewbar) return;
  const bar = /** @type {HTMLElement | null} */ ($("#viewbar"));
  const more = /** @type {HTMLElement | null} */ ($("#viewbar-more"));
  if (!bar) return;
  isFittingViewbar = true;
  try {
    delete bar.dataset.vbTier;
    for (const btn of bar.querySelectorAll(".vb-btn.vb-overflowed")) {
      btn.classList.remove("vb-overflowed");
    }
    if (more) more.hidden = true;

    if (!bar.clientWidth) {
      delete bar.dataset.vbManaged;
      return;
    }

    bar.dataset.vbManaged = "1";
    const fits = () => bar.scrollWidth <= bar.clientWidth + 1;
    if (fits()) return;

    for (const tier of VIEWBAR_TIERS) {
      bar.dataset.vbTier = tier;
      if (fits()) return;
    }

    if (!more) return;
    more.hidden = false;
    let overflowedCount = 0;
    for (const id of VIEWBAR_OVERFLOW_ORDER) {
      const btn = document.getElementById(id);
      if (!btn || btn.hidden || !bar.contains(btn)) continue;
      btn.classList.add("vb-overflowed");
      overflowedCount++;
      if (fits()) break;
    }
    if (!overflowedCount) more.hidden = true;
  } finally {
    viewbarObserver?.takeRecords?.();
    isFittingViewbar = false;
  }
}

/** Collects `#viewbar` buttons tucked into `#viewbar-more`, separated by their visual groups. */
function viewbarOverflowItems() {
  const bar = /** @type {HTMLElement | null} */ ($("#viewbar"));
  const more = /** @type {HTMLElement | null} */ ($("#viewbar-more"));
  if (!bar) return [];
  const items = [];
  let lastGroup = null;
  for (const btn of /** @type {NodeListOf<HTMLButtonElement>} */ (
    bar.querySelectorAll(".vb-btn.vb-overflowed")
  )) {
    if (btn.hidden) continue;
    const group = btn.closest("#viewbar-studios, #view-extras") ?? btn;
    if (lastGroup && group !== lastGroup) items.push({ separator: true });
    lastGroup = group;
    const label =
      btn.querySelector(".vb-label")?.textContent?.trim() ||
      btn.getAttribute("aria-label") ||
      "";
    const icon =
      btn.querySelector(".vb-icon")?.textContent ||
      btn.querySelector('[aria-hidden="true"]')?.textContent ||
      "";
    const pressed = btn.getAttribute("aria-pressed");
    items.push({
      label,
      icon,
      checked:
        pressed === "true" || btn.classList.contains("vb-active")
          ? true
          : pressed === "false"
            ? false
            : undefined,
      action:
        btn.id === "viewbar-themes"
          ? async () =>
              showMenu(await themeMenuItems(), {
                anchor: more ?? btn,
                label: "Themes",
              })
          : () => btn.click(),
    });
  }
  return items;
}

/** Highlights whichever AI or Voice studio button matches the currently open studio tab. */
export function syncViewbarStudios() {
  if (typeof document === "undefined") return;
  const open =
    powerIsOpen() &&
    (state.workspace === "tools" || state.workspace === "split");
  const active = open ? activePowerTab() : "";
  for (const id of VIEWBAR_STUDIO_TABS) {
    const btn = document.getElementById(`viewbar-${id}`);
    if (btn) btn.classList.toggle("vb-active", active === id);
  }
}

function updateStatusViews() {
  const box = /** @type {HTMLElement | null} */ ($("#status-views"));
  if (!box) return;
  box.hidden = state.workspace === "home" || state.workspace === "tools";
  for (const btn of box.querySelectorAll("button"))
    btn.setAttribute(
      "aria-pressed",
      String(btn.dataset.view === state.settings.view),
    );
}

function buildStatusViews() {
  const box = $("#status-views");
  if (!box) return;
  on("settings", () => {
    for (const [id, , , tip] of VIEWS) {
      const b = /** @type {HTMLElement | null} */ (
        box.querySelector(`[data-view="${id}"]`)
      );
      if (b) b.title = `${tip}${hintOf(`view.${id}`)}`;
    }
  });
  for (const [id, icon, label, tip] of VIEWS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "status-view";
    btn.dataset.view = id;
    btn.title = `${tip}${hintOf(`view.${id}`)}`;
    btn.setAttribute("aria-pressed", "false");
    const btnIconId = `view.${id}`;
    const i = document.createElement("span");
    i.setAttribute("aria-hidden", "true");
    i.dataset.btnIcon = btnIconId;
    i.dataset.defaultIcon = icon;
    i.textContent = buttonIconFor(btnIconId, undefined, icon);
    const l = document.createElement("span");
    l.className = "sv-label";
    l.textContent = label;
    btn.append(i, l);
    btn.addEventListener("click", () => setViewMode(id));
    box.append(btn);
  }
  updateStatusViews();
}

const CLOCK_24H_KEY = "fm_clock_24h";
const CLOCK_SEC_KEY = "fm_clock_sec";
const CLOCK_UTC_KEY = "fm_clock_utc";
/** @type {ReturnType<typeof setInterval> | null} */
let clockTimer = null;
let clock24hMem = false;
let clockSecMem = true;
let clockUtcMem = false;

function readStorageBool(key, fallback) {
  try {
    const ls =
      typeof window !== "undefined" && window.localStorage
        ? window.localStorage
        : typeof localStorage !== "undefined"
          ? localStorage
          : null;
    const v = ls?.getItem(key);
    if (v === "1" || v === "0") return v === "1";
  } catch {}
  return fallback;
}

function writeStorageBool(key, val) {
  try {
    const ls =
      typeof window !== "undefined" && window.localStorage
        ? window.localStorage
        : typeof localStorage !== "undefined"
          ? localStorage
          : null;
    ls?.setItem(key, val ? "1" : "0");
  } catch {}
}

export const isClock24h = () => readStorageBool(CLOCK_24H_KEY, clock24hMem);
export function setClock24h(val) {
  clock24hMem = Boolean(val);
  writeStorageBool(CLOCK_24H_KEY, clock24hMem);
  updateClock();
  queueViewbarRef?.();
}

export const isClockSeconds = () => readStorageBool(CLOCK_SEC_KEY, clockSecMem);
export function setClockSeconds(val) {
  clockSecMem = Boolean(val);
  writeStorageBool(CLOCK_SEC_KEY, clockSecMem);
  updateClock();
  queueViewbarRef?.();
}

export const isClockUtc = () => readStorageBool(CLOCK_UTC_KEY, clockUtcMem);
export function setClockUtc(val) {
  clockUtcMem = Boolean(val);
  writeStorageBool(CLOCK_UTC_KEY, clockUtcMem);
  updateClock();
  queueViewbarRef?.();
}

export const clockPrefs = {
  is24h: isClock24h,
  set24h: setClock24h,
  showSeconds: isClockSeconds,
  setShowSeconds: setClockSeconds,
  showUtc: isClockUtc,
  setShowUtc: setClockUtc,
};

const SHORT_DATE_FMT = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});
const LONG_DATE_FMT = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
  year: "numeric",
});
const TIME_FMT_CACHE = new Map();

function getTimeFormatter(use24h, showSec) {
  const key = `${use24h ? "24" : "12"}:${showSec ? "sec" : "min"}`;
  let fmt = TIME_FMT_CACHE.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(undefined, {
      hour: use24h ? "2-digit" : "numeric",
      minute: "2-digit",
      ...(showSec ? { second: "2-digit" } : {}),
      hour12: !use24h,
    });
    TIME_FMT_CACHE.set(key, fmt);
  }
  return fmt;
}

/** Formats a Date into short/long date strings and a 12-hour or 24-hour time string with optional seconds and UTC badge. */
export function formatClock(
  now = new Date(),
  use24h = isClock24h(),
  showSec = isClockSeconds(),
  showUtc = isClockUtc(),
) {
  const shortDate = SHORT_DATE_FMT.format(now);
  const longDate = LONG_DATE_FMT.format(now);
  const baseTime = getTimeFormatter(use24h, showSec).format(now);
  const m = dateMetrics(now);
  const time = showUtc ? `${baseTime} · ${m.utcShortTime}` : baseTime;
  return {
    shortDate,
    longDate,
    time,
    full: `${longDate} · ${time}`,
    compact: `${shortDate} · ${time}`,
    meta: `Week ${m.isoWeek} · Day ${m.dayOfYear} · ${m.utcOffset}`,
    iso: now.toISOString(),
    use24h,
    metrics: m,
  };
}

/** Refreshes the date and time pills in the top view bar, status bar, and Home page hero. */
export function updateClock(now = new Date()) {
  if (
    typeof document === "undefined" ||
    typeof document.querySelector !== "function" ||
    typeof document.getElementById !== "function"
  ) {
    return;
  }
  const c = formatClock(now);
  const vbClock = /** @type {HTMLElement | null} */ ($("#fm-clock"));
  if (vbClock) {
    vbClock.setAttribute("datetime", c.iso);
    const nextTitle = `${c.full} (${c.meta}) — click to switch to ${c.use24h ? "12-hour" : "24-hour"} time, or right-click for calendar & timestamps`;
    if (vbClock.title !== nextTitle) vbClock.title = nextTitle;
    const d = $("#fm-clock-date");
    const t = $("#fm-clock-time");
    if (d && d.textContent !== c.shortDate) d.textContent = c.shortDate;
    if (t && t.textContent !== c.time) t.textContent = c.time;
  }
  const statusClock = /** @type {HTMLElement | null} */ ($("#status-clock"));
  if (statusClock) {
    statusClock.setAttribute("datetime", c.iso);
    if (statusClock.textContent !== c.compact)
      statusClock.textContent = c.compact;
    const nextStatusTitle = `${c.full} (${c.meta}) — click for calendar, world clocks & timestamps`;
    if (statusClock.title !== nextStatusTitle)
      statusClock.title = nextStatusTitle;
  }
  const homeClock = document.getElementById("home-datetime");
  if (homeClock) {
    const nextHomeText = `${c.full} · Week ${c.metrics.isoWeek}`;
    if (homeClock.textContent !== nextHomeText)
      homeClock.textContent = nextHomeText;
    const nextHomeTitle = `${c.meta} — click to open Calendar, World Clocks & Timestamps`;
    if (homeClock.title !== nextHomeTitle) homeClock.title = nextHomeTitle;
  }
}

export const openClockMenu = (anchor = $("#fm-clock")) =>
  showClockMenu(anchor, clockPrefs);
export const openCalendarDialog = (date = new Date()) =>
  showCalendarDialog(date, clockPrefs);

function wireClock() {
  const vbClock = $("#fm-clock");
  if (vbClock) {
    const toggle = () => setClock24h(!isClock24h());
    vbClock.addEventListener("click", toggle);
    vbClock.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openClockMenu(vbClock);
    });
    vbClock.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggle();
      } else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        openClockMenu(vbClock);
      }
    });
  }
  const statusClock = $("#status-clock");
  if (statusClock) {
    statusClock.addEventListener("click", () => openClockMenu(statusClock));
    statusClock.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openClockMenu(statusClock);
    });
  }
  updateClock();
  if (clockTimer) clearInterval(clockTimer);
  const clockDoc = typeof document !== "undefined" ? document : null;
  clockTimer = setInterval(() => {
    if (
      typeof document === "undefined" ||
      (clockDoc && document !== clockDoc) ||
      typeof document.querySelector !== "function" ||
      typeof document.getElementById !== "function"
    ) {
      if (clockTimer) {
        clearInterval(clockTimer);
        clockTimer = null;
      }
      return;
    }
    if (document.hidden) return;
    updateClock();
  }, 1000);
  clockTimer?.unref?.();
}

export function wireChrome() {
  buildStatusViews();
  mountJobsDrawer();
  wireMillerColumns();
  wireClock();
  for (const ev of ["settings", "workspace"]) on(ev, updateStatusViews);
  const more = /** @type {HTMLElement} */ ($("#tool-more"));
  more.addEventListener("click", () => {
    const items = overflowItems();
    if (items.length) showMenu(items, { anchor: more, label: "More actions" });
  });
  const vbMore = /** @type {HTMLElement | null} */ ($("#viewbar-more"));
  if (vbMore) {
    vbMore.addEventListener("click", () => {
      const items = viewbarOverflowItems();
      if (items.length)
        showMenu(items, { anchor: vbMore, label: "More top bar actions" });
    });
  }
  const queueViewbar = debounce(fitViewbar, 30);
  queueViewbarRef = queueViewbar;
  // A short timer rather than an animation frame, so it also runs when the window is hidden or in the background.
  const queue = debounce(fitToolbar, 30);
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(queue).observe($("#toolbar-row"));
    if ($("#viewbar")) new ResizeObserver(queueViewbar).observe($("#viewbar"));
  }
  if (typeof MutationObserver === "function") {
    toolbarObserver = new MutationObserver(() => {
      if (!isFitting) queue();
    });
    toolbarObserver.observe($("#toolbar"), {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden"],
    });
    if ($("#viewbar")) {
      viewbarObserver = new MutationObserver(() => {
        if (!isFittingViewbar) queueViewbar();
      });
      viewbarObserver.observe($("#viewbar"), {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["hidden"],
      });
    }
  }
  for (const ev of ["workspace", "settings", "power"]) on(ev, queue);
  for (const ev of ["workspace", "settings", "power", "power-tab"])
    on(ev, queueViewbar);
  for (const ev of ["workspace", "power", "power-tab"])
    on(ev, syncViewbarStudios);
  window.addEventListener("resize", queue);
  window.addEventListener("resize", queueViewbar);
  syncViewbarStudios();
  fitViewbar();
  queueViewbar();
  queue();
}
