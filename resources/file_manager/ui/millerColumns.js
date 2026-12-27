// Finder-style Miller Columns browser (`Columns` view) & First-Class Pane Virtual Mounts (`archive://` & `remote://`).
// Follows Modern Web Guidance spatial-navigation rules:
// - role="tree" / role="treeitem" with roving tabindex ("0" / "-1")
// - ArrowUp / ArrowDown within column, ArrowRight into subfolder column, ArrowLeft to parent column
// - scrollIntoView({ block: "nearest", inline: "nearest" }) on focus movement
// - Never calls preventDefault() when no candidate exists at boundary or modifiers/inputs are active
import { ApiError, call, rawUrl } from "./api.js";
import { clear, h, iconForEntry } from "./dom.js";
import { toast } from "./menus.js";
import { busy, goToIn, refresh, saveSettings, visibleEntries } from "./nav.js";
import { activePane, currentPath, isFolderView, left, right } from "./pane.js";
import { on, emit, state } from "./state.js";
import { baseName, formatDate, formatSize, plural } from "./util.js";

const COLUMNS_STORAGE_KEY = "fm_columns_view";
const MAX_COLUMNS = 8;

let columnsActive = false;
let millerWired = false;
let millerRoot = null;
/** Array of `{ dir, entries, selectedPath }` for each open column. */
let columns = [];
let activeColIdx = 0;
let previewSeq = 0;
let listLoadSeq = 0;

/** Active virtual mounts per pane side (`"left" | "right"`). */
const paneMounts = new Map();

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

/** Returns true when Miller Columns view is currently active. */
export function isColumnsView() {
  return columnsActive || state.settings.view === "columns";
}

/** Switches file list view mode (`"details" | "list" | "icons" | "columns"`), persisting Columns cleanly. */
export function setViewMode(view) {
  if (view === "columns") {
    columnsActive = true;
    writeStoredColumnsFlag(true);
    state.settings.view = "columns";
    emit("settings", { view: "columns" });
    syncMillerVisibility();
    return;
  }
  columnsActive = false;
  writeStoredColumnsFlag(false);
  return saveSettings({ view });
}

/** Returns the active virtual mount descriptor for `pane` (or null). */
export function getPaneMount(pane = activePane()) {
  const side = pane?.side === "right" ? "right" : "left";
  return paneMounts.get(side) ?? null;
}

function paneElements(pane) {
  if (typeof document === "undefined") return null;
  const wrap = document.getElementById(pane.ids.wrap);
  const head = document.getElementById(pane.ids.head);
  const listEl = document.getElementById(pane.ids.list);
  const emptyEl = document.getElementById(pane.ids.empty);
  if (!wrap || !listEl) return null;
  return { wrap, head, listEl, emptyEl };
}

function ensureMillerRoot(wrap) {
  if (millerRoot && millerRoot.parentElement === wrap) return millerRoot;
  if (millerRoot) millerRoot.remove();
  millerRoot = h("div", {
    class: "fm-miller-root",
    hidden: true,
    "aria-label": "Columns view",
  });
  wrap.append(millerRoot);
  return millerRoot;
}

function selectedItemInCol(colIdx) {
  const col = columns[colIdx];
  if (!col || !col.entries.length) return null;
  if (col.selectedPath) {
    const found = col.entries.find((e) => e.path === col.selectedPath);
    if (found) return found;
  }
  return col.entries[0] ?? null;
}

function isEditableTarget(el) {
  if (!el || typeof el.tagName !== "string") return false;
  const tag = el.tagName.toUpperCase();
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    Boolean(el.isContentEditable)
  );
}

