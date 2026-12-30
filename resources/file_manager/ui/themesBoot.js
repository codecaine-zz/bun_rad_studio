// Lightweight boot wrapper for `themes.js` (648 KB).
// Executes plain/default theme boot, terminal colors, and cached named-palette paint synchronously
// without loading `themes.js`, and lazily imports `themes.js` only when a named palette or
// interactive theme action is actually needed.
import { applyAtmosphere } from "./atmosphereBoot.js";
import { enableThemeEffectsCss } from "./cssLoader.js";
import { emit, on, state } from "./state.js";

export const BOOT_PALETTE_CACHE_KEY = "fm.bootPaletteCache.v1";
const RECENT_KEY = "fm_recent_themes";
const EMPTY_HISTORY_STATE = {
  undoCount: 0,
  redoCount: 0,
  canUndo: false,
  canRedo: false,
  limit: 25,
  undoStack: [],
  redoStack: [],
};

const DEFAULT_TERM_THEME = {
  background: "#1e1e1e",
  foreground: "#e6e6e6",
  cursor: "#e6e6e6",
  cursorAccent: "#1e1e1e",
  selectionBackground: "#3d5a80",
};

const STANDARD_LIGHT_VARS = {
  bg: "#f8fafc",
  bg2: "#f1f5f9",
  bg3: "#e8eef5",
  card: "#fcfdfe",
  panel: "#fcfdfe",
  "surface-elevated": "#ffffff",
  "surface-sunken": "#eaeef4",
  text: "#0f172a",
  muted: "#334155",
  border: "#cbd5e1",
  "border-subtle": "#dfe5ee",
  "border-strong": "#94a3b8",
  accent: "#0b5cd5",
  "accent-text": "#ffffff",
  "accent-soft": "#e6f0ff",
  "focus-ring": "#0b5cd5",
  "scrollbar-thumb": "#b8c0cc",
  selected: "#d4e4ff",
  "selected-text": "#0b1f3a",
  hover: "#e7ecf3",
  danger: "#b42318",
  "danger-bg": "#fde8e6",
  "danger-text": "#7a1710",
  ok: "#15803d",
  "ok-bg": "#e6f6ec",
  "ok-text": "#0f5328",
  good: "#15803d",
  warn: "#b45309",
  warning: "#b45309",
  "warn-bg": "#fff4d6",
  "warn-text": "#5c3d00",
  info: "#0369a1",
  "info-bg": "#e4f2fe",
  "info-text": "#0c4a6e",
  "folder-color": "#256ef0",
  "folder-tab": "#094cb3",
  "folder-glow": "rgba(37, 110, 240, 0.2)",
  "toast-bg": "#0f172a",
  "toast-text": "#ffffff",
  "toast-action": "#9cc4ff",
  "toast-good": "#86efac",
  "toast-bad": "#ff9b92",
  shadow: "0 10px 28px rgba(15, 23, 42, 0.16)",
};

const STANDARD_DARK_VARS = {
  bg: "#121620",
  bg2: "#171c28",
  bg3: "#202736",
  card: "#1b2130",
  panel: "#1b2130",
  "surface-elevated": "#232b3d",
  "surface-sunken": "#0c0f17",
  text: "#f8fafc",
  muted: "#bcc6d4",
  border: "#343e50",
  "border-subtle": "#262e3c",
  "border-strong": "#4e5c73",
  accent: "#6ea8ff",
  "accent-text": "#0a1424",
  "accent-soft": "#1d3354",
  "focus-ring": "#6ea8ff",
  "scrollbar-thumb": "#4a5568",
  selected: "#284a7e",
  "selected-text": "#ffffff",
  hover: "#273040",
  danger: "#ff8a80",
  "danger-bg": "#421d20",
  "danger-text": "#ffd7d3",
  ok: "#34d399",
  "ok-bg": "#133529",
  "ok-text": "#b8f7dc",
  good: "#34d399",
  warn: "#fbbf24",
  warning: "#fbbf24",
  "warn-bg": "#3b2f12",
  "warn-text": "#ffe9a8",
  info: "#60a5fa",
  "info-bg": "#162d4c",
  "info-text": "#cfe6ff",
  "folder-color": "#7ab0ff",
  "folder-tab": "#4f83d1",
  "folder-glow": "rgba(122, 176, 255, 0.28)",
  "toast-bg": "#f8fafc",
  "toast-text": "#121620",
  "toast-action": "#0b4aa8",
  "toast-good": "#166534",
  "toast-bad": "#b42318",
  shadow: "0 10px 30px rgba(0, 0, 0, 0.62)",
};

