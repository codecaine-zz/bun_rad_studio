// The lists of files and folders: three views (details, list, icons), selection, inline rename, drag and drop.
// Everything here works on a pane: the left list (the page's own) or the Dual view's right one.
import { ApiError } from "./api.js";
import { showBackgroundMenu, showEntryMenu } from "./contextmenu.js";
import { attachDropTarget, drag, endDrag, startDrag } from "./dnd.js";
import {
  activeIconPackStyle,
  classifyFolderTopic,
  classifyIconKind,
  clear,
  h,
  iconForEntry,
  resolveSystemIcon,
  syncVisibleIcons,
} from "./dom.js";
import { clearIconThumbs, observeIconThumbs } from "./iconThumbs.js";
import { wireMarquee } from "./marquee.js";
import { toast } from "./menus.js";
import { clearSearch, saveSettings, visibleEntries } from "./nav.js";
import {
  commitRename,
  dropOnto,
  newFolder,
  newFile,
  openEntry,
  paste,
} from "./ops.js";
import { inTrash, isFolderView, left, setActivePane } from "./pane.js";
import {
  clearSelection,
  selectOnly,
  selectRangeTo,
  selectedEntries,
  toggleKey,
} from "./selection.js";
import { emit, on, state } from "./state.js";
import { openNewTab } from "./tabs.js";
import { tagForPath, tagInfo, noteForPath, editNoteDialog } from "./tags.js";
import {
  describeSelection,
  extensionOf,
  formatDate,
  formatSize,
  isDocumentPackageEntry,
  isModifier,
  plural,
  summarizeCount,
} from "./util.js";

const VIRTUAL_THRESHOLD = 200;
const OVERSCAN_LINES = 12;
const DEFAULT_VIEWPORT_PX = 640;
const GROUP_HEADER_HEIGHT_PX = 34;
/** pane -> { rows: Map, renaming: { key, input } | null, lastBucket, virtual }. */
const views = new Map();

function viewOf(pane) {
  if (!views.has(pane))
    views.set(pane, {
      rows: new Map(),
      renaming: null,
      lastBucket: null,
      virtual: null,
      scrollRaf: 0,
    });

  return views.get(pane);
}

function defaultLineHeight(viewMode) {
  if (viewMode === "icons") return 116;
  if (viewMode === "list") return 37;
  const density = state.settings?.rowDensity || "comfortable";
  if (density === "compact") return 28;
  if (density === "spacious") return 44;
  return 35;
}

function estimateCols(pane, viewMode) {
  if (viewMode === "details") return 1;
  const container = list(pane);
  if (container && typeof getComputedStyle === "function") {
    const gtc = getComputedStyle(container)?.gridTemplateColumns?.trim();
    if (gtc && gtc !== "none" && !gtc.includes("(")) {
      const tracks = gtc.split(/\s+/).filter(Boolean);
      if (
        tracks.length > 0 &&
        tracks.every((t) => /^\d+(\.\d+)?px$/i.test(t))
      ) {
        return Math.max(1, tracks.length);
      }
    }
  }
  const wrap = part(pane, "wrap");
  const w = wrap?.clientWidth || 0;
  if (viewMode === "icons") {
    return w > 0 ? Math.max(1, Math.floor((w - 24) / 132)) : 4;
  }
  return w > 0 ? Math.max(1, Math.floor((w - 20) / 256)) : 2;
}

function buildVirtualLayout(entries, groupBy, cols, lineHeight, headerHeight) {
  const segments = [];
  let y = 0;
  let lastBucket = null;
  let segStart = 0;
  const flushItems = (endIdx) => {
    const count = endIdx - segStart;
    if (count <= 0) return;
    const lines = Math.ceil(count / cols);
    const height = lines * lineHeight;
    segments.push({
      type: "items",
      start: segStart,
      end: endIdx,
      top: y,
      lines,
      height,
    });
    y += height;
  };
  for (let i = 0; i < entries.length; i++) {
    const bucket = groupBucketFor(entries[i], groupBy);
    if (bucket && bucket !== lastBucket) {
      if (i > segStart) flushItems(i);
      segments.push({
        type: "header",
        bucket,
        top: y,
        height: headerHeight,
      });
      y += headerHeight;
      lastBucket = bucket;
      segStart = i;
    }
  }
  flushItems(entries.length);
  return { totalHeight: y, segments };
}

function setSpacerHeight(spacer, px) {
  if (!spacer) return;
  const rounded = Math.max(0, Math.round(px));
  spacer.hidden = rounded <= 0;
  spacer.style.height = rounded > 0 ? `${rounded}px` : "";
}

