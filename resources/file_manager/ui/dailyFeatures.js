// Daily-driver File Manager UI dialogs & actions:
// 1. Metadata-Aware Bulk Rename (clickable token chips + live EXIF/mtime/parent/hash preview)
// 2. Virtual Archive Browser & Selective Extraction (.zip, .tar, .tar.gz, .tgz, .tar.bz2, .tar.xz, .tar.zst)
// 3. Cross-Platform Symlink, Hardlink & Windows Junction Manager (create, inspect, atomic repair)
// 4. Fuzzy Deep-Tree Quick Jump dialog
// 5. Native macOS Finder xattr Color Tag Sync action
// 6. Remote SFTP / WebDAV Profiles, Browser & Transfer dialog
import { ApiError, call } from "./api.js";
import { openDialog } from "./dialogs.js";
import { clear, debounce, h, iconForEntry } from "./dom.js";
import { toast } from "./menus.js";
import { busy, goToIn, refresh } from "./nav.js";
import { activePane, currentPath, isFolderView, left, right } from "./pane.js";
import { selectKeys, selectedEntries } from "./selection.js";
import { emit, state } from "./state.js";
import {
  archiveExtensionOf,
  baseName,
  formatSize,
  joinPath,
  parentOf,
  plural,
} from "./util.js";

const BROWSABLE_ARCHIVES = new Set([
  "zip",
  "cbz",
  "whl",
  "jar",
  "apk",
  "ipa",
  "xpi",
  "tar",
  "tar.gz",
  "tgz",
  "tar.bz2",
  "tbz2",
  "tbz",
  "tar.xz",
  "txz",
  "tar.zst",
  "tzst",
]);

/** Returns true when `name` can be opened in the Virtual Archive Browser. */
export function isBrowsableArchiveName(name) {
  if (!name || typeof name !== "string") return false;
  return BROWSABLE_ARCHIVES.has(archiveExtensionOf(name));
}

function showError(err, fallback = "That didn't work.") {
  toast(err instanceof ApiError ? err.message : err?.message || fallback, {
    kind: "error",
  });
}

function otherPaneFolder() {
  if (state.workspace !== "dual") return null;
  const other = activePane().side === "left" ? right : left;
  if (isFolderView(other) && currentPath(other)) return currentPath(other);
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// 1. Metadata-Aware Bulk Rename
// ---------------------------------------------------------------------------------------------------------------

const RENAME_TOKEN_CHIPS = [
  { token: "{n}", tip: "Sequence number (01, 02…)" },
  { token: "{alpha}", tip: "Sequence letter (A, B…)" },
  { token: "{name}", tip: "Original base filename" },
  { token: "{ext}", tip: "File extension (without dot)" },
  { token: "{date}", tip: "Today's date (YYYY-MM-DD)" },
  { token: "{mtime}", tip: "Modified date (YYYY-MM-DD)" },
  { token: "{mtime:YYYY-MM-DD_HHmmss}", tip: "Modified date & time" },
  { token: "{exif:date}", tip: "Photo EXIF capture date/time" },
  { token: "{exif:camera}", tip: "Photo EXIF camera model" },
  { token: "{parent}", tip: "Parent folder name" },
  { token: "{sha256:8}", tip: "First 8 chars of SHA-256 hash" },
  { token: "{crc32}", tip: "8-char CRC32 checksum" },
];

const META_TOKEN_RE =
  /\{(?:mtime(?::[^}]*)?|exif:(?:date|camera)|parent|sha256(?::\d+)?|crc32)\}/i;

function specUsesMeta(spec) {
  const hay =
    spec.mode === "number"
      ? spec.pattern || ""
      : spec.mode === "affix"
        ? `${spec.prefix || ""}${spec.suffix || ""}`
        : "";
  return META_TOKEN_RE.test(hay);
}

function cleanBulkSpec(s) {
  if (s.mode === "replace")
    return {
      mode: "replace",
      find: s.find,
      replace: s.replace,
      matchCase: s.matchCase,
      useRegex: Boolean(s.useRegex),
    };
  if (s.mode === "number")
    return {
      mode: "number",
      pattern: s.pattern,
      start: Number.isFinite(s.start) ? s.start : 1,
      padding: Number.isFinite(s.padding) ? s.padding : 1,
    };
  if (s.mode === "case") return { mode: "case", style: s.style };
  return { mode: "affix", prefix: s.prefix, suffix: s.suffix };
}

/**
 * Metadata-aware Bulk Rename dialog with clickable token chips (`{mtime}`, `{exif:date}`, `{exif:camera}`,
 * `{parent}`, `{sha256:8}`, `{crc32}`) and live preview via `ops/bulk-rename-meta`.
 */