/** @type {any} */
let loadedThemes = null;
/** @type {Promise<any> | null} */
let themesPromise = null;
/** @type {string[]} */
let bootAppliedVars = [];
/** @type {Record<string, string>} */
let bootCurrentVars = {};

function isSystemDark() {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    );
  } catch {
    return false;
  }
}

function normalizeFolderKey(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  return trimmed.length > 1 ? trimmed.replace(/[\\/]+$/, "") : trimmed;
}

function activeFolderPath() {
  const active =
    state.dual && state.activeSide === "right" ? state.rightCwd : state.cwd;
  return active || state.cwd || "";
}

function resolveFolderPaletteBoot(
  folderPath = activeFolderPath(),
  s = state.settings,
) {
  const map = s?.folderThemes;
  if (!map || typeof map !== "object") return "";
  const target = normalizeFolderKey(folderPath);
  if (!target) return "";
  if (typeof map[target] === "string" && map[target]) return map[target];
  let bestPrefix = "";
  let bestKey = "";
  for (const [rawDir, key] of Object.entries(map)) {
    const dir = normalizeFolderKey(rawDir);
    if (!dir || typeof key !== "string" || !key) continue;
    if (
      target === dir ||
      target.startsWith(`${dir}/`) ||
      target.startsWith(`${dir}\\`)
    ) {
      if (dir.length > bestPrefix.length) {
        bestPrefix = dir;
        bestKey = key;
      }
    }
  }
  return bestKey;
}

function resolveSolarPaletteBoot(
  hour = new Date().getHours(),
  s = state.settings,
) {
  if (!s?.solarScheduleEnabled) return "";
  const hNum = ((Number(hour) % 24) + 24) % 24;
  if (hNum >= 5 && hNum < 9)
    return s.solarDawnPalette || s.preferredLightPalette || "";
  if (hNum >= 9 && hNum < 17)
    return s.solarDayPalette || s.preferredLightPalette || "";
  if (hNum >= 17 && hNum < 21)
    return s.solarDuskPalette || s.preferredDarkPalette || "";
  return s.solarNightPalette || s.preferredDarkPalette || "";
}

