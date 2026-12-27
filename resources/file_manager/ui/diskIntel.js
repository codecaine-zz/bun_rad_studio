// Interactive Disk Usage Treemap & Smart Duplicate Finder dialogs.
import { ApiError, call } from "./api.js";
import { confirmBox, openDialog } from "./dialogs.js";
import { clear, h } from "./dom.js";
import { toast } from "./menus.js";
import { busy, goToIn, refresh } from "./nav.js";
import { activePane, currentPath } from "./pane.js";
import { state } from "./state.js";
import { baseName, formatDate, formatSize, plural } from "./util.js";

const TREEMAP_PALETTE = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#06b6d4",
  "#f97316",
  "#14b8a6",
  "#6366f1",
  "#84cc16",
];

function colorForNode(node, idx) {
  if (!node.isDir) {
    const lower = (node.name || "").toLowerCase();
    if (/\.(mp4|mov|mkv|webm|avi)$/.test(lower)) return "#ec4899";
    if (/\.(mp3|wav|flac|m4a|ogg|aac)$/.test(lower)) return "#8b5cf6";
    if (/\.(png|jpe?g|gif|webp|avif|svg|bmp)$/.test(lower)) return "#10b981";
    if (/\.(zip|tar|gz|tgz|7z|rar|bz2|xz|zst)$/.test(lower)) return "#f59e0b";
    if (/\.(ts|js|py|rs|go|c|cpp|h|java|json|md|css|html)$/.test(lower))
      return "#06b6d4";
  }
  return TREEMAP_PALETTE[idx % TREEMAP_PALETTE.length];
}

function showErr(err, fallback) {
  toast(err instanceof ApiError ? err.message : err?.message || fallback, {
    kind: "error",
  });
}

function pctLabel(part, total) {
  if (!total || total <= 0) return "0%";
  const p = (part / total) * 100;
  return p < 0.1 && part > 0 ? "<0.1%" : `${p.toFixed(1)}%`;
}

