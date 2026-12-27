// Lightweight boot wrapper for the Universal Command Palette.
// Keeps `commandPalette.js` (and `dailyFeatures.js`) off the eager startup import graph
// until the user clicks `#viewbar-palette`, presses Mod+Shift+P / Mod+P, or triggers the palette event.
import { $ } from "./dom.js";
import { hintOf } from "./keymap.js";
import { on } from "./state.js";

/** @type {Promise<any> | null} */
let palettePromise = null;
let wired = false;

function loadCommandPalette() {
  if (!palettePromise) {
    palettePromise = import("./commandPalette.js").catch((err) => {
      palettePromise = null;
      throw err;
    });
  }
  return palettePromise;
}

async function openPaletteLazy(query = "") {
  const mod = await loadCommandPalette();
  return mod.openCommandPalette(typeof query === "string" ? query : "");
}

export function wireCommandPalette() {
  const btn = /** @type {HTMLElement | null} */ ($("#viewbar-palette"));
  const syncTitle = () => {
    if (btn)
      btn.title = `Open the Command Palette & Quick Jump${hintOf("app.commandPalette")}`;
  };
  syncTitle();
  if (wired) return;
  wired = true;
  on("settings", syncTitle);
  btn?.addEventListener("click", () => {
    openPaletteLazy("").catch((err) => {
      console.error("Command Palette failed to load", err);
    });
  });
  on("command-palette", (q) => {
    openPaletteLazy(typeof q === "string" ? q : "").catch((err) => {
      console.error("Command Palette failed to load", err);
    });
  });
  on("open-command-palette", (q) => {
    openPaletteLazy(typeof q === "string" ? q : "").catch((err) => {
      console.error("Command Palette failed to load", err);
    });
  });
  if (typeof document !== "undefined") {
    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return;
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        (e.key === "p" || e.key === "P")
      ) {
        e.preventDefault();
        openPaletteLazy("").catch((err) => {
          console.error("Command Palette failed to load", err);
        });
      }
    });
  }
}