function computeVirtualWindow(v, scrollTop, viewportHeight) {
  const total = v.entries.length;
  const topEdge = Math.max(0, scrollTop - OVERSCAN_LINES * v.lineHeight);
  const bottomEdge = scrollTop + viewportHeight + OVERSCAN_LINES * v.lineHeight;
  if (v.groupBy === "none" || !v.layout) {
    const totalLines = Math.ceil(total / v.cols);
    const firstLine = Math.max(0, Math.floor(topEdge / v.lineHeight));
    const lastLine = Math.min(totalLines, Math.ceil(bottomEdge / v.lineHeight));
    const start = firstLine * v.cols;
    const end = Math.min(total, lastLine * v.cols);
    return {
      start,
      end,
      topSpacerPx: firstLine * v.lineHeight,
      bottomSpacerPx: Math.max(0, (totalLines - lastLine) * v.lineHeight),
    };
  }
  const { segments, totalHeight } = v.layout;
  let lo = 0;
  let hi = segments.length - 1;
  let firstSeg = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].top + segments[mid].height >= topEdge) {
      firstSeg = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  let start = 0;
  let end = 0;
  let topSpacerPx = 0;
  let bottomSpacerPx = 0;
  let foundStart = false;
  for (let i = firstSeg; i < segments.length; i++) {
    const seg = segments[i];
    if (seg.top > bottomEdge && foundStart) {
      bottomSpacerPx = Math.max(0, totalHeight - seg.top);
      break;
    }
    if (seg.type === "items") {
      const segBottom = seg.top + seg.height;
      const lineFrom = Math.max(
        0,
        Math.floor((topEdge - seg.top) / v.lineHeight),
      );
      const lineTo = Math.min(
        seg.lines,
        Math.ceil((bottomEdge - seg.top) / v.lineHeight),
      );
      if (lineTo > lineFrom) {
        const sIdx = seg.start + lineFrom * v.cols;
        const eIdx = Math.min(seg.end, seg.start + lineTo * v.cols);
        if (!foundStart) {
          start = sIdx;
          const headerBefore =
            i > 0 && segments[i - 1].type === "header" && lineFrom === 0
              ? segments[i - 1].top
              : seg.top + lineFrom * v.lineHeight;
          topSpacerPx = headerBefore;
          foundStart = true;
        }
        end = eIdx;
      }
      if (segBottom > bottomEdge && foundStart) {
        bottomSpacerPx = Math.max(
          0,
          totalHeight - (seg.top + lineTo * v.lineHeight),
        );
        break;
      }
    }
  }
  if (!foundStart) {
    const tail = segments[segments.length - 1];
    if (tail && tail.type === "items") {
      start = Math.max(tail.start, tail.end - v.cols);
      end = tail.end;
    }
    topSpacerPx = Math.max(0, totalHeight - v.lineHeight);
    bottomSpacerPx = 0;
  }
  return { start, end, topSpacerPx, bottomSpacerPx };
}

function positionOfIndex(v, index) {
  if (v.groupBy === "none" || !v.layout) {
    const line = Math.floor(index / v.cols);
    const top = line * v.lineHeight;
    return { top, bottom: top + v.lineHeight };
  }
  for (const seg of v.layout.segments) {
    if (seg.type === "items" && index >= seg.start && index < seg.end) {
      const line = Math.floor((index - seg.start) / v.cols);
      const top = seg.top + line * v.lineHeight;
      return { top, bottom: top + v.lineHeight };
    }
  }
  return { top: 0, bottom: v.lineHeight };
}

function clearBetweenSpacers(topSpacer, bottomSpacer) {
  let node = topSpacer.nextSibling;
  while (node && node !== bottomSpacer) {
    const next = node.nextSibling;
    node.remove();
    node = next;
  }
}

function makeSpacer(which) {
  return h("div", {
    class: "virtual-spacer",
    dataset: { spacer: which },
    "aria-hidden": "true",
    hidden: true,
  });
}

const part = (pane, name) => document.getElementById(pane.ids[name]);
const list = (pane = left) => part(pane, "list");

/** The text shown when there is nothing to list. */
function emptyMessage(pane) {
  if (pane.search)
    return [
      "No matches",
      `Nothing here has a name containing "${pane.search.query}". Try fewer letters, or use * as a wildcard (for example *.jpg).`,
    ];
  if (inTrash(pane))
    return [
      "The Recycle Bin is empty",
      "Items you delete show up here, and you can restore them.",
    ];
  if (state.tagFilter) {
    const t = tagInfo(state.tagFilter);
    return [
      `No ${t ? t.label.toLowerCase() : "tagged"} items here`,
      "No files or folders in this location have that color tag. Click the tag again in the sidebar to show all items.",
    ];
  }
  if (
    pane.side !== "right" &&
    ((state.quickFilter && state.quickFilter.trim()) ||
      (state.kindFilter && state.kindFilter !== "all"))
  ) {
    return [
      "No matching items in this folder",
      "Nothing in this folder matches your active quick filter or category chip. Clear the filter above to show all items.",
    ];
  }
  return [
    "This folder is empty",
    "Drag files here, or use New folder / New file in the toolbar.",
  ];
}

function whereText(pane, entry) {
  if (pane.search) return entry.folder ?? "";
  if (inTrash(pane)) return entry.where ?? "";
  return "";
}

/** Computes the group heading for an entry when Group By is active. */
export function groupBucketFor(entry, mode = state.settings.groupBy) {
  if (!mode || mode === "none") return "";
  const isDocPkg = isDocumentPackageEntry(entry);
  if (mode === "kind") {
    if (entry.isDir && !isDocPkg) return "Folders";
    return entry.label || "Files";
  }
  if (mode === "date") {
    const ms = Number(entry.mtimeMs) || 0;
    if (!ms) return "Unknown date";
    const diffHours = Math.max(0, (Date.now() - ms) / 3_600_000);
    if (diffHours < 24) return "Today";
    if (diffHours < 48) return "Yesterday";
    if (diffHours < 24 * 7) return "Earlier this week";
    if (diffHours < 24 * 30) return "Earlier this month";
    return "Older";
  }
  if (mode === "size") {
    if (entry.isDir && !isDocPkg) return "Folders";
    const sz = Number(entry.size) || 0;
    if (sz === 0) return "Empty (0 B)";
    if (sz < 10 * 1024) return "Tiny (< 10 KB)";
    if (sz < 1024 * 1024) return "Small (10 KB – 1 MB)";
    if (sz < 100 * 1024 * 1024) return "Medium (1 – 100 MB)";
    return "Large (> 100 MB)";
  }
  return "";
}

