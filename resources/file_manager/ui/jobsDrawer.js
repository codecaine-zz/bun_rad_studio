// Persistent status-bar Transfers & Background Jobs pill and non-blocking popover drawer.
import { call } from "./api.js";
import { announce, h } from "./dom.js";
import { formatSize } from "./util.js";

/**
 * @typedef {{
 *   measuring?: boolean,
 *   bytesDone?: number,
 *   bytesTotal?: number | null,
 *   filesDone?: number,
 *   filesTotal?: number | null,
 * }} FmJobProgress
 * @typedef {{
 *   id: string,
 *   kind?: string,
 *   title: string,
 *   state: "waiting" | "running" | "done" | "failed" | "cancelled",
 *   total?: number,
 *   done?: number,
 *   failed?: number,
 *   skipped?: number,
 *   current?: string,
 *   retryable?: boolean,
 *   progress?: FmJobProgress,
 *   startedAt?: number,
 *   finishedAt?: number | null,
 * }} FmJobView
 * @typedef {{ bytes: number, at: number, bps: number }} RateSample
 * @typedef {{
 *   pct: number | null,
 *   bytesDone: number,
 *   bytesTotal: number | null,
 *   filesDone: number,
 *   filesTotal: number | null,
 *   indeterminate: boolean,
 *   speedBps: number,
 *   etaSec: number | null,
 * }} FmJobMetrics
 */

const ACTIVE_STATES = new Set(["running", "waiting"]);
const FINISHED_STATES = new Set(["done", "failed", "cancelled"]);
const SAMPLE_ALPHA = 0.35;
const ACTIVE_POLL_MS = 1000;
const IDLE_POLL_MS = 5000;

/** @param {FmJobView} job */
export const isJobActive = (job) =>
  Boolean(job && ACTIVE_STATES.has(job.state));

