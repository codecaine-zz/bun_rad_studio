// Inline Git UI helpers: branch switcher menu, unified diff viewer, and context-menu Git actions.
// All DOM nodes are built with h() (never HTML strings or raw inline style attributes).
import { ApiError, call } from "./api.js";
import { confirmBox } from "./dialogs.js";
import { h } from "./dom.js";
import { showMenu, toast } from "./menus.js";
import { inTrash, state } from "./state.js";

function normalizeForCompare(p) {
  const s = String(p || "").replace(/[\\/]+$/, "");
  return state.platform === "win32" ? s.toLowerCase() : s;
}

function isPathInRepo(filePath, repoRoot) {
  if (!filePath || !repoRoot) return false;
  const normFile = normalizeForCompare(filePath);
  const normRoot = normalizeForCompare(repoRoot);
  if (!normRoot) return false;
  if (normFile === normRoot) return true;
  const sep = state.platform === "win32" ? "\\" : "/";
  const prefix = normRoot.endsWith(sep) ? normRoot : normRoot + sep;
  return normFile.startsWith(prefix);
}

/**
 * Opens a menu listing local Git branches for `folderPath` and checks out the chosen branch.
 * @param {{ anchor?: HTMLElement | null, point?: { x: number, y: number }, folderPath: string, currentBranch?: string | null, onChanged?: () => void | Promise<void> }} opts
 */
export async function openBranchSwitcherMenu({
  anchor = null,
  point = undefined,
  folderPath,
  currentBranch = null,
  onChanged,
}) {
  if (!folderPath) return;
  let res;
  try {
    res = await call("pane/git-branches", { path: folderPath });
  } catch (err) {
    toast(
      err instanceof ApiError ? err.message : "Couldn't load Git branches.",
      { kind: "error" },
    );
    return;
  }
  if (!res?.inRepo || !Array.isArray(res.branches) || !res.branches.length) {
    toast("No local Git branches found.", { kind: "info" });
    return;
  }
  const active = res.current || currentBranch || "";
  const items = [
    { header: "Switch Git branch" },
    ...res.branches.map((branch) => ({
      label: branch,
      icon: branch === active ? "✓" : "⎇",
      checked: branch === active,
      tip:
        branch === active
          ? `Currently on branch ${branch}`
          : `Checkout branch ${branch}`,
      action: async () => {
        if (branch === active) return;
        try {
          await call("pane/git-action", {
            path: folderPath,
            action: "checkout-branch",
            branch,
          });
          toast(`Switched to branch ${branch}.`, { kind: "success" });
          await onChanged?.();
        } catch (err) {
          toast(
            err instanceof ApiError
              ? err.message
              : `Couldn't switch to branch ${branch}.`,
            { kind: "error" },
          );
        }
      },
    })),
  ];
  const menuOpts = anchor
    ? { anchor, label: "Switch Git branch" }
    : { x: point?.x ?? 0, y: point?.y ?? 0, label: "Switch Git branch" };
  showMenu(items, menuOpts);
}

/**
 * Renders a colored unified Git diff view using `h(...)` DOM nodes.
 * @param {{ inRepo?: boolean, branch?: string | null, status?: string, diff?: string, additions?: number, deletions?: number }} diffResult
 * @param {{ title?: string, onBack?: (() => void) | null }} [opts]
 */