/** The column headings of a list: the left one is in index.html, the right one is built with this. */
export function makeListHead(id) {
  const sort = (cls, by, text, tip) =>
    h(
      "button",
      { type: "button", class: cls, dataset: { sort: by }, title: tip },
      text,
    );
  return h(
    "div",
    { id, class: "list-head", hidden: true },
    h("span", { class: "h-icon" }),
    sort(
      "h-name",
      "name",
      "Name",
      "Sort by name. Click again to reverse the order.",
    ),
    h("span", { class: "h-where", hidden: true }, "Folder"),
    sort(
      "h-date",
      "modified",
      "Date modified",
      "Sort by when each item was last changed. Click again to reverse the order.",
    ),
    sort(
      "h-type",
      "type",
      "Type",
      "Sort by kind of item. Click again to reverse the order.",
    ),
    sort(
      "h-size",
      "size",
      "Size",
      "Sort by size. Click again to reverse the order.",
    ),
    h("span", { class: "h-ext", hidden: true }, "Extension"),
    h("span", { class: "h-perms", hidden: true }, "Permissions"),
  );
}

function makeRow(pane, entry, index, cutSet = undefined, totalCount = 0) {
  const cut =
    cutSet !== undefined
      ? Boolean(cutSet && cutSet.has(entry.path))
      : state.clipboard?.mode === "cut" &&
        state.clipboard.paths.includes(entry.path);
  const trash = inTrash(pane);
  const tag = !trash ? tagForPath(entry.path) : null;
  const note = !trash ? noteForPath(entry.path) : "";
  const cols = Array.isArray(state.settings.columns)
    ? state.settings.columns
    : [];
  const isDocPkg = isDocumentPackageEntry(entry);
  const isFolderVisual = entry.isDir && !isDocPkg;
  const extText = isFolderVisual
    ? "—"
    : entry.ext
      ? String(entry.ext).replace(/^\./, "").toUpperCase()
      : extensionOf(entry.name || "").toUpperCase() || "—";
  const permsText =
    entry.mode ||
    (entry.writable === false
      ? "r--r--r--"
      : isFolderVisual
        ? "rwxr-xr-x"
        : "rw-r--r--");
  const iconKind = classifyIconKind(entry.name, isFolderVisual);
  const sysIcon = resolveSystemIcon(entry.name, isFolderVisual);
  const folderTopic = isFolderVisual
    ? sysIcon?.topic && sysIcon.topic !== "general"
      ? sysIcon.topic
      : classifyFolderTopic(entry.name)
    : "";
  const folderFxOnly =
    typeof document !== "undefined" &&
    document.documentElement?.dataset?.folderFxOnly === "true";
  const appliedPack =
    !isFolderVisual && folderFxOnly ? "default" : activeIconPackStyle();
  const appliedName = entry.name || "";
  const row = h(
    "div",
    {
      class: `row${isFolderVisual ? " is-folder" : ""}${entry.hidden ? " hidden-item" : ""}${cut ? " cut" : ""}${entry.broken ? " broken" : ""}`,
      role: "option",
      id: `${pane.ids.row}-${index}`,
      "aria-selected": String(pane.selection.has(entry.path)),
      ...(totalCount > 0
        ? {
            "aria-setsize": String(totalCount),
            "aria-posinset": String(index + 1),
          }
        : {}),
      draggable: trash ? null : "true",
      dataset: {
        key: entry.path,
        index: String(index),
        entryName: appliedName,
        isDir: isFolderVisual ? "1" : "0",
        iconKind,
        defaultIcon: entry.icon || "",
        ...(folderTopic ? { folderTopic, topic: folderTopic } : {}),
        ...(tag ? { tag: tag.id } : {}),
        ...(note ? { hasNote: "1" } : {}),
      },
      title:
        entry.path && !trash
          ? note
            ? `${entry.path}\n📝 Note: ${note}`
            : entry.path
          : entry.name,
    },
    h(
      "span",
      {
        class: "c-icon",
        "aria-hidden": "true",
        dataset: {
          iconKind,
          isFolder: isFolderVisual ? "1" : "0",
          appliedPack,
          appliedName,
          ...(folderTopic ? { folderTopic, topic: folderTopic } : {}),
          ...(sysIcon?.id ? { systemIcon: sysIcon.id } : {}),
        },
      },
      iconForEntry(entry, appliedPack),
    ),
    h(
      "span",
      { class: "c-name" },
      tag
        ? h("span", {
            class: `tag-dot tag-${tag.id}`,
            title: `Tagged ${tag.label}`,
            "aria-label": `Tagged ${tag.label}`,
          })
        : null,
      h("span", { class: "name-text" }, entry.name),
      note
        ? h(
            "span",
            {
              class: "note-badge",
              dataset: { noteBadge: "" },
              title: `📝 Note: ${note} (Click to edit)`,
              "aria-label": `Note: ${note}`,
              onclick: (e) => {
                e.stopPropagation();
                editNoteDialog(entry);
              },
            },
            "📝",
          )
        : null,
    ),
    h("span", { class: "c-where" }, whereText(pane, entry)),
    h("span", { class: "c-date" }, formatDate(entry.mtimeMs)),
    h("span", { class: "c-type" }, entry.label),
    h(
      "span",
      {
        class:
          isFolderVisual && entry.folderSizeCalculated
            ? "c-size folder-size-badge"
            : "c-size",
        ...(isFolderVisual && entry.folderSizeCalculated
          ? {
              title: `${plural(entry.folderFiles ?? 0, "file")}, ${plural(entry.folderFolders ?? 0, "folder")} inside`,
            }
          : {}),
      },
      isFolderVisual
        ? entry.folderSizeCalculated
          ? `${entry.folderSizePartial ? "≥ " : ""}${formatSize(entry.size)}`
          : ""
        : formatSize(entry.size),
    ),
    h("span", { class: "c-ext", hidden: !cols.includes("ext") }, extText),
    h(
      "span",
      { class: "c-perms", hidden: !cols.includes("permissions") },
      permsText,
    ),
  );
  viewOf(pane).rows.set(entry.path, row);
  return row;
}

function activeCutSet() {
  return state.clipboard?.mode === "cut" &&
    Array.isArray(state.clipboard.paths) &&
    state.clipboard.paths.length > 0
    ? new Set(state.clipboard.paths)
    : null;
}

