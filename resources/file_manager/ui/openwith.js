// Lazy boot shim for `openwithFull.js`.
// Keeps built-in opener registration and dispatch synchronous at zero boot cost.
import { toast } from "./menus.js";

/** Built-in programs are carried out by the page itself (for example the code editor). */
const builtinOpeners = new Map();

/** @type {Promise<typeof import("./openwithFull.js")> | null} */
let pending = null;

function loadOpenWith() {
  if (!pending) {
    pending = import("./openwithFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/** Lets another part of the page handle a built-in program id such as "code". `fn(path)` opens the file. */
export function registerOpener(id, fn) {
  builtinOpeners.set(id, fn);
}

/** Runs what the server answered for an open: a built-in program is finished here. Returns true when it handled it. */
export function finishOpen(result, path) {
  if (!result?.builtin) return false;
  const opener = builtinOpeners.get(result.builtin);
  if (!opener)
    toast(`${result.with} isn't available in this window.`, { kind: "error" });
  else opener(path);
  return true;
}

/** Opens the Open with window for the selected files (or the given entries). */
export async function showOpenWith(...args) {
  const mod = await loadOpenWith();
  return mod.showOpenWith(...args);
}
