// Lazy boot shim for `permsPanelFull.js` + `/ui/perms.css`.
import { ensureStylesheet } from "./cssLoader.js";
import { h } from "./dom.js";

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** @type {Promise<typeof import("./permsPanelFull.js")> | null} */
let pending = null;

function loadPermsPanel() {
  ensureStylesheet("/ui/perms.css").catch(() => {});
  if (!pending) {
    pending = import("./permsPanelFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/** "1 item will change" / "3 items will change", "1 is" / "3 are": the sentence of the preview. */
export function previewSentence(counts) {
  const parts = [`${plural(counts.willChange, "item")} will change`];
  if (counts.alreadyCorrect)
    parts.push(
      `${counts.alreadyCorrect} ${counts.alreadyCorrect === 1 ? "is" : "are"} already right`,
    );
  if (counts.skipped) parts.push(`${counts.skipped} can't be changed`);
  return `${parts.join(", ")}.`;
}

/**
 * Lazy wrapper returning a placeholder container that swaps in the full permissions section
 * once `/ui/perms.css` and `permsPanelFull.js` finish loading.
 * @param {string[]} paths
 */
export function permissionsSection(paths) {
  const el = h(
    "div",
    { class: "perm-loading", "aria-live": "polite" },
    "Loading permissions…",
  );
  /** @type {any} */
  let inner = null;
  const ready = loadPermsPanel()
    .then(async (mod) => {
      inner = mod.permissionsSection(paths);
      if (inner?.el && el.parentNode) {
        el.replaceWith(inner.el);
      } else if (inner?.el) {
        el.replaceChildren(inner.el);
      }
      if (inner?.ready) await inner.ready;
      return inner;
    })
    .catch((err) => {
      el.textContent = "Couldn't load permissions controls.";
      throw err;
    });
  return {
    el,
    ready,
    focus() {
      if (inner?.focus) inner.focus();
      else ready.then((sec) => sec?.focus?.()).catch(() => {});
    },
    focusFirst() {
      if (inner?.focusFirst) inner.focusFirst();
      else ready.then((sec) => sec?.focusFirst?.()).catch(() => {});
    },
    apply(...args) {
      if (inner?.apply) return inner.apply(...args);
      return ready.then((sec) => sec?.apply?.(...args));
    },
  };
}