function moreHostFor(container, create = false) {
  const next = container.nextElementSibling;
  if (next && next.classList.contains("list-more-host")) return next;
  if (!create || !container.parentNode) return null;
  const host = h("div", { class: "list-more-host" });
  container.after(host);
  return host;
}

function buildRowsFragment(
  pane,
  entries,
  startIndex,
  endIndex,
  groupBy,
  cutSet,
  initialLastBucket = null,
  totalCount = 0,
) {
  const frag = document.createDocumentFragment();
  let lastBucket = initialLastBucket;
  for (let i = startIndex; i < endIndex; i++) {
    const e = entries[i];
    if (groupBy !== "none") {
      const bucket = groupBucketFor(e, groupBy);
      if (bucket && bucket !== lastBucket) {
        lastBucket = bucket;
        frag.append(
          h(
            "div",
            {
              class: "group-header",
              role: "presentation",
              dataset: { group: bucket },
            },
            h("span", { class: "group-title" }, bucket),
          ),
        );
      }
    }
    frag.append(makeRow(pane, e, i, cutSet, totalCount));
  }
  return { frag, lastBucket };
}

function hideMoreFooter(container) {
  const existing = moreHostFor(container, false);
  if (existing) {
    clear(existing);
    existing.hidden = true;
  }
}

export function updateVirtualWindow(pane = left, { force = false } = {}) {
  const view = viewOf(pane);
  const v = view.virtual;
  if (!v || !v.active) return;
  // Never destroy an open inline rename input while the user is typing.
  if (view.renaming !== null) return;
  const container = list(pane);
  const wrap = part(pane, "wrap");
  if (!container || !wrap) return;
  const scrollTop = wrap.scrollTop || 0;
  const viewportHeight = wrap.clientHeight || DEFAULT_VIEWPORT_PX;
  const next = computeVirtualWindow(v, scrollTop, viewportHeight);
  if (!force && next.start === v.start && next.end === v.end) {
    setSpacerHeight(v.topSpacer, next.topSpacerPx);
    setSpacerHeight(v.bottomSpacer, next.bottomSpacerPx);
    return;
  }
  const cutSet = activeCutSet();
  const totalCount = v.entries.length;
  const canSlide =
    !force &&
    v.groupBy === "none" &&
    v.end > v.start &&
    next.start < v.end &&
    next.end > v.start;

  if (canSlide) {
    // Remove rows that scrolled out of the window.
    for (let i = v.start; i < next.start; i++) {
      const key = v.entries[i]?.path;
      const row = key ? view.rows.get(key) : null;
      if (row) {
        row.remove();
        view.rows.delete(key);
      }
    }
    for (let i = next.end; i < v.end; i++) {
      const key = v.entries[i]?.path;
      const row = key ? view.rows.get(key) : null;
      if (row) {
        row.remove();
        view.rows.delete(key);
      }
    }
    // Insert rows entering at the top (right after topSpacer).
    if (next.start < v.start) {
      const { frag } = buildRowsFragment(
        pane,
        v.entries,
        next.start,
        v.start,
        "none",
        cutSet,
        null,
        totalCount,
      );
      syncVisibleIcons(frag);
      v.topSpacer.after(frag);
    }
    // Insert rows entering at the bottom (right before bottomSpacer).
    if (next.end > v.end) {
      const { frag } = buildRowsFragment(
        pane,
        v.entries,
        v.end,
        next.end,
        "none",
        cutSet,
        null,
        totalCount,
      );
      syncVisibleIcons(frag);
      v.bottomSpacer.before(frag);
    }
  } else {
    view.rows.clear();
    clearBetweenSpacers(v.topSpacer, v.bottomSpacer);
    const { frag, lastBucket } = buildRowsFragment(
      pane,
      v.entries,
      next.start,
      next.end,
      v.groupBy,
      cutSet,
      null,
      totalCount,
    );
    view.lastBucket = lastBucket;
    syncVisibleIcons(frag);
    v.bottomSpacer.before(frag);
  }
  v.start = next.start;
  v.end = next.end;
  setSpacerHeight(v.topSpacer, next.topSpacerPx);
  setSpacerHeight(v.bottomSpacer, next.bottomSpacerPx);
  syncSelection(pane, { skipScroll: true });
  if (state.settings.view === "icons" && !inTrash(pane)) {
    observeIconThumbs(pane, container, wrap, v.entries);
  }
  emit("list-window", { pane: pane.side, start: next.start, end: next.end });
}

function scrollIndexIntoView(pane, index) {
  const view = viewOf(pane);
  const v = view.virtual;
  const wrap = part(pane, "wrap");
  if (!v || !v.active || !wrap) return;
  const viewportHeight = wrap.clientHeight || DEFAULT_VIEWPORT_PX;
  const pos = positionOfIndex(v, index);
  const curTop = wrap.scrollTop || 0;
  if (pos.top < curTop) {
    wrap.scrollTop = Math.max(0, pos.top);
  } else if (pos.bottom > curTop + viewportHeight) {
    wrap.scrollTop = Math.max(0, pos.bottom - viewportHeight);
  }
  updateVirtualWindow(pane);
}

