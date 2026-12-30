// Atmospheric weather, shader, and particle effects engine for the File Manager:
// Supports 110 options ("none" + 109 live procedural effects) across Low Graphics, Medium Graphics,
// and High-End / Modern ARM Ultra tiers, plus real-time Multi-Effect Layer Mixing (up to 4 simultaneous effects).
// Uses pre-rendered offscreen volumetric sprites and multi-tone harmonic theme palettes so every single effect
// and multi-layer combination looks modern, cinematic, and cohesive with the active theme at high frame rates.
import { h } from "./dom.js";
import { saveSettings } from "./nav.js";
import { on, state } from "./state.js";
import {
  ATMOSPHERE_BY_ID,
  ATMOSPHERE_CATEGORIES,
  ATMOSPHERE_IDS,
  ATMOSPHERE_MIX_PRESETS,
  ATMOSPHERE_OPTIONS,
  MAX_ATMOSPHERE_LAYERS,
  formatAtmosphereLabel,
  normalizeAtmosphereSpec,
  parseAtmosphereIds,
} from "./atmosphereCatalog.js";

export {
  ATMOSPHERE_BY_ID,
  ATMOSPHERE_CATEGORIES,
  ATMOSPHERE_IDS,
  ATMOSPHERE_MIX_PRESETS,
  ATMOSPHERE_OPTIONS,
  MAX_ATMOSPHERE_LAYERS,
  formatAtmosphereLabel,
  normalizeAtmosphereSpec,
  parseAtmosphereIds,
};

export const HARDWARE_TIERS = [
  {
    id: "auto",
    label: "Auto-detect",
    badge: "Smart",
    desc: "Automatically selects Low, Medium, High-End or Modern ARM Ultra based on your CPU/GPU cores and display.",
  },
  {
    id: "low",
    label: "Low Graphics",
    badge: "Eco · Integrated GPU",
    desc: "Lightweight particle budget, 1x resolution and zero blur overhead for older or battery-powered computers.",
  },
  {
    id: "medium",
    label: "Medium Graphics",
    badge: "Balanced · 60 FPS",
    desc: "Full weather and particle simulation with soft volumetric sprites and surface splash ripples.",
  },
  {
    id: "high",
    label: "High-End Graphics",
    badge: "Dedicated GPU",
    desc: "High particle density, volumetric depth layers, screen-space glow and interactive cursor wake.",
  },
  {
    id: "ultra",
    label: "Modern ARM / Ultra",
    badge: "Apple Silicon · ARM64 · Out of This World",
    desc: "Multi-layer parallax depth, volumetric bokeh sprites, cursor vortex physics and harmonic theme shaders.",
  },
  {
    id: "extreme",
    label: "M4 Max / Extreme Uncapped",
    badge: "120Hz ProMotion · 3.2x Debris & Physics",
    desc: "Uncapped 120Hz ProMotion frame pacing, 3.2x 3D-tumbling storm debris density, multi-vortex turbulence, and high-DPI Retina canvas resolution.",
  },
];

export const ATMOSPHERE_SECTIONS = [
  {
    tier: "low",
    title: "Low Graphics — Lightweight & Battery Friendly",
    subtitle:
      "Engineered for integrated graphics and low power consumption while keeping a crisp, modern ambient vibe.",
    badge: "Eco Tier · 40 Effects",
  },
  {
    tier: "medium",
    title: "Medium Graphics — Volumetric Weather, High-Voltage & Particles",
    subtitle:
      "Multi-depth weather, Jacob’s Ladder arcs, Nikola plasma globes, Cherenkov cores, silk mist layers and glyph streams.",
    badge: "Balanced Tier · 55 Effects",
  },
  {
    tier: "ultra",
    title:
      "High-End & Modern ARM / M4 Max — Extreme Debris Storms, Sci-Fi Physics & Year 2126",
    subtitle:
      "Unleashes unified-memory ARM64 / M4 Apple Silicon and high-end GPUs with EF5 debris tornadoes (leaves, flying papers, roof tin, twigs & sparks), Category 5 hurricanes, Tesla coils, Tokamak fusion, and Year-2126 4D/11D hyper-dimensional projections.",
    badge: "ARM64 / M4 Extreme Tier · 99 Effects",
  },
];

export const REACTIVE_MODES = [
  {
    id: "off",
    label: "Steady",
    badge: "Constant",
    desc: "Smooth, steady atmospheric and physics simulation speed.",
  },
  {
    id: "activity",
    label: "⚡ Typing & Cursor Velocity",
    badge: "Interactive Surge",
    desc: "Tesla arcs, Tokamak plasma, and storm debris surge dynamically as you type, click, or sweep the cursor.",
  },
  {
    id: "telemetry",
    label: "📊 System Telemetry Pulse",
    badge: "Harmonic Load",
    desc: "Modulates arc branching, wind-gust cadence, and glow with real-time system telemetry harmonics.",
  },
  {
    id: "audio",
    label: "🎵 Audio & Synth Beat",
    badge: "Rhythmic",
    desc: "Pulses high-voltage arcs, storm lightning, ferrofluid spikes, and aurora waves to rhythmic bass and synth harmonics.",
  },
];

const VALID_TIERS = new Set(HARDWARE_TIERS.map((t) => t.id));
const VALID_REACTIVE_MODES = new Set(REACTIVE_MODES.map((m) => m.id));
const DEFAULT_GLYPHS =
  "0123456789ABCDEFZ<>:+*=-ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ";

