// Lazy boot shim for `extrasFull.js` (Properties, Rename several, Help, Welcome, Settings).

/** @type {Promise<typeof import("./extrasFull.js")> | null} */
let pending = null;

function loadExtras() {
  if (!pending) {
    pending = import("./extrasFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

export async function showProperties(paths, options = {}) {
  const mod = await loadExtras();
  return mod.showProperties(paths, options);
}

/** Resolves the rows that were renamed, or null when cancelled. */
export function bulkRenameDialog(folder, names) {
  return loadExtras().then((mod) => mod.bulkRenameDialog(folder, names));
}

export function showHelp() {
  return loadExtras().then((mod) => mod.showHelp());
}

export async function showWelcome() {
  const mod = await loadExtras();
  return mod.showWelcome();
}

export function showSettings() {
  return loadExtras().then((mod) => mod.showSettings());
}