export function bulkRenameMetaDialog(folder, names) {
  const spec = {
    mode: "replace",
    find: "",
    replace: "",
    matchCase: false,
    useRegex: false,
    pattern: "Photo {n}",
    start: 1,
    padding: 2,
    style: "lower",
    prefix: "",
    suffix: "",
  };
  let lastFocusedInput = null;
  const preview = h("div", { class: "bulk-preview", "aria-live": "polite" });
  const fields = h("div", { class: "bulk-fields" });
  const chipsWrap = h("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: "4px",
      marginTop: "6px",
    },
  });

  const modeSelect = h(
    "select",
    { class: "select", "aria-label": "How to rename" },
    h("option", { value: "replace" }, "Replace text (or Regex)"),
    h(
      "option",
      { value: "number" },
      "Pattern & metadata tokens ({n}, {mtime}, {exif:date}, {sha256:8} …)",
    ),
    h("option", { value: "case" }, "Change case / developer naming style"),
    h(
      "option",
      { value: "affix" },
      "Add prefix or suffix (supports metadata & hash tokens)",
    ),
  );

  function insertToken(token) {
    const target =
      lastFocusedInput && lastFocusedInput.isConnected
        ? lastFocusedInput
        : fields.querySelector("input[type='text']");
    if (!(target instanceof HTMLInputElement)) return;
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? target.value.length;
    target.value = `${target.value.slice(0, start)}${token}${target.value.slice(end)}`;
    target.focus();
    const pos = start + token.length;
    target.setSelectionRange?.(pos, pos);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function drawChips() {
    clear(chipsWrap);
    if (spec.mode !== "number" && spec.mode !== "affix") return;
    chipsWrap.append(
      h(
        "span",
        {
          class: "hint",
          style: { alignSelf: "center", marginRight: "4px" },
        },
        "Insert token:",
      ),
    );
    for (const c of RENAME_TOKEN_CHIPS) {
      chipsWrap.append(
        h(
          "button",
          {
            type: "button",
            class: "btn",
            title: c.tip,
            style: {
              padding: "2px 6px",
              fontSize: "11px",
              fontFamily: "monospace",
            },
            onclick: () => insertToken(c.token),
          },
          c.token,
        ),
      );
    }
  }

  const textField = (key, label, extra = {}) => {
    const input = h("input", {
      type: "text",
      class: "text-input",
      value: String(spec[key]),
      ...extra,
      onfocus: () => {
        if (input.type === "text") lastFocusedInput = input;
      },
      oninput: () => {
        spec[key] = input.type === "number" ? Number(input.value) : input.value;
        update();
      },
    });
    return h(
      "label",
      { class: "field" },
      h("span", { class: "field-label" }, label),
      input,
    );
  };

  const checkField = (key, label) => {
    const input = h("input", {
      type: "checkbox",
      checked: spec[key],
      onchange: () => {
        spec[key] = input.checked;
        update();
      },
    });
    return h("label", { class: "check" }, input, h("span", {}, label));
  };

  function drawFields() {
    clear(fields);
    if (spec.mode === "replace") {
      fields.append(
        textField("find", "Find (text or regular expression)"),
        textField("replace", "Replace with (use $1, $2 with regex)"),
        checkField("matchCase", "Match capital letters exactly"),
        checkField("useRegex", "Use regular expression (regex)"),
      );
    } else if (spec.mode === "number") {
      fields.append(
        textField("pattern", "Name pattern"),
        textField("start", "Start at", { type: "number", min: "0" }),
        textField("padding", "Digits (2 gives 01, 02 …)", {
          type: "number",
          min: "1",
          max: "10",
        }),
      );
    } else if (spec.mode === "case") {
      const select = h(
        "select",
        {
          class: "select",
          "aria-label": "Capital letters",
          onchange: () => {
            spec.style = select.value;
            update();
          },
        },
        ...[
          ["lower", "all lower case"],
          ["upper", "ALL UPPER CASE"],
          ["title", "Each Word Capitalised"],
          ["sentence", "First word only"],
          ["snake", "snake_case (developer)"],
          ["kebab", "kebab-case (URL / slug)"],
          ["camel", "camelCase (code)"],
        ].map(([v, l]) =>
          h("option", { value: v, selected: spec.style === v }, l),
        ),
      );
      fields.append(
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Style"),
          select,
        ),
      );
    } else {
      fields.append(
        textField("prefix", "Add at the start (before filename)"),
        textField("suffix", "Add at the end (before .ext)"),
      );
    }
    drawChips();
  }

  modeSelect.addEventListener("change", () => {
    spec.mode = modeSelect.value;
    drawFields();
    update();
  });

  const dlg = openDialog({
    title: `Rename ${plural(names.length, "item")} (Metadata-Aware)`,
    wide: true,
    body: [
      h(
        "label",
        { class: "field" },
        h("span", { class: "field-label" }, "How"),
        modeSelect,
      ),
      fields,
      chipsWrap,
      h(
        "p",
        { class: "hint" },
        "Extensions (like .jpg) always stay the same. Missing metadata tokens (like EXIF on non-photos) resolve to empty text.",
      ),
      preview,
    ],
    buttons: [
      { label: "Cancel", value: null },
      { label: "Rename", value: "ok", primary: true, disabled: true },
    ],
    initialFocus: modeSelect,
  });

  const ok = /** @type {HTMLButtonElement | undefined} */ (
    [...dlg.el.querySelectorAll(".btn")].find((b) =>
      b.classList.contains("primary"),
    )
  );
  let rows = [];
  let seq = 0;

  const update = debounce(async () => {
    const mine = ++seq;
    const cleaned = cleanBulkSpec(spec);
    const opName = specUsesMeta(cleaned)
      ? "ops/bulk-rename-meta"
      : "bulkrename";
    try {
      const res = await call(opName, {
        folder,
        names,
        spec: cleaned,
        apply: false,
      });
      if (mine !== seq) return;
      rows = res.rows;
      const changed = rows.filter((r) => r.changed);
      const bad = rows.filter((r) => r.error);
      preview.replaceChildren(
        h(
          "table",
          { class: "bulk-table" },
          h(
            "thead",
            {},
            h("tr", {}, h("th", {}, "Now"), h("th", {}, "Will become")),
          ),
          h(
            "tbody",
            {},
            rows
              .slice(0, 200)
              .map((r) =>
                h(
                  "tr",
                  { class: r.error ? "bad" : r.changed ? "changed" : "same" },
                  h("td", {}, r.from),
                  h(
                    "td",
                    {},
                    r.changed ? r.to : "(no change)",
                    r.error
                      ? h("span", { class: "row-error" }, ` — ${r.error}`)
                      : null,
                  ),
                ),
              ),
          ),
        ),
      );
      ok.disabled = bad.length > 0 || changed.length === 0;
      dlg.setError(
        bad.length
          ? `${plural(bad.length, "name")} can't be used. Change the settings to fix it.`
          : "",
      );
    } catch (err) {
      dlg.setError(
        err instanceof ApiError ? err.message : "Couldn't make the preview.",
      );
    }
  }, 180);

  drawFields();
  update();

  return new Promise((resolve) => {
    ok.addEventListener(
      "click",
      async (e) => {
        e.stopImmediatePropagation();
        ok.disabled = true;
        const cleaned = cleanBulkSpec(spec);
        try {
          const res = await busy(() =>
            call("ops/bulk-rename-meta", {
              folder,
              names,
              spec: cleaned,
              apply: true,
            }),
          );
          const changed = (res.rows || []).filter((r) => r.changed);
          if (changed.length) {
            const reversePairs = changed.map((r) => ({
              from: joinPath(folder, r.to, state.sep),
              to: joinPath(folder, r.from, state.sep),
            }));
            emit("undo-push", {
              label: `bulk rename ${plural(changed.length, "item")}`,
              run: async () => {
                const undoRes = await call("relocate", { pairs: reversePairs });
                const firstErr = (undoRes.results || []).find((x) => !x.ok);
                if (firstErr) throw new Error(firstErr.message);
              },
            });
            await refresh({ keepSelection: false });
            toast(`Renamed ${plural(changed.length, "item")}.`, {
              kind: "success",
              action: { label: "Undo", run: () => emit("undo-last") },
            });
          }
          dlg.close("done");
          resolve(res);
        } catch (err) {
          dlg.setError(
            err instanceof ApiError
              ? err.message
              : "Renaming failed. Nothing was changed.",
          );
          ok.disabled = false;
        }
      },
      true,
    );
    dlg.result.then((v) => v !== "done" && resolve(null));
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Virtual Archive Browser & Selective Extraction
// ---------------------------------------------------------------------------------------------------------------

export async function openArchiveBrowserDialog(entryOrPath) {
  const archivePath =
    typeof entryOrPath === "string"
      ? entryOrPath
      : entryOrPath?.path || selectedEntries(activePane())[0]?.path;
  if (!archivePath) {
    toast("Select a .zip or .tar archive to browse.", { kind: "info" });
    return;
  }
  let listing;
  try {
    listing = await busy(() => call("archive/list", { path: archivePath }));
  } catch (err) {
    return showError(err, "Couldn't read that archive.");
  }

  let currentDir = "";
  const selectedSet = new Set();
  const filterInput = h("input", {
    type: "search",
    class: "text-input",
    placeholder: "Filter archive entries…",
    "aria-label": "Filter archive entries",
    style: { flex: "1" },
  });
  const crumbsBar = h("nav", {
    class: "fm-archive-crumbs",
    "aria-label": "Archive folder breadcrumbs",
    style: {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "4px",
      marginBottom: "6px",
      fontSize: "12px",
    },
  });

  const destOptions = [];
  const curFolder =
    currentPath(activePane()) || parentOf(archivePath, state.sep);
  if (curFolder)
    destOptions.push({
      value: curFolder,
      label: `Current folder (${baseName(curFolder, state.sep) || curFolder})`,
    });
  const other = otherPaneFolder();
  if (other && other !== curFolder) {
    destOptions.push({
      value: other,
      label: `Other Dual Pane (${baseName(other, state.sep) || other})`,
    });
  }
  const destSelect = h(
    "select",
    {
      class: "select",
      "aria-label": "Destination folder",
      style: { flex: "1", minWidth: "0" },
    },
    destOptions.map((o) => h("option", { value: o.value }, o.label)),
  );

  const listBox = h("div", {
    style: {
      maxHeight: "260px",
      overflow: "auto",
      border: "1px solid var(--border, #4444)",
      borderRadius: "6px",
      padding: "4px",
    },
  });
  const previewBox = h("div", {
    style: {
      minHeight: "100px",
      maxHeight: "220px",
      overflow: "auto",
      border: "1px solid var(--border, #4444)",
      borderRadius: "6px",
      padding: "8px",
      fontSize: "12px",
      marginTop: "8px",
    },
  });
  previewBox.textContent =
    "Click any file entry to preview it (capped at 512 KB).";

  const statusLine = h(
    "span",
    { class: "hint" },
    `${plural(listing.entries.length, "entry", "entries")} (${listing.format.toUpperCase()})${listing.truncated ? " — list truncated" : ""}`,
  );

  async function previewEntry(ent) {
    if (ent.isDir || !ent.safe) return;
    previewBox.textContent = `Loading preview of ${ent.name}…`;
    try {
      const p = await call("archive/preview-entry", {
        path: archivePath,
        entry: ent.name,
      });
      clear(previewBox);
      if (p.isImage && p.content) {
        previewBox.append(
          h("img", {
            src: p.content,
            alt: ent.name,
            style: { maxWidth: "100%", maxHeight: "190px", display: "block" },
          }),
        );
      } else if (p.isText) {
        previewBox.append(
          h(
            "pre",
            {
              style: { margin: "0", whiteSpace: "pre-wrap", fontSize: "12px" },
            },
            p.content + (p.truncated ? "\n… (preview capped at 512 KB)" : ""),
          ),
        );
      } else {
        previewBox.textContent = `Binary file (${formatSize(p.size)}). Extract it to inspect.`;
      }
    } catch (err) {
      previewBox.textContent =
        err instanceof ApiError ? err.message : "Couldn't preview that entry.";
    }
  }

  let extractBtn;
  function syncExtractLabel() {
    if (!extractBtn) return;
    extractBtn.disabled = selectedSet.size === 0;
    extractBtn.textContent =
      selectedSet.size === 0
        ? "Extract Selected"
        : `Extract ${plural(selectedSet.size, "file")}`;
  }

  function renderBreadcrumbs() {
    clear(crumbsBar);
    const rootBtn = h(
      "button",
      {
        type: "button",
        class: `fm-mount-crumb${!currentDir ? " is-current" : ""}`,
        onclick: () => {
          currentDir = "";
          renderEntries();
        },
      },
      baseName(archivePath, state.sep) || "root",
    );
    crumbsBar.append(rootBtn);
    if (!currentDir) return;
    let acc = "";
    const parts = currentDir.split("/").filter(Boolean);
    parts.forEach((part, idx) => {
      acc = acc ? `${acc}/${part}` : part;
      const target = acc;
      crumbsBar.append(
        h("span", { class: "fm-mount-sep", "aria-hidden": "true" }, "/"),
        h(
          "button",
          {
            type: "button",
            class: `fm-mount-crumb${idx === parts.length - 1 ? " is-current" : ""}`,
            onclick: () => {
              currentDir = target;
              renderEntries();
            },
          },
          part,
        ),
      );
    });
  }

  function immediateChildren(dir) {
    const prefix = dir ? `${dir}/` : "";
    const dirMap = new Map();
    const files = [];
    for (const ent of listing.entries) {
      const clean = ent.name.replace(/\\/g, "/").replace(/^\/+/, "");
      const trimmed = clean.replace(/\/+$/, "");
      if (!trimmed) continue;
      if (prefix && !trimmed.startsWith(prefix)) continue;
      const rel = prefix ? trimmed.slice(prefix.length) : trimmed;
      if (!rel) continue;
      const slashIdx = rel.indexOf("/");
      if (slashIdx >= 0) {
        const folderName = rel.slice(0, slashIdx);
        const folderPath = prefix ? `${prefix}${folderName}` : folderName;
        if (!dirMap.has(folderName)) {
          dirMap.set(folderName, {
            name: folderPath,
            displayName: folderName,
            isDir: true,
            isSymlink: false,
            size: 0,
            safe: true,
            skipReason: null,
          });
        }
        if (!ent.isDir) {
          dirMap.get(folderName).size += ent.size || 0;
        }
      } else if (ent.isDir) {
        const folderPath = prefix ? `${prefix}${rel}` : rel;
        if (!dirMap.has(rel)) {
          dirMap.set(rel, {
            ...ent,
            name: folderPath,
            displayName: rel,
            isDir: true,
          });
        }
      } else {
        files.push({ ...ent, displayName: rel });
      }
    }
    return [
      ...[...dirMap.values()].sort((a, b) =>
        a.displayName.localeCompare(b.displayName),
      ),
      ...files.sort((a, b) => a.displayName.localeCompare(b.displayName)),
    ];
  }

  function renderEntries() {
    renderBreadcrumbs();
    clear(listBox);
    const q = filterInput.value.trim().toLowerCase();
    const visible = q
      ? listing.entries
          .filter((e) => e.name.toLowerCase().includes(q))
          .map((e) => ({ ...e, displayName: e.name }))
      : immediateChildren(currentDir);

    if (!q && currentDir) {
      const parentDir = currentDir.includes("/")
        ? currentDir.slice(0, currentDir.lastIndexOf("/"))
        : "";
      listBox.append(
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "2px 4px",
            },
          },
          h(
            "button",
            {
              type: "button",
              class: "btn",
              style: {
                flex: "1",
                textAlign: "left",
                justifyContent: "flex-start",
                background: "transparent",
                border: "none",
                padding: "2px 4px",
                fontFamily: "monospace",
                fontSize: "12px",
              },
              onclick: () => {
                currentDir = parentDir;
                renderEntries();
              },
            },
            "↩ ..",
          ),
          h("span", { class: "hint", style: { fontSize: "11px" } }, "parent"),
        ),
      );
    }

    if (!visible.length) {
      listBox.append(
        h(
          "div",
          { class: "hint", style: { padding: "8px" } },
          "No matching entries.",
        ),
      );
      return;
    }
    for (const ent of visible.slice(0, 500)) {
      const disabled = ent.isDir || !ent.safe || ent.isSymlink;
      const chk = h("input", {
        type: "checkbox",
        checked: selectedSet.has(ent.name),
        disabled,
        onchange: () => {
          if (chk.checked) selectedSet.add(ent.name);
          else selectedSet.delete(ent.name);
          syncExtractLabel();
        },
      });
      const labelBtn = h(
        "button",
        {
          type: "button",
          class: "btn",
          style: {
            flex: "1",
            textAlign: "left",
            justifyContent: "flex-start",
            background: "transparent",
            border: "none",
            padding: "2px 4px",
            fontFamily: "monospace",
            fontSize: "12px",
          },
          disabled: !ent.isDir && !ent.safe,
          onclick: () => {
            if (ent.isDir) {
              currentDir = ent.name;
              if (filterInput instanceof HTMLInputElement)
                filterInput.value = "";
              renderEntries();
            } else {
              void previewEntry(ent);
            }
          },
        },
        `${ent.isDir ? "📁 " : ent.isSymlink ? "🔗 " : "📄 "}${ent.displayName || ent.name}`,
      );
      listBox.append(
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "2px 4px",
              opacity: ent.safe ? "1" : "0.55",
            },
          },
          chk,
          labelBtn,
          h(
            "span",
            {
              class: "hint",
              style: { fontSize: "11px", whiteSpace: "nowrap" },
            },
            !ent.safe
              ? `blocked (${ent.skipReason})`
              : ent.isDir
                ? ent.size
                  ? `folder · ${formatSize(ent.size)}`
                  : "folder"
                : formatSize(ent.size),
          ),
        ),
      );
    }
  }

  let dlg;
  extractBtn = h(
    "button",
    {
      type: "button",
      class: "btn primary",
      disabled: true,
      style: { whiteSpace: "nowrap", flexShrink: "0" },
      onclick: async () => {
        const destDir = destSelect.value;
        if (!destDir || selectedSet.size === 0) return;
        extractBtn.disabled = true;
        try {
          const res = await busy(() =>
            call("archive/extract-entries", {
              path: archivePath,
              entries: [...selectedSet],
              destDir,
            }),
          );
          if (res.extracted?.length) {
            await refresh({ keepSelection: false });
            selectKeys(
              res.extracted.map((x) => x.target),
              activePane(),
            );
            toast(
              `Extracted ${plural(res.extracted.length, "file")} to "${baseName(destDir, state.sep) || destDir}".`,
              { kind: "success" },
            );
          }
          if (res.skipped?.length) {
            toast(
              `Skipped ${plural(res.skipped.length, "entry", "entries")}: ${res.skipped[0]}`,
              {
                kind: "info",
              },
            );
          }
          selectedSet.clear();
          renderEntries();
          syncExtractLabel();
        } catch (err) {
          showError(err, "Extraction failed.");
          syncExtractLabel();
        }
      },
    },
    "Extract Selected",
  );

  filterInput.addEventListener("input", renderEntries);
  renderEntries();

  const mountArchiveBtn = h(
    "button",
    {
      type: "button",
      class: "btn",
      style: { whiteSpace: "nowrap", flexShrink: "0" },
      onclick: async () => {
        dlg?.close("mounted");
        const { mountArchiveInPane } = await import("./millerColumns.js");
        await mountArchiveInPane(archivePath, activePane(), {
          dir: currentDir,
        });
      },
    },
    "Mount in Pane",
  );

  dlg = openDialog({
    title: `Archive Browser — ${baseName(archivePath, state.sep)}`,
    wide: true,
    body: [
      h(
        "div",
        {
          style: {
            display: "flex",
            gap: "8px",
            alignItems: "center",
            marginBottom: "6px",
          },
        },
        filterInput,
        statusLine,
        mountArchiveBtn,
      ),
      crumbsBar,
      listBox,
      previewBox,
      h(
        "div",
        {
          style: {
            display: "flex",
            gap: "8px",
            alignItems: "center",
            flexWrap: "nowrap",
            marginTop: "8px",
          },
        },
        h(
          "span",
          {
            class: "hint",
            style: { whiteSpace: "nowrap", flexShrink: "0" },
          },
          "Extract to:",
        ),
        destSelect,
        extractBtn,
      ),
    ],
    initialFocus: filterInput,
    buttons: [{ label: "Close", value: null }],
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Symlink, Hardlink & Windows Junction Manager
// ---------------------------------------------------------------------------------------------------------------

export async function openLinkManagerDialog(entryOrPath) {
  const activeEntry =
    typeof entryOrPath === "string"
      ? { path: entryOrPath, name: baseName(entryOrPath, state.sep) }
      : entryOrPath || selectedEntries(activePane())[0] || null;
  const folder = currentPath(activePane()) || state.home;

  let inspected = null;
  if (activeEntry?.path) {
    try {
      inspected = await call("links/inspect", { path: activeEntry.path });
    } catch {}
  }

  const sections = [];

  if (inspected) {
    const summaryRows = [
      h("dt", {}, "Path"),
      h("dd", {}, inspected.path),
      h("dt", {}, "Kind"),
      h(
        "dd",
        {},
        inspected.isSymlink
          ? inspected.broken
            ? inspected.loop
              ? "Broken symbolic link (loop)"
              : "Broken symbolic link"
            : `Symbolic link (${inspected.isRelative ? "relative" : "absolute"})`
          : inspected.isHardlink
            ? `Hardlinked file (${inspected.nlink} links)`
            : inspected.isDir
              ? "Folder"
              : "Regular file",
      ),
    ];
    if (inspected.isSymlink) {
      summaryRows.push(
        h("dt", {}, "Points to"),
        h("dd", {}, inspected.rawTarget || ""),
      );
      summaryRows.push(
        h("dt", {}, "Resolved"),
        h("dd", {}, inspected.resolvedTarget || ""),
      );
    }
    sections.push(h("dl", { class: "props" }, summaryRows));
  }

  let dlg;

  if (inspected?.isSymlink) {
    const newTargetInput = h("input", {
      type: "text",
      class: "text-input",
      value: inspected.rawTarget || "",
      "aria-label": "New target path",
    });
    const relChk = h("input", {
      type: "checkbox",
      checked: inspected.isRelative,
    });
    const repairBtn = h(
      "button",
      {
        type: "button",
        class: "btn primary",
        onclick: async () => {
          try {
            const res = await call("links/repair", {
              linkPath: inspected.path,
              newTarget: newTargetInput.value,
              relative: relChk.checked,
            });
            await refresh({ keepSelection: false });
            toast(
              res.broken
                ? "Link retargeted (target still does not exist)."
                : "Link repaired atomically.",
              { kind: res.broken ? "info" : "success" },
            );
            dlg?.close("repaired");
          } catch (err) {
            dlg?.setError(
              err instanceof ApiError ? err.message : "Couldn't repair link.",
            );
          }
        },
      },
      "Repair / Retarget Symlink",
    );
    sections.push(
      h(
        "div",
        {
          style: {
            marginTop: "10px",
            paddingTop: "10px",
            borderTop: "1px solid var(--border, #4444)",
          },
        },
        h("h3", {}, "Repair / Retarget Symlink"),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "New target"),
          newTargetInput,
        ),
        h(
          "label",
          { class: "check" },
          relChk,
          h("span", {}, "Store as relative path"),
        ),
        h("div", { style: { marginTop: "6px" } }, repairBtn),
      ),
    );
  }

  const defaultSource = activeEntry?.path || "";
  const defaultLinkName = activeEntry?.name
    ? `${activeEntry.name} link`
    : "new-link";
  const srcInput = h("input", {
    type: "text",
    class: "text-input",
    value: defaultSource,
    placeholder: "Full path to target file or folder",
  });
  const linkPathInput = h("input", {
    type: "text",
    class: "text-input",
    value: joinPath(folder, defaultLinkName, state.sep),
    placeholder: "Full path for the new link",
  });
  const kindSelect = h(
    "select",
    { class: "select", "aria-label": "Link type" },
    h("option", { value: "symlink" }, "Symbolic link (files & folders)"),
    h("option", { value: "hardlink" }, "Hardlink (regular files only)"),
    ...(state.platform === "win32"
      ? [h("option", { value: "junction" }, "Windows directory junction")]
      : []),
  );
  const createRelChk = h("input", { type: "checkbox", checked: true });
  const createBtn = h(
    "button",
    {
      type: "button",
      class: "btn primary",
      onclick: async () => {
        try {
          const res = await call("links/create", {
            sourcePath: srcInput.value,
            linkPath: linkPathInput.value,
            kind: kindSelect.value,
            relative: createRelChk.checked,
          });
          await refresh({ keepSelection: false });
          selectKeys([res.linkPath], activePane());
          toast(`Created ${res.kind} "${baseName(res.linkPath, state.sep)}".`, {
            kind: "success",
          });
          dlg?.close("created");
        } catch (err) {
          dlg?.setError(
            err instanceof ApiError ? err.message : "Couldn't create link.",
          );
        }
      },
    },
    "Create Link",
  );

  sections.push(
    h(
      "div",
      {
        style: {
          marginTop: "10px",
          paddingTop: "10px",
          borderTop: "1px solid var(--border, #4444)",
        },
      },
      h("h3", {}, "Create New Link or Junction"),
      h(
        "label",
        { class: "field" },
        h("span", { class: "field-label" }, "Link type"),
        kindSelect,
      ),
      h(
        "label",
        { class: "field" },
        h("span", { class: "field-label" }, "Target (source)"),
        srcInput,
      ),
      h(
        "label",
        { class: "field" },
        h("span", { class: "field-label" }, "New link path"),
        linkPathInput,
      ),
      h(
        "label",
        { class: "check" },
        createRelChk,
        h("span", {}, "Use relative target (symlinks)"),
      ),
      h("div", { style: { marginTop: "6px" } }, createBtn),
    ),
  );

  dlg = openDialog({
    title: "Create / Repair Link or Junction",
    wide: true,
    body: sections,
    initialFocus: srcInput,
    buttons: [{ label: "Close", value: null }],
  });
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Fuzzy Deep-Tree Quick Jump
// ---------------------------------------------------------------------------------------------------------------

export function openQuickJumpDialog(rootOverride = null) {
  const root = rootOverride || currentPath(activePane()) || state.home;
  if (!root) {
    toast("Open a folder first to Quick Jump inside it.", { kind: "info" });
    return;
  }

  let matches = [];
  let activeIdx = 0;
  let seq = 0;
  let dlg;

  const input = h("input", {
    type: "search",
    class: "text-input",
    placeholder:
      "Type fuzzy filename or path… (skips .git, node_modules, dist, .cache)",
    "aria-label": "Quick jump query",
    "data-own-enter": "true",
    style: { flex: "1" },
  });
  const metaLabel = h("span", { class: "hint" }, "");
  const listEl = h("div", {
    role: "listbox",
    style: {
      maxHeight: "320px",
      overflow: "auto",
      border: "1px solid var(--border, #4444)",
      borderRadius: "6px",
      marginTop: "8px",
      padding: "4px",
    },
  });

  async function jumpTo(m) {
    if (!m) return;
    dlg?.close(m.path);
    if (m.isDir) {
      await goToIn(activePane(), m.path);
    } else {
      const parent = parentOf(m.path, state.sep);
      if (parent) await goToIn(activePane(), parent, { select: m.path });
    }
  }

  function render() {
    clear(listEl);
    if (!matches.length) {
      listEl.append(
        h("div", { class: "hint", style: { padding: "8px" } }, "No matches."),
      );
      return;
    }
    matches.forEach((m, i) => {
      const row = h(
        "button",
        {
          type: "button",
          role: "option",
          "aria-selected": String(i === activeIdx),
          class: `btn${i === activeIdx ? " primary" : ""}`,
          style: {
            width: "100%",
            display: "flex",
            justifyContent: "space-between",
            textAlign: "left",
            marginBottom: "2px",
            fontFamily: "monospace",
            fontSize: "12px",
          },
          onclick: () => jumpTo(m),
        },
        h(
          "span",
          {},
          `${iconForEntry({ name: m.name, isDir: m.isDir })} ${m.relPath}`,
        ),
        h("span", { class: "hint" }, m.isDir ? "folder" : formatSize(m.size)),
      );
      listEl.append(row);
    });
  }

  const runSearch = debounce(async () => {
    const mine = ++seq;
    try {
      const res = await call("quickjump/search", {
        root,
        query: input.value,
      });
      if (mine !== seq) return;
      matches = res.matches || [];
      activeIdx = 0;
      metaLabel.textContent = `${matches.length} shown · ${res.scanned} scanned${res.truncated ? " (capped)" : ""}`;
      render();
    } catch (err) {
      metaLabel.textContent =
        err instanceof ApiError ? err.message : "Search failed.";
    }
  }, 120);

  input.addEventListener("input", runSearch);
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (matches.length) {
        activeIdx = (activeIdx + 1) % matches.length;
        render();
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (matches.length) {
        activeIdx = (activeIdx + matches.length - 1) % matches.length;
        render();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (matches[activeIdx]) void jumpTo(matches[activeIdx]);
    }
  });

  dlg = openDialog({
    title: `Quick Jump — ${baseName(root, state.sep) || root}`,
    wide: true,
    body: [
      h(
        "div",
        { style: { display: "flex", gap: "8px", alignItems: "center" } },
        input,
        metaLabel,
      ),
      listEl,
    ],
    initialFocus: input,
    buttons: [{ label: "Close", value: null }],
  });

  runSearch();
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Native macOS Finder xattr Color Tag Sync
// ---------------------------------------------------------------------------------------------------------------

export async function syncNativeTagsAction(paths = null, direction = "both") {
  try {
    const list =
      Array.isArray(paths) && paths.length
        ? paths
        : selectedEntries(activePane()).map((e) => e.path);
    const res = await busy(() =>
      call("tags/sync-native", {
        paths: list.length ? list : undefined,
        direction,
      }),
    );
    if (!res.supported) {
      toast(
        res.reason || "Native Finder tag sync is only supported on macOS.",
        {
          kind: "info",
        },
      );
      return res;
    }
    if (res.updatedSettings) {
      const s = await call("settings");
      if (s?.settings?.tags) state.settings.tags = s.settings.tags;
      emit("view");
      emit("places");
    }
    const counts = { written: 0, read: 0, cleared: 0, error: 0 };
    for (const item of res.synced || []) {
      if (item.action in counts) counts[item.action]++;
    }
    toast(
      `Finder tags synced: ${counts.written} written, ${counts.read} imported${counts.error ? `, ${counts.error} failed` : ""}.`,
      { kind: counts.error ? "info" : "success" },
    );
    return res;
  } catch (err) {
    showError(err, "Couldn't sync Finder tags.");
    return null;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 6. Remote Connections (SFTP / WebDAV) Browser & Transfer
// ---------------------------------------------------------------------------------------------------------------

export async function openRemoteBrowserDialog() {
  let profiles = [];
  let activeProfileId = "";
  let remotePath = "/";
  let parentPath = null;
  let remoteEntries = [];

  const profileSelect = h("select", {
    class: "select",
    "aria-label": "Saved remote profile",
  });
  const pathInput = h("input", {
    type: "text",
    class: "text-input",
    value: "/",
    placeholder: "/remote/path",
    style: { flex: "1" },
  });
  const listBox = h("div", {
    style: {
      maxHeight: "250px",
      overflow: "auto",
      border: "1px solid var(--border, #4444)",
      borderRadius: "6px",
      padding: "4px",
      marginTop: "8px",
    },
  });
  const statusEl = h(
    "p",
    { class: "hint", style: { margin: "6px 0 0" } },
    "Select or add a connection profile.",
  );

  async function reloadProfiles(selectId = "") {
    const res = await call("remote/profiles-list");
    profiles = res.profiles || [];
    clear(profileSelect);
    if (!profiles.length) {
      profileSelect.append(h("option", { value: "" }, "(No saved profiles)"));
      activeProfileId = "";
      return;
    }
    for (const p of profiles) {
      profileSelect.append(
        h(
          "option",
          {
            value: p.id,
            selected: selectId ? p.id === selectId : p.id === activeProfileId,
          },
          `${p.name} (${p.protocol.toUpperCase()} · ${p.host})`,
        ),
      );
    }
    activeProfileId = profileSelect.value || profiles[0].id;
  }

  function renderRemoteEntries() {
    clear(listBox);
    if (!remoteEntries.length) {
      listBox.append(
        h(
          "div",
          { class: "hint", style: { padding: "8px" } },
          "Folder is empty (or not connected yet).",
        ),
      );
      return;
    }
    for (const ent of remoteEntries) {
      const openOrDl = ent.isDir
        ? h(
            "button",
            {
              type: "button",
              class: "btn",
              onclick: () => browseRemote(ent.path),
            },
            "Open",
          )
        : h(
            "button",
            {
              type: "button",
              class: "btn primary",
              onclick: async () => {
                const destDir =
                  otherPaneFolder() || currentPath(activePane()) || state.home;
                try {
                  const res = await busy(() =>
                    call("remote/download", {
                      profileId: activeProfileId,
                      remotePath: ent.path,
                      destDir,
                    }),
                  );
                  await refresh({ keepSelection: false });
                  toast(
                    `Downloaded "${res.name}" (${formatSize(res.bytes)}).`,
                    {
                      kind: "success",
                    },
                  );
                } catch (err) {
                  showError(err, "Download failed.");
                }
              },
            },
            "Download",
          );
      listBox.append(
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "8px",
              padding: "3px 4px",
            },
          },
          h(
            "span",
            { style: { fontFamily: "monospace", fontSize: "12px" } },
            `${ent.isDir ? "📁" : "📄"} ${ent.name}`,
          ),
          h(
            "div",
            { style: { display: "flex", gap: "8px", alignItems: "center" } },
            h(
              "span",
              { class: "hint" },
              ent.isDir ? "folder" : formatSize(ent.size),
            ),
            openOrDl,
          ),
        ),
      );
    }
  }

  async function browseRemote(targetPath = "") {
    if (!activeProfileId) return;
    statusEl.textContent = "Connecting…";
    try {
      const res = await call("remote/list", {
        profileId: activeProfileId,
        remotePath: targetPath || undefined,
      });
      remotePath = res.path;
      parentPath = res.parent;
      remoteEntries = res.entries || [];
      pathInput.value = remotePath;
      statusEl.textContent = `Connected (${res.protocol.toUpperCase()}) · ${plural(remoteEntries.length, "item")}`;
      renderRemoteEntries();
    } catch (err) {
      statusEl.textContent =
        err instanceof ApiError ? err.message : "Connection failed.";
    }
  }

  function openProfileEditor(existing = null) {
    const nameIn = h("input", {
      type: "text",
      class: "text-input",
      value: existing?.name || "",
    });
    const protoSel = h(
      "select",
      { class: "select" },
      h(
        "option",
        { value: "sftp", selected: existing?.protocol !== "webdav" },
        "SFTP (SSH)",
      ),
      h(
        "option",
        { value: "webdav", selected: existing?.protocol === "webdav" },
        "WebDAV (HTTP/HTTPS)",
      ),
    );
    const hostIn = h("input", {
      type: "text",
      class: "text-input",
      value: existing?.host || "",
      placeholder: "example.com or https://dav.example.com",
    });
    const portIn = h("input", {
      type: "number",
      class: "text-input",
      value: String(
        existing?.port || (existing?.protocol === "webdav" ? 443 : 22),
      ),
    });
    const userIn = h("input", {
      type: "text",
      class: "text-input",
      value: existing?.username || "",
    });
    const baseIn = h("input", {
      type: "text",
      class: "text-input",
      value: existing?.basePath || "/",
    });
    const keyIn = h("input", {
      type: "text",
      class: "text-input",
      value: existing?.keyPath || "",
      placeholder: "~/.ssh/id_ed25519 (optional)",
    });
    const passIn = h("input", {
      type: "password",
      class: "text-input",
      placeholder: existing?.hasPassword
        ? "Saved (leave blank to keep)"
        : "WebDAV password (optional)",
    });

    const editDlg = openDialog({
      title: existing ? "Edit Remote Profile" : "New Remote Profile",
      body: [
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Name"),
          nameIn,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Protocol"),
          protoSel,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Host / URL"),
          hostIn,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Port"),
          portIn,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Username"),
          userIn,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Base Path"),
          baseIn,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "SSH Key Path (SFTP)"),
          keyIn,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Password (WebDAV)"),
          passIn,
        ),
      ],
      buttons: [
        { label: "Cancel", value: null },
        { label: "Save Profile", value: "save", primary: true },
      ],
    });
    editDlg.result.then(async (v) => {
      if (v !== "save") return;
      try {
        const res = await call("remote/profiles-save", {
          ...(existing?.id ? { id: existing.id } : {}),
          name: nameIn.value,
          protocol: protoSel.value,
          host: hostIn.value,
          port: Number(portIn.value) || undefined,
          username: userIn.value,
          basePath: baseIn.value,
          keyPath: keyIn.value,
          authMode: passIn.value ? "password" : keyIn.value ? "key" : "agent",
          ...(passIn.value
            ? { password: passIn.value }
            : { keepPassword: true }),
        });
        await reloadProfiles(res.profile.id);
        toast(`Saved profile "${res.profile.name}".`, { kind: "success" });
      } catch (err) {
        showError(err, "Couldn't save profile.");
      }
    });
  }

  profileSelect.addEventListener("change", () => {
    activeProfileId = profileSelect.value;
    remoteEntries = [];
    renderRemoteEntries();
  });

  await reloadProfiles();
  renderRemoteEntries();

  const localSel = selectedEntries(activePane()).filter((e) => !e.isDir);
  let remoteDlg;

  remoteDlg = openDialog({
    title: "Remote Connections (SFTP / WebDAV)",
    wide: true,
    body: [
      h(
        "div",
        {
          style: {
            display: "flex",
            gap: "6px",
            flexWrap: "wrap",
            alignItems: "center",
            marginBottom: "8px",
          },
        },
        profileSelect,
        h(
          "button",
          {
            type: "button",
            class: "btn primary",
            onclick: () => browseRemote(""),
          },
          "Connect",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: async () => {
              if (!activeProfileId) {
                toast("Select a remote profile first.", { kind: "info" });
                return;
              }
              remoteDlg?.close("mounted");
              const { mountRemoteInPane } = await import("./millerColumns.js");
              await mountRemoteInPane(
                activeProfileId,
                remotePath || "/",
                activePane(),
              );
            },
          },
          "Mount in Pane",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: () => openProfileEditor(null),
          },
          "New Profile",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: () => {
              const cur = profiles.find((p) => p.id === activeProfileId);
              if (cur) openProfileEditor(cur);
            },
          },
          "Edit",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn danger",
            onclick: async () => {
              if (!activeProfileId) return;
              try {
                await call("remote/profiles-delete", { id: activeProfileId });
                await reloadProfiles();
                remoteEntries = [];
                renderRemoteEntries();
                toast("Profile deleted.", { kind: "info" });
              } catch (err) {
                showError(err, "Couldn't delete profile.");
              }
            },
          },
          "Delete",
        ),
      ),
      h(
        "div",
        { style: { display: "flex", gap: "6px", alignItems: "center" } },
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: () => parentPath && browseRemote(parentPath),
          },
          "↑ Up",
        ),
        pathInput,
        h(
          "button",
          {
            type: "button",
            class: "btn",
            onclick: () => browseRemote(pathInput.value),
          },
          "Go",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            disabled: !localSel.length,
            title: localSel.length
              ? `Upload ${plural(localSel.length, "selected file")} to ${remotePath}`
              : "Select local file(s) first to upload",
            onclick: async () => {
              if (!activeProfileId || !localSel.length) return;
              try {
                for (const file of localSel) {
                  await busy(() =>
                    call("remote/upload", {
                      profileId: activeProfileId,
                      localPath: file.path,
                      remoteDir: remotePath,
                    }),
                  );
                }
                toast(`Uploaded ${plural(localSel.length, "file")}.`, {
                  kind: "success",
                });
                await browseRemote(remotePath);
              } catch (err) {
                showError(err, "Upload failed.");
              }
            },
          },
          localSel.length
            ? `Upload ${plural(localSel.length, "file")}`
            : "Upload",
        ),
      ),
      statusEl,
      listBox,
    ],
    buttons: [{ label: "Close", value: null }],
  });
}
