// Live folder watching (/ws/watch) with quiet auto-refresh, plus inline Git status badges
// and the address bar branch pill for the active left and Dual right panes.
import { call, getToken } from "./api.js";
import { h } from "./dom.js";
import { openBranchSwitcherMenu } from "./gitActionsUi.js";
import { menuIsOpen } from "./menus.js";
import { refresh } from "./nav.js";
import { hooks, left, right } from "./pane.js";
import { on, state } from "./state.js";

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 8000;
const DEFERRED_POLL_MS = 500;

const BADGE_META = {
  M: { cls: "fm-git-badge-mod", title: "Modified in Git" },
  A: { cls: "fm-git-badge-add", title: "Added / staged in Git" },
  D: { cls: "fm-git-badge-del", title: "Deleted in Git" },
  R: { cls: "fm-git-badge-ren", title: "Renamed in Git" },
  "?": { cls: "fm-git-badge-untracked", title: "Untracked in Git" },
};

/** Builds the `/ws/watch` WebSocket URL using the current page host and session token. */
export function watchUrl(host = location.host, token = getToken()) {
  const query = new URLSearchParams({ token });
  return `ws://${host}/ws/watch?${query}`;
}

/** Returns true when auto-refreshing a pane will not interrupt user editing or overlays. */
export function isSafeToRefresh() {
  if (state.busy) return false;
  if (typeof document === "undefined") return false;
  if (document.querySelector(".rename-input")) return false;
  if (menuIsOpen()) return false;
  if (
    document.querySelector(".modal-backdrop, .dialog-backdrop, .ql-backdrop")
  ) {
    return false;
  }
  return true;
}

/** Formats branch pill text (`⎇ main ↑2 ↓1`). */
export function formatBranchPill(status) {
  if (!status?.inRepo || !status.branch) return "";
  const parts = [`⎇ ${status.branch}`];
  if (status.ahead > 0) parts.push(`↑${status.ahead}`);
  if (status.behind > 0) parts.push(`↓${status.behind}`);
  return parts.join(" ");
}

function normalizePath(p) {
  return String(p || "").replace(/\/+$/, "") || "/";
}

function applyGitBadgesToContainer(container, gitStatus) {
  if (!container) return;
  const fileStatuses = gitStatus?.inRepo ? gitStatus.fileStatuses || {} : {};
  const dirtyDirs =
    gitStatus?.inRepo && gitStatus.dirtyDirsSet
      ? gitStatus.dirtyDirsSet
      : new Set();
  const rows = container.querySelectorAll(".row");
  for (const row of rows) {
    const nameCell = row.querySelector(".c-name");
    if (!nameCell) continue;
    const key = row.dataset?.key || "";
    const isDir =
      row.dataset?.isDir === "1" || row.classList.contains("is-folder");
    const statusCode = !isDir && key ? fileStatuses[key] || "" : "";
    const isDirtyDir = Boolean(isDir && key && dirtyDirs.has(key));

    const existingBadge = nameCell.querySelector(".fm-git-badge");
    const existingDot = nameCell.querySelector(".fm-git-dirty-dot");

    if (statusCode) {
      const meta = BADGE_META[statusCode] || {
        cls: "fm-git-badge-mod",
        title: `Git status: ${statusCode}`,
      };
      if (
        !existingBadge ||
        existingBadge.dataset.fmGit !== statusCode ||
        existingBadge.textContent !== statusCode
      ) {
        if (existingBadge) existingBadge.remove();
        nameCell.append(
          h(
            "span",
            {
              class: `fm-git-badge ${meta.cls}`,
              title: meta.title,
              "aria-label": meta.title,
              dataset: { fmGit: statusCode },
            },
            statusCode,
          ),
        );
      }
    } else if (existingBadge) {
      existingBadge.remove();
    }

    if (isDirtyDir) {
      if (!existingDot) {
        nameCell.append(
          h("span", {
            class: "fm-git-dirty-dot",
            title: "Contains uncommitted Git changes",
            "aria-label": "Contains uncommitted Git changes",
            dataset: { fmGitDirty: "1" },
          }),
        );
      }
    } else if (existingDot) {
      existingDot.remove();
    }
  }
}