function readBootPaletteCache() {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(BOOT_PALETTE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.key !== "string" ||
      !parsed.key ||
      !parsed.vars ||
      typeof parsed.vars !== "object"
    )
      return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeBootPaletteCache(payload) {
  try {
    if (typeof localStorage === "undefined") return;
    if (!payload || !payload.palette) {
      localStorage.removeItem(BOOT_PALETTE_CACHE_KEY);
      return;
    }
    if (payload.palette === "preview") return;
    localStorage.setItem(
      BOOT_PALETTE_CACHE_KEY,
      JSON.stringify({
        complete: true,
        key: payload.palette,
        name: typeof payload.name === "string" ? payload.name : "",
        scheme: payload.scheme === "light" ? "light" : "dark",
        vars: payload.vars || {},
        effects: payload.effects || null,
        needsJsRuntime: Boolean(payload.needsJsRuntime),
      }),
    );
  } catch {
    /* ignore storage quota / privacy mode errors */
  }
}

function clearBootEffects() {
  if (typeof document === "undefined" || !document.documentElement) return;
  const root = document.documentElement;
  for (const attr of [...root.attributes]) {
    if (attr.name.startsWith("data-fx")) root.removeAttribute(attr.name);
  }
  document.getElementById("fm-theme-effects")?.remove();
}

function clearBootPaletteDom() {
  if (typeof document === "undefined" || !document.documentElement) return;
  const root = document.documentElement;
  clearBootEffects();
  for (const name of bootAppliedVars) root.style.removeProperty(`--${name}`);
  bootAppliedVars = [];
  bootCurrentVars = {};
  root.style.removeProperty("color-scheme");
  delete root.dataset.palette;
}

function paintCachedPalette(cached) {
  if (typeof document === "undefined" || !document.documentElement) return;
  enableThemeEffectsCss();
  const root = document.documentElement;
  clearBootEffects();
  for (const name of bootAppliedVars) root.style.removeProperty(`--${name}`);
  bootAppliedVars = Object.keys(cached.vars);
  bootCurrentVars = { ...cached.vars };
  for (const [name, value] of Object.entries(cached.vars)) {
    if (typeof value === "string") root.style.setProperty(`--${name}`, value);
  }
  if (cached.scheme === "light" || cached.scheme === "dark") {
    root.style.setProperty("color-scheme", cached.scheme);
    root.dataset.theme = cached.scheme;
  }
  root.dataset.palette = cached.key;
  if (
    !state.settings?.themeFxOff &&
    cached.effects &&
    typeof cached.effects === "object"
  ) {
    const fxCss =
      typeof cached.effects.css === "string" ? cached.effects.css : "";
    const fxCustom =
      typeof cached.effects.customCss === "string"
        ? cached.effects.customCss
        : "";
    if ((fxCss || fxCustom) && document.head) {
      const style = document.createElement("style");
      style.id = "fm-theme-effects";
      const nonce = /** @type {HTMLMetaElement | null} */ (
        document.querySelector?.('meta[name="fm-nonce"]')
      )?.content;
      if (nonce) style.setAttribute("nonce", nonce);
      style.textContent = `${fxCss ? `:root { ${fxCss} }` : ""}${fxCustom ? `${fxCss ? "\n" : ""}${fxCustom}` : ""}`;
      document.head.append(style);
    }
    if (cached.effects.attrs && typeof cached.effects.attrs === "object") {
      for (const [attrName, attrVal] of Object.entries(cached.effects.attrs)) {
        if (typeof attrVal === "string") root.setAttribute(attrName, attrVal);
      }
    }
    if (typeof cached.effects.tier === "string" && cached.effects.tier) {
      root.setAttribute("data-fx-tier", cached.effects.tier);
    }
    if (
      typeof cached.effects.fxMode === "string" &&
      cached.effects.fxMode &&
      cached.effects.fxMode !== "on"
    ) {
      root.setAttribute("data-fx", cached.effects.fxMode);
    }
  }
}

function lightSubStudioTokens(vars, isDark) {
  const fallback = isDark ? STANDARD_DARK_VARS : STANDARD_LIGHT_VARS;
  const v = vars && Object.keys(vars).length > 0 ? vars : fallback;
  const bg = v.bg || fallback.bg;
  const panel = v.panel || v["surface-sunken"] || fallback.panel;
  const text = v.text || fallback.text;
  const accent = v.accent || fallback.accent;
  const selected = v.selected || accent;
  const danger = v.danger || fallback.danger;
  const warning = v.warning || v["warn-text"] || fallback.warning;
  const success = v.ok || v.good || fallback.ok;
  const info = v.info || accent;
  return {
    "--fm-surface-bg2": v.bg2 || bg,
    "--fm-surface-bg3": v.bg3 || panel,
    "--fm-surface-card": v.card || panel,
    "--fm-folder-color": v["folder-color"] || accent,
    "--fm-folder-tab": v["folder-tab"] || accent,
    "--fm-folder-glow": v["folder-glow"] || "rgba(56, 189, 248, 0.22)",
    "--fm-status-ok": success,
    "--fm-status-warn": warning,
    "--fm-status-danger": danger,
    "--fm-status-info": info,
    "--fm-code-bg": v["surface-sunken"] || bg,
    "--fm-code-gutter-bg": panel,
    "--fm-code-line-active": v.hover || panel,
    "--fm-code-selection": selected,
    "--fm-syntax-keyword": accent,
    "--fm-syntax-string": success,
    "--fm-syntax-function": info,
    "--fm-syntax-number": warning,
    "--fm-syntax-comment": v.muted || text,
    "--fm-syntax-type": danger,
    "--fm-md-heading": accent,
    "--fm-md-code-bg": panel,
    "--fm-md-quote-border": accent,
    "--fm-db-header-bg": panel,
    "--fm-db-row-alt": v.bg2 || bg,
    "--fm-db-cell-focus": accent,
    "--fm-db-null-fg": v.muted || text,
    "--fm-ollama-bg": bg,
    "--fm-ollama-panel": panel,
    "--fm-ollama-console-bg": v["surface-sunken"] || bg,
    "--fm-ollama-header-bg": panel,
    "--fm-ollama-thinking-bg": v.bg2 || panel,
    "--fm-ollama-accent": accent,
  };
}

/** True once the full `themes.js` module has been dynamically loaded. */
export function isThemesLoaded() {
  return loadedThemes !== null;
}

/** Cached singleton dynamic loader for `./themes.js`. */
export function loadThemesModule() {
  enableThemeEffectsCss();
  if (loadedThemes) return Promise.resolve(loadedThemes);
  if (!themesPromise) {
    themesPromise = import("./themes.js")
      .then((mod) => {
        loadedThemes = mod;
        bootAppliedVars = [];
        bootCurrentVars = {};
        return mod;
      })
      .catch((err) => {
        themesPromise = null;
        throw err;
      });
  }
  return themesPromise;
}

on("theme-changed", (payload) => {
  if (loadedThemes) writeBootPaletteCache(payload);
});

const IMMERSION_SETTING_KEYS = [
  ["uiElementFx", "off", "uiFx"],
  ["iconPackStyle", "default", "iconPack"],
  ["themeFontProfile", "default", "fontProfile"],
  ["themeCornerProfile", "default", "cornerProfile"],
  ["themeIconGlow", "off", "iconGlow"],
  ["themeIconAnimation", "off", "iconAnim"],
  ["screenFilter", "off", "screenFilter"],
  ["iconFinishMode", "default", "iconFinish"],
  ["workspaceStageMode", "off", "stageMode"],
  ["cursorTrailMode", "off", "cursorTrail"],
  ["folderSpringMode", "default", "folderSpring"],
  ["desktopWallpaperScene", "off", "wallpaperScene"],
  ["dualPaneFocusMode", "spotlight", "dualPaneFocus"],
  ["chameleonFolderMode", "off", "chameleonFolder"],
  ["zeroWattGovernorMode", "auto", "zeroWattGovernor"],
  ["colorTempMode", "neutral_6500k", "colorTemp"],
  ["colorVisionMode", "off", "colorVision"],
];

function needsFullImmersion(s) {
  for (const [key, defVal] of IMMERSION_SETTING_KEYS) {
    const val = s?.[key];
    if (val && val !== defVal && val !== "auto") return true;
  }
  return false;
}

/** Lightweight boot version of `applyUiImmersionProfiles`. Delegates to `themes.js` only when custom immersion FX are active. */
export function applyUiImmersionProfiles(overrides = {}) {
  if (loadedThemes) return loadedThemes.applyUiImmersionProfiles(overrides);
  if (typeof document === "undefined" || !document.documentElement) return;
  const root = document.documentElement;
  /** @type {Record<string, any>} */
  const s = { ...(state.settings ?? {}), ...overrides };
  if (s.themeFxOff) {
    clearBootEffects();
  }
  if (
    !s.themeFxOff &&
    (needsFullImmersion(s) ||
      root.getAttribute("data-fx-element") ||
      root.getAttribute("data-fx-icon-pack") ||
      root.getAttribute("data-fx-font-profile") ||
      root.getAttribute("data-fx-corner-profile") ||
      root.getAttribute("data-fx-icon-glow") ||
      root.getAttribute("data-fx-icon-anim") ||
      root.getAttribute("data-fx-screen-filter"))
  ) {
    enableThemeEffectsCss();
    loadThemesModule()
      .then((mod) => mod.applyUiImmersionProfiles(overrides))
      .catch(() => {});
    return;
  }
  for (const [, , datasetKey] of IMMERSION_SETTING_KEYS) {
    delete root.dataset[datasetKey];
  }
}

/** Resolves the paired or solar-scheduled theme key when `theme === "auto"` and no fixed `palette` is forced. */
export function effectiveAutoPalette(
  dark = isSystemDark(),
  hour = new Date().getHours(),
) {
  if (loadedThemes) return loadedThemes.effectiveAutoPalette(dark, hour);
  const s = state.settings;
  if (!s || s.palette) return "";
  if (s.solarScheduleEnabled) {
    const solar = resolveSolarPaletteBoot(hour, s);
    if (solar) return solar;
  }
  if (s.theme !== "auto") return "";
  return (dark ? s.preferredDarkPalette : s.preferredLightPalette) || "";
}

/** Snapshot of the active theme for embedded tools and the terminal. */
export function currentThemePayload() {
  if (loadedThemes) return loadedThemes.currentThemePayload();
  const root =
    typeof document !== "undefined" ? document.documentElement : null;
  const scheme = root?.dataset?.theme || (isSystemDark() ? "dark" : "light");
  const fallbackVars =
    scheme === "dark" ? STANDARD_DARK_VARS : STANDARD_LIGHT_VARS;
  const vars =
    Object.keys(bootCurrentVars).length > 0
      ? { ...bootCurrentVars }
      : { ...fallbackVars };
  return {
    scheme,
    palette: root?.dataset?.palette || "",
    vars,
    subStudioVars: lightSubStudioTokens(vars, scheme === "dark"),
  };
}

/** Computes harmonized xterm.js terminal colors from the active theme payload. */
export function terminalTheme(payload = currentThemePayload()) {
  if (loadedThemes) return loadedThemes.terminalTheme(payload);
  const v = payload?.vars ?? {};
  if (!payload?.palette || !v.bg || !v.text) return { ...DEFAULT_TERM_THEME };
  const bg = v["surface-sunken"] || v.bg;
  return {
    background: bg,
    foreground: v.text,
    cursor: v.accent || v.text,
    cursorAccent: bg,
    selectionBackground: v.selected || "#3d5a80",
  };
}

/** Applies the theme `key`, keeping `themes.js` unloaded for plain Light/Dark/auto boots. */
export async function applyPalette(key) {
  if (loadedThemes) {
    const name = await loadedThemes.applyPalette(key);
    writeBootPaletteCache(loadedThemes.currentThemePayload());
    return name;
  }
  const resolvedKey =
    key || resolveFolderPaletteBoot() || effectiveAutoPalette();
  if (!resolvedKey) {
    if (typeof document !== "undefined" && document.documentElement) {
      clearBootPaletteDom();
      const t = state.settings?.theme ?? "auto";
      if (t === "auto") delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = t;
    }
    applyUiImmersionProfiles();
    writeBootPaletteCache(null);
    try {
      applyAtmosphere();
    } catch {
      /* ignore optional atmosphere skip */
    }
    emit("theme-changed", currentThemePayload());
    return "";
  }
  enableThemeEffectsCss();
  const cached = readBootPaletteCache();
  if (cached && cached.key === resolvedKey) {
    paintCachedPalette(cached);
    if (
      cached.complete === true &&
      !cached.needsJsRuntime &&
      !needsFullImmersion(state.settings)
    ) {
      try {
        applyAtmosphere();
      } catch {
        /* ignore optional atmosphere skip */
      }
      emit("theme-changed", currentThemePayload());
      return typeof cached.name === "string" ? cached.name : "";
    }
  }
  const mod = await loadThemesModule();
  const name = await mod.applyPalette(key);
  writeBootPaletteCache(mod.currentThemePayload());
  return name;
}

/** The name of the chosen theme, for the Settings window. */
export async function currentThemeName() {
  if (loadedThemes) return loadedThemes.currentThemeName();
  if (!state.settings?.palette) return "";
  const mod = await loadThemesModule();
  return mod.currentThemeName();
}

/** Fast pure check matching `themes.js` so pasting normal text never loads `themes.js`. */
export function looksLikeThemeImportPayload(rawText) {
  if (loadedThemes) return loadedThemes.looksLikeThemeImportPayload(rawText);
  if (typeof rawText !== "string") return false;
  let trimmed = rawText.trim();
  if (!trimmed || trimmed.length < 12 || trimmed.length > 600_000) return false;
  const fenceMatch = trimmed.match(
    /^```(?:json|css|txt|ccfm)?\s*([\s\S]*?)\s*```$/i,
  );
  if (fenceMatch) trimmed = fenceMatch[1].trim();
  if (/CCFM-(?:THEME|PACK)-v1:\s*[A-Za-z0-9+/=_-]{8,}/.test(trimmed))
    return true;
  if (
    trimmed.includes(":root") &&
    /--bg\s*:\s*#[0-9a-fA-F]{3,8}/.test(trimmed) &&
    /--accent\s*:\s*#[0-9a-fA-F]{3,8}/.test(trimmed)
  ) {
    return true;
  }
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      const isThemeObj = (o) =>
        Boolean(
          o &&
          typeof o === "object" &&
          (o.format === "bun-rad-studio-file-manager-theme" ||
            (o.colors &&
              typeof o.colors === "object" &&
              typeof o.colors.background === "string" &&
              typeof o.colors.accent === "string")),
        );
      if (isThemeObj(parsed)) return true;
      if (
        parsed &&
        typeof parsed === "object" &&
        parsed.format === "bun-rad-studio-file-manager-theme-pack" &&
        Array.isArray(parsed.themes)
      )
        return true;
      if (Array.isArray(parsed) && parsed.some(isThemeObj)) return true;
    } catch {
      return false;
    }
  }
  return false;
}