/** @param {number} bytesPerSec */
export function formatThroughput(bytesPerSec) {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return "";
  if (bytesPerSec < 1024) return `${Math.round(bytesPerSec)} B/s`;
  const units = ["KB/s", "MB/s", "GB/s", "TB/s"];
  let value = bytesPerSec / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  const rounded =
    value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[i]}`;
}

/** @param {number | null | undefined} seconds */
export function formatEta(seconds) {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.ceil(seconds);
  if (total < 60) return `${total}s`;
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

/**
 * Updates rolling throughput sample for a job and computes display metrics.
 * @param {FmJobView} job
 * @param {Map<string, RateSample>} [samples]
 * @param {number} [now]
 * @returns {FmJobMetrics}
 */
export function computeJobMetrics(job, samples, now = Date.now()) {
  const prog = job.progress ?? {};
  const bytesDone = Number.isFinite(prog.bytesDone)
    ? Math.max(0, Number(prog.bytesDone))
    : 0;
  const bytesTotal =
    prog.bytesTotal === null || prog.bytesTotal === undefined
      ? null
      : Number.isFinite(prog.bytesTotal) && prog.bytesTotal >= 0
        ? Number(prog.bytesTotal)
        : null;
  const filesDone = Number.isFinite(prog.filesDone)
    ? Math.max(0, Number(prog.filesDone))
    : 0;
  const filesTotal =
    prog.filesTotal === null || prog.filesTotal === undefined
      ? null
      : Number.isFinite(prog.filesTotal) && prog.filesTotal >= 0
        ? Number(prog.filesTotal)
        : null;

  const indeterminate =
    job.state === "running" &&
    Boolean(prog.measuring || (bytesTotal === null && job.kind !== "rename"));

  /** @type {number | null} */
  let pct = null;
  if (!indeterminate) {
    if (bytesTotal !== null && bytesTotal > 0) {
      pct = Math.max(0, Math.min(100, (bytesDone / bytesTotal) * 100));
    } else if (typeof job.total === "number" && job.total > 0) {
      const doneSteps = typeof job.done === "number" ? job.done : 0;
      pct = Math.max(0, Math.min(100, (doneSteps / job.total) * 100));
    } else if (job.state === "done") {
      pct = 100;
    }
  }

  let speedBps = 0;
  if (samples && job.state === "running" && bytesDone > 0) {
    const prev = samples.get(job.id);
    if (!prev) {
      const elapsedSec =
        typeof job.startedAt === "number" && now > job.startedAt
          ? (now - job.startedAt) / 1000
          : 0;
      const initialBps = elapsedSec >= 0.25 ? bytesDone / elapsedSec : 0;
      samples.set(job.id, { bytes: bytesDone, at: now, bps: initialBps });
      speedBps = initialBps;
    } else {
      const dt = (now - prev.at) / 1000;
      const dBytes = bytesDone - prev.bytes;
      if (dt >= 0.2 && dBytes >= 0) {
        const inst = dBytes / dt;
        const smoothed =
          prev.bps > 0
            ? prev.bps * (1 - SAMPLE_ALPHA) + inst * SAMPLE_ALPHA
            : inst;
        samples.set(job.id, { bytes: bytesDone, at: now, bps: smoothed });
        speedBps = smoothed;
      } else {
        speedBps = prev.bps;
      }
    }
  } else if (samples && FINISHED_STATES.has(job.state)) {
    samples.delete(job.id);
  }

  const etaSec =
    job.state === "running" &&
    bytesTotal !== null &&
    bytesTotal > bytesDone &&
    speedBps > 0
      ? (bytesTotal - bytesDone) / speedBps
      : null;

  return {
    pct,
    bytesDone,
    bytesTotal,
    filesDone,
    filesTotal,
    indeterminate,
    speedBps,
    etaSec,
  };
}

/**
 * Formats the aggregate status-bar pill label for the given jobs list.
 * @param {FmJobView[]} jobs
 * @param {Map<string, RateSample>} [samples]
 * @param {number} [now]
 */
export function formatAggregateBadge(jobs, samples, now = Date.now()) {
  const active = (Array.isArray(jobs) ? jobs : []).filter(isJobActive);
  if (!active.length) {
    return {
      text: "⇅ Transfers",
      activeCount: 0,
      pct: null,
      speedBps: 0,
      ariaLabel: "Transfers and background jobs (idle)",
    };
  }
  let totalDone = 0;
  let totalBytes = 0;
  let hasBytesTotal = false;
  let speedBps = 0;
  let pctSum = 0;
  let pctCount = 0;
  for (const job of active) {
    const m = computeJobMetrics(job, samples, now);
    if (m.bytesTotal !== null && m.bytesTotal > 0) {
      hasBytesTotal = true;
      totalDone += Math.min(m.bytesDone, m.bytesTotal);
      totalBytes += m.bytesTotal;
    } else if (m.pct !== null) {
      pctSum += m.pct;
      pctCount++;
    }
    speedBps += m.speedBps;
  }
  /** @type {number | null} */
  let aggPct = null;
  if (hasBytesTotal && totalBytes > 0) {
    aggPct = Math.round(
      Math.max(0, Math.min(100, (totalDone / totalBytes) * 100)),
    );
  } else if (pctCount > 0) {
    aggPct = Math.round(pctSum / pctCount);
  }
  const parts = [`⇅ ${active.length} running`];
  if (aggPct !== null) parts.push(`${aggPct}%`);
  const speedText = formatThroughput(speedBps);
  if (speedText) parts.push(speedText);
  const text = parts.join(" · ");
  return {
    text,
    activeCount: active.length,
    pct: aggPct,
    speedBps,
    ariaLabel: `${active.length} active transfer${active.length === 1 ? "" : "s"}${aggPct !== null ? `, ${aggPct}% complete` : ""}${speedText ? `, ${speedText}` : ""}`,
  };
}

/** @param {string} state */
function stateLabel(state) {
  if (state === "running") return "Running";
  if (state === "waiting") return "Waiting";
  if (state === "done") return "Done";
  if (state === "failed") return "Failed";
  if (state === "cancelled") return "Cancelled";
  return state;
}

/**
 * Formats byte/file/throughput/ETA meta text for a single job row.
 * @param {FmJobView} job
 * @param {FmJobMetrics} metrics
 */
export function formatJobMeta(job, metrics) {
  /** @type {string[]} */
  const parts = [];
  if (job.progress?.measuring) {
    parts.push("Measuring size…");
  } else if (metrics.bytesTotal !== null && metrics.bytesTotal > 0) {
    parts.push(
      `${formatSize(metrics.bytesDone)} / ${formatSize(metrics.bytesTotal)}`,
    );
  } else if (metrics.bytesDone > 0) {
    parts.push(formatSize(metrics.bytesDone));
  }
  if (metrics.filesTotal !== null && metrics.filesTotal > 0) {
    parts.push(`${metrics.filesDone} / ${metrics.filesTotal} files`);
  } else if (typeof job.total === "number" && job.total > 0) {
    parts.push(`${job.done ?? 0} / ${job.total} steps`);
  }
  const speed = formatThroughput(metrics.speedBps);
  if (speed) parts.push(speed);
  const eta = formatEta(metrics.etaSec);
  if (eta) parts.push(`ETA ${eta}`);
  return parts.join(" · ");
}

/**
 * Renders one job row inside the popover drawer.
 * @param {FmJobView} job
 * @param {FmJobMetrics} metrics
 * @param {{ onCancel: (id: string) => void, onRetry: (id: string) => void }} handlers
 */
export function renderJobRow(job, metrics, handlers) {
  const progress = h("progress", {
    class: "fm-job-progress",
    "aria-label": `Progress: ${job.title}`,
  });
  if (metrics.indeterminate) {
    progress.removeAttribute("value");
  } else if (metrics.bytesTotal !== null && metrics.bytesTotal > 0) {
    progress.max = metrics.bytesTotal;
    progress.value = Math.min(metrics.bytesDone, metrics.bytesTotal);
  } else if (typeof job.total === "number" && job.total > 0) {
    progress.max = Math.max(1, job.total);
    progress.value = Math.min(job.done ?? 0, Math.max(1, job.total));
  } else {
    progress.max = 1;
    progress.value = job.state === "done" ? 1 : 0;
  }

  /** @type {HTMLElement[]} */
  const actions = [];
  if (isJobActive(job)) {
    actions.push(
      h(
        "button",
        {
          type: "button",
          class: "btn fm-job-action fm-job-cancel",
          onclick: () => handlers.onCancel(job.id),
        },
        "Cancel",
      ),
    );
  } else if (
    job.retryable === true &&
    (job.state === "failed" || job.state === "cancelled")
  ) {
    actions.push(
      h(
        "button",
        {
          type: "button",
          class: "btn fm-job-action fm-job-retry",
          onclick: () => handlers.onRetry(job.id),
        },
        "Retry",
      ),
    );
  }

  const metaText = formatJobMeta(job, metrics);

  return h(
    "li",
    { class: "fm-job-row", dataset: { jobId: job.id, state: job.state } },
    h(
      "div",
      { class: "fm-job-head" },
      h("span", { class: "fm-job-title", text: job.title }),
      h("span", {
        class: "fm-job-state",
        dataset: { state: job.state },
        text: stateLabel(job.state),
      }),
    ),
    job.current ? h("div", { class: "fm-job-step", text: job.current }) : null,
    isJobActive(job) || job.state === "done" ? progress : null,
    h(
      "div",
      { class: "fm-job-foot" },
      h("span", { class: "fm-job-meta", text: metaText }),
      actions.length ? h("span", { class: "fm-job-actions" }, actions) : null,
    ),
  );
}

/** @type {WeakMap<Document, ReturnType<typeof createJobsDrawerController>>} */
const mountedControllers = new WeakMap();

/**
 * @param {Document} pageDoc
 * @param {HTMLElement} statusRight
 * @param {{
 *   pollMs?: number,
 *   idlePollMs?: number,
 *   autoStart?: boolean,
 *   callFn?: typeof call,
 *   announceFn?: (msg: string) => void,
 * }} [opts]
 */
function createJobsDrawerController(pageDoc, statusRight, opts = {}) {
  const rpc = opts.callFn ?? call;
  const say = opts.announceFn ?? announce;
  const activePollMs = opts.pollMs ?? ACTIVE_POLL_MS;
  const idlePollMs = opts.idlePollMs ?? IDLE_POLL_MS;

  /** @type {Map<string, RateSample>} */
  const rateSamples = new Map();
  /** @type {Map<string, string>} */
  const prevStates = new Map();
  /** @type {FmJobView[]} */
  let currentJobs = [];
  let isOpen = false;
  let destroyed = false;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let pollTimer = null;
  let inFlight = false;

  const pill = h(
    "button",
    {
      type: "button",
      class: "status-terminal status-jobs-pill",
      "aria-haspopup": "dialog",
      "aria-expanded": "false",
      title: "Show transfers and background jobs",
    },
    h("span", { class: "status-jobs-pill-text", text: "⇅ Transfers" }),
  );
  const pillText = pill.querySelector(".status-jobs-pill-text");

  const statusLive = h("div", {
    class: "sr-only fm-jobs-live",
    role: "status",
    "aria-live": "polite",
  });
  const summaryEl = h("span", { class: "fm-jobs-summary", text: "Idle" });
  const listEl = h("ul", { class: "fm-jobs-list" });
  const emptyEl = h("div", {
    class: "fm-jobs-empty",
    text: "No active or recent transfers.",
  });
  const clearBtn = h(
    "button",
    {
      type: "button",
      class: "btn fm-jobs-clear",
      title: "Clear finished jobs from this list",
      onclick: () => {
        void clearFinished();
      },
    },
    "Clear finished",
  );
  const closeBtn = h(
    "button",
    {
      type: "button",
      class: "btn fm-jobs-close",
      "aria-label": "Close transfers panel",
      title: "Close (Esc)",
      onclick: () => close(true),
    },
    "×",
  );

  const drawer = h(
    "section",
    {
      class: "fm-jobs-drawer",
      role: "dialog",
      "aria-label": "Transfers and background jobs",
      hidden: true,
    },
    h(
      "div",
      { class: "fm-jobs-header" },
      h(
        "div",
        { class: "fm-jobs-heading" },
        h("strong", { text: "Transfers & Jobs" }),
        summaryEl,
      ),
      h("div", { class: "fm-jobs-header-actions" }, clearBtn, closeBtn),
    ),
    h("div", { class: "fm-jobs-body" }, listEl, emptyEl),
    statusLive,
  );

  const viewsSlot = pageDoc.getElementById("status-views");
  if (viewsSlot && viewsSlot.parentElement === statusRight) {
    statusRight.insertBefore(pill, viewsSlot);
  } else {
    statusRight.append(pill);
  }
  pageDoc.body?.append(drawer);

  function docAlive() {
    return (
      !destroyed && typeof document !== "undefined" && document === pageDoc
    );
  }

  function stopPolling() {
    if (pollTimer !== null) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  }

  function scheduleNext() {
    stopPolling();
    if (!docAlive()) return;
    if (pageDoc.hidden && !isOpen) return;
    const hasActive = currentJobs.some(isJobActive);
    const delay = isOpen || hasActive ? activePollMs : idlePollMs;
    pollTimer = setTimeout(() => {
      pollTimer = null;
      if (!docAlive()) return;
      void refresh();
    }, delay);
    pollTimer?.unref?.();
  }

  function positionDrawer() {
    if (!isOpen || !pill.getBoundingClientRect) return;
    const rect = pill.getBoundingClientRect();
    const bottomOffset =
      typeof window !== "undefined" && window.innerHeight && rect.top > 0
        ? Math.max(8, Math.round(window.innerHeight - rect.top + 8))
        : 36;
    const rightOffset =
      typeof window !== "undefined" && window.innerWidth && rect.right > 0
        ? Math.max(8, Math.round(window.innerWidth - rect.right))
        : 12;
    drawer.style.setProperty("bottom", `${bottomOffset}px`);
    drawer.style.setProperty("right", `${rightOffset}px`);
  }

  function render() {
    const now = Date.now();
    const agg = formatAggregateBadge(currentJobs, rateSamples, now);
    if (pillText) pillText.textContent = agg.text;
    pill.setAttribute("aria-label", agg.ariaLabel);
    pill.dataset.active = String(agg.activeCount > 0);
    summaryEl.textContent =
      agg.activeCount > 0
        ? `${agg.activeCount} active`
        : currentJobs.length
          ? `${currentJobs.length} recent`
          : "Idle";
    const hasFinished = currentJobs.some((j) => FINISHED_STATES.has(j.state));
    clearBtn.disabled = !hasFinished;

    listEl.replaceChildren();
    emptyEl.hidden = currentJobs.length > 0;
    const ordered = [...currentJobs].sort((a, b) => {
      const aAct = isJobActive(a) ? 0 : 1;
      const bAct = isJobActive(b) ? 0 : 1;
      if (aAct !== bAct) return aAct - bAct;
      return (b.startedAt ?? 0) - (a.startedAt ?? 0);
    });
    const handlers = {
      onCancel: (/** @type {string} */ id) => {
        void cancelJob(id);
      },
      onRetry: (/** @type {string} */ id) => {
        void retryJob(id);
      },
    };
    for (const job of ordered) {
      const metrics = computeJobMetrics(job, rateSamples, now);
      listEl.append(renderJobRow(job, metrics, handlers));
    }
  }

  /** @param {FmJobView[]} nextJobs */
  function applyJobs(nextJobs) {
    const list = Array.isArray(nextJobs) ? nextJobs : [];
    for (const job of list) {
      const prev = prevStates.get(job.id);
      if (prev && ACTIVE_STATES.has(prev) && FINISHED_STATES.has(job.state)) {
        const msg =
          job.state === "done"
            ? `Transfer complete: ${job.title}`
            : job.state === "failed"
              ? `Transfer failed: ${job.title}`
              : `Transfer cancelled: ${job.title}`;
        statusLive.textContent = msg;
        say(msg);
      }
      prevStates.set(job.id, job.state);
    }
    const aliveIds = new Set(list.map((j) => j.id));
    for (const id of prevStates.keys()) {
      if (!aliveIds.has(id)) {
        prevStates.delete(id);
        rateSamples.delete(id);
      }
    }
    currentJobs = list;
    render();
  }

  async function refresh() {
    if (!docAlive() || inFlight) return;
    inFlight = true;
    try {
      const res = await rpc("jobs/list", {});
      if (!docAlive()) return;
      applyJobs(res?.jobs ?? []);
    } catch {
      // Quietly keep the last snapshot when offline or during shutdown.
    } finally {
      inFlight = false;
      scheduleNext();
    }
  }

  /** @param {string} id */
  async function cancelJob(id) {
    try {
      await rpc("jobs/cancel", { id });
    } catch {
      // Ignore transient cancel failure; refresh reflects actual state.
    }
    await refresh();
  }

  /** @param {string} id */
  async function retryJob(id) {
    try {
      await rpc("jobs/retry", { id });
    } catch {
      // Ignore transient retry failure; refresh reflects actual state.
    }
    await refresh();
  }

  async function clearFinished() {
    try {
      await rpc("jobs/clear", {});
    } catch {
      // Ignore transient clear failure; refresh reflects actual state.
    }
    await refresh();
  }

  function open() {
    if (!docAlive() || isOpen) return;
    isOpen = true;
    drawer.hidden = false;
    pill.setAttribute("aria-expanded", "true");
    positionDrawer();
    render();
    void refresh();
  }

  function close(restoreFocus = false) {
    if (!isOpen) return;
    isOpen = false;
    drawer.hidden = true;
    pill.setAttribute("aria-expanded", "false");
    if (restoreFocus && typeof pill.focus === "function") pill.focus();
    scheduleNext();
  }

  function toggle() {
    if (isOpen) close(false);
    else open();
  }

  /** @param {KeyboardEvent} e */
  function onKeydown(e) {
    if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  }

  function onVisibilityChange() {
    if (!docAlive()) return;
    if (pageDoc.hidden && !isOpen) stopPolling();
    else void refresh();
  }

  function onResize() {
    if (isOpen) positionDrawer();
  }

  pill.addEventListener("click", toggle);
  pill.addEventListener("keydown", onKeydown);
  drawer.addEventListener("keydown", onKeydown);
  pageDoc.addEventListener("visibilitychange", onVisibilityChange);
  if (typeof window !== "undefined")
    window.addEventListener("resize", onResize);

  function destroy() {
    destroyed = true;
    stopPolling();
    pill.removeEventListener("click", toggle);
    pill.removeEventListener("keydown", onKeydown);
    drawer.removeEventListener("keydown", onKeydown);
    pageDoc.removeEventListener("visibilitychange", onVisibilityChange);
    if (typeof window !== "undefined")
      window.removeEventListener("resize", onResize);
    pill.remove();
    drawer.remove();
    mountedControllers.delete(pageDoc);
  }

  if (opts.autoStart !== false) {
    void refresh();
  }

  return {
    pill,
    drawer,
    open,
    close,
    toggle,
    refresh,
    applyJobs,
    destroy,
  };
}

/**
 * Mounts the persistent Transfers / Jobs status-bar pill and popover drawer.
 * Safe to call repeatedly; reuses the existing instance on the same document.
 * @param {{
 *   pollMs?: number,
 *   idlePollMs?: number,
 *   autoStart?: boolean,
 *   callFn?: typeof call,
 *   announceFn?: (msg: string) => void,
 * }} [opts]
 */
export function mountJobsDrawer(opts = {}) {
  if (typeof document === "undefined") return null;
  const pageDoc = document;
  const existing = mountedControllers.get(pageDoc);
  if (existing && pageDoc.contains(existing.pill)) return existing;
  const statusRight = pageDoc.getElementById("status-right");
  if (!statusRight) return null;
  const ctrl = createJobsDrawerController(pageDoc, statusRight, opts);
  mountedControllers.set(pageDoc, ctrl);
  return ctrl;
}