export function renderDiffView(diffResult, { title = "", onBack = null } = {}) {
  const additions = Number(diffResult?.additions) || 0;
  const deletions = Number(diffResult?.deletions) || 0;
  const rawDiff = String(diffResult?.diff || "");
  const header = h(
    "div",
    {
      class: "ql-fmt-head ql-diff-head",
      style: {
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "8px 12px",
        borderBottom: "1px solid var(--border)",
        flexWrap: "wrap",
      },
    },
    h("span", { class: "ql-fmt-badge" }, "Diff vs HEAD"),
    title ? h("span", { class: "ql-fmt-meta" }, title) : null,
    diffResult?.branch
      ? h("span", { class: "ql-fmt-meta" }, `⎇ ${diffResult.branch}`)
      : null,
    h(
      "span",
      {
        class: "ql-diff-stat-add",
        style: { color: "#2da44e", fontWeight: "600", fontSize: "12px" },
      },
      `+${additions}`,
    ),
    h(
      "span",
      {
        class: "ql-diff-stat-del",
        style: { color: "#cf222e", fontWeight: "600", fontSize: "12px" },
      },
      `−${deletions}`,
    ),
    h("span", { class: "code-grow", style: { flex: "1 1 auto" } }),
    onBack
      ? h(
          "button",
          {
            type: "button",
            class: "btn ql-mini-btn",
            onclick: () => onBack(),
          },
          "Back to preview",
        )
      : null,
  );

  if (!rawDiff.trim()) {
    return h(
      "div",
      { class: "ql-diff-wrap ql-textwrap" },
      header,
      h(
        "p",
        {
          class: "ql-note",
          style: { padding: "16px" },
        },
        diffResult?.inRepo
          ? "No uncommitted text changes against HEAD."
          : "This file is not inside a Git repository.",
      ),
    );
  }

  const lines = rawDiff.replace(/\n$/, "").split(/\r?\n/);
  const lineNodes = lines.map((line) => {
    let cls = "ql-diff-line";
    /** @type {Record<string, string>} */
    let style = {
      display: "block",
      padding: "0 12px",
      whiteSpace: "pre",
    };
    if (line.startsWith("@@")) {
      cls += " ql-diff-hunk";
      style = {
        ...style,
        color: "#0969da",
        backgroundColor: "rgba(9, 105, 218, 0.12)",
      };
    } else if (
      line.startsWith("diff --git") ||
      line.startsWith("index ") ||
      line.startsWith("--- ") ||
      line.startsWith("+++ ") ||
      line.startsWith("new file mode")
    ) {
      cls += " ql-diff-meta";
      style = {
        ...style,
        opacity: "0.75",
        fontWeight: "600",
      };
    } else if (line.startsWith("+")) {
      cls += " ql-diff-add";
      style = {
        ...style,
        color: "#1a7f37",
        backgroundColor: "rgba(46, 160, 67, 0.16)",
      };
    } else if (line.startsWith("-")) {
      cls += " ql-diff-del";
      style = {
        ...style,
        color: "#cf222e",
        backgroundColor: "rgba(248, 81, 73, 0.16)",
      };
    }
    return h("span", { class: cls, style }, line || " ");
  });

  const pre = h(
    "pre",
    {
      class: "ql-text ql-diff-pre",
      tabindex: "0",
      "aria-label": title ? `Git diff for ${title}` : "Git diff",
      style: {
        margin: "0",
        padding: "8px 0",
        overflow: "auto",
        fontFamily: "var(--mono, ui-monospace, SFMono-Regular, monospace)",
        fontSize: "12px",
        lineHeight: "1.45",
      },
    },
    ...lineNodes,
  );

  return h(
    "div",
    {
      class: "ql-diff-wrap ql-textwrap",
      style: {
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: "0",
      },
    },
    header,
    pre,
  );
}

/**
 * Returns context-menu items for Git Stage / Unstage / Discard Changes when selected files live inside a Git repo.
 * @param {Array<{ path?: string, name?: string }>} entries
 * @param {{ gitStatus: any, onRefresh?: () => void | Promise<void> }} opts
 */
export function gitMenuItemsForEntries(entries, { gitStatus, onRefresh }) {
  if (inTrash() || !entries?.length || !gitStatus?.inRepo || !gitStatus.root) {
    return [];
  }
  const paths = entries
    .map((e) => e.path)
    .filter((p) => typeof p === "string" && isPathInRepo(p, gitStatus.root));
  if (!paths.length) return [];

  const runAction = async (action, extra = {}) => {
    try {
      await call("pane/git-action", {
        path: gitStatus.root,
        paths,
        action,
        ...extra,
      });
      const verb =
        action === "stage"
          ? "Staged"
          : action === "unstage"
            ? "Unstaged"
            : "Discarded changes for";
      toast(
        `${verb} ${paths.length === 1 ? "1 item" : `${paths.length} items`}.`,
        { kind: "success" },
      );
      await onRefresh?.();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : `Git ${action} failed.`, {
        kind: "error",
      });
    }
  };

  return [
    { separator: true },
    {
      label: "Git: Stage",
      icon: "➕",
      tip: "Stage the selected file(s) with git add.",
      action: () => runAction("stage"),
    },
    {
      label: "Git: Unstage",
      icon: "➖",
      tip: "Unstage the selected file(s) from the Git index.",
      action: () => runAction("unstage"),
    },
    {
      label: "Git: Discard Changes…",
      icon: "↩️",
      danger: true,
      tip: "Restore tracked file(s) to HEAD. Uncommitted edits will be lost.",
      action: async () => {
        const names = entries
          .filter((e) => typeof e.path === "string" && paths.includes(e.path))
          .map((e) => e.name || e.path)
          .slice(0, 6);
        const ok = await confirmBox({
          title: "Discard Git changes?",
          message:
            paths.length === 1
              ? `Discard all uncommitted changes in “${names[0] || "this file"}”? This cannot be undone.`
              : `Discard all uncommitted changes in ${paths.length} selected items? This cannot be undone.`,
          details: paths.length > 1 ? names : [],
          confirmLabel: "Discard changes",
          danger: true,
        });
        if (!ok) return;
        await runAction("discard", { confirmed: true });
      },
    },
  ];
}