// Synchronous state getters that stay zero-load until `themes.js` has been opened.
export function getThemeHistoryState() {
  return loadedThemes
    ? loadedThemes.getThemeHistoryState()
    : { ...EMPTY_HISTORY_STATE, undoStack: [], redoStack: [] };
}

export function isKeepEffectsColorSwapMode() {
  return loadedThemes ? loadedThemes.isKeepEffectsColorSwapMode() : false;
}

export function isKeepIconsOnThemeSwitchMode() {
  return loadedThemes ? loadedThemes.isKeepIconsOnThemeSwitchMode() : false;
}

export function isTelemetryPopoutHudOpen() {
  return loadedThemes ? loadedThemes.isTelemetryPopoutHudOpen() : false;
}

// Async theme list getters that skip loading `themes.js` when no favorites/recents are stored.
export async function favoriteThemes() {
  if (loadedThemes) return loadedThemes.favoriteThemes();
  if (
    Array.isArray(state.settings?.favoriteThemes) &&
    state.settings.favoriteThemes.length === 0
  )
    return [];
  const mod = await loadThemesModule();
  return mod.favoriteThemes();
}

export async function recentThemes() {
  if (loadedThemes) return loadedThemes.recentThemes();
  try {
    if (typeof localStorage === "undefined") return [];
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    if (!Array.isArray(list) || list.length === 0) return [];
  } catch {
    return [];
  }
  const mod = await loadThemesModule();
  return mod.recentThemes();
}

