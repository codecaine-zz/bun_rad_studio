// Lazy boot shim for `dbCloneFull.js`.
import { isSqliteFile } from "./dbFiles.js";
import { openPower } from "./power.js";
import { state } from "./state.js";
import { baseName } from "./util.js";

/** @type {Promise<typeof import("./dbCloneFull.js")> | null} */
let pending = null;

function loadDbClone() {
  if (!pending) {
    pending = import("./dbCloneFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

export async function showCloneDialog(...args) {
  const mod = await loadDbClone();
  return mod.showCloneDialog(...args);
}

export function cloneSqliteMenuItems(entries) {
  if (entries.length !== 1 || entries[0].isDir || !isSqliteFile(entries[0]))
    return [];
  const e = entries[0];
  return [
    {
      label: "Clone database / tables…",
      icon: "🧬",
      tip: `Clone ${baseName(e.path, state.sep)} (or selected tables from it) into another database connection or a new SQLite file.`,
      action: async () => {
        const res = await showCloneDialog({ sourcePath: e.path });
        if (res?.createdProfile?.id) {
          openPower("databases", { select: res.createdProfile.id });
        }
      },
    },
  ];
}