export const TIER_PROFILES = {
  low: {
    density: 0.55,
    dpr: 1,
    bloom: false,
    interactive: false,
    lightning: false,
    ribbons: 2,
    frameIntervalMs: 15,
  },
  medium: {
    density: 0.9,
    dpr: 1,
    bloom: true,
    interactive: true,
    lightning: true,
    ribbons: 3,
    frameIntervalMs: 14,
  },
  high: {
    density: 1.15,
    dpr: 1,
    bloom: true,
    interactive: true,
    lightning: true,
    ribbons: 4,
    frameIntervalMs: 14,
  },
  ultra: {
    density: 1.55,
    dpr: 1,
    bloom: true,
    interactive: true,
    lightning: true,
    ribbons: 5,
    frameIntervalMs: 12,
  },
  extreme: {
    density: 3.2,
    dpr: 2,
    bloom: true,
    interactive: true,
    lightning: true,
    ribbons: 8,
    frameIntervalMs: 8,
  },
};

/** Natural back-to-front rendering order when mixing multiple effects simultaneously. */
const ENGINE_DEPTH_ORDER = {
  grid: 1,
  nebula: 2,
  aurora: 3,
  waves: 4,
  beams: 5,
  portal: 6,
  radar: 7,
  physics: 8,
  future2126: 9,
  stars: 10,
  mist: 11,
  network: 12,
  geometry: 13,
  dna: 14,
  circuit: 15,
  tesla: 16,
  weather_storm: 17,
  precip: 18,
  snow: 19,
  ember: 20,
  orbs: 21,
  glyph: 22,
};

const MAX_CANVAS_W = 1120;
const MAX_CANVAS_H = 700;
const FRAME_INTERVAL_MS = 14;

let rafId = 0;
let activeEffect = "none";
let activeLayers = [];
let activeLayerMods = {};
let activeIntensity = 60;
let activeTier = "medium";
let activeReactiveMode = "off";
let reactiveImpulse = 0;
let frameTick = 0;
let lastFrameAt = 0;
let scrollPauseUntil = 0;
let resizeBound = false;
let cachedColors = {
  isDark: true,
  accent: [110, 168, 255],
  secondary: [188, 120, 255],
  tertiary: [72, 228, 210],
  highlight: [235, 246, 255],
};
let spriteBank = null;
let lastSpriteColorKey = "";
const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };

/** Detects the machine's graphics tier (`"low" | "medium" | "high" | "ultra"`), recognizing Apple Silicon, Windows DirectX 12 / ARM64 (Parallels M4 Pro), and Linux / VM systems. */
export function detectHardwareTier(navOverride, winOverride) {
  try {
    const nav =
      navOverride || (typeof navigator !== "undefined" ? navigator : {});
    const win = winOverride || (typeof window !== "undefined" ? window : {});
    const cores = Number(nav.hardwareConcurrency) || 4;
    const mem = Number(nav.deviceMemory) || 0;
    const dpr = Number(win.devicePixelRatio) || 1;
    const rawUa =
      `${nav.userAgent || ""} ${nav.platform || ""} ${nav.userAgentData?.architecture || ""} ${nav.userAgentData?.platform || ""}`.toLowerCase();
    const ua = rawUa.replace(/like\s+android/g, "");
    const isLinux =
      /\blinux\b|\bx11\b|\bwayland\b|\bubuntu\b/.test(ua) &&
      !/\bandroid\b/.test(ua);
    const isWindows = !isLinux && /\bwin(?:dows|32|64|nt)\b/.test(ua);
    const isMac = !isLinux && !isWindows && /\bmac(?:intosh|\s*os)\b/.test(ua);
    const isAppleSilicon =
      isMac &&
      (/arm|aarch64|apple\s*m[1-9]|apple\s*gpu/.test(ua) ||
        (dpr >= 2 && cores >= 6));
    if (isAppleSilicon && cores >= 6) return "ultra";
    if (isWindows) {
      if (cores <= 2) return "low";
      if (cores <= 4) return "medium";
      // Windows 11 ARM64 (e.g., Apple Silicon M4 Pro 48GB RAM / Parallels Desktop / Snapdragon X)
      // and Windows x64 DirectX 12 target "high" (60 FPS locked, 1.0x density) by default to avoid
      // multi-layer canvas overdraw & WDDM compositor readback stalls on 3-layer Holiday themes.
      return "high";
    }
    if (isLinux) {
      if (cores <= 2) return "low";
      if (cores <= 6) return "medium";
      return dpr >= 2 && cores >= 12 ? "ultra" : "high";
    }
    if (cores >= 12 || (cores >= 8 && dpr >= 2 && mem >= 8)) return "ultra";
    if (cores >= 6 || mem >= 8) return "high";
    if (cores >= 4) return "medium";
    return "low";
  } catch {
    return "medium";
  }
}

export function effectiveAtmosphereTier() {
  const raw = state.settings?.atmosphereTier;
  if (typeof raw === "string" && VALID_TIERS.has(raw) && raw !== "auto")
    return raw;
  return detectHardwareTier();
}

export function effectiveAtmosphereReactive() {
  const raw = state.settings?.atmosphereReactive;
  return typeof raw === "string" && VALID_REACTIVE_MODES.has(raw) ? raw : "off";
}

