// Lazy boot shim for `dbEditorFull.js`.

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

export function renderTestResult(...args) {
  return loadDbEditor().then((mod) => mod.renderTestResult(...args));
}

export async function showEditor(...args) {
  const mod = await loadDbEditor();
  return mod.showEditor(...args);
}

export async function showNewSqliteDialog(...args) {
  const mod = await loadDbEditor();
  return mod.showNewSqliteDialog(...args);
}
