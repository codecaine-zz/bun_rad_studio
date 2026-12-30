// Lazy boot shim for `vaultFull.js`.
// Keeps lock/unlock eligibility predicates synchronous so menus and buttons never wait on vault dialogs.
import { inTrash } from "./pane.js";
import { extensionOf } from "./util.js";

/** @type {Promise<typeof import("./vaultFull.js")> | null} */
let pending = null;

function loadVault() {
  if (!pending) {
    pending = import("./vaultFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/** A file made by Encrypt (its name ends in .radenc). */
export const isLocked = (entry) =>
  !entry.isDir && extensionOf(entry.name) === "radenc";

/** Files and folders can be locked; already-locked files and the Recycle Bin can't. */
export const canLock = (entries) =>
  entries.length > 0 && !inTrash() && entries.every((e) => !isLocked(e));

export const canUnlock = (entries) =>
  entries.length > 0 && !inTrash() && entries.every(isLocked);

export function lockEntries(entries) {
  return loadVault().then((mod) => mod.lockEntries(entries));
}

export function unlockEntries(entries) {
  return loadVault().then((mod) => mod.unlockEntries(entries));
}

/** The Lock button: locks the selection, or unlocks it when it is made of .radenc files. */
export function lockSelection() {
  return loadVault().then((mod) => mod.lockSelection());
}