/** Triggers an immediate high-voltage / physics surge across all active atmospheric layers. */
export function triggerReactiveImpulse(boost = 1.15) {
  reactiveImpulse = Math.min(
    2.0,
    Math.max(reactiveImpulse, Number(boost) || 1.15),
  );
  if (typeof document !== "undefined") {
    document.documentElement.dataset.atmosphereSurge = "true";
  }
  if (activeEffect !== "none") drawFrame();
  return reactiveImpulse;
}

/** Computes the current real-time reactive multiplier for particle & plasma energy. */
export function computeReactiveMultiplier(tick = frameTick) {
  reactiveImpulse *= 0.92;
  if (reactiveImpulse < 0.01) reactiveImpulse = 0;
  let mod = 1.0 + reactiveImpulse * 0.65;
  if (activeReactiveMode === "activity") {
    const speed = Math.min(40, Math.hypot(pointer.vx, pointer.vy));
    mod += (speed / 40) * 0.45;
  } else if (activeReactiveMode === "telemetry") {
    mod += 0.22 + 0.2 * Math.sin(tick * 0.08) + 0.12 * Math.cos(tick * 0.21);
  } else if (activeReactiveMode === "audio") {
    const beat = Math.pow(Math.max(0, Math.sin(tick * 0.19)), 4);
    const sub = 0.5 + 0.5 * Math.sin(tick * 0.05);
    mod += beat * 0.55 + sub * 0.18;
  }
  return Math.min(2.2, Math.max(0.5, mod));
}

function parseColorRgb(raw, fallback = null) {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  const s = raw.trim();
  const hex = s.replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(hex)) {
    return [
      parseInt(hex[0] + hex[0], 16),
      parseInt(hex[1] + hex[1], 16),
      parseInt(hex[2] + hex[2], 16),
    ];
  }
  if (/^[0-9a-f]{6}$/i.test(hex)) {
    const n = parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgbMatch = s.match(/rgba?\(\s*(\d+)\s*[, ]\s*(\d+)\s*[, ]\s*(\d+)/i);
  if (rgbMatch) {
    return [
      Math.min(255, Number(rgbMatch[1]) || 0),
      Math.min(255, Number(rgbMatch[2]) || 0),
      Math.min(255, Number(rgbMatch[3]) || 0),
    ];
  }
  return fallback;
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  let h = 0,
    s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToRgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function shiftHarmony(rgb, hueDelta, minSat = 0.65, targetLight = 0.62) {
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  return hslToRgb(
    h + hueDelta,
    Math.max(minSat, Math.min(0.95, s * 1.15)),
    Math.max(0.42, Math.min(0.76, (l + targetLight) / 2)),
  );
}
const parseCssRgb = parseColorRgb;
const shiftHueRgb = shiftHarmony;

function colorDist(a, b) {
  if (!a || !b) return 0;
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

/** Pre-renders reusable offscreen radial bokeh, volumetric cloud, and diffraction star-flare sprites for zero-cost GPU blitting. */
function buildSpriteBank(colors) {
  if (typeof document === "undefined") return null;
  if (
    typeof navigator !== "undefined" &&
    /jsdom/i.test(navigator.userAgent || "")
  )
    return null;
  const makeCanvas = (size) => {
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    let ctx = null;
    try {
      ctx = c.getContext("2d");
    } catch {
      return null;
    }
    return ctx ? { c, ctx, size } : null;
  };

  const makeBokehOrb = (rgb, coreRgb = [255, 255, 255]) => {
    const item = makeCanvas(96);
    if (!item) return null;
    const { c, ctx, size } = item;
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(
      0,
      `rgba(${coreRgb[0]}, ${coreRgb[1]}, ${coreRgb[2]}, 0.98)`,
    );
    g.addColorStop(0.16, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.86)`);
    g.addColorStop(0.42, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.34)`);
    g.addColorStop(0.72, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.08)`);
    g.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  };

  const makeVolumetricCloud = (rgb) => {
    const item = makeCanvas(128);
    if (!item) return null;
    const { c, ctx, size } = item;
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.55)`);
    g.addColorStop(0.32, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.32)`);
    g.addColorStop(0.64, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.1)`);
    g.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return c;
  };

  const makeStarFlare = (rgb) => {
    const item = makeCanvas(96);
    if (!item) return null;
    const { c, ctx, size } = item;
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r * 0.75);
    g.addColorStop(0, "rgba(255, 255, 255, 0.98)");
    g.addColorStop(0.2, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.65)`);
    g.addColorStop(0.55, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.12)`);
    g.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(r, r);
    for (let rot = 0; rot < 2; rot++) {
      const spike = ctx.createLinearGradient(-r, 0, r, 0);
      spike.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
      spike.addColorStop(0.38, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.35)`);
      spike.addColorStop(0.5, "rgba(255, 255, 255, 0.95)");
      spike.addColorStop(0.62, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.35)`);
      spike.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
      ctx.fillStyle = spike;
      ctx.fillRect(-r, -1.2, size, 2.4);
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();
    return c;
  };

  const warmEmber = [
    Math.min(255, Math.round(colors.accent[0] * 0.35 + 255 * 0.65)),
    Math.min(255, Math.round(colors.accent[1] * 0.3 + 140 * 0.7)),
    Math.min(255, Math.round(colors.accent[2] * 0.2 + 45 * 0.8)),
  ];
  const mistTone = colors.isDark
    ? [
        Math.round((colors.accent[0] + 195) / 2),
        Math.round((colors.accent[1] + 210) / 2),
        Math.round((colors.accent[2] + 230) / 2),
      ]
    : [
        Math.round((colors.accent[0] + 120) / 2),
        Math.round((colors.accent[1] + 135) / 2),
        Math.round((colors.accent[2] + 155) / 2),
      ];

  return {
    orbPrimary: makeBokehOrb(colors.accent, colors.highlight),
    orbSecondary: makeBokehOrb(colors.secondary, colors.highlight),
    orbTertiary: makeBokehOrb(colors.tertiary, colors.highlight),
    orbWarm: makeBokehOrb(warmEmber, [255, 248, 220]),
    orbSnow: makeBokehOrb(
      colors.isDark ? [230, 242, 255] : [115, 145, 185],
      [255, 255, 255],
    ),
    cloudPrimary: makeVolumetricCloud(colors.accent),
    cloudSecondary: makeVolumetricCloud(colors.secondary),
    cloudMist: makeVolumetricCloud(mistTone),
    starPrimary: makeStarFlare(colors.accent),
    starSecondary: makeStarFlare(colors.secondary),
  };
}

