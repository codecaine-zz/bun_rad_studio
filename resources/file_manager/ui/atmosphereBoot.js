// Lightweight boot shim for atmospheric weather/particle effects.
// Keeps `atmosphereFx.js` and `atmosphereCatalog.js` off the critical boot path when the active theme uses
// Plain/empty atmosphere tokens, and dynamically imports them the first time a non-empty effect, cycle, or picker dialog is requested.
import { on, state } from "./state.js";

const MAX_BOOT_LAYERS = 4;

function parseBootAtmosphereTokens(raw) {
  const parts = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw
          .split(/[+,]/)
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean)
      : [];
  const out = [];
  for (const part of parts) {
    const id = typeof part === "string" ? part.trim().toLowerCase() : "";
    if (!id || id === "none" || id === "off") continue;
    if (!out.includes(id)) {
      out.push(id);
      if (out.length >= MAX_BOOT_LAYERS) break;
    }
  }
  return out;
}

function normalizeBootAtmosphereSpec(raw) {
  const ids = parseBootAtmosphereTokens(raw);
  return ids.length ? ids.join("+") : "none";
}

const VALID_TIERS = new Set([
  "auto",
  "low",
  "medium",
  "high",
  "ultra",
  "extreme",
]);
const VALID_REACTIVE_MODES = new Set(["off", "activity", "telemetry", "audio"]);

let loadedMod = null;
let loadingPromise = null;
let pendingApplyArgs = null;
let pendingPicker = false;
let zeroWattPaused = false;

function ensureAtmosphere() {
  if (loadedMod) return Promise.resolve(loadedMod);
  if (!loadingPromise) {
    loadingPromise = import("./atmosphereFx.js")
      .then((mod) => {
        loadedMod = mod;
        if (
          zeroWattPaused &&
          typeof mod.setAtmosphereZeroWattPaused === "function"
        )
          mod.setAtmosphereZeroWattPaused(true);
        return mod;
      })
      .catch((err) => {
        loadingPromise = null;
        throw err;
      });
  }
  return loadingPromise;
}

/** True once `atmosphereFx.js` has been dynamically imported into this session. */
export function isAtmosphereLoaded() {
  return loadedMod !== null;
}

/** Resolves the active atmosphere effect spec from settings or the current theme's `data-fx-atmosphere`. */
export function effectiveAtmosphere() {
  if (loadedMod) return loadedMod.effectiveAtmosphere();
  if (state.settings?.themeFxOff || state.settings?.folderFxOnly) return "none";
  if (
    typeof document !== "undefined" &&
    document.documentElement?.dataset?.folderFxOnly === "true"
  )
    return "none";
  const fromSettings = normalizeBootAtmosphereSpec(state.settings?.atmosphere);
  if (fromSettings && fromSettings !== "none") return fromSettings;
  const fromTheme =
    typeof document !== "undefined"
      ? normalizeBootAtmosphereSpec(
          document.documentElement?.getAttribute?.("data-fx-atmosphere"),
        )
      : "none";
  if (fromTheme && fromTheme !== "none") return fromTheme;
  return "none";
}

function resolveEffectSpec(overrideEffect) {
  const folderOnly =
    Boolean(state.settings?.folderFxOnly) ||
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.folderFxOnly === "true");
  if (folderOnly) return "none";
  return overrideEffect !== undefined
    ? normalizeBootAtmosphereSpec(overrideEffect)
    : effectiveAtmosphere();
}