// Interactive theme action delegates (lazy-load `themes.js` on demand).
export async function applyThemeColorsKeepingCurrentEffects(...args) {
  return (await loadThemesModule()).applyThemeColorsKeepingCurrentEffects(
    ...args,
  );
}
export async function chooseTheme(...args) {
  return (await loadThemesModule()).chooseTheme(...args);
}
export async function cycleChameleonFolderMood(...args) {
  return (await loadThemesModule()).cycleChameleonFolderMood(...args);
}
export async function cycleColorTempMode(...args) {
  return (await loadThemesModule()).cycleColorTempMode(...args);
}
export async function cycleColorVisionMode(...args) {
  return (await loadThemesModule()).cycleColorVisionMode(...args);
}
export async function cycleDualPaneFocusMode(...args) {
  return (await loadThemesModule()).cycleDualPaneFocusMode(...args);
}
export async function cycleHighEnd3dFolderAnimation(...args) {
  return (await loadThemesModule()).cycleHighEnd3dFolderAnimation(...args);
}
export async function cycleScreenFilter(...args) {
  return (await loadThemesModule()).cycleScreenFilter(...args);
}
export async function cycleZeroWattGovernorMode(...args) {
  return (await loadThemesModule()).cycleZeroWattGovernorMode(...args);
}
export async function disableAllThemeAnimations(...args) {
  return (await loadThemesModule()).disableAllThemeAnimations(...args);
}
export async function downloadThemePosterCard(...args) {
  return (await loadThemesModule()).downloadThemePosterCard(...args);
}
export async function pasteImportThemesFromClipboard(...args) {
  return (await loadThemesModule()).pasteImportThemesFromClipboard(...args);
}
export async function pasteImportThemesFromText(...args) {
  return (await loadThemesModule()).pasteImportThemesFromText(...args);
}
export async function randomColorsKeepCurrentEffects(...args) {
  return (await loadThemesModule()).randomColorsKeepCurrentEffects(...args);
}
export async function randomScreenFilter(...args) {
  return (await loadThemesModule()).randomScreenFilter(...args);
}
export async function randomTheme(...args) {
  return (await loadThemesModule()).randomTheme(...args);
}
export async function redoThemeHistory(...args) {
  return (await loadThemesModule()).redoThemeHistory(...args);
}
export async function resetThemeToFactoryNormal(...args) {
  return (await loadThemesModule()).resetThemeToFactoryNormal(...args);
}
export async function showThemePicker(...args) {
  return (await loadThemesModule()).showThemePicker(...args);
}
export async function shuffleSystemIconsKeepTheme(...args) {
  return (await loadThemesModule()).shuffleSystemIconsKeepTheme(...args);
}
export async function toggleCurrentThemeEffects(...args) {
  return (await loadThemesModule()).toggleCurrentThemeEffects(...args);
}
export async function toggleKeepEffectsColorSwapMode(...args) {
  return (await loadThemesModule()).toggleKeepEffectsColorSwapMode(...args);
}
export async function toggleKeepIconsOnThemeSwitchMode(...args) {
  return (await loadThemesModule()).toggleKeepIconsOnThemeSwitchMode(...args);
}
export async function toggleTelemetryPopoutHud(...args) {
  return (await loadThemesModule()).toggleTelemetryPopoutHud(...args);
}
export async function undoThemeHistory(...args) {
  return (await loadThemesModule()).undoThemeHistory(...args);
}