function refreshThemeColors(needSprites = activeEffect !== "none") {
  const root = document.documentElement;
  const fxStyleText =
    document.getElementById("fm-theme-effects")?.textContent || "";
  const fromFxCss = (name) => {
    if (!fxStyleText) return "";
    const m = fxStyleText.match(new RegExp(`${name}\\s*:\\s*([^;\\}]+)`, "i"));
    return m ? m[1].trim() : "";
  };
  let cs = null;
  const get = (name) => {
    const inlineVal = root.style.getPropertyValue(name)?.trim();
    if (inlineVal) return inlineVal;
    const fxVal = fromFxCss(name);
    if (fxVal) return fxVal;
    if (!cs && typeof getComputedStyle === "function")
      cs = getComputedStyle(root);
    return cs?.getPropertyValue(name)?.trim() || "";
  };
  const bgRgb = parseColorRgb(get("--bg"), null);
  const isDark = bgRgb
    ? 0.299 * bgRgb[0] + 0.587 * bgRgb[1] + 0.114 * bgRgb[2] < 140
    : root.dataset.theme !== "light";

  const accent = parseColorRgb(
    get("--fx-glow-color") || get("--accent"),
    isDark ? [110, 168, 255] : [37, 99, 235],
  );
  const rawSecondary = parseColorRgb(
    get("--fx-glow-color-2") || get("--link") || get("--selected"),
    null,
  );
  const secondary =
    rawSecondary && colorDist(accent, rawSecondary) > 45
      ? rawSecondary
      : shiftHarmony(accent, 52, 0.72, isDark ? 0.64 : 0.52);
  const tertiary = shiftHarmony(accent, -46, 0.68, isDark ? 0.66 : 0.54);
  const highlight = [
    Math.min(255, Math.round(accent[0] * 0.28 + 255 * 0.72)),
    Math.min(255, Math.round(accent[1] * 0.28 + 255 * 0.72)),
    Math.min(255, Math.round(accent[2] * 0.28 + 255 * 0.72)),
  ];

  cachedColors = { isDark, accent, secondary, tertiary, highlight };
  const c1 = `rgb(${accent[0]}, ${accent[1]}, ${accent[2]})`;
  const c2 = `rgb(${secondary[0]}, ${secondary[1]}, ${secondary[2]})`;
  const c3 = `rgb(${tertiary[0]}, ${tertiary[1]}, ${tertiary[2]})`;
  root.style.setProperty("--fm-atmo-c1", c1);
  root.style.setProperty("--fm-atmo-c2", c2);
  root.style.setProperty("--fm-atmo-c3", c3);
  if (needSprites) {
    const colorKey = `${isDark ? 1 : 0}|${c1}|${c2}|${c3}`;
    if (!spriteBank || lastSpriteColorKey !== colorKey) {
      lastSpriteColorKey = colorKey;
      spriteBank = buildSpriteBank(cachedColors);
    }
  }
  return cachedColors;
}

