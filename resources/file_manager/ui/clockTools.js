// Lazy boot shim for `clockToolsFull.js`.
// Keeps `dateMetrics` and lightweight date math synchronous at cold boot.

const pad2 = (n) => String(n).padStart(2, "0");

/** ISO-8601 week number (1..53) for a Date. */
export function isoWeekOf(date) {
  const d = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** 1-based day of the year (1..366) and total days in that year (365 or 366). */
export function dayOfYearOf(date) {
  const y = date.getFullYear();
  const start = new Date(y, 0, 1);
  const current = new Date(y, date.getMonth(), date.getDate());
  const dayOfYear =
    Math.round((current.getTime() - start.getTime()) / 86400000) + 1;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return { dayOfYear, daysInYear: leap ? 366 : 365 };
}

/** Formats the local timezone offset as "UTC-05:00" or "UTC+02:00". */
export function formatUtcOffset(date = new Date()) {
  const off = -date.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const abs = Math.abs(off);
  return `UTC${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`;
}

const LOCAL_TIMEZONE = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
  } catch {
    return "Local";
  }
})();

/** Computes calendar metrics and copy-ready timestamp strings for `now`. */
export function dateMetrics(now = new Date()) {
  const y = now.getFullYear();
  const m = pad2(now.getMonth() + 1);
  const d = pad2(now.getDate());
  const hh = pad2(now.getHours());
  const mm = pad2(now.getMinutes());
  const ss = pad2(now.getSeconds());
  const localDate = `${y}-${m}-${d}`;
  const fileStamp = `${localDate}_${hh}-${mm}-${ss}`;
  const isoUtc = now.toISOString();
  const unixMs = now.getTime();
  const unixSec = Math.floor(unixMs / 1000);
  const isoWeek = isoWeekOf(now);
  const { dayOfYear, daysInYear } = dayOfYearOf(now);
  const quarter = Math.floor(now.getMonth() / 3) + 1;
  const utcOffset = formatUtcOffset(now);
  const timeZone = LOCAL_TIMEZONE;
  const utcShortTime = `${pad2(now.getUTCHours())}:${pad2(now.getUTCMinutes())} UTC`;
  return {
    localDate,
    fileStamp,
    isoUtc,
    unixSec,
    unixMs,
    isoWeek,
    dayOfYear,
    daysInYear,
    quarter,
    utcOffset,
    timeZone,
    utcShortTime,
  };
}

/** @type {Promise<typeof import("./clockToolsFull.js")> | null} */
let pending = null;

function loadClockTools() {
  if (!pending) {
    pending = import("./clockToolsFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

export async function copyTimestamp(...args) {
  const mod = await loadClockTools();
  return mod.copyTimestamp(...args);
}

export function showClockMenu(anchor, prefs) {
  return loadClockTools().then((mod) => mod.showClockMenu(anchor, prefs));
}

export function showCalendarDialog(initialDate = new Date(), prefs = null) {
  /** @type {any} */
  let inner = null;
  let closed = false;
  /** @type {any} */
  let pendingCloseVal = null;
  const ready = loadClockTools().then((mod) => {
    if (closed) return null;
    inner = mod.showCalendarDialog(initialDate, prefs);
    if (closed) inner?.close?.(pendingCloseVal);
    return inner;
  });
  const result = ready.then((dlg) => (dlg ? dlg.result : pendingCloseVal));
  return {
    get el() {
      return inner?.el ?? null;
    },
    result,
    close(val = null) {
      closed = true;
      pendingCloseVal = val;
      if (inner?.close) inner.close(val);
    },
  };
}