function ensurePreviewPanel(container, entry) {
  const existing = container.querySelector(".fm-miller-preview");
  if (existing) existing.remove();
  if (!entry || entry.isDir) return;

  const isImage =
    entry.kind === "image" ||
    /\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)$/i.test(entry.name || "");
  const snippetBox = h(
    "div",
    { class: "fm-miller-preview-body" },
    isImage
      ? h("img", {
          class: "fm-miller-thumb",
          src: rawUrl(entry.path),
          alt: entry.name,
        })
      : h("div", { class: "fm-miller-snippet-empty" }, "Loading preview…"),
  );

  const panel = h(
    "aside",
    { class: "fm-miller-preview", "aria-label": `Preview of ${entry.name}` },
    h(
      "div",
      { class: "fm-miller-preview-head" },
      h(
        "span",
        { class: "fm-miller-preview-icon", "aria-hidden": "true" },
        iconForEntry(entry),
      ),
      h("h3", { class: "fm-miller-preview-name" }, entry.name),
    ),
    snippetBox,
    h(
      "dl",
      { class: "fm-miller-meta" },
      h("dt", {}, "Size"),
      h("dd", {}, formatSize(entry.size ?? 0)),
      h("dt", {}, "Modified"),
      h("dd", {}, entry.mtime ? formatDate(entry.mtime) : "—"),
      h("dt", {}, "Kind"),
      h("dd", {}, entry.kind || "file"),
    ),
    h(
      "div",
      { class: "fm-miller-preview-actions" },
      h(
        "button",
        {
          type: "button",
          class: "btn primary",
          onclick: async () => {
            const ops = await import("./ops.js");
            await ops.openEntry(entry);
          },
        },
        "Open",
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn",
          onclick: async () => {
            const ql = await import("./quicklook.js");
            ql.openQuickLook(entry);
          },
        },
        "Quick Look",
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn",
          onclick: async () => {
            const ops = await import("./ops.js");
            await ops.revealEntry(entry);
          },
        },
        "Reveal",
      ),
    ),
  );
  container.append(panel);

  if (!isImage) {
    const mine = ++previewSeq;
    call("preview", { path: entry.path })
      .then((res) => {
        if (mine !== previewSeq || !snippetBox.isConnected) return;
        clear(snippetBox);
        const text =
          typeof res?.preview?.text === "string"
            ? res.preview.text.slice(0, 1200)
            : typeof res?.text === "string"
              ? res.text.slice(0, 1200)
              : "";
        if (text) {
          snippetBox.append(h("pre", { class: "fm-miller-snippet" }, text));
        } else {
          snippetBox.append(
            h(
              "div",
              { class: "fm-miller-snippet-empty" },
              "No inline text preview available.",
            ),
          );
        }
      })
      .catch(() => {
        if (mine !== previewSeq || !snippetBox.isConnected) return;
        clear(snippetBox);
        snippetBox.append(
          h(
            "div",
            { class: "fm-miller-snippet-empty" },
            "Preview unavailable.",
          ),
        );
      });
  }
}

function updateRovingTabindex(treeEl, targetColIdx, targetPath) {
  const items = [...treeEl.querySelectorAll(".fm-miller-item")];
  let focusTarget = null;
  for (const el of items) {
    const match =
      Number(el.dataset.col) === targetColIdx && el.dataset.path === targetPath;
    el.setAttribute("tabindex", match ? "0" : "-1");
    if (match) focusTarget = el;
  }
  return focusTarget;
}

async function openSubfolderColumn(colIdx, folderEntry, focusFirst = false) {
  const mine = ++listLoadSeq;
  try {
    const res = await call("list", {
      path: folderEntry.path,
      showHidden: Boolean(state.settings.showHidden),
    });
    if (mine !== listLoadSeq) return;
    const childEntries = Array.isArray(res?.entries) ? res.entries : [];
    const nextCols = columns.slice(0, colIdx + 1);
    nextCols[colIdx] = { ...nextCols[colIdx], selectedPath: folderEntry.path };
    if (nextCols.length < MAX_COLUMNS) {
      nextCols.push({
        dir: folderEntry.path,
        entries: childEntries,
        selectedPath: childEntries[0]?.path ?? null,
      });
    }
    columns = nextCols;
    if (focusFirst && childEntries.length > 0) {
      activeColIdx = Math.min(colIdx + 1, columns.length - 1);
    }
    drawMillerColumns({ focusActive: focusFirst && childEntries.length > 0 });
  } catch (err) {
    toast(
      err instanceof ApiError
        ? err.message
        : `Couldn't open "${folderEntry.name}".`,
      { kind: "error" },
    );
  }
}