function reducedMotion() {
  try {
    return (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  } catch {
    return false;
  }
}

/** Resolves the active atmosphere effect or multi-effect combo from settings or the current theme's `data-fx-atmosphere`. */
export function effectiveAtmosphere() {
  if (state.settings?.themeFxOff || state.settings?.folderFxOnly) return "none";
  if (
    typeof document !== "undefined" &&
    document.documentElement?.dataset?.folderFxOnly === "true"
  )
    return "none";
  const fromSettings = normalizeAtmosphereSpec(state.settings?.atmosphere);
  if (fromSettings && fromSettings !== "none") return fromSettings;
  const fromTheme = normalizeAtmosphereSpec(
    document.documentElement.getAttribute("data-fx-atmosphere"),
  );
  if (fromTheme && fromTheme !== "none") return fromTheme;
  return "none";
}

export function effectiveAtmosphereIntensity() {
  const raw = state.settings?.atmosphereIntensity;
  return typeof raw === "number" && Number.isFinite(raw)
    ? Math.min(100, Math.max(10, Math.round(raw)))
    : 60;
}

function stopLoop() {
  if (rafId && typeof cancelAnimationFrame === "function")
    cancelAnimationFrame(rafId);
  rafId = 0;
}

function ensureLayer() {
  let layer = document.getElementById("fm-atmosphere-layer");
  if (!layer) {
    const veil = h(
      "div",
      { class: "fm-atmosphere-veil" },
      h("div", { class: "fm-smoke-plume fm-smoke-plume-1" }),
      h("div", { class: "fm-smoke-plume fm-smoke-plume-2" }),
      h("div", { class: "fm-smoke-plume fm-smoke-plume-3" }),
    );
    const canvas = h("canvas", {
      id: "fm-atmosphere-canvas",
      class: "fm-atmosphere-canvas",
    });
    layer = h(
      "div",
      {
        id: "fm-atmosphere-layer",
        class: "fm-atmosphere-layer",
        "aria-hidden": "true",
      },
      veil,
      canvas,
    );
    document.body.append(layer);
  }
  if (!resizeBound && typeof window !== "undefined") {
    resizeBound = true;
    window.addEventListener(
      "resize",
      () => {
        if (activeEffect !== "none") syncCanvasSize();
      },
      { passive: true },
    );
    window.addEventListener(
      "pointermove",
      (e) => {
        if (activeEffect === "none") return;
        const w = Math.max(320, window.innerWidth || 1280);
        const h = Math.max(240, window.innerHeight || 800);
        const sx = Math.min(MAX_CANVAS_W, w) / w;
        const sy = Math.min(MAX_CANVAS_H, h) / h;
        const nx = e.clientX * sx;
        const ny = e.clientY * sy;
        pointer.vx = nx - pointer.x;
        pointer.vy = ny - pointer.y;
        pointer.x = nx;
        pointer.y = ny;
        pointer.active = true;
      },
      { passive: true },
    );
    window.addEventListener(
      "pointerdown",
      () => {
        if (activeEffect !== "none" && activeReactiveMode === "activity") {
          reactiveImpulse = Math.min(2.0, reactiveImpulse + 0.35);
        }
      },
      { passive: true },
    );
    window.addEventListener(
      "keydown",
      () => {
        if (activeEffect !== "none" && activeReactiveMode === "activity") {
          reactiveImpulse = Math.min(2.0, reactiveImpulse + 0.16);
        }
      },
      { passive: true },
    );
    document.addEventListener(
      "scroll",
      () => {
        if (activeEffect !== "none") scrollPauseUntil = performance.now() + 120;
      },
      { capture: true, passive: true },
    );
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopLoop();
      else if (activeEffect !== "none" && !reducedMotion()) startLoop();
    });
  }
  return layer;
}

function syncCanvasSize() {
  const canvas = document.getElementById("fm-atmosphere-canvas");
  if (!canvas) return { w: 1120, h: 700, dpr: 1 };
  const platform =
    typeof document !== "undefined"
      ? document.documentElement?.dataset?.platform || ""
      : "";
  const isLinux = platform === "linux";
  const isWindows = platform === "windows";
  const dprScale = 1;
  const maxW = isLinux ? 960 : isWindows ? 1024 : MAX_CANVAS_W;
  const maxH = isLinux ? 600 : isWindows ? 640 : MAX_CANVAS_H;
  const rawW = Math.max(
    320,
    Math.round((window.innerWidth || 1280) * dprScale),
  );
  const rawH = Math.max(
    240,
    Math.round((window.innerHeight || 800) * dprScale),
  );
  const w = Math.min(maxW, rawW);
  const h = Math.min(maxH, rawH);
  const cv = /** @type {HTMLCanvasElement} */ (canvas);
  if (cv.width !== w) cv.width = w;
  if (cv.height !== h) cv.height = h;
  return { w, h, dpr: dprScale };
}

/** @type {any} */
let loadedShaders = null;
/** @type {Promise<any> | null} */
let shadersPromise = null;
let applyGen = 0;

const shaderRuntime = {
  get frameTick() {
    return frameTick;
  },
  set frameTick(v) {
    frameTick = v;
  },
  get cachedColors() {
    return cachedColors;
  },
  get spriteBank() {
    return spriteBank;
  },
  get activeLayerMods() {
    return activeLayerMods;
  },
  get activeTier() {
    return activeTier;
  },
  pointer,
  applyPointerForce,
  DEFAULT_GLYPHS,
  shiftHarmony,
  parseColorRgb,
};

function ensureShaders() {
  if (loadedShaders) return Promise.resolve(loadedShaders);
  if (!shadersPromise) {
    shadersPromise = import("./atmosphereShaders.js")
      .then((mod) => {
        loadedShaders = mod.createAtmosphereShaders(shaderRuntime);
        return loadedShaders;
      })
      .catch((err) => {
        shadersPromise = null;
        throw err;
      });
  }
  return shadersPromise;
}

function seedAllLayers(layerIds, w, h, scale) {
  const profile = TIER_PROFILES[activeTier] || TIER_PROFILES.medium;
  const platform =
    typeof document !== "undefined"
      ? document.documentElement?.dataset?.platform || ""
      : "";
  const multiExp = platform === "windows" || platform === "linux" ? 0.85 : 0.5;
  const multiBalance =
    layerIds.length > 1 ? 1 / Math.pow(layerIds.length, multiExp) : 1;
  const baseDensity = scale * profile.density * multiBalance;
  const defs = layerIds
    .map((id) => ATMOSPHERE_BY_ID.get(id))
    .filter((opt) => opt && opt.engine !== "none")
    .sort(
      (a, b) =>
        (ENGINE_DEPTH_ORDER[a.engine] || 50) -
        (ENGINE_DEPTH_ORDER[b.engine] || 50),
    );
  activeLayers = loadedShaders
    ? defs.map((opt) => loadedShaders.seedSingleLayer(opt, w, h, baseDensity))
    : [];
}