// Forward top-level theme events that `themes.js` normally registers on load,
// so shortcuts/menu items work before `themes.js` has been imported (without double-firing after load).
function bindLazyEvent(eventName, invoke) {
  on(eventName, (detail) => {
    if (loadedThemes) return;
    loadThemesModule()
      .then((mod) => invoke(mod, detail))
      .catch((err) => {
        console.warn(`Theme action "${eventName}" failed:`, err);
      });
  });
}

on("view", () => {
  if (loadedThemes) return;
  const map = state.settings?.folderThemes;
  if (!map || typeof map !== "object" || !Object.keys(map).length) return;
  const folderKey = resolveFolderPaletteBoot();
  const target = folderKey || state.settings?.palette || "";
  if (
    typeof document !== "undefined" &&
    (document.documentElement.dataset.palette || "") !==
      (target || effectiveAutoPalette())
  ) {
    applyPalette(target).catch(() => {});
  }
});

bindLazyEvent("theme-picker", (mod, detail) =>
  mod.showThemePicker(detail || {}),
);
bindLazyEvent("theme-undo", (mod, detail) =>
  mod.undoThemeHistory(detail || {}),
);
bindLazyEvent("theme-redo", (mod, detail) =>
  mod.redoThemeHistory(detail || {}),
);
bindLazyEvent("theme-export-poster", (mod, detail) =>
  mod.downloadThemePosterCard(detail || {}),
);
bindLazyEvent("theme-random", (mod, detail) => mod.randomTheme(detail || {}));
bindLazyEvent("theme-random-colors-keep-fx", (mod, detail) =>
  mod.randomColorsKeepCurrentEffects(detail || {}),
);
bindLazyEvent("theme-toggle-keep-fx-lock", (mod) =>
  mod.toggleKeepEffectsColorSwapMode(),
);
bindLazyEvent("theme-shuffle-icons", (mod, detail) =>
  mod.shuffleSystemIconsKeepTheme(detail || {}),
);
bindLazyEvent("theme-toggle-keep-icons-lock", (mod) =>
  mod.toggleKeepIconsOnThemeSwitchMode(),
);
bindLazyEvent("theme-cycle-3d-folders", (mod, detail) =>
  mod.cycleHighEnd3dFolderAnimation(detail?.direction ?? 1, detail || {}),
);
bindLazyEvent("theme-cycle-screen-filter", (mod, detail) =>
  mod.cycleScreenFilter(detail?.direction ?? 1, detail || {}),
);
bindLazyEvent("theme-random-screen-filter", (mod, detail) =>
  mod.randomScreenFilter(detail || {}),
);
bindLazyEvent("theme-cycle-holiday", (mod, detail) =>
  mod.cycleHolidayTheme(detail?.direction ?? 1, detail || {}),
);
bindLazyEvent("theme-cycle-stage-mode", (mod, detail) =>
  mod.cycleWorkspaceStageMode(detail?.direction ?? 1, detail || {}),
);
bindLazyEvent("theme-cycle-cursor-trail", (mod, detail) =>
  mod.cycleCursorTrailMode(detail?.direction ?? 1, detail || {}),
);
bindLazyEvent("theme-cycle-wallpaper", (mod, detail) =>
  mod.cycleDesktopWallpaperScene(detail?.direction ?? 1, detail || {}),
);
bindLazyEvent("theme-cycle-director-cut", (mod, detail) =>
  mod.cycleAaaDirectorCutPreset(detail?.direction ?? 1, detail || {}),
);
bindLazyEvent("theme-toggle-fx", (mod, detail) =>
  mod.toggleCurrentThemeEffects(detail || {}),
);
bindLazyEvent("theme-day-night", (mod) => mod.showDayNightPairDialog());
bindLazyEvent("theme-compare", (mod, detail) =>
  mod.showThemeCompareDialog(undefined, detail?.a || "", detail?.b || ""),
);
bindLazyEvent("theme-share", (mod, detail) =>
  mod.showThemeShareDialog(detail?.key || ""),
);
bindLazyEvent("theme-show", (mod) => mod.showThemeShowDialog());
bindLazyEvent("theme-paste-import", (mod, detail) =>
  mod.pasteImportThemesFromClipboard(detail || {}),
);