function handleMillerKeyDown(e) {
  if (
    e.defaultPrevented ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    isEditableTarget(e.target)
  ) {
    return;
  }
  const treeEl = millerRoot?.querySelector(".fm-miller-tree");
  if (!treeEl) return;
  const col = columns[activeColIdx];
  if (!col || !col.entries.length) return;

  const curIdx = Math.max(
    0,
    col.entries.findIndex((x) => x.path === col.selectedPath),
  );
  const curEntry = col.entries[curIdx];

  if (e.key === "ArrowDown") {
    if (curIdx + 1 >= col.entries.length) return; // boundary: do NOT preventDefault
    e.preventDefault();
    const next = col.entries[curIdx + 1];
    col.selectedPath = next.path;
    columns = columns.slice(0, activeColIdx + 1);
    drawMillerColumns({ focusActive: true });
    return;
  }

  if (e.key === "ArrowUp") {
    if (curIdx - 1 < 0) return; // boundary: do NOT preventDefault
    e.preventDefault();
    const prev = col.entries[curIdx - 1];
    col.selectedPath = prev.path;
    columns = columns.slice(0, activeColIdx + 1);
    drawMillerColumns({ focusActive: true });
    return;
  }

  if (e.key === "ArrowRight") {
    if (!curEntry || !curEntry.isDir) return; // no child column candidate
    e.preventDefault();
    const existingNext = columns[activeColIdx + 1];
    if (
      existingNext &&
      existingNext.dir === curEntry.path &&
      existingNext.entries.length > 0
    ) {
      activeColIdx += 1;
      existingNext.selectedPath =
        existingNext.selectedPath || existingNext.entries[0].path;
      drawMillerColumns({ focusActive: true });
    } else {
      void openSubfolderColumn(activeColIdx, curEntry, true);
    }
    return;
  }

  if (e.key === "ArrowLeft") {
    if (activeColIdx <= 0) return; // boundary: do NOT preventDefault
    e.preventDefault();
    activeColIdx -= 1;
    drawMillerColumns({ focusActive: true });
    return;
  }

  if (e.key === "Enter" && curEntry) {
    e.preventDefault();
    if (curEntry.isDir) {
      void goToIn(left, curEntry.path);
    } else {
      import("./ops.js").then((ops) => ops.openEntry(curEntry));
    }
  }
}

function drawMillerColumns({ focusActive = false } = {}) {
  if (!millerRoot) return;
  clear(millerRoot);

  const treeEl = h("div", {
    class: "fm-miller-tree",
    role: "tree",
    "aria-label": "Folder columns",
    onkeydown: handleMillerKeyDown,
  });

  const activeEntry = selectedItemInCol(activeColIdx);
  /** @type {HTMLElement | null} */
  let activeFocusEl = null;

  columns.forEach((col, colIdx) => {
    const colLabel = baseName(col.dir, state.sep) || col.dir || "Folder";
    const colEl = h("div", {
      class: `fm-miller-col${colIdx === activeColIdx ? " is-active" : ""}`,
      role: "group",
      "aria-label": colLabel,
      dataset: { col: String(colIdx) },
    });

    if (!col.entries.length) {
      colEl.append(h("div", { class: "fm-miller-empty" }, "Empty folder"));
    } else {
      col.entries.forEach((ent) => {
        const isSelected = col.selectedPath === ent.path;
        const isRoving =
          colIdx === activeColIdx &&
          (isSelected || (!col.selectedPath && ent === col.entries[0]));
        const item = h(
          "div",
          {
            class: `fm-miller-item${isSelected ? " is-selected" : ""}`,
            role: "treeitem",
            tabindex: isRoving ? "0" : "-1",
            "aria-selected": String(isSelected),
            "aria-expanded": ent.isDir
              ? String(columns[colIdx + 1]?.dir === ent.path)
              : undefined,
            dataset: { col: String(colIdx), path: ent.path },
            onclick: () => {
              activeColIdx = colIdx;
              col.selectedPath = ent.path;
              if (ent.isDir) {
                void openSubfolderColumn(colIdx, ent, false);
              } else {
                columns = columns.slice(0, colIdx + 1);
                drawMillerColumns({ focusActive: true });
              }
            },
            ondblclick: () => {
              if (ent.isDir) {
                void goToIn(left, ent.path);
              } else {
                import("./ops.js").then((ops) => ops.openEntry(ent));
              }
            },
          },
          h(
            "span",
            { class: "fm-miller-icon", "aria-hidden": "true" },
            iconForEntry(ent),
          ),
          h("span", { class: "fm-miller-name" }, ent.name),
          ent.isDir
            ? h(
                "span",
                { class: "fm-miller-chevron", "aria-hidden": "true" },
                "▸",
              )
            : null,
        );
        if (isRoving) activeFocusEl = item;
        colEl.append(item);
      });
    }
    treeEl.append(colEl);
  });

  millerRoot.append(treeEl);
  ensurePreviewPanel(millerRoot, activeEntry);

  if (focusActive && activeFocusEl) {
    activeFocusEl.focus({ preventScroll: true });
    activeFocusEl.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  } else if (activeEntry) {
    updateRovingTabindex(treeEl, activeColIdx, activeEntry.path);
  }
}

