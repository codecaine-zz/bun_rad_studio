// Lazy boot shim for `dbFilesFull.js`.
// Keeps `isSqliteFile`, `envFileMenuItems`, and `sqliteMenuItems` synchronous while lazy-loading DB dialog handlers.
import { call } from "./api.js";
import { registerOpener } from "./openwith.js";
import { inTrash, left, right } from "./pane.js";
import { on, state } from "./state.js";
import { baseName, extensionOf } from "./util.js";

const SQLITE_EXTENSIONS = new Set(["sqlite", "sqlite3", "db", "db3", "s3db"]);
const MAX_PROBE = 60;
/** path -> { sig, sqlite } */
const known = new Map();
const sig = (e) => `${e.size}|${e.mtimeMs}`;

const isEnvFile = (name) =>
  /^\.env(\.[A-Za-z0-9_.-]+)?$/.test(name) || /\.env$/.test(name);

/** @type {Promise<typeof import("./dbFilesFull.js")> | null} */
let pending = null;

function loadDbFiles() {
  if (!pending) {
    pending = import("./dbFilesFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

/** True when the server has looked at this file and found SQLite's header. */
export function isSqliteFile(entry) {
  const hit = known.get(entry.path);
  return !!hit && hit.sig === sig(entry) && hit.sqlite;
}

/** Forgets what was looked at (for tests that start the page more than once in one process). */
export function resetDatabaseFiles() {
  known.clear();
  if (pending) {
    pending.then((mod) => mod.resetDatabaseFiles()).catch(() => {});
  }
}

/** Looks at the files in view that are named like databases and remembers which really are. */
export async function probeSqliteFiles() {
  if (typeof document === "undefined") return;
  const listed = [
    ...(inTrash(left) ? [] : (left.search?.entries ?? left.entries ?? [])),
    ...right.entries,
  ];
  const entries = listed
    .filter(
      (e) =>
        !e.isDir &&
        SQLITE_EXTENSIONS.has(extensionOf(e.name)) &&
        known.get(e.path)?.sig !== sig(e),
    )
    .slice(0, MAX_PROBE);
  if (!entries.length) return;
  try {
    const r = await call("db/sqlite/check", {
      paths: entries.map((e) => e.path),
    });
    const by = new Map(r.results.map((x) => [x.path, x.sqlite]));
    for (const e of entries)
      known.set(e.path, { sig: sig(e), sqlite: by.get(e.path) === true });
  } catch {
    // no answer: the menu simply doesn't offer it
  }
}

export async function openInSqliteStudio(path) {
  const mod = await loadDbFiles();
  return mod.openInSqliteStudio(path);
}

/** Context-menu items for one selected SQLite file. */
export function sqliteMenuItems(entries) {
  if (entries.length !== 1 || entries[0].isDir || !isSqliteFile(entries[0]))
    return [];
  const e = entries[0];
  return [
    {
      label: "Open in SQLite Studio",
      icon: "🪶",
      tip: "Open this database in SQLite Studio, inside the Databases tool.",
      action: () => openInSqliteStudio(e.path),
    },
    {
      label: "Open in SQLite Studio in its own window",
      icon: "🪟",
      tip: "Open this database in SQLite Studio as a separate desktop window.",
      action: async () => {
        const mod = await loadDbFiles();
        return mod.openSqliteTarget(e.path, "window");
      },
    },
    {
      label: "Open in SQLite Studio in my browser",
      icon: "🌐",
      tip: "Open this database in SQLite Studio in your web browser. The studio runs here and stops when the File Manager closes.",
      action: async () => {
        const mod = await loadDbFiles();
        return mod.openSqliteTarget(e.path, "browser");
      },
    },
    {
      label: "Add as database connection",
      icon: "🗄️",
      tip: `Save ${baseName(e.path, state.sep)} as a connection in the Databases tool.`,
      action: async () => {
        const mod = await loadDbFiles();
        return mod.addSqliteConnection(e);
      },
    },
  ];
}

/** Context-menu item for one selected .env file. */
export function envFileMenuItems(entries) {
  if (entries.length !== 1 || entries[0].isDir || !isEnvFile(entries[0].name))
    return [];
  const e = entries[0];
  return [
    {
      label: "Import database settings…",
      icon: "🔑",
      tip: "Look in this .env file for database connections and choose which to save. The file is only read, never changed.",
      action: async () => {
        const mod = await loadDbFiles();
        return mod.openEnvFileImport(e.path);
      },
    },
  ];
}

registerOpener("sqlite", (path) => openInSqliteStudio(path));
on("view", probeSqliteFiles);
on("right-view", probeSqliteFiles);