export function renderList(pane = left) {
  const container = list(pane);
  if (!container) return;
  const view = viewOf(pane);
  const entries = visibleEntries(pane);
  const trash = inTrash(pane);
  const cols = Array.isArray(state.settings.columns)
    ? state.settings.columns
    : [];
  const viewMode = state.settings.view || "details";
  const groupBy = !trash ? state.settings.groupBy || "none" : "none";
  view.rows.clear();
  view.renaming = null;
  view.lastBucket = null;
  clearIconThumbs(pane);
  container.className = `view-${viewMode}${pane.search ? " searching" : ""}${trash ? " in-trash" : ""}${groupBy !== "none" ? " grouped" : ""}`;
  container.dataset.cols = cols.join(",");
  container.setAttribute(
    "aria-label",
    pane.side === "right"
      ? "Files and folders in the right pane"
      : trash
        ? "Recycle Bin"
        : pane.search
          ? "Search results"
          : "Files and folders",
  );
  pane.shown = entries.length;
  hideMoreFooter(container);
  const cutSet = activeCutSet();

  if (entries.length > VIRTUAL_THRESHOLD) {
    const colCount = estimateCols(pane, viewMode);
    const lineHeight = defaultLineHeight(viewMode);
    const layout =
      groupBy !== "none"
        ? buildVirtualLayout(
            entries,
            groupBy,
            colCount,
            lineHeight,
            GROUP_HEADER_HEIGHT_PX,
          )
        : null;
    const topSpacer = makeSpacer("top");
    const bottomSpacer = makeSpacer("bottom");
    const v = {
      active: true,
      entries,
      groupBy,
      cols: colCount,
      lineHeight,
      headerHeight: GROUP_HEADER_HEIGHT_PX,
      start: 0,
      end: 0,
      topSpacer,
      bottomSpacer,
      layout,
    };
    view.virtual = v;
    const wrap = part(pane, "wrap");
    const scrollTop = wrap?.scrollTop || 0;
    const viewportHeight = wrap?.clientHeight || DEFAULT_VIEWPORT_PX;
    const win = computeVirtualWindow(v, scrollTop, viewportHeight);
    const { frag, lastBucket } = buildRowsFragment(
      pane,
      entries,
      win.start,
      win.end,
      groupBy,
      cutSet,
      null,
      entries.length,
    );
    view.lastBucket = lastBucket;
    v.start = win.start;
    v.end = win.end;
    setSpacerHeight(topSpacer, win.topSpacerPx);
    setSpacerHeight(bottomSpacer, win.bottomSpacerPx);
    syncVisibleIcons(frag);
    clear(container).append(topSpacer, frag, bottomSpacer);
  } else {
    view.virtual = null;
    const { frag, lastBucket } = buildRowsFragment(
      pane,
      entries,
      0,
      entries.length,
      groupBy,
      cutSet,
      null,
      0,
    );
    view.lastBucket = lastBucket;
    clear(container).append(frag);
    syncVisibleIcons(container);
  }
  if (viewMode === "icons" && !trash) {
    observeIconThumbs(pane, container, part(pane, "wrap"), entries);
  }

  const empty = part(pane, "empty");
  const [title, text] = emptyMessage(pane);
  empty.hidden = entries.length > 0 || (pane.side === "left" && state.loading);
  const hasFilter =
    !pane.search &&
    Boolean(
      (!trash && state.tagFilter) ||
      (pane.side !== "right" &&
        ((state.quickFilter && state.quickFilter.trim()) ||
          (!trash && state.kindFilter && state.kindFilter !== "all"))),
    );
  const resetBtn = hasFilter
    ? h(
        "button",
        {
          type: "button",
          class: "btn empty-reset-btn",
          title: "Clear active quick filter, kind chip, and color tag filter",
          onclick: () => {
            state.tagFilter = "";
            emit("quick-filter-clear");
            emit("kind-filter-clear");
            emit("view");
          },
        },
        "Clear active filters",
      )
    : null;
  const clearSearchBtn = pane.search
    ? h(
        "button",
        {
          type: "button",
          class: "btn empty-reset-btn",
          title: "Clear search query and return to the folder contents",
          onclick: () =>
            pane.side === "right" ? emit("dual-search-clear") : clearSearch(),
        },
        "Clear search & return to folder",
      )
    : null;
  const emptyActions =
    !pane.search && !trash && !hasFilter && isFolderView(pane)
      ? h(
          "div",
          { class: "empty-actions" },
          h(
            "button",
            {
              type: "button",
              class: "btn",
              title: "Create a new folder inside this empty folder",
              onclick: () => {
                setActivePane(pane.side);
                void newFolder();
              },
            },
            "📁 New folder",
          ),
          h(
            "button",
            {
              type: "button",
              class: "btn",
              title: "Create a new blank file inside this empty folder",
              onclick: () => {
                setActivePane(pane.side);
                void newFile();
              },
            },
            "📄 New file",
          ),
          state.clipboard?.paths?.length
            ? h(
                "button",
                {
                  type: "button",
                  class: "btn primary",
                  title: "Paste copied or cut items into this folder",
                  onclick: () => {
                    setActivePane(pane.side);
                    void paste();
                  },
                },
                `📋 Paste (${state.clipboard.paths.length})`,
              )
            : null,
        )
      : null;
  empty.replaceChildren(
    h(
      "div",
      { class: "empty-icon", "aria-hidden": "true" },
      pane.search ? "🔍" : trash ? "🗑️" : "📂",
    ),
    h("h2", {}, title),
    h("p", {}, text),
    ...(resetBtn ? [resetBtn] : []),
    ...(clearSearchBtn ? [clearSearchBtn] : []),
    ...(emptyActions ? [emptyActions] : []),
  );
  part(pane, "head").hidden =
    state.settings.view !== "details" || entries.length === 0;
  updateHeaderSort(pane);
  syncSelection(pane);
}