/** Applies the chosen atmospheric effect, skipping the `atmosphereFx.js` import when empty/none and nothing is loaded yet. */
export function applyAtmosphere(
  overrideEffect,
  overrideIntensity,
  overrideTier,
  overrideReactive,
  overrideLayerMods,
) {
  if (loadedMod) {
    return loadedMod.applyAtmosphere(
      overrideEffect,
      overrideIntensity,
      overrideTier,
      overrideReactive,
      overrideLayerMods,
    );
  }
  const effect = resolveEffectSpec(overrideEffect);
  const layerIds = parseBootAtmosphereTokens(effect);
  const args = [
    overrideEffect,
    overrideIntensity,
    overrideTier,
    overrideReactive,
    overrideLayerMods,
  ];
  if (layerIds.length === 0) {
    // If an import is already in flight, override its pending call so it clears cleanly once loaded.
    if (loadingPromise) pendingApplyArgs = args;
    return;
  }
  pendingApplyArgs = args;
  return ensureAtmosphere()
    .then((mod) => {
      if (!pendingApplyArgs) return;
      const latest = pendingApplyArgs;
      pendingApplyArgs = null;
      return mod.applyAtmosphere(...latest);
    })
    .catch((err) => {
      pendingApplyArgs = null;
      console.warn("Atmosphere shader skipped:", err);
    });
}

/** Pauses or resumes the atmospheric shader loop without eagerly loading `atmosphereFx.js` on Plain themes. */
export function setAtmosphereZeroWattPaused(paused = false) {
  zeroWattPaused = Boolean(paused);
  if (typeof document !== "undefined" && document.documentElement) {
    if (zeroWattPaused)
      document.documentElement.dataset.zeroWattPaused = "true";
    else delete document.documentElement.dataset.zeroWattPaused;
  }
  if (loadedMod) return loadedMod.setAtmosphereZeroWattPaused(zeroWattPaused);
  return zeroWattPaused;
}

export function isAtmosphereZeroWattPaused() {
  if (loadedMod) return loadedMod.isAtmosphereZeroWattPaused();
  return Boolean(
    zeroWattPaused ||
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.zeroWattPaused === "true"),
  );
}

/** Triggers a reactive surge across active atmospheric layers, or no-ops when `atmosphereFx.js` is not loaded. */
export function triggerReactiveImpulse(boost = 1.15) {
  if (loadedMod) return loadedMod.triggerReactiveImpulse(boost);
  return 0;
}

/** Returns the sanitized list of user-saved custom atmospheric presets without loading `atmosphereFx.js`. */
export function savedAtmospherePresets() {
  if (loadedMod) return loadedMod.savedAtmospherePresets();
  const raw = state.settings?.atmospherePresets;
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const name =
      typeof item.name === "string" ? item.name.trim().slice(0, 48) : "";
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const effect = normalizeBootAtmosphereSpec(
      typeof item.effect === "string" ? item.effect : "none",
    );
    const intensity = Math.max(
      10,
      Math.min(100, Math.round(Number(item.intensity) || 60)),
    );
    const tier =
      typeof item.tier === "string" && VALID_TIERS.has(item.tier)
        ? item.tier
        : "auto";
    const reactive =
      typeof item.reactive === "string" &&
      VALID_REACTIVE_MODES.has(item.reactive)
        ? item.reactive
        : "off";
    const layerMods =
      item.layerMods && typeof item.layerMods === "object"
        ? item.layerMods
        : undefined;
    out.push(
      layerMods
        ? { name, effect, intensity, tier, reactive, layerMods }
        : { name, effect, intensity, tier, reactive },
    );
  }
  return out;
}

/** Rapidly cycles to the next or previous atmospheric effect, loading `atmosphereFx.js` on demand. */
export async function cycleAtmosphere(direction = 1, opts = {}) {
  const mod = await ensureAtmosphere();
  return mod.cycleAtmosphere(direction, opts);
}

on("theme-changed", () => {
  if (loadedMod) return;
  const next = effectiveAtmosphere();
  if (next && next !== "none") applyAtmosphere(next);
});

on("atmosphere-picker", () => {
  if (loadedMod || pendingPicker) return;
  pendingPicker = true;
  ensureAtmosphere()
    .then((mod) => {
      pendingPicker = false;
      return mod.showAtmosphereDialog();
    })
    .catch((err) => {
      pendingPicker = false;
      console.warn("Atmosphere dialog skipped:", err);
    });
});
