// Lazy boot shim for `fileinfoFull.js` + `/ui/fileinfo.css`.
import { ensureStylesheet } from "./cssLoader.js";

/** @type {Promise<typeof import("./fileinfoFull.js")> | null} */
let pending = null;

function loadFileInfo() {
  ensureStylesheet("/ui/fileinfo.css").catch(() => {});
  if (!pending) {
    pending = import("./fileinfoFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/** @param {string[]} paths */
export function showMoreInfo(paths) {
  return loadFileInfo().then((mod) => mod.showMoreInfo(paths));
}