/** Opens the interactive Disk Usage Treemap dialog for `folder`. */
export async function openDiskTreemapDialog(folder = null) {
  const rootFolder = folder || currentPath(activePane()) || state.home;
  if (!rootFolder) {
    toast("Open a folder first to inspect disk usage.", { kind: "info" });
    return null;
  }

  let treeData = null;
  let stack = [];
  let selectedNode = null;

  const crumbsEl = h("nav", {
    class: "fm-treemap-crumbs",
    "aria-label": "Treemap path",
  });
  const summaryEl = h("span", { class: "hint fm-treemap-summary" }, "");
  const gridEl = h("div", { class: "fm-treemap-grid", role: "list" });
  const inspectorEl = h("div", { class: "fm-treemap-inspector" });

  let dlg;

  async function scan() {
    clear(gridEl);
    gridEl.append(h("div", { class: "hint" }, "Scanning folder sizes…"));
    try {
      treeData = await busy(() => call("disk/treemap", { path: rootFolder }));
      stack = [
        {
          name: baseName(treeData.root, state.sep) || treeData.root,
          path: treeData.root,
          isDir: true,
          bytes: treeData.totalBytes,
          count: treeData.scannedFiles,
          children: treeData.children || [],
        },
      ];
      selectedNode = stack[0].children[0] ?? stack[0];
      render();
    } catch (err) {
      showErr(err, "Couldn't scan disk usage.");
      clear(gridEl);
      gridEl.append(h("div", { class: "hint" }, "Disk scan failed."));
    }
  }

  function renderInspector() {
    clear(inspectorEl);
    const curParent = stack[stack.length - 1];
    const node = selectedNode || curParent;
    if (!node) return;
    const total = treeData?.totalBytes || curParent?.bytes || 0;

    inspectorEl.append(
      h(
        "div",
        { class: "fm-treemap-info" },
        h("strong", {}, `${node.isDir ? "📁 " : "📄 "}${node.name}`),
        h(
          "span",
          { class: "hint" },
          `${formatSize(node.bytes)} (${pctLabel(node.bytes, total)} of root)${node.isDir ? ` · ${plural(node.count, "file")}` : ""}`,
        ),
        h("span", { class: "fm-treemap-path hint" }, node.path),
      ),
      h(
        "div",
        { class: "fm-treemap-actions" },
        node.isDir
          ? h(
              "button",
              {
                type: "button",
                class: "btn",
                onclick: async () => {
                  dlg?.close(node.path);
                  await goToIn(activePane(), node.path);
                },
              },
              "Open Folder",
            )
          : null,
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: async () => {
              try {
                await call("reveal", { path: node.path });
              } catch (err) {
                showErr(err, "Couldn't reveal item.");
              }
            },
          },
          "Reveal",
        ),
        node.path !== treeData?.root
          ? h(
              "button",
              {
                type: "button",
                class: "btn danger",
                onclick: async () => {
                  const ok = await confirmBox({
                    title: "Move to Recycle Bin?",
                    message: `Move "${node.name}" (${formatSize(node.bytes)}) to the Recycle Bin?`,
                    confirmLabel: "Move to Trash",
                    danger: true,
                  });
                  if (!ok) return;
                  try {
                    await busy(() => call("trash", { paths: [node.path] }));
                    toast(`Moved "${node.name}" to Recycle Bin.`, {
                      kind: "success",
                    });
                    await refresh({ keepSelection: false });
                    await scan();
                  } catch (err) {
                    showErr(err, "Couldn't move item to trash.");
                  }
                },
              },
              "Move to Trash",
            )
          : null,
      ),
    );
  }

  function render() {
    if (!treeData || !stack.length) return;
    const current = stack[stack.length - 1];
    clear(crumbsEl);
    stack.forEach((node, idx) => {
      if (idx > 0)
        crumbsEl.append(
          h("span", { class: "fm-mount-sep", "aria-hidden": "true" }, "›"),
        );
      crumbsEl.append(
        h(
          "button",
          {
            type: "button",
            class: `fm-mount-crumb${idx === stack.length - 1 ? " is-current" : ""}`,
            onclick: () => {
              stack = stack.slice(0, idx + 1);
              selectedNode = stack[stack.length - 1];
              render();
            },
          },
          node.name,
        ),
      );
    });

    summaryEl.textContent = `${formatSize(treeData.totalBytes)} total · ${plural(treeData.scannedFiles, "file")}${treeData.truncated ? " (capped)" : ""}`;

    clear(gridEl);
    const items = (current.children || []).filter((c) => c.bytes > 0);
    const visible = items.slice(0, 60);
    if (!visible.length) {
      gridEl.append(
        h("div", { class: "hint" }, "No sized items in this folder."),
      );
      renderInspector();
      return;
    }

    const parentBytes =
      current.bytes || visible.reduce((sum, n) => sum + n.bytes, 0) || 1;
    visible.forEach((node, idx) => {
      const share = Math.max(0.03, node.bytes / parentBytes);
      const weight = Math.max(4, Math.round(share * 1000));
      const color = colorForNode(node, idx);
      const isSelected = selectedNode?.path === node.path;
      const tile = h(
        "button",
        {
          type: "button",
          role: "listitem",
          class: `fm-treemap-tile${isSelected ? " is-selected" : ""}`,
          style: {
            "--tile-color": color,
            flexGrow: String(weight),
            flexBasis: `${Math.max(9, Math.min(48, Math.round(share * 180)))}%`,
          },
          title: `${node.path}\n${formatSize(node.bytes)} (${pctLabel(node.bytes, parentBytes)})`,
          onclick: () => {
            if (node.isDir && node.children?.length) {
              stack.push(node);
              selectedNode = node.children[0] ?? node;
              render();
            } else {
              selectedNode = node;
              for (const el of gridEl.querySelectorAll(".fm-treemap-tile")) {
                el.classList.toggle("is-selected", el === tile);
              }
              renderInspector();
            }
          },
        },
        h(
          "span",
          { class: "fm-treemap-label" },
          `${node.isDir ? "📁 " : ""}${node.name}`,
        ),
        h(
          "span",
          { class: "fm-treemap-size" },
          `${formatSize(node.bytes)} · ${pctLabel(node.bytes, parentBytes)}`,
        ),
      );
      gridEl.append(tile);
    });

    if (items.length > visible.length) {
      gridEl.append(
        h(
          "div",
          { class: "hint fm-treemap-more" },
          `+ ${plural(items.length - visible.length, "smaller item")} omitted from visual map`,
        ),
      );
    }
    renderInspector();
  }

  dlg = openDialog({
    title: `Disk Usage Treemap — ${baseName(rootFolder, state.sep) || rootFolder}`,
    wide: true,
    body: [
      h(
        "div",
        { class: "fm-treemap-bar" },
        crumbsEl,
        summaryEl,
        h(
          "button",
          { type: "button", class: "btn", onclick: () => void scan() },
          "Rescan",
        ),
      ),
      gridEl,
      inspectorEl,
    ],
    buttons: [{ label: "Close", value: null }],
  });

  await scan();
  return dlg;
}

