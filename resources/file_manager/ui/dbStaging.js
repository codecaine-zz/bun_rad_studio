// Lazy boot shim for `dbStagingFull.js`.
// Keeps `isSqlEngine` and `importFileMenuItems` synchronous while lazy-loading staging dialogs.
import { h } from "./dom.js";
import { engineInfo } from "./dbState.js";
import { showMenu } from "./menus.js";
import { extensionOf } from "./util.js";

const REDIS_WHY =
  "Staging is for databases with tables: load rows, check them, then promote them. Redis has no tables, so Redis Studio does not offer it.";
const MODES = [
  ["tab", "Here, in this tab"],
  ["window", "In its own window"],
  ["browser", "In my web browser"],
];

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

/** The "Import data with staging…" button of a connection in the Databases tool. */
export function importButton(profile) {
  const info = engineInfo(profile.engine);
  const sql = isSqlEngine(profile.engine);
  const btn = h(
    "button",
    {
      type: "button",
      class: "pw-btn",
      disabled: !sql || !info.studioAvailable,
      title: sql
        ? `Bring data in safely: load a file into a staging table first, check it, then promote it into a table. Opens ${info.studioName} with the import wizard.`
        : REDIS_WHY,
    },
    "Import data with staging…",
  );
  btn.addEventListener("click", () => {
    const box = btn.getBoundingClientRect();
    showMenu(
      MODES.map(([mode, label]) => ({
        label,
        action: () =>
          openImportWizard(
            { profileId: profile.id },
            { name: profile.name, mode },
          ),
      })),
      {
        x: box.left,
        y: box.bottom + 2,
        anchor: btn,
        label: "Where should the import wizard open?",
      },
    );
  });
  return btn;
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
