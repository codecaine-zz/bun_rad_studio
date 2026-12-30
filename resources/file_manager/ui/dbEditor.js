// Lazy boot shim for `dbEditorFull.js`.
import { clear, h } from "./dom.js";

/** @type {Promise<typeof import("./dbEditorFull.js")> | null} */
let pending = null;

function loadDbEditor() {
  if (!pending) {
    pending = import("./dbEditorFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/** Shows the result of Test connection: words first, then a few facts. */
export function renderTestResult(box, result) {
  clear(box);
  box.className = `db-test db-test-${result.ok ? "ok" : "bad"}`;
  box.append(
    h(
      "p",
      { class: "db-test-line" },
      h("span", { "aria-hidden": "true" }, result.ok ? "✅ " : "❌ "),
      h("strong", {}, result.ok ? "It works. " : "It didn't work. "),
      result.message,
    ),
    result.facts?.length
      ? h(
          "p",
          { class: "pw-hint" },
          `${result.facts.join(" · ")} · ${result.ms} ms`,
        )
      : h("p", { class: "pw-hint" }, `${result.ms} ms`),
  );
}

export async function showEditor(...args) {
  const mod = await loadDbEditor();
  return mod.showEditor(...args);
}

export async function showNewSqliteDialog(...args) {
  const mod = await loadDbEditor();
  return mod.showNewSqliteDialog(...args);
}