/** Opens the Smart Duplicate Finder dialog for `folder`. */
export async function openDuplicateFinderDialog(folder = null) {
  const rootFolder = folder || currentPath(activePane()) || state.home;
  if (!rootFolder) {
    toast("Open a folder first to search for duplicates.", { kind: "info" });
    return null;
  }

  let scanResult = null;
  /** Map<sha256, keepPath> */
  const keepMap = new Map();
  /** Set of file paths selected for Trash / Hardlink Dedupe */
  const selectedPaths = new Set();

  const minBytesInput = /** @type {HTMLInputElement} */ (
    h("input", {
      type: "number",
      class: "text-input fm-dup-min",
      value: "1",
      min: "1",
      "aria-label": "Minimum file size in bytes",
    })
  );
  const summaryEl = h(
    "span",
    { class: "hint" },
    "Click Scan to check for duplicates.",
  );
  const groupsEl = h("div", { class: "fm-dup-groups" });
  const trashBtn = /** @type {HTMLButtonElement} */ (
    h(
      "button",
      { type: "button", class: "btn danger", disabled: true },
      "Move Selected to Trash",
    )
  );
  const hardlinkBtn = /** @type {HTMLButtonElement} */ (
    h(
      "button",
      { type: "button", class: "btn primary", disabled: true },
      "Hardlink Dedupe",
    )
  );

  function syncActionButtons() {
    const n = selectedPaths.size;
    trashBtn.disabled = n === 0;
    hardlinkBtn.disabled = n === 0;
    trashBtn.textContent = n ? `Move ${n} to Trash` : "Move Selected to Trash";
    hardlinkBtn.textContent = n ? `Hardlink Dedupe (${n})` : "Hardlink Dedupe";
  }

  function applyKeepPreset(mode) {
    if (!scanResult?.groups?.length) return;
    selectedPaths.clear();
    for (const g of scanResult.groups) {
      if (g.files.length < 2) continue;
      const sorted = [...g.files].sort((a, b) =>
        mode === "newest" ? b.mtimeMs - a.mtimeMs : a.mtimeMs - b.mtimeMs,
      );
      const keep = sorted[0];
      keepMap.set(g.sha256, keep.path);
      for (const f of sorted.slice(1)) {
        selectedPaths.add(f.path);
      }
    }
    renderGroups();
    syncActionButtons();
  }

  function renderGroups() {
    clear(groupsEl);
    if (!scanResult) return;
    if (!scanResult.groups.length) {
      groupsEl.append(
        h("div", { class: "hint fm-dup-empty" }, "No duplicate files found."),
      );
      return;
    }
    for (const g of scanResult.groups) {
      const currentKeep = keepMap.get(g.sha256) || g.files[0]?.path;
      keepMap.set(g.sha256, currentKeep);
      const groupRows = g.files.map((f) => {
        const isKeep = f.path === currentKeep;
        const chk = /** @type {HTMLInputElement} */ (
          h("input", {
            type: "checkbox",
            checked: !isKeep && selectedPaths.has(f.path),
            disabled: isKeep,
            onchange: () => {
              if (chk.checked) selectedPaths.add(f.path);
              else selectedPaths.delete(f.path);
              syncActionButtons();
            },
          })
        );
        const radio = h("input", {
          type: "radio",
          name: `keep-${g.sha256.slice(0, 12)}`,
          checked: isKeep,
          title: "Keep this copy",
          onchange: () => {
            keepMap.set(g.sha256, f.path);
            selectedPaths.delete(f.path);
            renderGroups();
            syncActionButtons();
          },
        });
        return h(
          "tr",
          { class: isKeep ? "fm-dup-keep" : "" },
          h("td", {}, radio),
          h("td", {}, chk),
          h("td", { class: "fm-dup-path" }, f.path),
          h("td", { class: "hint" }, f.mtimeMs ? formatDate(f.mtimeMs) : "—"),
        );
      });

      groupsEl.append(
        h(
          "section",
          { class: "fm-dup-group" },
          h(
            "header",
            { class: "fm-dup-group-head" },
            h(
              "span",
              { class: "fm-dup-hash" },
              `SHA-256 ${g.sha256.slice(0, 12)}…`,
            ),
            h(
              "span",
              { class: "hint" },
              `${plural(g.files.length, "copy", "copies")} · ${formatSize(g.bytes)} each · ${formatSize(g.wastedBytes)} wasted`,
            ),
          ),
          h(
            "table",
            { class: "fm-dup-table" },
            h(
              "thead",
              {},
              h(
                "tr",
                {},
                h("th", {}, "Keep"),
                h("th", {}, "Act"),
                h("th", {}, "Path"),
                h("th", {}, "Modified"),
              ),
            ),
            h("tbody", {}, groupRows),
          ),
        ),
      );
    }
  }

  async function scan() {
    selectedPaths.clear();
    keepMap.clear();
    syncActionButtons();
    summaryEl.textContent = "Scanning for duplicate files…";
    clear(groupsEl);
    try {
      const minBytes = Math.max(1, Number(minBytesInput.value) || 1);
      scanResult = await busy(() =>
        call("disk/duplicates", { path: rootFolder, minBytes }),
      );
      summaryEl.textContent = `${plural(scanResult.groups.length, "group")} · ${formatSize(scanResult.totalWastedBytes)} wasted · ${plural(scanResult.scannedFiles, "file")} scanned${scanResult.truncated ? " (capped)" : ""}`;
      renderGroups();
    } catch (err) {
      summaryEl.textContent = "Scan failed.";
      showErr(err, "Couldn't scan for duplicates.");
    }
  }

  trashBtn.addEventListener("click", async () => {
    const targets = [...selectedPaths];
    if (!targets.length) return;
    const ok = await confirmBox({
      title: "Move duplicates to Recycle Bin?",
      message: `Move ${plural(targets.length, "selected duplicate file")} to the Recycle Bin?`,
      confirmLabel: "Move to Trash",
      danger: true,
    });
    if (!ok) return;
    try {
      await busy(() => call("trash", { paths: targets }));
      toast(`Moved ${plural(targets.length, "duplicate")} to Recycle Bin.`, {
        kind: "success",
      });
      await refresh({ keepSelection: false });
      await scan();
    } catch (err) {
      showErr(err, "Failed to trash duplicates.");
    }
  });

  hardlinkBtn.addEventListener("click", async () => {
    if (!scanResult?.groups?.length || !selectedPaths.size) return;
    let totalLinked = 0;
    let totalSaved = 0;
    let totalSkipped = 0;
    try {
      for (const g of scanResult.groups) {
        const keepPath = keepMap.get(g.sha256) || g.files[0]?.path;
        const replacePaths = g.files
          .map((f) => f.path)
          .filter((p) => p !== keepPath && selectedPaths.has(p));
        if (!replacePaths.length) continue;
        const res = await busy(() =>
          call("disk/dedupe-hardlink", { keepPath, replacePaths }),
        );
        totalLinked += res.linked?.length ?? 0;
        totalSaved += res.savedBytes ?? 0;
        totalSkipped += res.skipped?.length ?? 0;
      }
      toast(
        `Hardlink deduped ${plural(totalLinked, "file")} (saved ${formatSize(totalSaved)})${totalSkipped ? `, ${totalSkipped} skipped` : ""}.`,
        { kind: totalLinked > 0 ? "success" : "info" },
      );
      await scan();
    } catch (err) {
      showErr(err, "Hardlink deduplication failed.");
    }
  });

  const dlg = openDialog({
    title: `Smart Duplicate Finder — ${baseName(rootFolder, state.sep) || rootFolder}`,
    wide: true,
    body: [
      h(
        "div",
        { class: "fm-dup-toolbar" },
        h(
          "label",
          { class: "fm-dup-min-label" },
          h("span", { class: "hint" }, "Min bytes:"),
          minBytesInput,
        ),
        h(
          "button",
          { type: "button", class: "btn primary", onclick: () => void scan() },
          "Scan",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: () => applyKeepPreset("newest"),
          },
          "Keep Newest",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: () => applyKeepPreset("oldest"),
          },
          "Keep Oldest",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: () => {
              selectedPaths.clear();
              renderGroups();
              syncActionButtons();
            },
          },
          "Clear",
        ),
      ),
      h("div", { class: "fm-dup-summary" }, summaryEl),
      groupsEl,
      h("div", { class: "fm-dup-actions" }, trashBtn, hardlinkBtn),
    ],
    buttons: [{ label: "Close", value: null }],
  });

  await scan();
  return dlg;
}
