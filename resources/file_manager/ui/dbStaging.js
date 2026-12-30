// Lazy boot shim for `dbStagingFull.js`.
// Keeps `isSqlEngine` and `importFileMenuItems` synchronous while lazy-loading staging dialogs.
import { extensionOf } from "./util.js";

const SQL_ENGINES = new Set(["sqlite", "mysql", "postgres"]);
const DATA_EXTENSIONS = new Set([
  "csv",
  "tsv",
  "tab",
  "psv",
  "ssv",
  "dat",
  "json",
  "jsonc",
  "json5",
  "ndjson",
  "jsonl",
  "xlsx",
  "ods",
  "yaml",
  "yml",
  "toml",
  "xml",
  "plist",
  "sql",
  "ini",
  "env",
  "properties",
]);
const EXCEL_EXTENSIONS = new Set(["xls"]);

/** @type {Promise<typeof import("./dbStagingFull.js")> | null} */
let pending = null;

function loadDbStaging() {
  if (!pending) {
    pending = import("./dbStagingFull.js").catch((err) => {
      pending = null;
      throw err;
    });
  }
  return pending;
}

export const isSqlEngine = (engine) => SQL_ENGINES.has(engine);

export function openImportWizard(...args) {
  return loadDbStaging().then((mod) => mod.openImportWizard(...args));
}

export function importButton(...args) {
  return loadDbStaging().then((mod) => mod.importButton(...args));
}

/** Right-click item for one selected data file (CSV, TSV, JSON, JSON Lines). Excel files get an honest, disabled item. */
export function importFileMenuItems(entries) {
  if (entries.length !== 1 || entries[0].isDir) return [];
  const e = entries[0];
  const ext = extensionOf(e.name);
  if (DATA_EXTENSIONS.has(ext)) {
    return [
      {
        label: "Load into a database (staging first)…",
        icon: "📥",
        tip: "Copy this file's rows into a staging table of a database, check them there, then promote them into a table. The file is only read.",
        action: async () => {
          const mod = await loadDbStaging();
          const items = mod.importFileMenuItems(entries);
          return items[0]?.action?.();
        },
      },
    ];
  }
  if (EXCEL_EXTENSIONS.has(ext)) {
    return [
      {
        label: "Load into a database (staging first)…",
        icon: "📥",
        disabled: true,
        tip: "Excel files can't be read here. In Excel use File → Save As → “CSV UTF-8”, then load that file.",
      },
    ];
  }
  return [];
}