function applyPointerForce(p, strength = 1.2) {
  if (!pointer.active) return;
  const dx = p.x - pointer.x;
  const dy = p.y - pointer.y;
  const distSq = dx * dx + dy * dy;
  if (distSq > 0 && distSq < 170 * 170) {
    const dist = Math.sqrt(distSq);
    const pull = (1 - dist / 170) * strength;
    p.x += (dx / dist) * pull + pointer.vx * 0.045;
    p.y += (dy / dist) * pull + pointer.vy * 0.045;
  }
}

function drawFrame(tickStep = 1) {
  if (
    typeof navigator !== "undefined" &&
    /jsdom/i.test(navigator.userAgent || "")
  )
    return false;
  const canvas =
    /** @type {(HTMLCanvasElement & { _fmCtx2d?: CanvasRenderingContext2D | null }) | null} */ (
      document.getElementById("fm-atmosphere-canvas")
    );
  if (!canvas || typeof canvas.getContext !== "function") return false;
  let ctx = canvas._fmCtx2d || null;
  if (!ctx) {
    try {
      ctx = canvas.getContext("2d");
      if (ctx) canvas._fmCtx2d = ctx;
    } catch {
      return false;
    }
  }
  if (!ctx) return false;
  frameTick += tickStep;
  const profile = TIER_PROFILES[activeTier] || TIER_PROFILES.medium;
  const w = canvas.width;
  const h = canvas.height;
  const reactiveMul = computeReactiveMultiplier(frameTick);
  const scale = (activeIntensity / 60) * reactiveMul;
  const { isDark } = cachedColors;
  const platform =
    typeof document !== "undefined"
      ? document.documentElement?.dataset?.platform || ""
      : "";
  const allowScreenBlend =
    isDark && profile.bloom && platform !== "windows" && platform !== "linux";

  ctx.clearRect(0, 0, w, h);
  ctx.globalCompositeOperation = allowScreenBlend ? "screen" : "source-over";

  if (!loadedShaders) return false;
  for (const layer of activeLayers) {
    loadedShaders.drawSingleLayer(ctx, layer, w, h, scale, profile);
  }

  ctx.globalCompositeOperation = "source-over";
  return true;
}

let zeroWattPaused = false;

/** Pauses or resumes the 120Hz atmospheric shader loop when the Smart Zero-Watt Governor detects an unfocused/minimized window or Eco Saver mode. */
export function setAtmosphereZeroWattPaused(paused = false) {
  zeroWattPaused = Boolean(paused);
  if (typeof document !== "undefined" && document.documentElement) {
    if (zeroWattPaused)
      document.documentElement.dataset.zeroWattPaused = "true";
    else delete document.documentElement.dataset.zeroWattPaused;
  }
  if (zeroWattPaused) {
    stopLoop();
  } else if (activeEffect !== "none" && activeLayers.length) {
    startLoop();
  }
  return zeroWattPaused;
}

export function isAtmosphereZeroWattPaused() {
  return Boolean(
    zeroWattPaused ||
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.zeroWattPaused === "true"),
  );
}

function startLoop() {
  stopLoop();
  if (activeEffect === "none" || !activeLayers.length) return;
  if (isAtmosphereZeroWattPaused()) return;
  if (!drawFrame(1) || reducedMotion()) return;
  const tick = (now = 0) => {
    if (
      activeEffect === "none" ||
      document.hidden ||
      isAtmosphereZeroWattPaused()
    ) {
      rafId = 0;
      return;
    }
    const profile = TIER_PROFILES[activeTier] || TIER_PROFILES.medium;
    const minInterval = profile.frameIntervalMs || FRAME_INTERVAL_MS;
    const elapsed = lastFrameAt ? now - lastFrameAt : 16.67;
    if (now >= scrollPauseUntil && (!lastFrameAt || elapsed >= minInterval)) {
      lastFrameAt = now;
      const step =
        elapsed > 24 && elapsed < 200
          ? Math.min(3, Math.max(1, Math.round(elapsed / 16.667)))
          : 1;
      if (!drawFrame(step)) {
        rafId = 0;
        return;
      }
    }
    if (typeof requestAnimationFrame === "function")
      rafId = requestAnimationFrame(tick);
  };
  if (typeof requestAnimationFrame === "function")
    rafId = requestAnimationFrame(tick);
}