function updateHeaderSort(pane) {
  const head = part(pane, "head");
  const cols = Array.isArray(state.settings.columns)
    ? state.settings.columns
    : [];
  head.dataset.cols = cols.join(",");
  head.querySelectorAll("[data-sort]").forEach((b) => {
    if (!(b instanceof HTMLElement)) return;
    const active = b.dataset.sort === state.settings.sortBy;
    b.setAttribute(
      "aria-sort",
      active
        ? state.settings.sortDir === "asc"
          ? "ascending"
          : "descending"
        : "none",
    );
    b.dataset.arrow = active
      ? state.settings.sortDir === "asc"
        ? "▲"
        : "▼"
      : "";
  });
  const where = /** @type {HTMLElement | null} */ (
    head.querySelector(".h-where")
  );
  if (where) {
    where.hidden = !(pane.search || inTrash(pane));
    where.textContent = inTrash(pane) ? "Was in" : "Folder";
  }
  const dateHead = head.querySelector(".h-date");
  if (dateHead) {
    const wantDateLabel = inTrash(pane) ? "Date deleted" : "Date modified";
    if (dateHead.textContent !== wantDateLabel)
      dateHead.textContent = wantDateLabel;
  }
  const extHead = /** @type {HTMLElement | null} */ (
    head.querySelector(".h-ext")
  );
  if (extHead) extHead.hidden = !cols.includes("ext");
  const permsHead = /** @type {HTMLElement | null} */ (
    head.querySelector(".h-perms")
  );
  if (permsHead) permsHead.hidden = !cols.includes("permissions");
}

let pointerSelecting = false;

/** Updates selected/focused marks without redrawing everything. */
export function syncSelection(pane = left, { skipScroll = false } = {}) {
  const container = list(pane);
  if (!container) return;
  const view = viewOf(pane);
  const { rows } = view;
  let focused = pane.focusKey ? rows.get(pane.focusKey) : null;
  if (!focused && pane.focusKey && !skipScroll && view.virtual?.active) {
    const focusIdx = view.virtual.entries.findIndex(
      (e) => e.path === pane.focusKey,
    );
    if (focusIdx >= 0) {
      scrollIndexIntoView(pane, focusIdx);
      focused = rows.get(pane.focusKey) ?? null;
    }
  }
  for (const [key, row] of rows) {
    const selected = pane.selection.has(key);
    const selStr = String(selected);
    if (row.classList.contains("selected") !== selected)
      row.classList.toggle("selected", selected);
    if (row.getAttribute("aria-selected") !== selStr)
      row.setAttribute("aria-selected", selStr);
    const isFocused = key === pane.focusKey;
    if (row.classList.contains("focused") !== isFocused)
      row.classList.toggle("focused", isFocused);
  }
  if (focused) {
    if (container.getAttribute("aria-activedescendant") !== focused.id) {
      container.setAttribute("aria-activedescendant", focused.id);
    }
    if (!pointerSelecting && !skipScroll) {
      focused.scrollIntoView?.({ block: "nearest" });
    }
  } else if (container.hasAttribute("aria-activedescendant")) {
    container.removeAttribute("aria-activedescendant");
  }
  const selVisible = selectedEntries(pane);
  const count = selVisible.length;
  const countStr = String(count);
  if (pane.side === "left" && document.body.dataset.selected !== countStr) {
    document.body.dataset.selected = countStr;
  }
  const total = visibleEntries(pane).length;
  const base = inTrash(pane)
    ? `${total} in the Recycle Bin`
    : pane.search
      ? `${total} search result${total === 1 ? "" : "s"}${pane.search.truncated ? " (stopped early)" : ""}`
      : summarizeCount(pane.total, total);
  const desc = count ? describeSelection(selVisible) : "";
  const statusText = desc ? `${desc} · ${base}` : base;
  const statusEl = part(pane, "status");
  if (statusEl && statusEl.textContent !== statusText)
    statusEl.textContent = statusText;
}

/** Updates `.cut` markers in-place on existing rows without rebuilding the list DOM. */
function syncClipboard(pane = left) {
  const { rows } = viewOf(pane);
  if (rows.size === 0) {
    renderList(pane);
    return;
  }
  const cutSet =
    state.clipboard?.mode === "cut" &&
    Array.isArray(state.clipboard.paths) &&
    state.clipboard.paths.length > 0
      ? new Set(state.clipboard.paths)
      : null;
  for (const [key, row] of rows) {
    const isCut = Boolean(cutSet && cutSet.has(key));
    if (row.classList.contains("cut") !== isCut) {
      row.classList.toggle("cut", isCut);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Inline rename
// ---------------------------------------------------------------------------------------------------------------

export function beginRename(key, pane = left) {
  const view = viewOf(pane);
  if (view.renaming?.key === key) return;
  const entries = visibleEntries(pane);
  const index = entries.findIndex((e) => e.path === key);
  if (index < 0 || inTrash(pane)) return;
  if (!view.rows.get(key) && view.virtual?.active) {
    scrollIndexIntoView(pane, index);
  }
  const row = view.rows.get(key);
  if (!row) return;
  const entry = entries[index];
  const label = row.querySelector(".name-text");
  const input = h("input", {
    type: "text",
    class: "rename-input",
    value: entry.name,
    spellcheck: "false",
    autocomplete: "off",
    "aria-label": `New name for ${entry.name}`,
  });
  label.replaceWith(input);
  row.draggable = false;
  row.classList.add("renaming");
  view.renaming = { key, input };
  input.focus();
  const dot = entry.isDir ? -1 : entry.name.lastIndexOf(".");
  input.setSelectionRange(0, dot > 0 ? dot : entry.name.length);
  row.scrollIntoView?.({ block: "nearest" });
  let finished = false;
  const finish = async (commit) => {
    if (finished) return;
    const next = input.value.trim();
    if (!commit || next === entry.name || next === "") {
      finished = true;
      view.renaming = null;
      renderList(pane);
      list(pane).focus();
      return;
    }
    try {
      finished = true;
      await commitRename(key, next, pane);
      list(pane).focus();
    } catch (err) {
      finished = false;
      toast(
        err instanceof ApiError ? err.message : "That name can't be used.",
        { kind: "error" },
      );
      input.focus();
    }
  };
  input.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      finish(true);
    } else if (e.key === "Escape") {
      e.preventDefault();
      finish(false);
    }
  });
  input.addEventListener("blur", (e) => {
    if (e.relatedTarget instanceof Element && e.relatedTarget.closest(".menu"))
      return;
    setTimeout(() => !finished && view.renaming && finish(true), 80);
  });
  input.addEventListener("click", (e) => e.stopPropagation());
  input.addEventListener("dblclick", (e) => e.stopPropagation());
}

