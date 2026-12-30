// Lazy boot shim for `fileinfoFull.js` + `/ui/fileinfo.css`.
import { ensureStylesheet } from "./cssLoader.js";

/** @type {typeof import("./fileinfoFull.js") | null} */
let loaded = null;
/** @type {Promise<typeof import("./fileinfoFull.js")> | null} */
let pending = null;

function loadFileInfo() {
  ensureStylesheet("/ui/fileinfo.css").catch(() => {});
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import("./fileinfoFull.js")
      .then((mod) => {
        loaded = mod;
        return mod;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

/** @param {string[]} paths */
export function showMoreInfo(paths) {
  ensureStylesheet("/ui/fileinfo.css").catch(() => {});
  if (loaded) return loaded.showMoreInfo(paths);
  return loadFileInfo().then((mod) => mod.showMoreInfo(paths));
}