/** Decorates rendered `.row` elements inside `container` using a `pane/git-status` result. */
export function decorateRows(container, status) {
  if (!container) return;
  const normalized = status?.inRepo
    ? {
        ...status,
        dirtyDirsSet:
          status.dirtyDirsSet instanceof Set
            ? status.dirtyDirsSet
            : new Set(Array.isArray(status.dirtyDirs) ? status.dirtyDirs : []),
      }
    : { inRepo: false, fileStatuses: {}, dirtyDirsSet: new Set() };
  applyGitBadgesToContainer(container, normalized);
}

let initialized = false;
/** @type {{ left: any, right: any }} */
const sharedGitState = { left: null, right: null };
/** @type {((side?: "left" | "right") => Promise<any>) | null} */
let activeRefreshGit = null;

/**
 * Returns the cached `pane/git-status` result for the given pane side (`"left"` or `"right"`), or `null`.
 * @param {"left" | "right"} [side]
 */
export function getPaneGitStatus(side = "left") {
  const key = side === "right" ? "right" : "left";
  return sharedGitState[key] ?? null;
}

/**
 * Force-refreshes `pane/git-status` for the given pane side (`"left"` or `"right"`).
 * @param {"left" | "right"} [side]
 */
export async function refreshPaneGitStatus(side = "left") {
  const key = side === "right" ? "right" : "left";
  if (typeof activeRefreshGit === "function") {
    return await activeRefreshGit(key);
  }
  const folderPath =
    key === "right"
      ? state.workspace === "dual" && right.location?.kind === "folder"
        ? right.location.path
        : ""
      : state.location?.kind === "folder" && !state.search
        ? state.location.path
        : "";
  if (!folderPath) {
    sharedGitState[key] = null;
    return null;
  }
  try {
    const res = await call("pane/git-status", {
      path: folderPath,
      force: true,
    });
    sharedGitState[key] = {
      path: folderPath,
      inRepo: Boolean(res.inRepo),
      root: res.root ?? null,
      branch: res.branch ?? null,
      ahead: Number(res.ahead) || 0,
      behind: Number(res.behind) || 0,
      fileStatuses: res.fileStatuses || {},
      dirtyDirsSet: new Set(Array.isArray(res.dirtyDirs) ? res.dirtyDirs : []),
    };
    return sharedGitState[key];
  } catch {
    sharedGitState[key] = null;
    return null;
  }
}