/** True while a name is being typed in either list (or in the given one). */
export const isRenaming = (pane = null) =>
  pane
    ? viewOf(pane).renaming !== null
    : [...views.values()].some((v) => v.renaming !== null);

// ---------------------------------------------------------------------------------------------------------------
// Mouse
// ---------------------------------------------------------------------------------------------------------------

const rowOf = (target) =>
  target instanceof Element
    ? /** @type {HTMLElement | null} */ (target.closest(".row"))
    : null;

/** Hooks one list up to the mouse: select, open, right-click, drag and drop, and the column headings. */
export function wirePane(pane) {
  const container = list(pane);
  const wrap = part(pane, "wrap");
  const entryOf = (row) => {
    const entries = visibleEntries(pane);
    const idx = Number(row.dataset.index);
    if (Number.isInteger(idx) && entries[idx]?.path === row.dataset.key) {
      return entries[idx];
    }
    return entries.find((e) => e.path === row.dataset.key);
  };
  const mine = () => setActivePane(pane.side);
  let primarySelection = false;
  let handledByClick = false;
  let toggledOnCtrlContext = false;
  wrap.addEventListener(
    "mousedown",
    (e) => {
      primarySelection =
        state.platform !== "darwin" && e.button === 0 && e.ctrlKey;
      handledByClick = false;
      toggledOnCtrlContext = false;
    },
    true,
  );

  container.addEventListener("click", (e) => {
    const row = rowOf(e.target);
    if (!row) return;
    const key = row.dataset.key;
    mine();
    container.focus?.({ preventScroll: true });
    handledByClick = true;
    if (toggledOnCtrlContext) {
      toggledOnCtrlContext = false;
      return;
    }
    pointerSelecting = true;
    try {
      if (isModifier(e, state.platform)) toggleKey(key, pane);
      else if (e.shiftKey) selectRangeTo(key, pane);
      else selectOnly(key, pane);
    } finally {
      pointerSelecting = false;
    }
  });

  wrap.addEventListener("click", (e) => {
    if (
      e.target === wrap ||
      e.target === container ||
      (e.target instanceof Element && e.target.closest(`#${pane.ids.empty}`))
    ) {
      if (e.target instanceof Element && e.target.closest("button")) return;
      mine();
      container.focus?.({ preventScroll: true });
      clearSelection(pane);
    }
  });

  container.addEventListener("dblclick", (e) => {
    const row = rowOf(e.target);
    if (!row) return;
    const entry = entryOf(row);
    mine();
    if (entry) openEntry(entry);
  });

  wrap.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    // On Windows and Linux, Ctrl+left-click is the standard multi-select gesture.
    // Native GTK/WebKitGTK, WebView2, and macOS hypervisors (Parallels/UTM/VMware) often translate
    // Ctrl+left-click into a contextmenu event (with e.button === 0 or e.button === 2).
    // Therefore on non-macOS platforms, whenever Ctrl is held (or a Ctrl+left mousedown initiated the gesture),
    // treat it as multi-selection and never open the right-click context menu.
    if (state.platform !== "darwin" && (e.ctrlKey || primarySelection)) {
      primarySelection = false;
      const row = rowOf(e.target);
      if (row && !handledByClick && !toggledOnCtrlContext) {
        mine();
        container.focus?.({ preventScroll: true });
        toggleKey(row.dataset.key, pane);
        toggledOnCtrlContext = true;
      }
      return;
    }
    primarySelection = false;
    const row = rowOf(e.target);
    mine();
    if (row) {
      if (!pane.selection.has(row.dataset.key))
        selectOnly(row.dataset.key, pane);
      showEntryMenu(selectedEntries(pane), { x: e.clientX, y: e.clientY });
    } else {
      showBackgroundMenu({ x: e.clientX, y: e.clientY });
    }
  });

  // Drag and drop
  container.addEventListener("dragstart", (e) => {
    const row = rowOf(e.target);
    if (!row || isRenaming(pane)) return e.preventDefault();
    if (!pane.selection.has(row.dataset.key)) selectOnly(row.dataset.key, pane);
    const items = selectedEntries(pane);
    startDrag(
      e,
      items.map((x) => x.path),
      items.map((x) => x.name).join("\n"),
    );
    row.classList.add("drag-source");
  });
  container.addEventListener("dragend", () => {
    endDrag();
    container
      .querySelectorAll(".drag-source")
      .forEach((r) => r.classList.remove("drag-source"));
  });
  container.addEventListener("dragover", (e) => {
    const row = rowOf(e.target);
    container
      .querySelectorAll(".drop-target")
      .forEach((r) => r !== row && r.classList.remove("drop-target"));
    if (!row || !row.classList.contains("is-folder") || !drag.paths.length)
      return;
    if (drag.paths.includes(row.dataset.key)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = (
      state.platform === "darwin" ? e.altKey : e.ctrlKey
    )
      ? "copy"
      : "move";
    row.classList.add("drop-target");
  });
  container.addEventListener("dragleave", (e) => {
    if (
      !(e.relatedTarget instanceof Node) ||
      !container.contains(e.relatedTarget)
    )
      container
        .querySelectorAll(".drop-target")
        .forEach((r) => r.classList.remove("drop-target"));
  });
  container.addEventListener("drop", async (e) => {
    const row = rowOf(e.target);
    container
      .querySelectorAll(".drop-target")
      .forEach((r) => r.classList.remove("drop-target"));
    if (!row || !row.classList.contains("is-folder") || !drag.paths.length)
      return;
    e.preventDefault();
    e.stopPropagation();
    const paths = drag.paths.filter((p) => p !== row.dataset.key);
    const copy = state.platform === "darwin" ? e.altKey : e.ctrlKey;
    endDrag();
    await dropOnto(row.dataset.key, paths, copy);
  });
  attachDropTarget(wrap, {
    getPath: () => (isFolderView(pane) ? pane.location.path : null),
  });

  // Virtualized scroll windowing (passive, rAF-throttled)
  const onWrapScroll = () => {
    const view = viewOf(pane);
    if (!view.virtual?.active) return;
    if (typeof requestAnimationFrame === "function") {
      if (view.scrollRaf) return;
      view.scrollRaf = requestAnimationFrame(() => {
        view.scrollRaf = 0;
        updateVirtualWindow(pane);
      });
    } else {
      updateVirtualWindow(pane);
    }
  };
  wrap.addEventListener("scroll", onWrapScroll, { passive: true });
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      const view = viewOf(pane);
      const v = view.virtual;
      if (!v || !v.active) return;
      const viewMode = state.settings.view || "details";
      const nextCols = estimateCols(pane, viewMode);
      if (nextCols !== v.cols) {
        v.cols = nextCols;
        if (v.groupBy !== "none") {
          v.layout = buildVirtualLayout(
            v.entries,
            v.groupBy,
            nextCols,
            v.lineHeight,
            v.headerHeight,
          );
        }
        updateVirtualWindow(pane, { force: true });
      } else {
        updateVirtualWindow(pane);
      }
    });
    ro.observe(wrap);
  }

  // Sorting by clicking the column headings (one setting, so both lists follow it)
  part(pane, "head")
    .querySelectorAll("[data-sort]")
    .forEach((b) =>
      b.addEventListener("click", () => {
        if (!(b instanceof HTMLElement)) return;
        const by = b.dataset.sort;
        const dir =
          state.settings.sortBy === by && state.settings.sortDir === "asc"
            ? "desc"
            : "asc";
        saveSettings({ sortBy: by, sortDir: dir });
      }),
    );
}

