import { copyToClipboard, readFromClipboard } from "./copyclip.js";
import { $ } from "./dom.js";
import { showMenu, toast } from "./menus.js";
import { state } from "./state.js";

export function wireTerminalClipboard(term, host) {
  const copyButton = /** @type {HTMLButtonElement | null} */ (
    $("#terminal-copy")
  );
  const paintSelection = () => {
    if (copyButton) copyButton.disabled = !term.hasSelection();
  };
  const copy = async (text = term.getSelection()) => {
    if (!text) {
      toast("Select terminal text first: drag across it, or use Select all.", {
        kind: "info",
      });
      return;
    }
    await copyToClipboard(text, { quiet: true });
  };
  const paste = async () => {
    let text;
    try {
      text =
        typeof readFromClipboard === "function"
          ? await readFromClipboard()
          : await navigator.clipboard.readText();
    } catch {
      toast(
        "Couldn't read the clipboard. Focus the terminal and use Ctrl+V, Ctrl+Shift+V or Command+V to paste.",
        { kind: "error" },
      );
      term.focus();
      return;
    }
    term.focus();
    if (text) term.paste(text);
  };
  const selectAll = () => {
    term.selectAll();
    term.focus();
  };

  const isKey = (e, letter, code, keyCode) =>
    (e.key || "").toLowerCase() === letter ||
    e.code === code ||
    e.keyCode === keyCode ||
    e.which === keyCode;

  const isInsert = (e) =>
    e.key === "Insert" ||
    e.code === "Insert" ||
    e.keyCode === 45 ||
    e.which === 45;

  const isF11 = (e) =>
    e.key === "F11" ||
    e.code === "F11" ||
    e.key === "\uF70E" ||
    e.key === "SunF36" ||
    e.keyCode === 122 ||
    e.which === 122;

  const handledEvents = new WeakSet();

  const handleShortcut = (e) => {
    if (e.type !== "keydown") return true;
    if (handledEvents.has(e)) return false;
    if (e.isComposing || e.keyCode === 229) return true;
    if (isF11(e)) return false;

    const consume = () => {
      handledEvents.add(e);
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation?.();
    };

    if (e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && isInsert(e)) {
      consume();
      void paste();
      return false;
    }
    if (e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && isInsert(e)) {
      consume();
      void copy();
      return false;
    }
    if (e.altKey) return true;

    const pasteKey =
      isKey(e, "v", "KeyV", 86) &&
      ((e.ctrlKey && !e.metaKey) || (e.metaKey && !e.ctrlKey));
    if (pasteKey) {
      consume();
      void paste();
      return false;
    }

    // Smart Ctrl+C: when terminal text is selected, copy it and clear the selection so a second Ctrl+C sends SIGINT (^C) to the shell.
    if (
      e.ctrlKey &&
      !e.shiftKey &&
      !e.metaKey &&
      isKey(e, "c", "KeyC", 67) &&
      term.hasSelection()
    ) {
      const selectedText = term.getSelection();
      if (selectedText) {
        consume();
        term.clearSelection();
        void copy(selectedText);
        return false;
      }
    }

    const isCopy = isKey(e, "c", "KeyC", 67);
    const isSelectAll = isKey(e, "a", "KeyA", 65);
    if (!isCopy && !isSelectAll) return true;

    const copyAllowed =
      (e.ctrlKey && e.shiftKey && !e.metaKey) ||
      (state.platform === "darwin" && e.metaKey && !e.ctrlKey);
    const selectAllAllowed =
      (e.ctrlKey && e.shiftKey && !e.metaKey) ||
      (state.platform === "darwin" && e.metaKey && !e.ctrlKey && !e.shiftKey);

    if (isCopy && !copyAllowed) return true;
    if (isSelectAll && !selectAllAllowed) return true;

    consume();
    if (isCopy) void copy();
    else selectAll();
    return false;
  };

  copyButton?.addEventListener("click", () => {
    void copy();
    term.focus();
  });
  $("#terminal-paste")?.addEventListener("click", paste);
  $("#terminal-select-all")?.addEventListener("click", selectAll);
  term.onSelectionChange(paintSelection);
  paintSelection();

  term.attachCustomKeyEventHandler(handleShortcut);

  const isExternalEditable = (el) => {
    if (!el || typeof el !== "object") return false;
    if (typeof el.closest === "function" && el.closest("#terminal-panel"))
      return false;
    const tag = String(el.tagName || "").toUpperCase();
    return (
      tag === "INPUT" ||
      tag === "TEXTAREA" ||
      tag === "SELECT" ||
      Boolean(el.isContentEditable)
    );
  };

  // Also capture clipboard shortcuts when focus is anywhere inside the terminal panel (e.g. host padding,
  // toolbar buttons, or after dragging a selection), when the terminal is expanded (#app.term-max), or for
  // unambiguous terminal chords / active terminal selections while the terminal panel is open.
  const panel =
    typeof host?.closest === "function"
      ? host.closest("#terminal-panel")
      : null;
  const keyScope = panel || host;
  keyScope?.addEventListener?.(
    "keydown",
    (e) => {
      if (e.defaultPrevented) return;
      handleShortcut(e);
    },
    true,
  );
  keyScope?.addEventListener?.("copy", (e) => {
    if (e.defaultPrevented) return;
    if (typeof e.target?.closest === "function" && e.target.closest(".xterm"))
      return;
    const text = term.getSelection();
    if (!text) return;
    if (e.clipboardData?.setData) {
      e.clipboardData.setData("text/plain", text);
      e.preventDefault();
    } else {
      e.preventDefault();
      void copy(text);
    }
  });
  keyScope?.addEventListener?.("paste", (e) => {
    if (e.defaultPrevented) return;
    if (typeof e.target?.closest === "function" && e.target.closest(".xterm"))
      return;
    const text =
      e.clipboardData?.getData?.("text/plain") ||
      e.clipboardData?.getData?.("text") ||
      "";
    if (!text) return;
    e.preventDefault();
    e.stopPropagation();
    term.focus();
    term.paste(text);
  });
  if (
    typeof document !== "undefined" &&
    typeof document.addEventListener === "function"
  ) {
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.defaultPrevented || handledEvents.has(e)) return;
        if (!panel || panel.hidden) return;
        if (document.querySelector?.(".modal-backdrop, .menu")) return;
        const target = /** @type {Element | null} */ (e.target);
        const active = document.activeElement;
        if (isExternalEditable(target) || isExternalEditable(active)) return;
        const expanded =
          typeof document.getElementById === "function" &&
          !!document.getElementById("app")?.classList?.contains?.("term-max");
        const inPanel =
          (typeof target?.closest === "function" &&
            !!target.closest("#terminal-panel")) ||
          (typeof active?.closest === "function" &&
            !!active.closest("#terminal-panel")) ||
          expanded;
        if (inPanel) {
          handleShortcut(e);
          return;
        }
        // Terminal panel is open, even if focus is still on #list / #dual-list:
        // 1) Ctrl+Shift+V and Shift+Insert have no file-list binding and always mean "paste into terminal".
        const unambiguousPaste =
          !e.altKey &&
          !e.metaKey &&
          ((e.ctrlKey && e.shiftKey && isKey(e, "v", "KeyV", 86)) ||
            (e.shiftKey && !e.ctrlKey && isInsert(e)));
        // 2) If terminal text is actively selected, copy chords copy the terminal selection.
        const hasDomSel = Boolean(
          typeof window !== "undefined" &&
          window.getSelection?.()?.toString?.(),
        );
        const hasFileSel = Boolean(state?.selection?.size);
        const terminalSelectionCopy =
          term.hasSelection() &&
          !hasDomSel &&
          !e.altKey &&
          ((e.ctrlKey &&
            e.shiftKey &&
            !e.metaKey &&
            isKey(e, "c", "KeyC", 67)) ||
            (e.ctrlKey && !e.shiftKey && !e.metaKey && isInsert(e)) ||
            (!hasFileSel &&
              isKey(e, "c", "KeyC", 67) &&
              ((e.ctrlKey && !e.metaKey) ||
                (state.platform === "darwin" && e.metaKey && !e.ctrlKey))));
        if (unambiguousPaste || terminalSelectionCopy) {
          handleShortcut(e);
        }
      },
      true,
    );
  }
  keyScope?.addEventListener?.("pointerdown", (e) => {
    if (
      e.target?.closest?.(
        "button, input, label, a, select, textarea, #terminal-resizer, .xterm",
      )
    )
      return;
    term.focus();
  });
  host.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = term.getSelection();
    term.focus();
    showMenu(
      [
        {
          label: "Copy",
          disabled: !text,
          shortcut: state.platform === "darwin" ? "Command+C" : "Ctrl+Shift+C",
          action: () => copy(text),
        },
        {
          label: "Paste",
          shortcut:
            state.platform === "darwin" ? "Command+V" : "Ctrl+V / Ctrl+Shift+V",
          action: paste,
        },
        { separator: true },
        {
          label: "Select all",
          shortcut: state.platform === "darwin" ? "Command+A" : "Ctrl+Shift+A",
          action: selectAll,
        },
        {
          label: "Clear selection",
          disabled: !text,
          action: () => {
            term.clearSelection();
            term.focus();
          },
        },
      ],
      { x: e.clientX, y: e.clientY, label: "Terminal text" },
    );
  });
  return { copy, paste, selectAll };
}