/** Initializes `/ws/watch` auto-refresh, branch pill rendering, and Git row decoration. */
export function initLiveWatchGit() {
  if (initialized || typeof document === "undefined") return;
  initialized = true;

  const pageDoc = document;
  const gitState = sharedGitState;
  const gitReqSeq = { left: 0, right: 0 };
  const pendingRefresh = new Set();
  const observedContainers = new WeakSet();
  /** @type {ReturnType<typeof setInterval> | null} */
  let deferredTimer = null;
  let ws = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let reconnectTimer = null;
  let reconnectDelay = RECONNECT_BASE_MS;
  let stopped = false;
  let lastSubKey = "";
  let branchPillEl = null;
  let decorateRaf = 0;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let decorateTimer = null;
  let decorating = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (decorateTimer) {
      clearTimeout(decorateTimer);
      decorateTimer = null;
    }
    if (deferredTimer) {
      clearInterval(deferredTimer);
      deferredTimer = null;
    }
    try {
      ws?.close(1000, "Page unloaded.");
    } catch {
      // Ignore close errors.
    }
    ws = null;
    if (activeRefreshGit === refreshSide) activeRefreshGit = null;
  };

  const isAlive = () => {
    if (stopped) return false;
    if (typeof document === "undefined" || document !== pageDoc) {
      stop();
      return false;
    }
    return true;
  };

  const leftFolderPath = () =>
    state.location?.kind === "folder" && !state.search && state.location.path
      ? state.location.path
      : "";

  const rightFolderPath = () =>
    state.workspace === "dual" &&
    right.location?.kind === "folder" &&
    right.location.path
      ? right.location.path
      : "";

  const ensureBranchPill = () => {
    if (!isAlive()) return null;
    if (branchPillEl && branchPillEl.isConnected) return branchPillEl;
    const addressBar = document.getElementById("addressbar");
    if (!addressBar) return null;
    const main = addressBar.querySelector(".address-main") || addressBar;
    branchPillEl = h("button", {
      type: "button",
      class: "fm-git-branch-pill",
      hidden: true,
      "aria-live": "polite",
      "aria-haspopup": "menu",
      style: {
        cursor: "pointer",
        font: "inherit",
        appearance: "none",
      },
      onclick: (ev) => {
        ev.stopPropagation();
        const st = gitState.left;
        if (!st?.inRepo) return;
        const folderPath = st.path || leftFolderPath();
        void openBranchSwitcherMenu({
          anchor: branchPillEl,
          folderPath,
          currentBranch: st.branch,
          onChanged: async () => {
            await fetchGitStatus("left", leftFolderPath(), true);
            await refresh({ keepSelection: true, pane: left });
          },
        });
      },
    });
    const pinBtn = document.getElementById("pin-folder");
    if (pinBtn && pinBtn.parentElement === main) {
      main.insertBefore(branchPillEl, pinBtn);
    } else {
      main.append(branchPillEl);
    }
    return branchPillEl;
  };

  const renderBranchPill = () => {
    if (!isAlive()) return;
    const pill = ensureBranchPill();
    if (!pill) return;
    const addrInput = document.getElementById("address-input");
    const editing = Boolean(addrInput && !addrInput.hidden);
    const status = gitState.left;
    const text = formatBranchPill(status);
    if (!text || editing || state.location?.kind !== "folder" || state.search) {
      pill.hidden = true;
      pill.textContent = "";
      return;
    }
    pill.textContent = text;
    pill.title = status.root
      ? `Git branch ${status.branch} (${status.root})`
      : `Git branch ${status.branch}`;
    pill.setAttribute("aria-label", pill.title);
    pill.classList.toggle(
      "is-dirty",
      Object.keys(status.fileStatuses || {}).length > 0,
    );
    pill.hidden = false;
  };

  const decoratePane = (side) => {
    if (!isAlive()) return;
    const id = side === "right" ? "dual-list" : "list";
    const container = document.getElementById(id);
    if (!container) return;
    ensureObserver(container, side);
    decorating = true;
    try {
      applyGitBadgesToContainer(container, gitState[side]);
    } finally {
      decorating = false;
    }
  };

  const scheduleDecorate = () => {
    if (!isAlive() || decorateRaf || decorateTimer) return;
    const run = () => {
      decorateRaf = 0;
      decorateTimer = null;
      if (!isAlive()) return;
      decoratePane("left");
      decoratePane("right");
    };
    if (typeof requestAnimationFrame === "function") {
      decorateRaf = requestAnimationFrame(run);
    } else {
      decorateTimer = setTimeout(run, 0);
    }
  };

  const hasRowMutation = (mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (
          node.classList.contains("fm-git-badge") ||
          node.classList.contains("fm-git-dirty-dot")
        ) {
          continue;
        }
        if (node.classList.contains("row") || node.querySelector?.(".row")) {
          return true;
        }
      }
    }
    return false;
  };

  const ensureObserver = (container, side) => {
    if (!container || observedContainers.has(container)) return;
    if (typeof MutationObserver !== "function") return;
    observedContainers.add(container);
    const observer = new MutationObserver((mutations) => {
      if (decorating) return;
      if (hasRowMutation(mutations)) {
        decoratePane(side);
      }
    });
    observer.observe(container, { childList: true, subtree: true });
  };

  const observeAddressInput = () => {
    const addrInput = document.getElementById("address-input");
    if (!addrInput || typeof MutationObserver !== "function") return;
    const observer = new MutationObserver(() => renderBranchPill());
    observer.observe(addrInput, {
      attributes: true,
      attributeFilter: ["hidden"],
    });
  };

  const fetchGitStatus = async (side, folderPath, force = false) => {
    if (!isAlive()) return;
    const seq = ++gitReqSeq[side];
    if (!folderPath) {
      gitState[side] = null;
      if (side === "left") renderBranchPill();
      decoratePane(side);
      return;
    }
    try {
      const res = await call("pane/git-status", {
        path: folderPath,
        ...(force ? { force: true } : {}),
      });
      if (!isAlive() || seq !== gitReqSeq[side]) return;
      gitState[side] = {
        path: folderPath,
        inRepo: Boolean(res.inRepo),
        root: res.root ?? null,
        branch: res.branch ?? null,
        ahead: Number(res.ahead) || 0,
        behind: Number(res.behind) || 0,
        fileStatuses: res.fileStatuses || {},
        dirtyDirsSet: new Set(
          Array.isArray(res.dirtyDirs) ? res.dirtyDirs : [],
        ),
      };
    } catch {
      if (!isAlive() || seq !== gitReqSeq[side]) return;
      gitState[side] = null;
    }
    if (!isAlive()) return null;
    if (side === "left") renderBranchPill();
    decoratePane(side);
    return gitState[side];
  };

  const refreshSide = (side = "left") => {
    const key = side === "right" ? "right" : "left";
    const folderPath = key === "right" ? rightFolderPath() : leftFolderPath();
    return fetchGitStatus(key, folderPath, true);
  };
  activeRefreshGit = refreshSide;

  const flushPendingRefreshes = () => {
    if (!isAlive()) return;
    if (!pendingRefresh.size) {
      if (deferredTimer) {
        clearInterval(deferredTimer);
        deferredTimer = null;
      }
      return;
    }
    if (!isSafeToRefresh()) return;
    const sides = [...pendingRefresh];
    pendingRefresh.clear();
    if (deferredTimer) {
      clearInterval(deferredTimer);
      deferredTimer = null;
    }
    for (const side of sides) {
      if (side === "left" && leftFolderPath()) {
        void refresh({ keepSelection: true, pane: left });
      } else if (side === "right" && rightFolderPath()) {
        void hooks.loadRight?.(right.location.path, { keep: true });
      }
    }
  };

  const queueRefresh = (side) => {
    pendingRefresh.add(side);
    if (isSafeToRefresh()) {
      flushPendingRefreshes();
      return;
    }
    if (!deferredTimer) {
      deferredTimer = setInterval(flushPendingRefreshes, DEFERRED_POLL_MS);
    }
  };

  const handleWatchChanged = (changedPath) => {
    const norm = normalizePath(changedPath);
    const lp = leftFolderPath();
    const rp = rightFolderPath();
    if (lp && normalizePath(lp) === norm) {
      void fetchGitStatus("left", lp, true);
      queueRefresh("left");
    }
    if (rp && normalizePath(rp) === norm) {
      void fetchGitStatus("right", rp, true);
      queueRefresh("right");
    }
  };

  const sendSubscribe = (force = false) => {
    const paths = [];
    const lp = leftFolderPath();
    const rp = rightFolderPath();
    if (lp) paths.push(lp);
    if (rp && !paths.includes(rp)) paths.push(rp);
    const key = paths.join("\0");
    if (!force && key === lastSubKey) return;
    lastSubKey = key;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: "subscribe", paths }));
      } catch {
        // Reconnect handles dead sockets.
      }
    }
  };

  const connectWs = () => {
    if (!isAlive()) return;
    if (
      typeof WebSocket !== "function" ||
      typeof location === "undefined" ||
      !location.host ||
      !getToken()
    ) {
      return;
    }
    if (
      ws &&
      (ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    let socket;
    try {
      socket = new WebSocket(watchUrl());
    } catch {
      return;
    }
    ws = socket;
    const onOpen = () => {
      if (!isAlive()) return;
      reconnectDelay = RECONNECT_BASE_MS;
      sendSubscribe(true);
    };
    const onMessage = (event) => {
      if (!isAlive() || typeof event?.data !== "string") return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg?.type === "changed" && typeof msg.path === "string") {
        handleWatchChanged(msg.path);
      }
    };
    const onClose = () => {
      if (ws === socket) ws = null;
      if (!isAlive()) return;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!isAlive()) return;
        reconnectDelay = Math.min(RECONNECT_MAX_MS, reconnectDelay * 2);
        connectWs();
      }, reconnectDelay);
    };
    if (typeof socket.addEventListener === "function") {
      socket.addEventListener("open", onOpen);
      socket.addEventListener("message", onMessage);
      socket.addEventListener("close", onClose);
    } else {
      socket.onopen = onOpen;
      socket.onmessage = onMessage;
      socket.onclose = onClose;
    }
  };

  on("view", () => {
    const lp = leftFolderPath();
    sendSubscribe(false);
    void fetchGitStatus("left", lp);
    scheduleDecorate();
  });

  on("right-view", () => {
    const rp = rightFolderPath();
    sendSubscribe(false);
    void fetchGitStatus("right", rp);
    scheduleDecorate();
  });

  on("pane", () => {
    sendSubscribe(false);
    scheduleDecorate();
  });

  on("busy", (isBusy) => {
    if (!isBusy) flushPendingRefreshes();
  });

  window.addEventListener("beforeunload", stop);

  observeAddressInput();
  const listEl = document.getElementById("list");
  if (listEl) ensureObserver(listEl, "left");
  const dualListEl = document.getElementById("dual-list");
  if (dualListEl) ensureObserver(dualListEl, "right");

  const lp = leftFolderPath();
  if (lp) void fetchGitStatus("left", lp);
  connectWs();
}