/** Applies the chosen atmospheric effect (or `+`-combined multi-effect mix), graphics hardware tier, reactive physics mode, and per-layer modifiers. */
export function applyAtmosphere(
  overrideEffect,
  overrideIntensity,
  overrideTier,
  overrideReactive,
  overrideLayerMods,
) {
  const folderOnly =
    Boolean(state.settings?.folderFxOnly) ||
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.folderFxOnly === "true");
  const effect = folderOnly
    ? "none"
    : overrideEffect !== undefined
      ? normalizeAtmosphereSpec(overrideEffect)
      : effectiveAtmosphere();
  const layerIds = parseAtmosphereIds(effect);
  const intensity =
    overrideIntensity !== undefined
      ? Math.min(100, Math.max(10, Math.round(Number(overrideIntensity) || 60)))
      : effectiveAtmosphereIntensity();
  const rawTier =
    overrideTier !== undefined && VALID_TIERS.has(overrideTier)
      ? overrideTier
      : state.settings?.atmosphereTier || "auto";
  const resolvedTier = rawTier === "auto" ? effectiveAtmosphereTier() : rawTier;
  const resolvedReactive =
    overrideReactive !== undefined && VALID_REACTIVE_MODES.has(overrideReactive)
      ? overrideReactive
      : effectiveAtmosphereReactive();

  activeEffect = layerIds.length ? layerIds.join("+") : "none";
  activeIntensity = intensity;
  activeTier = TIER_PROFILES[resolvedTier] ? resolvedTier : "medium";
  activeReactiveMode = resolvedReactive;
  activeLayerMods =
    overrideLayerMods !== undefined
      ? overrideLayerMods && typeof overrideLayerMods === "object"
        ? overrideLayerMods
        : {}
      : state.settings?.atmosphereLayerMods &&
          typeof state.settings.atmosphereLayerMods === "object"
        ? state.settings.atmosphereLayerMods
        : {};
  const root = document.documentElement;

  refreshThemeColors(activeEffect !== "none");

  if (activeEffect === "none") {
    stopLoop();
    activeLayers = [];
    delete root.dataset.atmosphere;
    delete root.dataset.atmosphereTier;
    delete root.dataset.atmosphereLayers;
    delete root.dataset.atmosphereReactive;
    delete root.dataset.atmosphereSurge;
    root.style.removeProperty("--fm-atmosphere-intensity");
    document.getElementById("fm-atmosphere-layer")?.remove();
    return;
  }

  root.dataset.atmosphere = activeEffect;
  root.dataset.atmosphereTier = activeTier;
  root.dataset.atmosphereLayers = String(layerIds.length);
  root.dataset.atmosphereReactive = activeReactiveMode;
  root.style.setProperty(
    "--fm-atmosphere-intensity",
    String(Math.round((intensity / 100) * 100) / 100),
  );
  const layer = ensureLayer();
  layer.dataset.effect = activeEffect;
  layer.dataset.tier = activeTier;
  layer.dataset.reactive = activeReactiveMode;
  const hasMist = layerIds.some(
    (id) => ATMOSPHERE_BY_ID.get(id)?.engine === "mist",
  );
  if (hasMist) layer.dataset.mist = "true";
  else delete layer.dataset.mist;
  const myGen = ++applyGen;
  const { w, h } = syncCanvasSize();
  if (loadedShaders) {
    seedAllLayers(layerIds, w, h, intensity / 60);
    startLoop();
  } else {
    void ensureShaders()
      .then(() => {
        if (myGen !== applyGen || activeEffect === "none") return;
        const size = syncCanvasSize();
        seedAllLayers(layerIds, size.w, size.h, activeIntensity / 60);
        startLoop();
      })
      .catch((err) => {
        console.warn("Atmosphere shaders failed to load:", err);
      });
  }
}

/** Opens the interactive Atmospheric Special Effects Studio with 194 effects, 6-Layer Mixer with per-layer controls, Signature Mixes, Reactive Physics, and Tier/Animation filtering. */

/** Opens the interactive Atmospheric Special Effects Studio dialog (lazy-loaded on demand). */
export async function showAtmosphereDialog() {
  const { openAtmosphereDialog } = await import("./atmosphereDialog.js");
  return openAtmosphereDialog({
    HARDWARE_TIERS,
    ATMOSPHERE_SECTIONS,
    REACTIVE_MODES,
    VALID_TIERS,
    VALID_REACTIVE_MODES,
    detectHardwareTier,
    effectiveAtmosphereIntensity,
    effectiveAtmosphereReactive,
    refreshThemeColors,
    applyAtmosphere,
    triggerReactiveImpulse,
    savedAtmospherePresets,
    saveCustomAtmospherePreset,
    deleteCustomAtmospherePreset,
    exportAtmospherePresetCode,
    importAtmospherePresetCode,
  });
}

