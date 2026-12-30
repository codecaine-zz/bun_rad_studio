// Lazy boot shim for `datacompareFull.js`.
// Keeps `canCompareData` and `canCompareText` synchronous so menus and quickbar stay zero-latency.
import { extensionOf, isDocumentPackageEntry } from "./util.js";

const COMPARABLE = new Set(["json", "jsonc", "json5", "yaml", "yml", "toml"]);

/** Exactly two ordinary files that are JSON, JSON5, YAML or TOML (by name). */
export function canCompareData(entries) {
  return (
    entries.length === 2 &&
    entries.every((e) => !e.isDir && COMPARABLE.has(extensionOf(e.name)))
  );
}

export function canCompareText(entries) {
  return (
    Array.isArray(entries) &&
    entries.length === 2 &&
    entries.every((e) => e && (!e.isDir || isDocumentPackageEntry(e)))
  );
}

/** @type {Promise<typeof import("./datacompareFull.js")> | null} */
let pending = null;

function loadDataCompare() {
  if (!pending) {
    pending = import("./datacompareFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

export async function showCompareData(...args) {
  const mod = await loadDataCompare();
  return mod.showCompareData(...args);
}

export async function showCompareTextFiles(...args) {
  const mod = await loadDataCompare();
  return mod.showCompareTextFiles(...args);
}