/** Renders the Miller Columns browser for `pane` (defaults to `left`). */
export function renderMillerColumns(pane = left) {
  const els = paneElements(pane);
  if (!els) return;
  const root = ensureMillerRoot(els.wrap);
  const rootDir = currentPath(pane);
  const entries = visibleEntries(pane);
  if (!columns.length || columns[0].dir !== rootDir) {
    columns = [
      {
        dir: rootDir,
        entries,
        selectedPath: entries[0]?.path ?? null,
      },
    ];
    activeColIdx = 0;
  } else {
    columns[0] = {
      ...columns[0],
      entries,
      selectedPath:
        columns[0].selectedPath &&
        entries.some((e) => e.path === columns[0].selectedPath)
          ? columns[0].selectedPath
          : (entries[0]?.path ?? null),
    };
  }
  root.hidden = false;
  if (els.head) els.head.hidden = true;
  els.listEl.hidden = true;
  if (els.emptyEl) els.emptyEl.hidden = true;
  drawMillerColumns({ focusActive: false });
}

function syncMillerVisibility() {
  const els = paneElements(left);
  if (!els) return;
  const mounted = Boolean(getPaneMount(left));
  if (mounted) {
    if (millerRoot) millerRoot.hidden = true;
    return;
  }
  const active = isColumnsView() && isFolderView(left);
  if (active) {
    renderMillerColumns(left);
  } else {
    if (millerRoot) millerRoot.hidden = true;
    els.listEl.hidden = false;
    if (els.head) {
      els.head.hidden =
        state.settings.view !== "details" || left.entries.length === 0;
    }
    if (els.emptyEl) {
      els.emptyEl.hidden = left.entries.length > 0 || state.loading;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// First-Class Pane Virtual Mounts (`archive://` & `remote://`)
// ---------------------------------------------------------------------------------------------------------------

function otherPaneLocalFolder(pane) {
  if (state.workspace === "dual") {
    const other = pane.side === "left" ? right : left;
    if (!getPaneMount(other) && isFolderView(other) && currentPath(other)) {
      return currentPath(other);
    }
  }
  return currentPath(pane) || state.home || "";
}

/** Unmounts any active `archive://` or `remote://` mount in `pane` and restores the normal file list. */
export function unmountPane(pane = activePane()) {
  const side = pane?.side === "right" ? "right" : "left";
  const existing = paneMounts.get(side);
  if (existing?.el) existing.el.remove();
  paneMounts.delete(side);
  const els = paneElements(pane);
  if (els) {
    els.listEl.hidden = false;
    if (els.head) {
      els.head.hidden =
        state.settings.view !== "details" || (pane.entries?.length ?? 0) === 0;
    }
    if (els.emptyEl) {
      els.emptyEl.hidden = (pane.entries?.length ?? 0) > 0;
    }
  }
  if (side === "left") syncMillerVisibility();
}

function renderMountShell(pane, mountState) {
  const els = paneElements(pane);
  if (!els) return null;
  if (millerRoot && pane.side === "left") millerRoot.hidden = true;
  if (els.head) els.head.hidden = true;
  els.listEl.hidden = true;
  if (els.emptyEl) els.emptyEl.hidden = true;

  let el = mountState.el;
  if (!el || el.parentElement !== els.wrap) {
    if (el) el.remove();
    el = h("div", {
      class: "fm-mount-view",
      dataset: { mountKind: mountState.kind },
    });
    els.wrap.append(el);
    mountState.el = el;
  }
  clear(el);
  return el;
}

/** Mounts a `.zip`/`.tar*` archive inline inside `pane` (`archive://`). */
export async function mountArchiveInPane(
  archivePath,
  pane = activePane(),
  opts = {},
) {
  const side = pane?.side === "right" ? "right" : "left";
  const prev = paneMounts.get(side);
  if (prev?.el) prev.el.remove();

  const mountState = {
    kind: "archive",
    archivePath,
    dir: opts.dir || "",
    selected: new Set(),
    el: null,
  };
  paneMounts.set(side, mountState);

  async function load(dir) {
    mountState.dir = dir;
    mountState.selected.clear();
    const container = renderMountShell(pane, mountState);
    if (!container) return;
    container.append(
      h("div", { class: "fm-mount-loading" }, "Loading archive…"),
    );
    try {
      const res = await call("mount/archive-dir", { archivePath, dir });
      if (paneMounts.get(side) !== mountState) return;
      drawArchiveMount(res);
    } catch (err) {
      if (paneMounts.get(side) !== mountState) return;
      clear(container);
      container.append(
        h(
          "div",
          { class: "fm-mount-header" },
          h("span", { class: "fm-mount-badge" }, "archive://"),
          h(
            "button",
            {
              type: "button",
              class: "btn",
              onclick: () => unmountPane(pane),
            },
            "Unmount",
          ),
        ),
        h(
          "div",
          { class: "fm-mount-error" },
          err instanceof ApiError ? err.message : "Couldn't read archive.",
        ),
      );
    }
  }

  function drawArchiveMount(res) {
    const container = renderMountShell(pane, mountState);
    if (!container) return;
    const transferBtn = /** @type {HTMLButtonElement} */ (
      h(
        "button",
        {
          type: "button",
          class: "btn primary fm-mount-action",
          disabled: mountState.selected.size === 0,
          onclick: async () => {
            const destDir = otherPaneLocalFolder(pane);
            if (!destDir || !mountState.selected.size) return;
            try {
              const job = await busy(() =>
                call("mount/transfer", {
                  direction: "archive-to-local",
                  archivePath,
                  entries: [...mountState.selected],
                  destDir,
                }),
              );
              toast(
                `Queued extraction (${plural(mountState.selected.size, "file")}) · job ${job.jobId}`,
                { kind: "success" },
              );
              mountState.selected.clear();
              drawArchiveMount(res);
              await refresh({ keepSelection: false });
            } catch (err) {
              toast(
                err instanceof ApiError ? err.message : "Extraction failed.",
                { kind: "error" },
              );
            }
          },
        },
        mountState.selected.size
          ? `Extract ${mountState.selected.size} to Other Pane`
          : "Extract to Other Pane",
      )
    );

    const crumbs = h(
      "nav",
      { class: "fm-mount-crumbs", "aria-label": "Archive path" },
      (res.breadcrumbs || []).map((c, idx) => [
        idx > 0
          ? h("span", { class: "fm-mount-sep", "aria-hidden": "true" }, "/")
          : null,
        h(
          "button",
          {
            type: "button",
            class: "fm-mount-crumb",
            onclick: () => void load(c.dir),
          },
          c.name,
        ),
      ]),
    );

    const listEl = h("div", { class: "fm-mount-list", role: "list" });
    if (res.parent !== null) {
      listEl.append(
        h(
          "button",
          {
            type: "button",
            class: "fm-mount-row is-dir",
            role: "listitem",
            onclick: () => void load(res.parent),
          },
          h("span", { class: "fm-mount-icon", "aria-hidden": "true" }, "↩"),
          h("span", { class: "fm-mount-name" }, ".."),
          h("span", { class: "fm-mount-meta" }, "parent folder"),
        ),
      );
    }

    for (const ent of res.entries || []) {
      if (ent.isDir) {
        listEl.append(
          h(
            "button",
            {
              type: "button",
              class: "fm-mount-row is-dir",
              role: "listitem",
              onclick: () => void load(ent.path),
            },
            h("span", { class: "fm-mount-icon", "aria-hidden": "true" }, "📁"),
            h("span", { class: "fm-mount-name" }, ent.name),
            h(
              "span",
              { class: "fm-mount-meta" },
              `${plural(ent.count ?? 0, "file")} · ${formatSize(ent.size)}`,
            ),
          ),
        );
      } else {
        const chk = /** @type {HTMLInputElement} */ (
          h("input", {
            type: "checkbox",
            checked: mountState.selected.has(ent.path),
            disabled: !ent.safe,
            onchange: () => {
              if (chk.checked) mountState.selected.add(ent.path);
              else mountState.selected.delete(ent.path);
              transferBtn.disabled = mountState.selected.size === 0;
              transferBtn.textContent = mountState.selected.size
                ? `Extract ${mountState.selected.size} to Other Pane`
                : "Extract to Other Pane";
            },
          })
        );
        listEl.append(
          h(
            "div",
            {
              class: `fm-mount-row${ent.safe ? "" : " is-unsafe"}`,
              role: "listitem",
            },
            chk,
            h("span", { class: "fm-mount-icon", "aria-hidden": "true" }, "📄"),
            h("span", { class: "fm-mount-name" }, ent.name),
            h(
              "span",
              { class: "fm-mount-meta" },
              ent.safe ? formatSize(ent.size) : `blocked (${ent.skipReason})`,
            ),
          ),
        );
      }
    }

    container.append(
      h(
        "div",
        { class: "fm-mount-header" },
        h("span", { class: "fm-mount-badge" }, "archive://"),
        crumbs,
        h(
          "div",
          { class: "fm-mount-actions" },
          transferBtn,
          h(
            "button",
            {
              type: "button",
              class: "btn",
              onclick: () => unmountPane(pane),
            },
            "Unmount",
          ),
        ),
      ),
      listEl,
    );
  }

  await load(mountState.dir);
}

/** Mounts a remote SFTP/WebDAV directory inline inside `pane` (`remote://`). */
export async function mountRemoteInPane(
  profileId,
  remotePath = "/",
  pane = activePane(),
  opts = {},
) {
  const side = pane?.side === "right" ? "right" : "left";
  const prev = paneMounts.get(side);
  if (prev?.el) prev.el.remove();

  const mountState = {
    kind: "remote",
    profileId,
    remotePath: remotePath || "/",
    label: opts.label || profileId,
    selected: new Set(),
    el: null,
  };
  paneMounts.set(side, mountState);

  async function load(nextPath) {
    mountState.remotePath = nextPath || "/";
    mountState.selected.clear();
    const container = renderMountShell(pane, mountState);
    if (!container) return;
    container.append(
      h("div", { class: "fm-mount-loading" }, "Connecting to remote…"),
    );
    try {
      const res = await call("mount/remote-dir", {
        profileId,
        remotePath: mountState.remotePath,
      });
      if (paneMounts.get(side) !== mountState) return;
      drawRemoteMount(res);
    } catch (err) {
      if (paneMounts.get(side) !== mountState) return;
      clear(container);
      container.append(
        h(
          "div",
          { class: "fm-mount-header" },
          h("span", { class: "fm-mount-badge" }, "remote://"),
          h(
            "button",
            {
              type: "button",
              class: "btn",
              onclick: () => unmountPane(pane),
            },
            "Unmount",
          ),
        ),
        h(
          "div",
          { class: "fm-mount-error" },
          err instanceof ApiError ? err.message : "Remote listing failed.",
        ),
      );
    }
  }

  function drawRemoteMount(res) {
    const container = renderMountShell(pane, mountState);
    if (!container) return;
    const transferBtn = /** @type {HTMLButtonElement} */ (
      h(
        "button",
        {
          type: "button",
          class: "btn primary fm-mount-action",
          disabled: mountState.selected.size === 0,
          onclick: async () => {
            const destDir = otherPaneLocalFolder(pane);
            if (!destDir || !mountState.selected.size) return;
            try {
              const job = await busy(() =>
                call("mount/transfer", {
                  direction: "remote-to-local",
                  profileId,
                  remotePaths: [...mountState.selected],
                  destDir,
                }),
              );
              toast(
                `Queued download (${plural(mountState.selected.size, "file")}) · job ${job.jobId}`,
                { kind: "success" },
              );
              mountState.selected.clear();
              drawRemoteMount(res);
            } catch (err) {
              toast(
                err instanceof ApiError ? err.message : "Transfer failed.",
                { kind: "error" },
              );
            }
          },
        },
        mountState.selected.size
          ? `Transfer ${mountState.selected.size} to Other Pane`
          : "Transfer to Other Pane",
      )
    );

    const crumbs = h(
      "nav",
      { class: "fm-mount-crumbs", "aria-label": "Remote path" },
      (res.breadcrumbs || []).map((c, idx) => [
        idx > 0
          ? h("span", { class: "fm-mount-sep", "aria-hidden": "true" }, "/")
          : null,
        h(
          "button",
          {
            type: "button",
            class: "fm-mount-crumb",
            onclick: () => void load(c.dir),
          },
          c.name,
        ),
      ]),
    );

    const listEl = h("div", { class: "fm-mount-list", role: "list" });
    if (res.parent !== null) {
      listEl.append(
        h(
          "button",
          {
            type: "button",
            class: "fm-mount-row is-dir",
            role: "listitem",
            onclick: () => void load(res.parent),
          },
          h("span", { class: "fm-mount-icon", "aria-hidden": "true" }, "↩"),
          h("span", { class: "fm-mount-name" }, ".."),
          h("span", { class: "fm-mount-meta" }, "parent folder"),
        ),
      );
    }

    for (const ent of res.entries || []) {
      if (ent.isDir) {
        listEl.append(
          h(
            "button",
            {
              type: "button",
              class: "fm-mount-row is-dir",
              role: "listitem",
              onclick: () => void load(ent.path),
            },
            h("span", { class: "fm-mount-icon", "aria-hidden": "true" }, "📁"),
            h("span", { class: "fm-mount-name" }, ent.name),
            h("span", { class: "fm-mount-meta" }, "folder"),
          ),
        );
      } else {
        const chk = /** @type {HTMLInputElement} */ (
          h("input", {
            type: "checkbox",
            checked: mountState.selected.has(ent.path),
            onchange: () => {
              if (chk.checked) mountState.selected.add(ent.path);
              else mountState.selected.delete(ent.path);
              transferBtn.disabled = mountState.selected.size === 0;
              transferBtn.textContent = mountState.selected.size
                ? `Transfer ${mountState.selected.size} to Other Pane`
                : "Transfer to Other Pane";
            },
          })
        );
        listEl.append(
          h(
            "div",
            { class: "fm-mount-row", role: "listitem" },
            chk,
            h("span", { class: "fm-mount-icon", "aria-hidden": "true" }, "📄"),
            h("span", { class: "fm-mount-name" }, ent.name),
            h("span", { class: "fm-mount-meta" }, formatSize(ent.size)),
          ),
        );
      }
    }

    container.append(
      h(
        "div",
        { class: "fm-mount-header" },
        h(
          "span",
          { class: "fm-mount-badge" },
          `remote://${res.protocol.toUpperCase()}`,
        ),
        crumbs,
        h(
          "div",
          { class: "fm-mount-actions" },
          transferBtn,
          h(
            "button",
            {
              type: "button",
              class: "btn",
              onclick: () => unmountPane(pane),
            },
            "Unmount",
          ),
        ),
      ),
      listEl,
    );
  }

  await load(mountState.remotePath);
}

/** Wires Miller Columns event subscriptions once (safe to call from `wireChrome()`). */
export function wireMillerColumns() {
  if (millerWired || typeof document === "undefined") return;
  millerWired = true;
  if (readStoredColumnsFlag()) {
    columnsActive = true;
    state.settings.view = "columns";
  }
  on("settings", (change) => {
    if (
      change &&
      (change.view === "details" ||
        change.view === "list" ||
        change.view === "icons")
    ) {
      columnsActive = false;
      writeStoredColumnsFlag(false);
    } else if (columnsActive && state.settings.view !== "columns") {
      state.settings.view = "columns";
    }
    syncMillerVisibility();
  });
  on("view", () => {
    if (isColumnsView()) {
      columns = [];
    }
    syncMillerVisibility();
  });
  on("workspace", () => syncMillerVisibility());
  syncMillerVisibility();
}