export function savedAtmospherePresets() {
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
    const effect = normalizeAtmosphereSpec(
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

/** Saves or updates a user-named custom atmospheric preset in `state.settings.atmospherePresets` and persists to server. */
/**
 * @param {{
 *   name?: string,
 *   effect?: string,
 *   intensity?: number,
 *   tier?: string,
 *   reactive?: string,
 *   layerMods?: Record<string, any>,
 * }} [preset]
 */
export async function saveCustomAtmospherePreset({
  name,
  effect,
  intensity,
  tier,
  reactive,
  layerMods,
} = {}) {
  const cleanName = typeof name === "string" ? name.trim().slice(0, 48) : "";
  if (!cleanName) return savedAtmospherePresets();
  const entry = {
    name: cleanName,
    effect: normalizeAtmosphereSpec(effect ?? effectiveAtmosphere()),
    intensity: Math.max(
      10,
      Math.min(100, Math.round(Number(intensity ?? activeIntensity) || 60)),
    ),
    tier:
      typeof tier === "string" && VALID_TIERS.has(tier)
        ? tier
        : state.settings?.atmosphereTier || "auto",
    reactive:
      typeof reactive === "string" && VALID_REACTIVE_MODES.has(reactive)
        ? reactive
        : effectiveAtmosphereReactive(),
  };
  if (
    layerMods &&
    typeof layerMods === "object" &&
    Object.keys(layerMods).length > 0
  ) {
    entry.layerMods = JSON.parse(JSON.stringify(layerMods));
  }
  const existing = savedAtmospherePresets().filter(
    (p) => p.name.toLowerCase() !== cleanName.toLowerCase(),
  );
  const next = [entry, ...existing].slice(0, 50);
  if (state.settings) state.settings.atmospherePresets = next;
  await saveSettings({ atmospherePresets: next });
  return next;
}

/** Deletes a user-saved custom atmospheric preset by name and persists to server. */
export async function deleteCustomAtmospherePreset(name) {
  const cleanName = typeof name === "string" ? name.trim().toLowerCase() : "";
  const next = savedAtmospherePresets().filter(
    (p) => p.name.toLowerCase() !== cleanName,
  );
  if (state.settings) state.settings.atmospherePresets = next;
  await saveSettings({ atmospherePresets: next });
  return next;
}

/** Serializes a custom atmospheric preset (including multi-layer mix and per-layer modifiers) into a shareable JSON string. */
/** @param {Record<string, any>} [preset] */
export function exportAtmospherePresetCode(preset = {}) {
  const effect = normalizeAtmosphereSpec(
    preset.effect ?? effectiveAtmosphere(),
  );
  const payload = {
    format: "bun-rad-studio-atmosphere-preset",
    version: 1,
    name: (typeof preset.name === "string" && preset.name.trim()
      ? preset.name.trim()
      : formatAtmosphereLabel(effect)
    ).slice(0, 48),
    effect,
    intensity: Math.max(
      10,
      Math.min(
        100,
        Math.round(Number(preset.intensity ?? activeIntensity) || 60),
      ),
    ),
    tier:
      typeof preset.tier === "string" && VALID_TIERS.has(preset.tier)
        ? preset.tier
        : state.settings?.atmosphereTier || "auto",
    reactive:
      typeof preset.reactive === "string" &&
      VALID_REACTIVE_MODES.has(preset.reactive)
        ? preset.reactive
        : effectiveAtmosphereReactive(),
  };
  if (
    preset.layerMods &&
    typeof preset.layerMods === "object" &&
    Object.keys(preset.layerMods).length > 0
  ) {
    payload.layerMods = preset.layerMods;
  }
  return JSON.stringify(payload);
}

/** Parses, validates, saves, and applies a shareable atmospheric preset JSON string. */
export async function importAtmospherePresetCode(text) {
  if (typeof text !== "string" || !text.trim())
    throw new Error("Paste a preset code first.");
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That text isn't valid preset JSON.");
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    (parsed.format && parsed.format !== "bun-rad-studio-atmosphere-preset")
  ) {
    throw new Error("That JSON isn't a File Manager atmospheric preset.");
  }
  const effect = normalizeAtmosphereSpec(parsed.effect);
  if (!effect || effect === "none") {
    throw new Error("Preset does not contain any valid atmospheric effects.");
  }
  const name = (
    typeof parsed.name === "string" && parsed.name.trim()
      ? parsed.name.trim()
      : formatAtmosphereLabel(effect)
  ).slice(0, 48);
  const intensity = Math.max(
    10,
    Math.min(100, Math.round(Number(parsed.intensity) || 60)),
  );
  const tier =
    typeof parsed.tier === "string" && VALID_TIERS.has(parsed.tier)
      ? parsed.tier
      : "auto";
  const reactive =
    typeof parsed.reactive === "string" &&
    VALID_REACTIVE_MODES.has(parsed.reactive)
      ? parsed.reactive
      : "off";
  const layerMods =
    parsed.layerMods && typeof parsed.layerMods === "object"
      ? parsed.layerMods
      : undefined;
  await saveCustomAtmospherePreset({
    name,
    effect,
    intensity,
    tier,
    reactive,
    layerMods,
  });
  applyAtmosphere(effect, intensity, tier, reactive, layerMods);
  return { name, effect, intensity, tier, reactive, layerMods };
}

/** Rapidly cycles to the next (`direction = 1`) or previous (`direction = -1`) atmospheric effect and persists it. */
export async function cycleAtmosphere(
  direction = 1,
  { category = "all", tier = "all" } = {},
) {
  const pool = ATMOSPHERE_OPTIONS.filter(
    (opt) =>
      (category === "all" || opt.cat === category || opt.id === "none") &&
      (tier === "all" || opt.section === tier),
  );
  if (!pool.length) return null;
  const currentIds = parseAtmosphereIds(effectiveAtmosphere());
  const currentPrimary = currentIds[0] || "none";
  const curIdx = pool.findIndex((o) => o.id === currentPrimary);
  const step = direction >= 0 ? 1 : -1;
  const nextIdx =
    curIdx < 0
      ? step > 0
        ? 0
        : pool.length - 1
      : (curIdx + step + pool.length) % pool.length;
  const chosen = pool[nextIdx];
  if (state.settings) {
    state.settings.atmosphere = chosen.id;
    if (chosen.id !== "none") state.settings.themeFxOff = false;
  }
  applyAtmosphere(chosen.id);
  await saveSettings({
    atmosphere: chosen.id,
    ...(chosen.id !== "none" ? { themeFxOff: false } : {}),
  });
  return chosen;
}

if (typeof window !== "undefined") {
  /** @type {any} */ (window).cycleAtmosphereFx = cycleAtmosphere;
}

on("theme-changed", () => {
  const next = effectiveAtmosphere();
  if (next !== activeEffect) {
    applyAtmosphere();
  } else if (activeEffect !== "none") {
    refreshThemeColors(true);
    drawFrame();
  } else {
    refreshThemeColors(false);
  }
});

on("atmosphere-picker", () => {
  void showAtmosphereDialog();
});