export function wireList() {
  wirePane(left);
  wirePaneExtras(left);
  on("view", () => {
    state.shown = 0;
    renderList();
  });
  on("selection", () => syncSelection(left));
  on("clipboard", () => syncClipboard(left));
  on("rename-request", ({ key, pane }) =>
    setTimeout(() => beginRename(key, pane), 0),
  );
}

export function wirePaneExtras(pane) {
  wireMarquee(pane);
  const container = list(pane);
  if (!container) return;
  container.addEventListener("auxclick", (e) => {
    if (e.button !== 1) return;
    const row = rowOf(e.target);
    if (!row) return;
    const entry = visibleEntries(pane).find((x) => x.path === row.dataset.key);
    if (entry?.isDir && entry.path && !inTrash(pane)) {
      e.preventDefault();
      openNewTab(entry.path);
    }
  });
}

/** Entries per visual line in the icons or list grid view, so Up/Down can move by a whole line. */
export function iconsPerLine(pane = left) {
  if (state.settings.view !== "icons" && state.settings.view !== "list")
    return 1;
  const rows = [...viewOf(pane).rows.values()];
  const first = rows[0];
  if (!first) return 1;
  const container = list(pane);
  if (container && typeof getComputedStyle === "function") {
    const gtc = getComputedStyle(container)?.gridTemplateColumns?.trim();
    if (gtc && gtc !== "none" && !gtc.includes("(")) {
      const tracks = gtc.split(/\s+/).filter(Boolean);
      if (
        tracks.length > 0 &&
        tracks.every((t) => /^\d+(\.\d+)?px$/i.test(t))
      ) {
        return Math.max(1, tracks.length);
      }
    }
  }
  if (
    state.settings.view === "list" &&
    rows.length > 1 &&
    first.offsetTop === rows[rows.length - 1].offsetTop &&
    first.offsetLeft === rows[1].offsetLeft
  ) {
    return 1;
  }
  let n = 0;
  for (const row of rows) {
    if (row.offsetTop !== first.offsetTop) break;
    n++;
  }
  return Math.max(1, n);
}

/**
 * Visual vertical neighbor in multi-column grid views (icons, list), especially when Group By headers split rows into uneven counts.
 * Uses primary-axis vertical distance plus weighted cross-axis horizontal distance on the adjacent visual row.
 */
export function spatialVerticalTarget(pane = left, index = 0, dir = 1) {
  const entries = visibleEntries(pane);
  const perLine = iconsPerLine(pane);
  if (state.settings.view === "details" || index < 0)
    return index < 0
      ? 0
      : Math.max(0, Math.min(entries.length - 1, index + dir * perLine));
  const rowMap = viewOf(pane).rows;
  const rows = [...rowMap.values()];
  const cur = entries[index] ? rowMap.get(entries[index].path) : null;
  if (!cur || rows.length < 2)
    return Math.max(0, Math.min(entries.length - 1, index + dir * perLine));
  const firstTop = rows[0].offsetTop;
  if (rows.every((r) => r.offsetTop === firstTop))
    return Math.max(0, Math.min(entries.length - 1, index + dir * perLine));
  const curTop = cur.offsetTop;
  const curLeft = cur.offsetLeft;
  let bestIdx = -1;
  let bestScore = Infinity;
  for (const r of rows) {
    const dy = (r.offsetTop - curTop) * dir;
    if (dy <= 0) continue;
    const dx = Math.abs(r.offsetLeft - curLeft);
    const score = dy * 1000 + dx;
    if (score < bestScore) {
      bestScore = score;
      bestIdx = Number(r.dataset.index);
    }
  }
  return Number.isInteger(bestIdx) && bestIdx >= 0
    ? bestIdx
    : Math.max(0, Math.min(entries.length - 1, index + dir * perLine));
}
