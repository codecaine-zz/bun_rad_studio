// The theme editor: make your own color theme, or start from any other theme and change it. The whole window shows
// the theme while you edit (the server keeps text and buttons readable), and nothing is kept until you press Save.
import { ApiError, call } from "./api.js";
import { copyToClipboard, flashCopied, readFromClipboard } from "./copyclip.js";
import { confirmBox, openDialog } from "./dialogs.js";
import { debounce, h, iconFor } from "./dom.js";
import { toast } from "./menus.js";
import { saveSettings } from "./nav.js";
import { emit, on, state } from "./state.js";
import { markThemeEditorLoaded } from "./toolCatalog.js";
import {
  applyPalette,
  applyUiImmersionProfiles,
  closeTelemetryPopoutHud,
  COLOR_HARMONY_CHORDS,
  computeColorHarmonyChord,
  downloadThemeFileInBrowser,
  downloadThemePosterCard,
  estimateThemeResourceTelemetry,
  extractPaletteFromPixels,
  forgetThemeList,
  ICON_PACK_OPTIONS,
  paint,
  pasteImportThemesFromClipboard,
  runBulkThemeImportFlow,
  saveThemeFileToFolder,
  startThemePeekCompare,
  stopThemePeekCompare,
  syncSubStudioThemeTokens,
  toggleThemePeekCompare,
  UI_ELEMENT_FX_OPTIONS,
} from "./themes.js";
import {
  ATMOSPHERE_IDS,
  ATMOSPHERE_MIX_PRESETS,
  ATMOSPHERE_OPTIONS,
  formatAtmosphereLabel,
  normalizeAtmosphereSpec,
  parseAtmosphereIds,
} from "./atmosphereCatalog.js";
import { applyAtmosphere } from "./atmosphereFx.js";

const EXPORT_FORMAT = "bun-rad-studio-file-manager-theme";

export const EDITOR_FOCUS_SECTIONS = [
  {
    id: "simple",
    icon: "✨",
    label: "Simple (Apple Guided)",
    shortLabel: "✨ Simple Guided",
    desc: "Streamlined 3-step Apple view: Studio Kit, Core Colors & 1-Click 3D Folder Style.",
  },
  {
    id: "all",
    icon: "📋",
    label: "All Sections",
    shortLabel: "📋 All Sections",
    desc: "Show every section of the Theme Editor in one continuous scrollable view.",
  },
  {
    id: "basics",
    icon: "🏷️",
    label: "1. Basics & Studio Kits",
    shortLabel: "🏷️ 1. Basics & Kits",
    desc: "Theme name, base template, Dark/Light mode, and 1-click Pre-Built Studio Pictures.",
  },
  {
    id: "colors",
    icon: "🎨",
    label: "2. Colors & Contrast",
    shortLabel: "🎨 2. Colors & Contrast",
    desc: "Auto-harmonize palette tools, wallpaper color extractor, 9 color swatches & WCAG contrast.",
  },
  {
    id: "effects",
    icon: "💎",
    label: "3. 3D Folders, Icons & Glass",
    shortLabel: "💎 3. 3D Folders & Glass",
    desc: "1-click Effect Style Presets, 3D Folder Shaders, Custom Icon Packs, Typography & Glass sliders.",
  },
  {
    id: "wizard",
    icon: "🪄",
    label: "4. Special FX Wizard",
    shortLabel: "🪄 4. Special FX Wizard",
    desc: "Guided 4-step tactile object shader, 3D icon pack & multi-layer atmospheric particle combiner.",
  },
  {
    id: "hacker",
    icon: "🛠️",
    label: "5. Hacker Lab & CSS",
    shortLabel: "🛠️ 5. Hacker Lab & CSS",
    desc: "1-click nostalgic Linux/Compiz/CRT mutators, deep CSS variable tokens & custom CSS rules.",
  },
];

/** The colors people can change, with what each one does. `secondary` isn't shown: this window has no use for it. */
const FIELDS = [
  [
    "background",
    "Window background",
    "The main color behind the list of files.",
  ],
  ["card", "Panels", "The toolbar, side panel, menus and dialogs."],
  [
    "text",
    "Text",
    "Names, labels and everything you read. It is adjusted a little if it would be hard to read.",
  ],
  ["accent", "Accent", "Selected items, links and the main buttons."],
  ["border", "Lines", "Borders and dividers."],
  ["danger", "Errors (red)", "Delete buttons and error messages."],
  [
    "warning",
    "Warnings (amber)",
    "Warnings, such as a file that isn't what its name says.",
  ],
  ["success", "Good news (green)", "Free space and finished jobs."],
  ["info", "Notes (blue)", "Hints and information."],
];

const STANDARD = {
  "standard-dark": {
    name: "Standard dark",
    dark: true,
    colors: {
      background: "#16191d",
      card: "#1e2329",
      text: "#e8eaed",
      accent: "#6ea8ff",
      border: "#353c46",
      danger: "#ff8a80",
      warning: "#fbbf24",
      success: "#7ee2a0",
      info: "#38bdf8",
    },
  },
  "standard-light": {
    name: "Standard light",
    dark: false,
    colors: {
      background: "#ffffff",
      card: "#f3f5f8",
      text: "#1b1f24",
      accent: "#0b5cd5",
      border: "#ccd2db",
      danger: "#b42318",
      warning: "#b45309",
      success: "#166534",
      info: "#0369a1",
    },
  },
};

const isHex = (v) => /^#[0-9a-f]{6}$/i.test(v);

function hslToHex(hDeg, sPct, lPct) {
  const h = ((hDeg % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, sPct)) / 100;
  const l = Math.max(0, Math.min(100, lPct)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const hex = (v) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function hexToHsl(hexStr) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hexStr || "").trim());
  if (!m) return { h: 210, s: 80, l: 55 };
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: Math.round(l * 100) };
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/** Generates a full harmonious theme color table from a single accent hex and dark/light flag. */
export function harmonizeFromAccent(accentHex, dark = true) {
  const { h, s } = hexToHsl(accentHex);
  const sat = Math.max(45, s);
  const secHue = (h + 48) % 360;
  if (dark) {
    return {
      background: hslToHex(h, Math.min(34, Math.round(sat * 0.35)), 7),
      card: hslToHex(h, Math.min(36, Math.round(sat * 0.38)), 12),
      text: hslToHex(h, 24, 94),
      accent: isHex(accentHex) ? accentHex.toLowerCase() : hslToHex(h, sat, 62),
      secondary: hslToHex(secHue, Math.max(65, sat), 64),
      border: hslToHex(h, 26, 24),
      danger: "#ff6b81",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    };
  }
  return {
    background: hslToHex(h, 25, 98),
    card: hslToHex(h, 28, 93),
    text: hslToHex(h, 35, 11),
    accent: isHex(accentHex) ? accentHex.toLowerCase() : hslToHex(h, sat, 44),
    secondary: hslToHex(secHue, Math.max(60, sat), 42),
    border: hslToHex(h, 22, 80),
    danger: "#b42318",
    warning: "#b45309",
    success: "#166534",
    info: "#0369a1",
  };
}

export const EDITOR_FX_PRESETS = [
  {
    id: "liquid_glass",
    label: "✨ Tahoe Liquid Glass",
    fx: {
      glass: 0.68,
      blur: 28,
      glow: "bloom",
      radius: "squircle",
      border: "iridescent",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "prism",
      vignette: "subtle",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      uiElementFx: "tahoe_glass_folders",
      iconPackStyle: "macos_tahoe_3d",
      iconGlow: "neon",
    },
  },
  {
    id: "m4_xdr_pro",
    label: "🍎 M4 Space Black XDR",
    fx: {
      glass: 0.56,
      blur: 24,
      glow: "soft",
      radius: "round",
      border: "metal",
      motion: "spring",
      backdropStyle: "oled",
      cursorEffect: "spotlight",
      vignette: "subtle",
      sheen: true,
      noise: true,
      frostedRim: true,
      ambient: true,
      uiElementFx: "xdr_titanium_folders",
      iconPackStyle: "pro_studio_xdr",
      iconGlow: "subtle",
    },
  },
  {
    id: "win11_mica",
    label: "🪟 Win 11 Mica Alt",
    fx: {
      glass: 0.52,
      blur: 26,
      glow: "soft",
      radius: "soft",
      border: "bevel",
      motion: "calm",
      backdropStyle: "mica",
      cursorEffect: "spotlight",
      vignette: "none",
      sheen: false,
      noise: true,
      ambient: true,
      saturation: 1.55,
      uiElementFx: "fluent_mica_folders",
      iconPackStyle: "win11_fluent_pro",
      iconGlow: "subtle",
    },
  },
  {
    id: "win11_acrylic",
    label: "🪟 Win 11 Acrylic",
    fx: {
      glass: 0.62,
      blur: 22,
      glow: "soft",
      radius: "soft",
      border: "gradient",
      motion: "snappy",
      backdropStyle: "acrylic",
      cursorEffect: "ripple",
      grain: "subtle",
      sheen: true,
      noise: true,
      frostedRim: true,
      uiElementFx: "fluent_mica_folders",
      iconPackStyle: "win11_fluent_pro",
      iconGlow: "subtle",
    },
  },
  {
    id: "cyber_hologram",
    label: "🔮 Cyberpunk Hologram",
    fx: {
      glass: 0.58,
      blur: 20,
      glow: "laser",
      radius: "sharp",
      border: "hologram",
      motion: "snappy",
      backdropStyle: "glass",
      cursorEffect: "prism",
      vignette: "cinema",
      scanlines: "subtle",
      chromatic: true,
      prismEdge: true,
      neonPulse: true,
      sheen: true,
      uiElementFx: "holo_glitch",
      iconPackStyle: "neon_cyber",
      iconGlow: "hyper",
    },
  },
  {
    id: "prismatic_crystal",
    label: "💎 Prismatic Crystal",
    fx: {
      glass: 0.65,
      blur: 26,
      glow: "aurora",
      radius: "round",
      border: "iridescent",
      motion: "elastic",
      backdropStyle: "frosted",
      cursorEffect: "prism",
      vignette: "ambient",
      chromatic: true,
      prismEdge: true,
      innerGlow: true,
      frostedRim: true,
      sheen: true,
      uiElementFx: "kaleidoscope_prism",
      iconPackStyle: "liquid_gems",
      iconGlow: "hyper",
    },
  },
  {
    id: "retro_crt",
    label: "📺 Retro CRT Phosphor",
    fx: {
      glass: 0.35,
      blur: 10,
      glow: "ember",
      radius: "soft",
      border: "double",
      motion: "snappy",
      backdropStyle: "oled",
      cursorEffect: "spotlight",
      vignette: "cinema",
      scanlines: "crt",
      grain: "film",
      crtCurve: true,
      innerGlow: true,
      neonPulse: true,
      uiElementFx: "horror_vhs_static",
      iconPackStyle: "nerd_hacker_retro",
      iconGlow: "neon",
    },
  },
  {
    id: "plasma_reactor",
    label: "⚡ Plasma Reactor",
    fx: {
      glass: 0.55,
      blur: 24,
      glow: "plasma",
      radius: "round",
      border: "neon",
      motion: "elastic",
      backdropStyle: "glass",
      cursorEffect: "magnetic",
      vignette: "ambient",
      sheen: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      parallax: true,
      uiElementFx: "tesla_arcs",
      iconPackStyle: "xenotech_2126",
      iconGlow: "hyper",
    },
  },
  {
    id: "velvet_cinema",
    label: "🎬 Velvet Cinema",
    fx: {
      glass: 0.45,
      blur: 20,
      glow: "bloom",
      radius: "round",
      border: "gradient",
      motion: "cinematic",
      backdropStyle: "frosted",
      cursorEffect: "spotlight",
      vignette: "cinema",
      grain: "film",
      ambient: true,
      innerGlow: true,
      uiElementFx: "realworld_mahogany_brass",
      iconPackStyle: "hdr_photo_studio",
      iconGlow: "subtle",
    },
  },
  {
    id: "halftone_zine",
    label: "📰 Halftone Pop Zine",
    fx: {
      glass: 0.25,
      blur: 8,
      glow: "neon",
      radius: "sharp",
      border: "double",
      motion: "snappy",
      backdropStyle: "matte",
      cursorEffect: "magnetic",
      grain: "halftone",
      chromatic: true,
      uiElementFx: "acid_warp",
      iconPackStyle: "nerd_hacker_retro",
      iconGlow: "neon",
    },
  },
  {
    id: "aurora_silk",
    label: "🌌 Aurora Silk",
    fx: {
      glass: 0.6,
      blur: 30,
      glow: "aurora",
      radius: "pill",
      border: "gradient",
      motion: "calm",
      backdropStyle: "liquid",
      cursorEffect: "spotlight",
      vignette: "ambient",
      sheen: true,
      innerGlow: true,
      ambient: true,
      uiElementFx: "tahoe_glass_folders",
      iconPackStyle: "cryo_crystal",
      iconGlow: "neon",
    },
  },
  {
    id: "zen_matte",
    label: "🪨 Zen Matte Studio",
    fx: {
      glass: 0,
      blur: 0,
      glow: "none",
      radius: "soft",
      border: "flat",
      motion: "calm",
      backdropStyle: "matte",
      cursorEffect: "none",
      vignette: "none",
      scanlines: "none",
      grain: "none",
      sheen: false,
      noise: false,
      chromatic: false,
      ambient: false,
      uiElementFx: "tahoe_glass_folders",
      iconPackStyle: "nordic_minimal",
      iconGlow: "off",
    },
  },
  {
    id: "godmode_omega_singularity",
    label: "🌌 God-Mode Omega Singularity",
    fx: {
      glass: 0.72,
      blur: 30,
      glow: "aurora",
      radius: "squircle",
      border: "iridescent",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "prism",
      vignette: "ambient",
      sheen: true,
      chromatic: true,
      prismEdge: true,
      innerGlow: true,
      frostedRim: true,
      neonPulse: true,
      parallax: true,
      ambient: true,
      uiElementFx: "godmode_omega_halo",
      iconPackStyle: "godmode_celestial",
      iconGlow: "hyper",
    },
  },
  {
    id: "godmode_photonic_3099",
    label: "💎 God-Mode 3099 Photonic",
    fx: {
      glass: 0.74,
      blur: 30,
      glow: "bloom",
      radius: "squircle",
      border: "iridescent",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "prism",
      vignette: "subtle",
      sheen: true,
      chromatic: true,
      prismEdge: true,
      innerGlow: true,
      frostedRim: true,
      neonPulse: true,
      parallax: true,
      ambient: true,
      uiElementFx: "godmode_photonic_crystal",
      iconPackStyle: "godmode_photonic",
      iconGlow: "ambient_p3",
    },
  },
  {
    id: "godmode_dyson_matrioshka",
    label: "☀️ God-Mode Matrioshka Dyson",
    fx: {
      glass: 0.64,
      blur: 26,
      glow: "plasma",
      radius: "soft",
      border: "metal",
      motion: "snappy",
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      vignette: "cinema",
      sheen: true,
      noise: true,
      prismEdge: true,
      innerGlow: true,
      frostedRim: true,
      neonPulse: true,
      parallax: true,
      ambient: true,
      uiElementFx: "godmode_dyson_lattice",
      iconPackStyle: "godmode_quantum",
      iconGlow: "xdr_specular",
    },
  },
  {
    id: "godmode_chrono_crystal",
    label: "⏳ God-Mode Chrono-Crystal",
    fx: {
      glass: 0.68,
      blur: 28,
      glow: "aurora",
      radius: "round",
      border: "double",
      motion: "elastic",
      backdropStyle: "frosted",
      cursorEffect: "prism",
      vignette: "ambient",
      sheen: true,
      chromatic: true,
      prismEdge: true,
      innerGlow: true,
      frostedRim: true,
      parallax: true,
      ambient: true,
      uiElementFx: "godmode_chrono_crystal",
      iconPackStyle: "godmode_chrono",
      iconGlow: "xdr_specular",
    },
  },
];

/** 1-Click Theme Hacker Mutators for deep nostalgic Linux/Compiz, Retro Workstation, and Extreme Storm personalization. */
export const THEME_HACK_MUTATORS = [
  {
    id: "compiz_burn",
    label: "🔥 Compiz Burn & Inferno",
    desc: "Classic Linux Compiz Fusion 'Burn' plugin homage: blazing folders & toolbars, molten inferno icons, and volcanic ash lightning.",
    colors: {
      background: "#0b0402",
      card: "#180804",
      text: "#ffefe6",
      accent: "#ff5500",
      secondary: "#ffbb00",
      border: "#4d1a08",
      danger: "#ff3300",
      warning: "#ffaa00",
      success: "#34d399",
      info: "#ff7733",
    },
    dark: true,
    fx: {
      glow: "ember",
      glowColor: "#ff5500",
      glowColor2: "#ffbb00",
      glowIntensity: 0.95,
      blur: 20,
      glass: 0.62,
      border: "neon",
      borderOpacity: 0.45,
      radius: "round",
      motion: "spring",
      backdropStyle: "glass",
      cursorEffect: "spotlight",
      sheen: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "volcanic_lightning+embers",
      uiElementFx: "fire_folders",
      iconPackStyle: "inferno",
      iconGlow: "hyper",
    },
    customCss:
      ".row.is-folder:hover { transform: translateY(-1px) scale(1.006); }",
  },
  {
    id: "bio_slime",
    label: "🧪 Bio-Slime & Acid Vat",
    desc: "Radioactive neon-green ooze dripping from folders, toolbars, and breadcrumbs with bio-vat flask icons.",
    colors: {
      background: "#040d06",
      card: "#091a0d",
      text: "#e6ffeb",
      accent: "#39ff14",
      secondary: "#a3e635",
      border: "#194222",
      danger: "#ff5577",
      warning: "#facc15",
      success: "#22c55e",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "plasma",
      glowColor: "#39ff14",
      glowColor2: "#a3e635",
      glowIntensity: 0.92,
      blur: 22,
      glass: 0.64,
      border: "neon",
      borderOpacity: 0.42,
      radius: "squircle",
      motion: "elastic",
      backdropStyle: "liquid",
      cursorEffect: "ripple",
      sheen: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "abyssal_trench+fireflies",
      uiElementFx: "slime_drip",
      iconPackStyle: "slime",
      iconGlow: "neon",
    },
    customCss:
      "#toolbar-row, .row.is-folder { border-color: rgba(57, 255, 20, 0.5); }",
  },
  {
    id: "ef5_storm",
    label: "🌪️ EF5 Cyclone & Debris",
    desc: "Full M4 storm immersion: tumbling leaves, flying newspapers, shingles & twigs with wind-buffeted folders.",
    colors: {
      background: "#070c10",
      card: "#101920",
      text: "#e6f2f5",
      accent: "#2dd4bf",
      secondary: "#94a3b8",
      border: "#233642",
      danger: "#f87171",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "aurora",
      glowColor: "#2dd4bf",
      glowColor2: "#38bdf8",
      glowIntensity: 0.85,
      blur: 24,
      glass: 0.66,
      border: "iridescent",
      borderOpacity: 0.35,
      radius: "round",
      motion: "spring",
      backdropStyle: "frosted",
      cursorEffect: "magnetic",
      sheen: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "debris_tornado_ef5+derecho_squall+cyberstorm",
      uiElementFx: "storm_wind",
      iconPackStyle: "storm_tempest",
      iconGlow: "neon",
    },
    customCss: "",
  },
  {
    id: "cryo_shatter",
    label: "❄️ Cryo-Glacier & Icicles",
    desc: "Sub-zero glacier blizzard with frosted rim folders, hanging icicle crystals, and polar aurora ribbons.",
    colors: {
      background: "#050d18",
      card: "#0b1a2e",
      text: "#e8f6ff",
      accent: "#38bdf8",
      secondary: "#7dd3fc",
      border: "#1e3a5f",
      danger: "#fb7185",
      warning: "#fcd34d",
      success: "#34d399",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "aurora",
      glowColor: "#38bdf8",
      glowColor2: "#7dd3fc",
      glowIntensity: 0.88,
      blur: 28,
      glass: 0.72,
      border: "iridescent",
      borderOpacity: 0.42,
      radius: "round",
      motion: "calm",
      backdropStyle: "frosted",
      cursorEffect: "prism",
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      atmosphere: "cryo_blizzard_2126+aurora_ribbons",
      uiElementFx: "cryo_frost",
      iconPackStyle: "cryo_crystal",
      iconGlow: "neon",
    },
    customCss: "",
  },
  {
    id: "retro_linux_cde",
    label: "🐧 90s Linux / CDE / BeOS Chisel",
    desc: "Nostalgic Unix workstation & classic WindowMaker / CDE / BeOS 3D bevels, sharp tactical corners, and pixel icons.",
    colors: {
      background: "#24303c",
      card: "#324152",
      text: "#f2f5f8",
      accent: "#ffbe0b",
      secondary: "#3a86ff",
      border: "#5c7085",
      danger: "#ff6b6b",
      warning: "#ffd166",
      success: "#06d6a0",
      info: "#4cc9f0",
    },
    dark: true,
    fx: {
      glow: "soft",
      glowColor: "#ffbe0b",
      glowColor2: "#3a86ff",
      glowIntensity: 0.35,
      blur: 0,
      glass: 0.1,
      border: "bevel",
      borderOpacity: 0.65,
      radius: "sharp",
      motion: "snappy",
      backdropStyle: "matte",
      cursorEffect: "none",
      sheen: false,
      ambient: false,
      atmosphere: "none",
      uiElementFx: "off",
      iconPackStyle: "retro_pixel",
      fontProfile: "terminal",
      cornerProfile: "sharp",
      customVars: { "--radius": "0px" },
    },
    customCss:
      "#toolbar-row, .row, .tool, .crumb { box-shadow: inset 1px 1px 0 rgba(255,255,255,0.28), inset -1px -1px 0 rgba(0,0,0,0.65); }",
  },
  {
    id: "amiga_workbench",
    label: "🕹️ Amiga Workbench & Copper Bars",
    desc: "Classic Amiga Workbench royal-blue & safety-orange aesthetic with retro pixel icons and crisp beveled chrome.",
    colors: {
      background: "#0055aa",
      card: "#004488",
      text: "#ffffff",
      accent: "#ff8800",
      secondary: "#000022",
      border: "#ffffff",
      danger: "#ff4444",
      warning: "#ffcc00",
      success: "#44ff88",
      info: "#88ccff",
    },
    dark: true,
    fx: {
      glow: "soft",
      glowColor: "#ff8800",
      glowColor2: "#ffffff",
      glowIntensity: 0.45,
      blur: 0,
      glass: 0.15,
      border: "bevel",
      borderOpacity: 0.85,
      radius: "sharp",
      motion: "snappy",
      backdropStyle: "matte",
      cursorEffect: "none",
      sheen: false,
      ambient: false,
      atmosphere: "retro_grid",
      uiElementFx: "off",
      iconPackStyle: "retro_pixel",
      fontProfile: "terminal",
      cornerProfile: "sharp",
      customVars: { "--radius": "0px" },
    },
    customCss: "#toolbar-row, .row, .tool { border-style: outset; }",
  },
  {
    id: "crt_hacker",
    label: "📺 Green-Phosphor CRT Hacker",
    desc: "Old-school VT100 / Matrix terminal phosphor bloom, CRT scanlines, monospace HUD font, and holo-glitch folders.",
    colors: {
      background: "#020804",
      card: "#051409",
      text: "#b8ffcc",
      accent: "#00ff66",
      secondary: "#00cc52",
      border: "#0d381a",
      danger: "#ff4d4d",
      warning: "#ffcc00",
      success: "#00ff66",
      info: "#00e5ff",
    },
    dark: true,
    fx: {
      glow: "laser",
      glowColor: "#00ff66",
      glowColor2: "#00e5ff",
      glowIntensity: 0.9,
      blur: 12,
      glass: 0.45,
      border: "double",
      borderOpacity: 0.5,
      radius: "sharp",
      motion: "snappy",
      scanlines: "crt",
      grain: "film",
      crtCurve: true,
      neonPulse: true,
      backdropStyle: "oled",
      atmosphere: "matrix+omega_matrix",
      uiElementFx: "holo_glitch",
      iconPackStyle: "neon_cyber",
      fontProfile: "terminal",
      cornerProfile: "sharp",
      iconGlow: "hyper",
    },
    customCss:
      ".name-text, .crumb, .tool .tl { text-shadow: 0 0 6px rgba(0, 255, 102, 0.55); }",
  },
  {
    id: "cyber_overdrive",
    label: "⚡ Tesla Cyber Overdrive",
    desc: "High-voltage violet/cyan Tesla coil arcs on folders & toolbars, chromatic hologram edges, and 2.1x saturation.",
    colors: {
      background: "#06040f",
      card: "#110a26",
      text: "#f3eeff",
      accent: "#00f5d4",
      secondary: "#f15bb5",
      border: "#3b2370",
      danger: "#ff4d6d",
      warning: "#fee440",
      success: "#00f5d4",
      info: "#00bbf9",
    },
    dark: true,
    fx: {
      glow: "plasma",
      glowColor: "#00f5d4",
      glowColor2: "#f15bb5",
      glowIntensity: 1,
      blur: 26,
      glass: 0.7,
      saturation: 2.1,
      border: "hologram",
      borderOpacity: 0.5,
      radius: "round",
      motion: "spring",
      chromatic: true,
      prismEdge: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "liquid",
      atmosphere: "plasma_storm+cyberstorm",
      uiElementFx: "tesla_arcs",
      iconPackStyle: "xenotech_2126",
      iconGlow: "hyper",
    },
    customCss: "",
  },
  {
    id: "kaleidoscope_mandala_hack",
    label: "🌈 Kaleidoscope Fractal Mandala",
    desc: "Sacred lotus geometry, 11D Calabi-Yau prism refraction, iridescent kaleidoscope folder borders, and psychedelic icons.",
    colors: {
      background: "#0b0318",
      card: "#17072e",
      text: "#fdf4ff",
      accent: "#ff2a85",
      secondary: "#00f5d4",
      border: "#a855f7",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "aurora",
      glowColor: "#ff2a85",
      glowColor2: "#00f5d4",
      glowIntensity: 0.95,
      blur: 28,
      glass: 0.68,
      saturation: 2.05,
      border: "iridescent",
      borderOpacity: 0.48,
      radius: "squircle",
      motion: "elastic",
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "liquid",
      cursorEffect: "prism",
      atmosphere: "sacred_mandala+calabi_yau+prism_spectrum",
      uiElementFx: "kaleidoscope_prism",
      iconPackStyle: "psychedelic_trip",
      fontProfile: "scifi",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
    customCss:
      ".row.is-folder { background-image: linear-gradient(125deg, rgba(255,42,133,0.16), rgba(0,245,212,0.12), rgba(168,85,247,0.16)); }",
  },
  {
    id: "lava_lamp_groovy_hack",
    label: "🫧 1969 Psychedelic Lava Lamp",
    desc: "Groovy molten orange & hot-magenta wax blobs undulating through warm violet oil with morphing lava-lamp folder cards.",
    colors: {
      background: "#140414",
      card: "#260926",
      text: "#fff5eb",
      accent: "#ff6b00",
      secondary: "#ff1493",
      border: "#f97316",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#34d399",
      info: "#ff7733",
    },
    dark: true,
    fx: {
      glow: "bloom",
      glowColor: "#ff6b00",
      glowColor2: "#ff1493",
      glowIntensity: 0.92,
      blur: 30,
      glass: 0.66,
      saturation: 1.9,
      border: "gradient",
      borderOpacity: 0.44,
      radius: "pill",
      motion: "elastic",
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "liquid",
      cursorEffect: "ripple",
      atmosphere: "will_o_wisp+cinema_bokeh+aurora",
      uiElementFx: "lava_wax",
      iconPackStyle: "lava_groovy",
      fontProfile: "rounded",
      cornerProfile: "pill",
      iconGlow: "neon",
    },
    customCss: "",
  },
  {
    id: "acid_moire_hypnosis_hack",
    label: "🌀 Op-Art Moiré & Acid Warp",
    desc: "Kinetic Op-Art wave interference, Chladni cymatics, UV blacklight chromatic split, and hypnotic portal icons.",
    colors: {
      background: "#07070c",
      card: "#12121f",
      text: "#ffffff",
      accent: "#00ffcc",
      secondary: "#ff007f",
      border: "#00ffcc",
      danger: "#ff3366",
      warning: "#ccff00",
      success: "#00ffcc",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "laser",
      glowColor: "#00ffcc",
      glowColor2: "#ff007f",
      glowIntensity: 0.94,
      blur: 20,
      glass: 0.58,
      saturation: 1.95,
      grain: "halftone",
      scanlines: "interlace",
      border: "double",
      borderOpacity: 0.52,
      radius: "sharp",
      motion: "snappy",
      chromatic: true,
      prismEdge: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      atmosphere: "cymatics+lissajous_harmonics+chrono_portal",
      uiElementFx: "acid_warp",
      iconPackStyle: "op_art_illusion",
      fontProfile: "scifi",
      cornerProfile: "sharp",
      iconGlow: "hyper",
    },
    customCss: "",
  },
  {
    id: "mycelium_spore_hack",
    label: "🍄 Bioluminescent Mycelium Spores",
    desc: "Ultraviolet forest-floor fungal neural network pulsing with neon cyan & violet spores and bioluminescent folder halos.",
    colors: {
      background: "#040c12",
      card: "#0a1c28",
      text: "#ecfeff",
      accent: "#00f5d4",
      secondary: "#a855f7",
      border: "#22d3ee",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#2dd4bf",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "plasma",
      glowColor: "#00f5d4",
      glowColor2: "#a855f7",
      glowIntensity: 0.92,
      blur: 26,
      glass: 0.66,
      saturation: 1.88,
      border: "neon",
      borderOpacity: 0.42,
      radius: "squircle",
      motion: "elastic",
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "liquid",
      cursorEffect: "ripple",
      atmosphere: "mycelium_net+fairy_glade+jellyfish_glow",
      uiElementFx: "shroom_spores",
      iconPackStyle: "psychedelic_trip",
      fontProfile: "rounded",
      cornerProfile: "pill",
      iconGlow: "hyper",
    },
    customCss: "",
  },
  {
    id: "realworld_mahogany_clock_hack",
    label: "🕰️ Grandfather Mahogany & Brass Gears",
    desc: "Hand-rubbed Honduran mahogany woodgrain folders, riveted horology brass plaques, and ticking escapement gears.",
    colors: {
      background: "#120905",
      card: "#21110a",
      text: "#fdf5e6",
      accent: "#e5a93c",
      secondary: "#cd7f32",
      border: "#6e4223",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#34d399",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "ember",
      glowColor: "#e5a93c",
      glowColor2: "#cd7f32",
      glowIntensity: 0.84,
      blur: 18,
      glass: 0.52,
      saturation: 1.5,
      border: "metal",
      borderOpacity: 0.56,
      radius: "soft",
      motion: "calm",
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      backdropStyle: "acrylic",
      cursorEffect: "spotlight",
      atmosphere: "steampunk_gears+dust_motes",
      uiElementFx: "realworld_mahogany_brass",
      iconPackStyle: "realworld_objects",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "subtle",
    },
    customCss: "",
  },
  {
    id: "holiday_christmas_hack",
    label: "🎄 Christmas Hearth & Fairy Lights",
    desc: "Festive pine-needle velvet, warm fireplace embers, twinkling gold/crimson string lights, and holiday gift icons.",
    colors: {
      background: "#07140c",
      card: "#0e2416",
      text: "#f7fee7",
      accent: "#ef4444",
      secondary: "#facc15",
      border: "#15803d",
      danger: "#f87171",
      warning: "#facc15",
      success: "#22c55e",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "bloom",
      glowColor: "#ef4444",
      glowColor2: "#facc15",
      glowIntensity: 0.9,
      blur: 24,
      glass: 0.62,
      saturation: 1.75,
      border: "iridescent",
      borderOpacity: 0.45,
      radius: "round",
      motion: "spring",
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "frosted",
      cursorEffect: "spotlight",
      atmosphere: "snow+embers+fireflies",
      uiElementFx: "holiday_festive_glow",
      iconPackStyle: "us_holidays_festive",
      fontProfile: "rounded",
      cornerProfile: "rounded",
      iconGlow: "neon",
    },
    customCss: "",
  },
  {
    id: "nerd_dnd_grimoire_hack",
    label: "🎲 D&D 5e Eldritch Grimoire & d20",
    desc: "Gilded arcane spellbook runes, natural-20 critical hit gold filigree, and tabletop RPG polyhedral dice icons.",
    colors: {
      background: "#11091c",
      card: "#1d1030",
      text: "#faf5ff",
      accent: "#f59e0b",
      secondary: "#c084fc",
      border: "#6b21a8",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#34d399",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "aurora",
      glowColor: "#f59e0b",
      glowColor2: "#c084fc",
      glowIntensity: 0.92,
      blur: 24,
      glass: 0.6,
      saturation: 1.8,
      border: "double",
      borderOpacity: 0.5,
      radius: "soft",
      motion: "spring",
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "glass",
      cursorEffect: "prism",
      atmosphere: "runes+embers",
      uiElementFx: "nerd_arcane_runes",
      iconPackStyle: "nerd_rpg_arcane",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
    customCss: "",
  },
  {
    id: "horror_blood_moon_hack",
    label: "🧛 Nosferatu Gothic Blood Moon",
    desc: "Carpathian midnight obsidian, pulsing crimson artery borders, sinister candlelight vignette, and gothic crypt icons.",
    colors: {
      background: "#090204",
      card: "#160509",
      text: "#ffe4e6",
      accent: "#e11d48",
      secondary: "#9f1239",
      border: "#881337",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#10b981",
      info: "#fb7185",
    },
    dark: true,
    fx: {
      glow: "ember",
      glowColor: "#e11d48",
      glowColor2: "#9f1239",
      glowIntensity: 0.95,
      blur: 22,
      glass: 0.58,
      saturation: 1.75,
      border: "double",
      borderOpacity: 0.52,
      radius: "sharp",
      motion: "cinematic",
      vignette: "cinema",
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "oled",
      cursorEffect: "spotlight",
      atmosphere: "crimson_ash+embers",
      uiElementFx: "horror_blood_moon",
      iconPackStyle: "horror_crypt",
      fontProfile: "editorial",
      cornerProfile: "sharp",
      iconGlow: "hyper",
    },
    customCss: "",
  },
  {
    id: "screen_melt_hack",
    label: "🫠 Screen-Melting Distortion & Ooze",
    desc: "Surreal Dalí-style melting folders & files, SVG liquid displacement optics, sagging candle-wax borders, and fever-dream warp.",
    colors: {
      background: "#090414",
      card: "#160a2c",
      text: "#fdf4ff",
      accent: "#ff2a85",
      secondary: "#a3e635",
      border: "#9333ea",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#4ade80",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "plasma",
      glowColor: "#ff2a85",
      glowColor2: "#a3e635",
      glowIntensity: 0.96,
      blur: 24,
      glass: 0.66,
      saturation: 1.95,
      border: "iridescent",
      borderOpacity: 0.52,
      radius: "squircle",
      motion: "elastic",
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      backdropStyle: "liquid",
      cursorEffect: "ripple",
      atmosphere: "will_o_wisp+abyssal_trench",
      uiElementFx: "screen_melt_ooze",
      iconPackStyle: "horror_crypt",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
    customCss: "",
  },
  {
    id: "cupertino_ceramic_hig_hack",
    label: "🍎 Cupertino Ceramic & Titanium HIG",
    desc: "Apple Human Interface Guidelines continuous-squircle ceramic folders, 0.5px specular hairline rims, SF humanist typography & Display-P3 ambient glow.",
    colors: {
      background: "#0c0d10",
      card: "#16181d",
      text: "#f5f5f7",
      accent: "#0a84ff",
      secondary: "#5e5ce6",
      border: "#2c2e35",
      danger: "#ff453a",
      warning: "#ffd60a",
      success: "#30d158",
      info: "#64d2ff",
    },
    dark: true,
    fx: {
      glow: "bloom",
      glowColor: "#0a84ff",
      glowColor2: "#5e5ce6",
      glowIntensity: 0.72,
      blur: 28,
      glass: 0.64,
      saturation: 1.65,
      border: "iridescent",
      borderOpacity: 0.32,
      radius: "squircle",
      motion: "spring",
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      backdropStyle: "liquid",
      cursorEffect: "spotlight",
      atmosphere: "tahoe_caustics+cinema_bokeh",
      uiElementFx: "cupertino_ceramic_bevel",
      iconPackStyle: "cupertino_hig_studio",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
    },
    customCss: "",
  },
  {
    id: "swiss_horology_sapphire_hack",
    label: "⌚ Swiss Horology Sapphire & Rose Gold",
    desc: "Geneva haute-horlogerie anti-reflective sapphire crystal folders, 18k rose-gold guilloché bevels, and Swiss Neo-Grotesk precision.",
    colors: {
      background: "#080b11",
      card: "#111722",
      text: "#f8f5f0",
      accent: "#e5a967",
      secondary: "#60a5fa",
      border: "#4a3728",
      danger: "#f87171",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#60a5fa",
    },
    dark: true,
    fx: {
      glow: "soft",
      glowColor: "#e5a967",
      glowColor2: "#60a5fa",
      glowIntensity: 0.78,
      blur: 24,
      glass: 0.58,
      saturation: 1.5,
      border: "metal",
      borderOpacity: 0.48,
      radius: "soft",
      motion: "calm",
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      backdropStyle: "glass",
      cursorEffect: "spotlight",
      atmosphere: "cinema_bokeh+starburst",
      uiElementFx: "swiss_sapphire_chronograph",
      iconPackStyle: "swiss_horology_gold",
      fontProfile: "swiss_grotesk",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
    },
    customCss: "",
  },
  {
    id: "teenage_field_synth_hack",
    label: "🎛️ Swedish Field Synth Anodized",
    desc: "Bead-blasted CNC anodized aluminum folders, tactile mechanical keycap rows, international-orange accents, and zero visual clutter.",
    colors: {
      background: "#141518",
      card: "#1e2025",
      text: "#f2f2f5",
      accent: "#ff5500",
      secondary: "#38bdf8",
      border: "#343842",
      danger: "#ff453a",
      warning: "#ffb800",
      success: "#22c55e",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "soft",
      glowColor: "#ff5500",
      glowColor2: "#38bdf8",
      glowIntensity: 0.55,
      blur: 16,
      glass: 0.35,
      saturation: 1.35,
      border: "bevel",
      borderOpacity: 0.55,
      radius: "soft",
      motion: "snappy",
      frostedRim: true,
      sheen: true,
      ambient: false,
      backdropStyle: "matte",
      cursorEffect: "spotlight",
      atmosphere: "none",
      uiElementFx: "teenage_field_anodized",
      iconPackStyle: "teenage_field_synth",
      fontProfile: "swiss_grotesk",
      cornerProfile: "chamfered",
      iconGlow: "subtle",
    },
    customCss: "",
  },
  {
    id: "blueprint_cad_cyanotype_hack",
    label: "📐 Architectural Cyanotype & CAD",
    desc: "Prussian-blue cyanotype drafting surface, 0.5px micrometer vernier hairlines, CAD monospace typography & engineering spec folders.",
    colors: {
      background: "#061326",
      card: "#0b203d",
      text: "#e6f4ff",
      accent: "#38bdf8",
      secondary: "#facc15",
      border: "#1e4b85",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#34d399",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "laser",
      glowColor: "#38bdf8",
      glowColor2: "#facc15",
      glowIntensity: 0.75,
      blur: 18,
      glass: 0.48,
      saturation: 1.45,
      border: "double",
      borderOpacity: 0.52,
      radius: "sharp",
      motion: "snappy",
      innerGlow: true,
      sheen: true,
      ambient: true,
      backdropStyle: "glass",
      cursorEffect: "magnetic",
      atmosphere: "hud_reticle",
      uiElementFx: "blueprint_cad_cyanotype",
      iconPackStyle: "blueprint_cad_pro",
      fontProfile: "drafting_cad",
      cornerProfile: "sharp",
      iconGlow: "xdr_specular",
    },
    customCss: "",
  },
  {
    id: "kyoto_washi_sumi_hack",
    label: "🎋 Kyoto Washi Paper & Sumi Ink",
    desc: "Handmade mulberry washi paper folders, warm hinoki cedar borders, vermilion hanko seal badges, and serene literary typography.",
    colors: {
      background: "#f7f3eb",
      card: "#fffdf9",
      text: "#1c1917",
      accent: "#c83e2b",
      secondary: "#2d6a4f",
      border: "#d6cbb9",
      danger: "#b91c1c",
      warning: "#b45309",
      success: "#166534",
      info: "#1d4ed8",
    },
    dark: false,
    fx: {
      glow: "soft",
      glowColor: "#c83e2b",
      glowColor2: "#2d6a4f",
      glowIntensity: 0.45,
      blur: 16,
      glass: 0.38,
      saturation: 1.25,
      grain: "subtle",
      border: "flat",
      borderOpacity: 0.4,
      radius: "soft",
      motion: "calm",
      sheen: true,
      ambient: true,
      backdropStyle: "frosted",
      cursorEffect: "spotlight",
      atmosphere: "sakura_drift+sunbeams",
      uiElementFx: "kyoto_washi_sumi",
      iconPackStyle: "kyoto_zen_ink",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "subtle",
    },
    customCss: "",
  },
  {
    id: "carbon_kevlar_telemetry_hack",
    label: "🏎️ Forged Carbon & Telemetry XDR",
    desc: "Dry-autoclave 3K twill carbon-fiber folders, Alcantara crimson stitch borders, titanium countersunk fasteners & telemetry HUD.",
    colors: {
      background: "#08090c",
      card: "#12141a",
      text: "#f3f4f6",
      accent: "#ef4444",
      secondary: "#f59e0b",
      border: "#2e323d",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#10b981",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "laser",
      glowColor: "#ef4444",
      glowColor2: "#f59e0b",
      glowIntensity: 0.86,
      blur: 20,
      glass: 0.54,
      saturation: 1.6,
      border: "metal",
      borderOpacity: 0.52,
      radius: "soft",
      motion: "snappy",
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      atmosphere: "hud_reticle+embers",
      uiElementFx: "carbon_kevlar_weave",
      iconPackStyle: "carbon_aerospace",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
    },
    customCss: "",
  },
  {
    id: "godmode_omega_singularity_hack",
    label: "🌌 God-Mode Omega Singularity",
    desc: "Post-singularity cosmological horizon: 24K celestial gold & violet event-horizon refraction, Omega crown folders & 11D Calabi-Yau manifold.",
    colors: {
      background: "#03020a",
      card: "#09061a",
      text: "#fdfaff",
      accent: "#ffd700",
      secondary: "#a855f7",
      border: "#eab308",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "aurora",
      glowColor: "#ffd700",
      glowColor2: "#a855f7",
      glowIntensity: 0.98,
      blur: 30,
      glass: 0.72,
      saturation: 2.05,
      border: "iridescent",
      borderOpacity: 0.52,
      radius: "squircle",
      motion: "spring",
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      parallax: true,
      backdropStyle: "liquid",
      cursorEffect: "prism",
      atmosphere: "omega_point_2126+calabi_yau+hawking_horizon",
      uiElementFx: "godmode_omega_halo",
      iconPackStyle: "godmode_celestial",
      fontProfile: "scifi",
      cornerProfile: "squircle_hig",
      iconGlow: "hyper",
    },
    customCss: "",
  },
  {
    id: "godmode_photonic_3099_hack",
    label: "💎 God-Mode 3099 Photonic Crystal",
    desc: "Year 3099 negative-index photonic metamaterial: zero-latency light-field dispersion, laser cyan & rose caustics, and Penrose quasicrystal optics.",
    colors: {
      background: "#020612",
      card: "#071026",
      text: "#f2f9ff",
      accent: "#00f5ff",
      secondary: "#ff2a85",
      border: "#38bdf8",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "bloom",
      glowColor: "#00f5ff",
      glowColor2: "#ff2a85",
      glowIntensity: 0.96,
      blur: 30,
      glass: 0.74,
      saturation: 2.1,
      border: "iridescent",
      borderOpacity: 0.5,
      radius: "squircle",
      motion: "spring",
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      parallax: true,
      backdropStyle: "liquid",
      cursorEffect: "prism",
      atmosphere: "prism_spectrum+liquid_glass_caustics+penrose_quasicrystal",
      uiElementFx: "godmode_photonic_crystal",
      iconPackStyle: "godmode_photonic",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
    },
    customCss: "",
  },
  {
    id: "golden_ratio_harmony_hack",
    label: "🌀 Fibonacci Golden-Ratio (137.5°)",
    desc: "Mathematically ideal Phyllotaxis Golden-Angle (137.5°) color chord with WCAG AAA contrast, Swiss typography, and sacred geometry caustics.",
    colors: {
      background: "#070b14",
      card: "#0f1726",
      text: "#f4f8ff",
      accent: "#38bdf8",
      secondary: "#f59e0b",
      border: "#1e3a5f",
      danger: "#f43f5e",
      warning: "#facc15",
      success: "#10b981",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "aurora",
      glowColor: "#38bdf8",
      glowColor2: "#f59e0b",
      glowIntensity: 0.86,
      blur: 24,
      glass: 0.62,
      saturation: 1.72,
      border: "iridescent",
      borderOpacity: 0.44,
      radius: "squircle",
      motion: "spring",
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      backdropStyle: "glass",
      cursorEffect: "prism",
      atmosphere: "penrose_quasicrystal+sacred_mandala",
      uiElementFx: "cupertino_ceramic_bevel",
      iconPackStyle: "cupertino_hig_studio",
      fontProfile: "swiss_grotesk",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
    },
    customCss: "",
  },
  {
    id: "bauhaus_constructivist_hack",
    label: "🟥 Bauhaus Dessau 1926 Atelier",
    desc: "Kandinsky & Moholy-Nagy primary-triad constructivism: cadmium red, cobalt blue, and chrome yellow geometric folders with Swiss grid rules.",
    colors: {
      background: "#121318",
      card: "#1c1e26",
      text: "#f7f5f0",
      accent: "#e63946",
      secondary: "#ffb703",
      border: "#457b9d",
      danger: "#e63946",
      warning: "#ffb703",
      success: "#2a9d8f",
      info: "#3a86ff",
    },
    dark: true,
    fx: {
      glow: "soft",
      glowColor: "#e63946",
      glowColor2: "#ffb703",
      glowIntensity: 0.64,
      blur: 16,
      glass: 0.36,
      saturation: 1.48,
      border: "double",
      borderOpacity: 0.58,
      radius: "sharp",
      motion: "snappy",
      sheen: true,
      ambient: false,
      backdropStyle: "matte",
      cursorEffect: "spotlight",
      atmosphere: "hud_reticle",
      uiElementFx: "teenage_field_anodized",
      iconPackStyle: "teenage_field_synth",
      fontProfile: "swiss_grotesk",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
    },
    customCss: "",
  },
  {
    id: "godmode_matrioshka_dyson_hack",
    label: "☀️ God-Mode Matrioshka Dyson Brain",
    desc: "Nested stellar-scale Dyson megastructure: incandescent solar-corona plasma filaments, hex-collector computronium folders & quantum forge icons.",
    colors: {
      background: "#070401",
      card: "#140b03",
      text: "#fff8eb",
      accent: "#ff9500",
      secondary: "#00f5d4",
      border: "#f59e0b",
      danger: "#ff453a",
      warning: "#fbbf24",
      success: "#10b981",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "plasma",
      glowColor: "#ff9500",
      glowColor2: "#00f5d4",
      glowIntensity: 0.96,
      blur: 26,
      glass: 0.64,
      saturation: 1.95,
      border: "metal",
      borderOpacity: 0.54,
      radius: "soft",
      motion: "snappy",
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      parallax: true,
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      atmosphere: "dyson_swarm+tokamak_fusion+eigen_consciousness",
      uiElementFx: "godmode_dyson_lattice",
      iconPackStyle: "godmode_quantum",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
      iconAnimation: "godmode_pantheon_ascend",
    },
    customCss: "",
  },
  {
    id: "flash_3000_2advanced_hack",
    label: "⚡ Futuristic Flash 3000 (2Advanced v3)",
    desc: "2000s FWA / 2Advanced Studio Flash UI reborn for Year 3000: mechanical chamfered vector HUD doors, laser scan-sweeps & kinetic equalizer motion.",
    colors: {
      background: "#030812",
      card: "#081428",
      text: "#e6f7ff",
      accent: "#00f0ff",
      secondary: "#ff6b00",
      border: "#0ea5e9",
      danger: "#ff3366",
      warning: "#ffb800",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "laser",
      glowColor: "#00f0ff",
      glowColor2: "#ff6b00",
      glowIntensity: 0.94,
      blur: 22,
      glass: 0.58,
      saturation: 1.85,
      border: "double",
      borderOpacity: 0.56,
      radius: "sharp",
      motion: "snappy",
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      parallax: true,
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      atmosphere: "hud_reticle+m4_raytrace_prism",
      uiElementFx: "flash_3000_vector_hud",
      iconPackStyle: "cyberdeck_matrix_hud",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "neon",
      iconAnimation: "flash_2advanced_vector_hud",
    },
    customCss: "",
  },
  {
    id: "spinning_3d_holo_turntable_hack",
    label: "🌪️ 3D Spinning Folder Holo-Turntable",
    desc: "High-end M4 Ultra / RTX 120Hz 3D perspective folder turntable rotation, volumetric depth projection & holographic foil icon pack.",
    colors: {
      background: "#050712",
      card: "#0d1329",
      text: "#f2f7ff",
      accent: "#38bdf8",
      secondary: "#c084fc",
      border: "#3b82f6",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#34d399",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "bloom",
      glowColor: "#38bdf8",
      glowColor2: "#c084fc",
      glowIntensity: 0.92,
      blur: 28,
      glass: 0.68,
      saturation: 1.9,
      border: "iridescent",
      borderOpacity: 0.48,
      radius: "squircle",
      motion: "spring",
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      parallax: true,
      backdropStyle: "liquid",
      cursorEffect: "prism",
      atmosphere: "m4_raytrace_prism+liquid_glass_caustics",
      uiElementFx: "spinning_3d_holo_folders",
      iconPackStyle: "holo_prismatic_foil",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "xdr_specular",
      iconAnimation: "folder_3d_spin_turntable",
    },
    customCss: "",
  },
  {
    id: "c4d_mograph_studio_hack",
    label: "🎛️ Cinema 4D MoGraph Step-Effector Studio",
    desc: "Master motion-graphics director preset: multi-extruded filleted 3D folder caps, sinusoidal step-effector wave cascade & softbox reflections.",
    colors: {
      background: "#090a10",
      card: "#131624",
      text: "#f8fafc",
      accent: "#f43f5e",
      secondary: "#38bdf8",
      border: "#334155",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#10b981",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "bloom",
      glowColor: "#f43f5e",
      glowColor2: "#38bdf8",
      glowIntensity: 0.88,
      blur: 26,
      glass: 0.62,
      saturation: 1.75,
      border: "bevel",
      borderOpacity: 0.48,
      radius: "squircle",
      motion: "spring",
      frostedRim: true,
      innerGlow: true,
      sheen: true,
      ambient: true,
      parallax: true,
      backdropStyle: "liquid",
      cursorEffect: "spotlight",
      atmosphere: "cinema_bokeh+liquid_glass_caustics",
      uiElementFx: "c4d_mograph_extrude_folders",
      iconPackStyle: "creative_cinema_8k",
      fontProfile: "swiss_grotesk",
      cornerProfile: "squircle_hig",
      iconGlow: "xdr_specular",
      iconAnimation: "c4d_mograph_cloner_wave",
    },
    customCss: "",
  },
  {
    id: "houdini_vex_procedural_hack",
    label: "💥 Houdini VEX Procedural Spline & Pyro",
    desc: "Master VFX technical director preset: procedural VEX curl-noise splines, normal-vector tangents & volumetric pyro rim glow.",
    colors: {
      background: "#07060b",
      card: "#12101c",
      text: "#faf5ff",
      accent: "#ff6b00",
      secondary: "#a855f7",
      border: "#ea580c",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#22c55e",
      info: "#38bdf8",
    },
    dark: true,
    fx: {
      glow: "plasma",
      glowColor: "#ff6b00",
      glowColor2: "#a855f7",
      glowIntensity: 0.94,
      blur: 24,
      glass: 0.6,
      saturation: 1.88,
      border: "neon",
      borderOpacity: 0.5,
      radius: "soft",
      motion: "elastic",
      chromatic: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      sheen: true,
      ambient: true,
      parallax: true,
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      atmosphere: "plasma_storm+embers",
      uiElementFx: "houdini_procedural_vex_hud",
      iconPackStyle: "creative_cinema_8k",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "hyper",
      iconAnimation: "houdini_vex_particle_burst",
    },
    customCss: "",
  },
];

export const CUSTOM_CSS_SNIPPETS = [
  {
    id: "compiz_wobbly",
    label: "+ Compiz Wobbly Hover",
    css: ".row:hover { transform: perspective(500px) rotateX(2deg) scale(1.008) !important; transition: transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1) !important; }",
  },
  {
    id: "retro_bevel",
    label: "+ SGI / CDE 3D Chisel Bevels",
    css: "#toolbar-row, .row, .tool, .crumb { border: 1px outset rgba(255,255,255,0.28); box-shadow: inset 1px 1px 0 rgba(255,255,255,0.32), inset -1px -1px 0 rgba(0,0,0,0.7) !important; }",
  },
  {
    id: "neon_folders",
    label: "+ Neon Pulsing Folders",
    css: ".row.is-folder .name-text { text-shadow: 0 0 8px var(--accent), 0 0 18px var(--accent); font-weight: 700; }",
  },
  {
    id: "scanline_bar",
    label: "+ Retro Scanline Addressbar",
    css: "#addressbar { background-image: repeating-linear-gradient(0deg, rgba(0,0,0,0.28) 0px, rgba(0,0,0,0.28) 1px, transparent 1px, transparent 3px) !important; }",
  },
  {
    id: "ultra_glass",
    label: "+ Ultra Glass Floating Rows",
    css: ".row { margin-block: 2px; border-radius: 8px; backdrop-filter: blur(12px); }",
  },
  {
    id: "kaleidoscope_rainbow",
    label: "+ Kaleidoscope Prismatic Foil",
    css: "#toolbar-row, .row.is-folder { background-image: linear-gradient(125deg, rgba(255,42,133,0.18), rgba(0,245,212,0.15) 35%, rgba(250,204,21,0.14) 70%, rgba(168,85,247,0.2)) !important; }",
  },
  {
    id: "op_art_moire",
    label: "+ Op-Art Moiré Interference",
    css: ".row.is-folder { background-image: repeating-radial-gradient(circle at 15% 50%, rgba(0,255,204,0.12) 0 4px, transparent 4px 9px) !important; }",
  },
  {
    id: "realworld_brass_plaque",
    label: "+ Riveted Brass & Mahogany Bevel",
    css: "#toolbar-row, .row.is-folder { border: 1px solid rgba(217, 160, 91, 0.55) !important; box-shadow: inset 0 1px 0 rgba(255, 232, 185, 0.35), inset 0 -2px 6px rgba(20, 8, 2, 0.75) !important; }",
  },
  {
    id: "stained_glass_cames",
    label: "+ Stained-Glass Lead Cames",
    css: ".row.is-folder, .tool { border: 1.5px solid rgba(24, 24, 32, 0.85) !important; box-shadow: inset 0 0 0 1px rgba(255, 215, 0, 0.42), 0 4px 14px rgba(139, 92, 246, 0.25) !important; }",
  },
  {
    id: "horror_blood_vignette",
    label: "+ Gothic Crimson Pulse Edge",
    css: "#file-list { box-shadow: inset 0 0 48px rgba(185, 28, 28, 0.28) !important; }",
  },
  {
    id: "screen_melt_drip",
    label: "+ Dalí Screen-Melting Drip Warp",
    css: "#toolbar-row, .row.is-folder { filter: url(#fm-filter-screen-melt); animation: fmScreenMeltSag 5.5s ease-in-out infinite alternate !important; }",
  },
  {
    id: "cupertino_hig_hairline",
    label: "+ Apple HIG 0.5px Specular Rim",
    css: "#toolbar-row, .row.is-folder, .tool { border-radius: 12px !important; box-shadow: inset 0 0.5px 0 rgba(255,255,255,0.42), 0 4px 14px -4px rgba(0,0,0,0.28) !important; }",
  },
  {
    id: "swiss_guilloche_bevel",
    label: "+ Swiss Rose-Gold Guilloché Rim",
    css: ".row.is-folder { border: 1px solid rgba(229, 169, 103, 0.52) !important; box-shadow: inset 0 1px 0 rgba(255, 238, 210, 0.38), 0 6px 18px -6px rgba(0,0,0,0.5) !important; }",
  },
  {
    id: "teenage_field_keycaps",
    label: "+ Swedish Field Keycap Bevel",
    css: ".row, .tool { border-radius: 6px !important; box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), 0 2px 0 rgba(0,0,0,0.55) !important; }",
  },
  {
    id: "blueprint_vernier_grid",
    label: "+ Cyanotype CAD Micrometer Grid",
    css: "#file-list { background-image: linear-gradient(rgba(56,189,248,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.07) 1px, transparent 1px) !important; background-size: 24px 24px !important; }",
  },
  {
    id: "kyoto_washi_seal",
    label: "+ Kyoto Washi & Vermilion Hanko",
    css: ".row.is-folder { border-left: 3px solid #c83e2b !important; box-shadow: inset 0 1px 0 rgba(255,255,255,0.45) !important; }",
  },
  {
    id: "flash_3000_vector_reticle",
    label: "+ Flash 3000 2Advanced Vector HUD",
    css: ".row.is-folder { clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px)); border: 1px solid var(--accent) !important; box-shadow: inset 0 0 16px color-mix(in srgb, var(--accent) 28%, transparent) !important; }",
  },
  {
    id: "spin_3d_folder_turntable",
    label: "+ 120Hz 3D Spinning Folder Turntable",
    css: ".row.is-folder .c-icon { transform-style: preserve-3d; animation: fmIcon3dSpinTurntable 6.5s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite !important; }",
  },
  {
    id: "c4d_mograph_step_wave",
    label: "+ Cinema 4D MoGraph Step-Effector Wave",
    css: ".row.is-folder .c-icon { animation: fmIconC4dMoGraphWave 3.8s cubic-bezier(0.34, 1.56, 0.64, 1) infinite !important; }",
  },
];

/**
 * 🪄 Special Effects Design Wizard — Guided multi-layer tactile object, shader, icon-pack, and particle alchemy recipes.
 */
export const SPECIAL_EFFECTS_DESIGN_WIZARD_RECIPES = [
  {
    id: "wizard_flash_3000_2advanced",
    label: "⚡ Futuristic Flash 3000 (2Advanced Studio v3)",
    category: "Master Motion & 3D FX",
    desc: "Golden-era 2000s FWA / 2Advanced Flash UI evolved to Year 3000: mechanical chamfered vector HUD folder doors, laser scan-sweeps & kinetic equalizer motion.",
    dark: true,
    colors: {
      background: "#030812",
      card: "#081428",
      text: "#e6f7ff",
      accent: "#00f0ff",
      secondary: "#ff6b00",
      border: "#0ea5e9",
      danger: "#ff3366",
      warning: "#ffb800",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    fx: {
      glow: "laser",
      glowColor: "#00f0ff",
      glowColor2: "#ff6b00",
      glowIntensity: 0.94,
      blur: 22,
      glass: 0.58,
      saturation: 1.85,
      border: "double",
      borderOpacity: 0.56,
      radius: "sharp",
      motion: "snappy",
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      vignette: "cinema",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "hud_reticle+m4_raytrace_prism",
      uiElementFx: "flash_3000_vector_hud",
      iconPackStyle: "cyberdeck_matrix_hud",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "neon",
      iconAnimation: "flash_2advanced_vector_hud",
    },
  },
  {
    id: "wizard_spinning_3d_holo_turntable",
    label: "🌪️ 3D Spinning Folder Holo-Turntable (120Hz GPU)",
    category: "Master Motion & 3D FX",
    desc: "High-end M4 Ultra / RTX 120Hz 3D perspective folder turntable rotation, volumetric depth projection & holographic foil collector icons.",
    dark: true,
    colors: {
      background: "#050712",
      card: "#0d1329",
      text: "#f2f7ff",
      accent: "#38bdf8",
      secondary: "#c084fc",
      border: "#3b82f6",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "bloom",
      glowColor: "#38bdf8",
      glowColor2: "#c084fc",
      glowIntensity: 0.92,
      blur: 28,
      glass: 0.68,
      saturation: 1.9,
      border: "iridescent",
      borderOpacity: 0.48,
      radius: "squircle",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "prism",
      vignette: "subtle",
      sheen: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "m4_raytrace_prism+liquid_glass_caustics",
      uiElementFx: "spinning_3d_holo_folders",
      iconPackStyle: "holo_prismatic_foil",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "xdr_specular",
      iconAnimation: "folder_3d_spin_turntable",
    },
  },
  {
    id: "wizard_c4d_mograph_studio",
    label: "🎛️ Cinema 4D MoGraph Step-Effector & Redshift",
    category: "Master Motion & 3D FX",
    desc: "Master motion-graphics director suite: multi-extruded filleted 3D folder caps, sinusoidal step-effector wave cascade & Redshift area-light reflections.",
    dark: true,
    colors: {
      background: "#090a10",
      card: "#131624",
      text: "#f8fafc",
      accent: "#f43f5e",
      secondary: "#38bdf8",
      border: "#334155",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#10b981",
      info: "#38bdf8",
    },
    fx: {
      glow: "bloom",
      glowColor: "#f43f5e",
      glowColor2: "#38bdf8",
      glowIntensity: 0.88,
      blur: 26,
      glass: 0.62,
      saturation: 1.75,
      border: "bevel",
      borderOpacity: 0.48,
      radius: "squircle",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "spotlight",
      vignette: "subtle",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "cinema_bokeh+liquid_glass_caustics",
      uiElementFx: "c4d_mograph_extrude_folders",
      iconPackStyle: "creative_cinema_8k",
      fontProfile: "swiss_grotesk",
      cornerProfile: "squircle_hig",
      iconGlow: "xdr_specular",
      iconAnimation: "c4d_mograph_cloner_wave",
    },
  },
  {
    id: "wizard_houdini_vex_fx",
    label: "💥 SideFX Houdini VEX Curl-Noise & Pyro Studio",
    category: "Master Motion & 3D FX",
    desc: "Master VFX technical director look: procedural VEX bezier splines, curl-noise particle bursts & volumetric pyro rim glow.",
    dark: true,
    colors: {
      background: "#07060b",
      card: "#12101c",
      text: "#faf5ff",
      accent: "#ff6b00",
      secondary: "#a855f7",
      border: "#ea580c",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      glow: "plasma",
      glowColor: "#ff6b00",
      glowColor2: "#a855f7",
      glowIntensity: 0.94,
      blur: 24,
      glass: 0.6,
      saturation: 1.88,
      border: "neon",
      borderOpacity: 0.5,
      radius: "soft",
      motion: "elastic",
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      vignette: "cinema",
      sheen: true,
      chromatic: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "plasma_storm+embers",
      uiElementFx: "houdini_procedural_vex_hud",
      iconPackStyle: "creative_cinema_8k",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "hyper",
      iconAnimation: "houdini_vex_particle_burst",
    },
  },
  {
    id: "wizard_cupertino_ceramic_hig",
    label: "🍎 Cupertino Ceramic & Titanium HIG Studio",
    category: "Apple & Industrial Design",
    desc: "Apple Human Interface Guidelines continuous-squircle ceramic 3D folders, 0.5px specular hairline rims, SF humanist typography & Display-P3 ambient caustics.",
    dark: true,
    colors: {
      background: "#0c0d10",
      card: "#16181d",
      text: "#f5f5f7",
      accent: "#0a84ff",
      secondary: "#5e5ce6",
      border: "#2c2e35",
      danger: "#ff453a",
      warning: "#ffd60a",
      success: "#30d158",
      info: "#64d2ff",
    },
    fx: {
      glow: "bloom",
      glowColor: "#0a84ff",
      glowColor2: "#5e5ce6",
      glowIntensity: 0.74,
      blur: 28,
      glass: 0.64,
      saturation: 1.65,
      border: "iridescent",
      borderOpacity: 0.32,
      radius: "squircle",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "spotlight",
      vignette: "subtle",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "tahoe_caustics+cinema_bokeh",
      uiElementFx: "cupertino_ceramic_bevel",
      iconPackStyle: "cupertino_hig_studio",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
    },
  },
  {
    id: "wizard_swiss_horology_sapphire",
    label: "⌚ Swiss Horology Sapphire & Rose-Gold Guilloché",
    category: "Apple & Industrial Design",
    desc: "Geneva haute-horlogerie anti-reflective sapphire crystal 3D folders, 18k rose-gold guilloché bevels, Swiss Neo-Grotesk typography & chronograph precision.",
    dark: true,
    colors: {
      background: "#080b11",
      card: "#111722",
      text: "#f8f5f0",
      accent: "#e5a967",
      secondary: "#60a5fa",
      border: "#4a3728",
      danger: "#f87171",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#60a5fa",
    },
    fx: {
      glow: "soft",
      glowColor: "#e5a967",
      glowColor2: "#60a5fa",
      glowIntensity: 0.78,
      blur: 24,
      glass: 0.58,
      saturation: 1.5,
      border: "metal",
      borderOpacity: 0.48,
      radius: "soft",
      motion: "calm",
      backdropStyle: "glass",
      cursorEffect: "spotlight",
      vignette: "subtle",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "cinema_bokeh+starburst",
      uiElementFx: "swiss_sapphire_chronograph",
      iconPackStyle: "swiss_horology_gold",
      fontProfile: "swiss_grotesk",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
    },
  },
  {
    id: "wizard_teenage_field_synth",
    label: "🎛️ Swedish Field Synthesizer Anodized Aluminum",
    category: "Apple & Industrial Design",
    desc: "CNC bead-blasted anodized aluminum 3D folders, tactile hardware keycap rows, international-orange rotary encoders & studio stem icons.",
    dark: true,
    colors: {
      background: "#141518",
      card: "#1e2025",
      text: "#f2f2f5",
      accent: "#ff5500",
      secondary: "#38bdf8",
      border: "#343842",
      danger: "#ff453a",
      warning: "#ffb800",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      glow: "soft",
      glowColor: "#ff5500",
      glowColor2: "#38bdf8",
      glowIntensity: 0.58,
      blur: 16,
      glass: 0.36,
      saturation: 1.35,
      border: "bevel",
      borderOpacity: 0.54,
      radius: "soft",
      motion: "snappy",
      backdropStyle: "matte",
      cursorEffect: "spotlight",
      vignette: "none",
      sheen: true,
      frostedRim: true,
      ambient: false,
      atmosphere: "none",
      uiElementFx: "teenage_field_anodized",
      iconPackStyle: "teenage_field_synth",
      fontProfile: "swiss_grotesk",
      cornerProfile: "chamfered",
      iconGlow: "subtle",
    },
  },
  {
    id: "wizard_blueprint_cad_cyanotype",
    label: "📐 Architectural Cyanotype & Micrometer CAD",
    category: "Apple & Industrial Design",
    desc: "Prussian-blue cyanotype drafting 3D folders, 0.5px vernier caliper hairlines, tabular CAD monospace typography & engineering specification sheets.",
    dark: true,
    colors: {
      background: "#061326",
      card: "#0b203d",
      text: "#e6f4ff",
      accent: "#38bdf8",
      secondary: "#facc15",
      border: "#1e4b85",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "laser",
      glowColor: "#38bdf8",
      glowColor2: "#facc15",
      glowIntensity: 0.76,
      blur: 18,
      glass: 0.48,
      saturation: 1.45,
      border: "double",
      borderOpacity: 0.52,
      radius: "sharp",
      motion: "snappy",
      backdropStyle: "glass",
      cursorEffect: "magnetic",
      vignette: "subtle",
      sheen: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "hud_reticle",
      uiElementFx: "blueprint_cad_cyanotype",
      iconPackStyle: "blueprint_cad_pro",
      fontProfile: "drafting_cad",
      cornerProfile: "sharp",
      iconGlow: "xdr_specular",
    },
  },
  {
    id: "wizard_kyoto_washi_sumi",
    label: "🎋 Kyoto Washi Paper, Hinoki Cedar & Sumi Ink",
    category: "Apple & Industrial Design",
    desc: "Handmade mulberry washi 3D folders, warm hinoki cypress woodgrain borders, vermilion hanko seal badges & sunlit sakura blossoms.",
    dark: false,
    colors: {
      background: "#f7f3eb",
      card: "#fffdf9",
      text: "#1c1917",
      accent: "#c83e2b",
      secondary: "#2d6a4f",
      border: "#d6cbb9",
      danger: "#b91c1c",
      warning: "#b45309",
      success: "#166534",
      info: "#1d4ed8",
    },
    fx: {
      glow: "soft",
      glowColor: "#c83e2b",
      glowColor2: "#2d6a4f",
      glowIntensity: 0.45,
      blur: 16,
      glass: 0.38,
      saturation: 1.25,
      grain: "subtle",
      border: "flat",
      borderOpacity: 0.4,
      radius: "soft",
      motion: "calm",
      backdropStyle: "frosted",
      cursorEffect: "spotlight",
      vignette: "none",
      sheen: true,
      ambient: true,
      atmosphere: "sakura_drift+sunbeams",
      uiElementFx: "kyoto_washi_sumi",
      iconPackStyle: "kyoto_zen_ink",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "subtle",
    },
  },
  {
    id: "wizard_carbon_kevlar_telemetry",
    label: "🏎️ Autoclave Forged Carbon & Telemetry XDR",
    category: "Apple & Industrial Design",
    desc: "Dry-autoclave 3K twill carbon-fiber 3D folders, Alcantara crimson stitch borders, titanium countersunk fasteners & pit-wall telemetry HUD.",
    dark: true,
    colors: {
      background: "#08090c",
      card: "#12141a",
      text: "#f3f4f6",
      accent: "#ef4444",
      secondary: "#f59e0b",
      border: "#2e323d",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#10b981",
      info: "#38bdf8",
    },
    fx: {
      glow: "laser",
      glowColor: "#ef4444",
      glowColor2: "#f59e0b",
      glowIntensity: 0.86,
      blur: 20,
      glass: 0.54,
      saturation: 1.6,
      border: "metal",
      borderOpacity: 0.52,
      radius: "soft",
      motion: "snappy",
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      vignette: "subtle",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "hud_reticle+embers",
      uiElementFx: "carbon_kevlar_weave",
      iconPackStyle: "carbon_aerospace",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
    },
  },
  {
    id: "wizard_mahogany_clockwork",
    label: "🕰️ Grandfather Mahogany & Brass Clockwork",
    category: "Real-World Objects",
    desc: "Hand-rubbed Honduran mahogany woodgrain folders, solid horology brass rivets, ticking escapement gears & floating dust motes.",
    dark: true,
    colors: {
      background: "#120905",
      card: "#21110a",
      text: "#fdf5e6",
      accent: "#e5a93c",
      secondary: "#cd7f32",
      border: "#6e4223",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "ember",
      glowColor: "#e5a93c",
      glowColor2: "#cd7f32",
      glowIntensity: 0.85,
      blur: 18,
      glass: 0.52,
      saturation: 1.5,
      border: "metal",
      borderOpacity: 0.56,
      radius: "soft",
      motion: "calm",
      backdropStyle: "acrylic",
      cursorEffect: "spotlight",
      vignette: "subtle",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "steampunk_gears+dust_motes",
      uiElementFx: "realworld_mahogany_brass",
      iconPackStyle: "realworld_objects",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "subtle",
    },
  },
  {
    id: "wizard_cathedral_stained_glass",
    label: "⛪ Chartres Stained-Glass Rose Window",
    category: "Real-World Objects",
    desc: "Jewel-toned cobalt, ruby & amber leaded stained glass with sun-drenched volumetric god rays and prismatic edge dispersion.",
    dark: true,
    colors: {
      background: "#090714",
      card: "#141029",
      text: "#fefce8",
      accent: "#fbbf24",
      secondary: "#38bdf8",
      border: "#6d28d9",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "aurora",
      glowColor: "#fbbf24",
      glowColor2: "#38bdf8",
      glowIntensity: 0.94,
      blur: 26,
      glass: 0.68,
      saturation: 1.95,
      border: "iridescent",
      borderOpacity: 0.52,
      radius: "round",
      motion: "calm",
      backdropStyle: "liquid",
      cursorEffect: "prism",
      vignette: "ambient",
      chromatic: true,
      prismEdge: true,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "prism_spectrum+god_rays",
      uiElementFx: "realworld_stained_glass",
      iconPackStyle: "realworld_objects",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_vinyl_jukebox_tubes",
    label: "📻 1959 Vinyl Jukebox & Vacuum Tubes",
    category: "Real-World Objects",
    desc: "Warm glowing 12AX7 vacuum tube filaments, sunburst cherry veneer, chrome diner trim, and analog bokeh embers.",
    dark: true,
    colors: {
      background: "#140806",
      card: "#26100b",
      text: "#fff7ed",
      accent: "#fb923c",
      secondary: "#f43f5e",
      border: "#7c2d12",
      danger: "#f87171",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "ember",
      glowColor: "#fb923c",
      glowColor2: "#f43f5e",
      glowIntensity: 0.9,
      blur: 22,
      glass: 0.58,
      saturation: 1.75,
      border: "metal",
      borderOpacity: 0.5,
      radius: "pill",
      motion: "spring",
      backdropStyle: "glass",
      cursorEffect: "spotlight",
      vignette: "cinema",
      grain: "subtle",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "embers+cinema_bokeh",
      uiElementFx: "realworld_mahogany_brass",
      iconPackStyle: "realworld_objects",
      fontProfile: "rounded",
      cornerProfile: "pill",
      iconGlow: "neon",
    },
  },
  {
    id: "wizard_pinball_arcade_backglass",
    label: "🕹️ 1978 Electro-Mechanical Pinball Backglass",
    category: "Real-World Objects",
    desc: "Silverball chrome bumpers, incandescent playfield inserts, retro score reels, and starburst arcade optics.",
    dark: true,
    colors: {
      background: "#090617",
      card: "#160f30",
      text: "#fefce8",
      accent: "#facc15",
      secondary: "#ec4899",
      border: "#4c1d95",
      danger: "#f43f5e",
      warning: "#facc15",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      glow: "neon",
      glowColor: "#facc15",
      glowColor2: "#ec4899",
      glowIntensity: 0.94,
      blur: 20,
      glass: 0.56,
      saturation: 1.9,
      border: "neon",
      borderOpacity: 0.5,
      radius: "round",
      motion: "elastic",
      backdropStyle: "glass",
      cursorEffect: "magnetic",
      vignette: "ambient",
      chromatic: true,
      sheen: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "starburst+cinema_bokeh",
      uiElementFx: "realworld_stained_glass",
      iconPackStyle: "realworld_objects",
      fontProfile: "scifi",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_holiday_fireworks_gala",
    label: "🎆 US Holiday Fireworks & String Lights",
    category: "US Holidays",
    desc: "Grand finale chrysanthemum fireworks, twinkling warm fairy string lights on folders, and celebratory holiday icons.",
    dark: true,
    colors: {
      background: "#060b19",
      card: "#0e172e",
      text: "#f8fafc",
      accent: "#f43f5e",
      secondary: "#38bdf8",
      border: "#1e3a8a",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "bloom",
      glowColor: "#f43f5e",
      glowColor2: "#38bdf8",
      glowIntensity: 0.92,
      blur: 24,
      glass: 0.62,
      saturation: 1.85,
      border: "iridescent",
      borderOpacity: 0.46,
      radius: "round",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "prism",
      vignette: "subtle",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "starburst+fireflies+embers",
      uiElementFx: "holiday_festive_glow",
      iconPackStyle: "us_holidays_festive",
      fontProfile: "rounded",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_christmas_hearth_blizzard",
    label: "🎄 Christmas Evergreen Hearth & Snowfall",
    category: "US Holidays",
    desc: "Gently falling winter snowflakes over warm fireplace embers with evergreen & gold ornament 3D folder plates.",
    dark: true,
    colors: {
      background: "#07140c",
      card: "#0e2416",
      text: "#f7fee7",
      accent: "#ef4444",
      secondary: "#facc15",
      border: "#15803d",
      danger: "#f87171",
      warning: "#facc15",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      glow: "bloom",
      glowColor: "#ef4444",
      glowColor2: "#facc15",
      glowIntensity: 0.9,
      blur: 26,
      glass: 0.64,
      saturation: 1.75,
      border: "iridescent",
      borderOpacity: 0.45,
      radius: "round",
      motion: "calm",
      backdropStyle: "frosted",
      cursorEffect: "spotlight",
      vignette: "ambient",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "snow+embers+fireflies",
      uiElementFx: "holiday_festive_glow",
      iconPackStyle: "us_holidays_festive",
      fontProfile: "rounded",
      cornerProfile: "rounded",
      iconGlow: "neon",
    },
  },
  {
    id: "wizard_halloween_lantern_mist",
    label: "🎃 All Hallows' Jack-O'-Lantern Mist",
    category: "US Holidays",
    desc: "Carved pumpkin candlelight, drifting autumn leaves, eerie graveyard will-o'-wisps, and festive Halloween icons.",
    dark: true,
    colors: {
      background: "#0d0604",
      card: "#1c0d08",
      text: "#fff7ed",
      accent: "#f97316",
      secondary: "#a855f7",
      border: "#7c2d12",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#22c55e",
      info: "#c084fc",
    },
    fx: {
      glow: "ember",
      glowColor: "#f97316",
      glowColor2: "#a855f7",
      glowIntensity: 0.92,
      blur: 22,
      glass: 0.58,
      saturation: 1.8,
      border: "neon",
      borderOpacity: 0.48,
      radius: "round",
      motion: "elastic",
      backdropStyle: "glass",
      cursorEffect: "spotlight",
      vignette: "cinema",
      sheen: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "will_o_wisp+embers+autumn_leaves",
      uiElementFx: "holiday_festive_glow",
      iconPackStyle: "us_holidays_festive",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_dnd_arcane_grimoire",
    label: "🎲 D&D 5e Arcane Grimoire & Natural 20",
    category: "Nerd Complete",
    desc: "Gilded eldritch rune borders, floating spell sigils, dragonfire embers, and polyhedral d20 / potion / scroll icons.",
    dark: true,
    colors: {
      background: "#11091c",
      card: "#1d1030",
      text: "#faf5ff",
      accent: "#f59e0b",
      secondary: "#c084fc",
      border: "#6b21a8",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "aurora",
      glowColor: "#f59e0b",
      glowColor2: "#c084fc",
      glowIntensity: 0.92,
      blur: 24,
      glass: 0.6,
      saturation: 1.8,
      border: "double",
      borderOpacity: 0.5,
      radius: "soft",
      motion: "spring",
      backdropStyle: "glass",
      cursorEffect: "prism",
      vignette: "ambient",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "runes+embers",
      uiElementFx: "nerd_arcane_runes",
      iconPackStyle: "nerd_rpg_arcane",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_starfleet_lcars_bridge",
    label: "🖖 Starfleet LCARS Warp-Core Bridge HUD",
    category: "Nerd Complete",
    desc: "24th-century Enterprise-D tactical elbow sweeps, amber/lavender LCARS telemetry pills, and relativistic warp stars.",
    dark: true,
    colors: {
      background: "#05070f",
      card: "#0d1224",
      text: "#f8fafc",
      accent: "#ff9900",
      secondary: "#cc99cc",
      border: "#ff9900",
      danger: "#f43f5e",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "laser",
      glowColor: "#ff9900",
      glowColor2: "#cc99cc",
      glowIntensity: 0.9,
      blur: 18,
      glass: 0.54,
      saturation: 1.75,
      border: "neon",
      borderOpacity: 0.55,
      radius: "pill",
      motion: "snappy",
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      vignette: "subtle",
      sheen: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "warp_speed+starfield",
      uiElementFx: "nerd_lcars_hud",
      iconPackStyle: "nerd_scifi_fleet",
      fontProfile: "scifi",
      cornerProfile: "pill",
      iconGlow: "neon",
    },
  },
  {
    id: "wizard_nosferatu_blood_moon",
    label: "🧛 Nosferatu Gothic Blood Moon & Crypt",
    category: "Horror Nightmare",
    desc: "Carpathian obsidian velvet, pulsing arterial crimson borders, drifting blood-ash embers, and gothic crypt icons.",
    dark: true,
    colors: {
      background: "#090204",
      card: "#160509",
      text: "#ffe4e6",
      accent: "#e11d48",
      secondary: "#9f1239",
      border: "#881337",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#10b981",
      info: "#fb7185",
    },
    fx: {
      glow: "ember",
      glowColor: "#e11d48",
      glowColor2: "#9f1239",
      glowIntensity: 0.95,
      blur: 22,
      glass: 0.58,
      saturation: 1.75,
      border: "double",
      borderOpacity: 0.52,
      radius: "sharp",
      motion: "cinematic",
      backdropStyle: "oled",
      cursorEffect: "spotlight",
      vignette: "cinema",
      sheen: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "crimson_ash+embers",
      uiElementFx: "horror_blood_moon",
      iconPackStyle: "horror_crypt",
      fontProfile: "editorial",
      cornerProfile: "sharp",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_eldritch_rlyeh_abyss",
    label: "🐙 Lovecraft Eldritch R'lyeh Non-Euclidean",
    category: "Horror Nightmare",
    desc: "Cyclopean deep-trench bioluminescence, writhing void tentacles on folders, and cosmic madness geometry.",
    dark: true,
    colors: {
      background: "#030b09",
      card: "#071714",
      text: "#ecfdf5",
      accent: "#10b981",
      secondary: "#8b5cf6",
      border: "#047857",
      danger: "#f43f5e",
      warning: "#eab308",
      success: "#10b981",
      info: "#2dd4bf",
    },
    fx: {
      glow: "plasma",
      glowColor: "#10b981",
      glowColor2: "#8b5cf6",
      glowIntensity: 0.94,
      blur: 24,
      glass: 0.62,
      saturation: 1.85,
      border: "hologram",
      borderOpacity: 0.48,
      radius: "squircle",
      motion: "elastic",
      backdropStyle: "liquid",
      cursorEffect: "ripple",
      vignette: "cinema",
      chromatic: true,
      sheen: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "abyssal_trench+mycelium_net",
      uiElementFx: "void_tentacles",
      iconPackStyle: "horror_crypt",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_vhs_analog_nightmare",
    label: "📼 1999 Found-Footage Hi8 VHS Glitch",
    category: "Horror Nightmare",
    desc: "Corrupted magnetic tape tracking bars, chromatic RGB bleed, CRT curvature, and haunted broadcast static.",
    dark: true,
    colors: {
      background: "#070908",
      card: "#111614",
      text: "#e2e8f0",
      accent: "#22c55e",
      secondary: "#ef4444",
      border: "#334155",
      danger: "#ef4444",
      warning: "#facc15",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      glow: "laser",
      glowColor: "#22c55e",
      glowColor2: "#ef4444",
      glowIntensity: 0.88,
      blur: 12,
      glass: 0.46,
      saturation: 1.4,
      grain: "film",
      scanlines: "crt",
      border: "double",
      borderOpacity: 0.5,
      radius: "sharp",
      motion: "snappy",
      backdropStyle: "oled",
      cursorEffect: "none",
      vignette: "cinema",
      chromatic: true,
      crtCurve: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "vhs_tracking+static_snow",
      uiElementFx: "horror_vhs_static",
      iconPackStyle: "horror_crypt",
      fontProfile: "terminal",
      cornerProfile: "sharp",
      iconGlow: "neon",
    },
  },
  {
    id: "wizard_dali_screen_melt",
    label: "🫠 Dalí Surreal Screen-Melting Ooze",
    category: "Screen Distortion",
    desc: "Folders, files, and toolbars visibly sag, drip, and warp like melting clocks and viscous neon wax across the screen.",
    dark: true,
    colors: {
      background: "#090414",
      card: "#160a2c",
      text: "#fdf4ff",
      accent: "#ff2a85",
      secondary: "#a3e635",
      border: "#9333ea",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#4ade80",
      info: "#38bdf8",
    },
    fx: {
      glow: "plasma",
      glowColor: "#ff2a85",
      glowColor2: "#a3e635",
      glowIntensity: 0.96,
      blur: 26,
      glass: 0.68,
      saturation: 1.95,
      border: "iridescent",
      borderOpacity: 0.5,
      radius: "squircle",
      motion: "elastic",
      backdropStyle: "liquid",
      cursorEffect: "ripple",
      vignette: "cinema",
      chromatic: true,
      prismEdge: true,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "will_o_wisp+abyssal_trench",
      uiElementFx: "screen_melt_ooze",
      iconPackStyle: "horror_crypt",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_molten_furnace_melt",
    label: "🌋 Molten Glass & Magma Screen Melt",
    category: "Screen Distortion",
    desc: "Incandescent 1,200°C furnace heat distortion where folder plates and file sheets sag and glow like molten blown glass.",
    dark: true,
    colors: {
      background: "#0d0402",
      card: "#1f0904",
      text: "#fff7ed",
      accent: "#ff5500",
      secondary: "#facc15",
      border: "#9a3412",
      danger: "#ef4444",
      warning: "#facc15",
      success: "#34d399",
      info: "#fb923c",
    },
    fx: {
      glow: "ember",
      glowColor: "#ff5500",
      glowColor2: "#facc15",
      glowIntensity: 0.96,
      blur: 24,
      glass: 0.64,
      saturation: 1.9,
      border: "neon",
      borderOpacity: 0.54,
      radius: "round",
      motion: "elastic",
      backdropStyle: "liquid",
      cursorEffect: "spotlight",
      vignette: "cinema",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "embers+cinema_bokeh",
      uiElementFx: "molten_lava_melt",
      iconPackStyle: "realworld_objects",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_crt_degauss_warp",
    label: "🧲 CRT Magnet De-Gauss & RGB Split",
    category: "Screen Distortion",
    desc: "Electromagnetic de-gaussing coil wave bend, RGB phosphor aperture-grille separation, and scanline tear.",
    dark: true,
    colors: {
      background: "#05070a",
      card: "#0e131a",
      text: "#e2e8f0",
      accent: "#38bdf8",
      secondary: "#f43f5e",
      border: "#334155",
      danger: "#f43f5e",
      warning: "#facc15",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      glow: "laser",
      glowColor: "#38bdf8",
      glowColor2: "#f43f5e",
      glowIntensity: 0.9,
      blur: 14,
      glass: 0.48,
      saturation: 1.7,
      grain: "film",
      scanlines: "crt",
      border: "double",
      borderOpacity: 0.5,
      radius: "sharp",
      motion: "snappy",
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      vignette: "cinema",
      chromatic: true,
      crtCurve: true,
      neonPulse: true,
      ambient: true,
      atmosphere: "vhs_tracking+matrix",
      uiElementFx: "crt_magnetic_warp",
      iconPackStyle: "nerd_hacker_retro",
      fontProfile: "terminal",
      cornerProfile: "sharp",
      iconGlow: "neon",
    },
  },
  {
    id: "wizard_mirage_liquid_ripple",
    label: "🌊 Hallucinogenic Liquid Mirage Ripple",
    category: "Screen Distortion",
    desc: "Refractive underwater caustics and desert mirage wave displacement gently undulating across folders and files.",
    dark: true,
    colors: {
      background: "#041019",
      card: "#092032",
      text: "#ecfeff",
      accent: "#00f5d4",
      secondary: "#38bdf8",
      border: "#0e7490",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#2dd4bf",
      info: "#38bdf8",
    },
    fx: {
      glow: "aurora",
      glowColor: "#00f5d4",
      glowColor2: "#38bdf8",
      glowIntensity: 0.92,
      blur: 28,
      glass: 0.68,
      saturation: 1.85,
      border: "iridescent",
      borderOpacity: 0.44,
      radius: "squircle",
      motion: "elastic",
      backdropStyle: "liquid",
      cursorEffect: "ripple",
      vignette: "ambient",
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      atmosphere: "abyssal_trench+prism_spectrum",
      uiElementFx: "fever_dream_ripple",
      iconPackStyle: "liquid_gems",
      fontProfile: "rounded",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
    },
  },
  {
    id: "wizard_godmode_omega_singularity",
    label: "🌌 God-Mode Omega Point Singularity",
    category: "God-Mode 3099",
    desc: "Post-singularity cosmological horizon with 24K celestial gold event-horizon refraction, Omega crown folders, and 11D Calabi-Yau manifolds.",
    dark: true,
    colors: {
      background: "#03020a",
      card: "#09061a",
      text: "#fdfaff",
      accent: "#ffd700",
      secondary: "#a855f7",
      border: "#eab308",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    fx: {
      glow: "aurora",
      glowColor: "#ffd700",
      glowColor2: "#a855f7",
      glowIntensity: 0.98,
      blur: 30,
      glass: 0.72,
      saturation: 2.05,
      border: "iridescent",
      borderOpacity: 0.52,
      radius: "squircle",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "prism",
      vignette: "ambient",
      sheen: true,
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      parallax: true,
      atmosphere: "omega_point_2126+calabi_yau+hawking_horizon",
      uiElementFx: "godmode_omega_halo",
      iconPackStyle: "godmode_celestial",
      fontProfile: "scifi",
      cornerProfile: "squircle_hig",
      iconGlow: "hyper",
    },
  },
  {
    id: "wizard_godmode_photonic_3099",
    label: "💎 God-Mode 3099 Photonic Metamaterial",
    category: "God-Mode 3099",
    desc: "Year 3099 negative-index photonic crystal folders with Display-P3 dichroic laser caustics and Penrose quasicrystal light-fields.",
    dark: true,
    colors: {
      background: "#020612",
      card: "#071026",
      text: "#f2f9ff",
      accent: "#00f5ff",
      secondary: "#ff2a85",
      border: "#38bdf8",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    fx: {
      glow: "bloom",
      glowColor: "#00f5ff",
      glowColor2: "#ff2a85",
      glowIntensity: 0.96,
      blur: 30,
      glass: 0.74,
      saturation: 2.1,
      border: "iridescent",
      borderOpacity: 0.5,
      radius: "squircle",
      motion: "spring",
      backdropStyle: "liquid",
      cursorEffect: "prism",
      vignette: "subtle",
      sheen: true,
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      parallax: true,
      atmosphere: "prism_spectrum+liquid_glass_caustics+penrose_quasicrystal",
      uiElementFx: "godmode_photonic_crystal",
      iconPackStyle: "godmode_photonic",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
    },
  },
  {
    id: "wizard_godmode_matrioshka_dyson",
    label: "☀️ God-Mode Matrioshka Dyson Brain",
    category: "God-Mode 3099",
    desc: "Kardashev Type-II stellar supercomputer with solar-corona plasma filaments, hex-collector computronium folders, and quantum forge icons.",
    dark: true,
    colors: {
      background: "#070401",
      card: "#140b03",
      text: "#fff8eb",
      accent: "#ff9500",
      secondary: "#00f5d4",
      border: "#f59e0b",
      danger: "#ff453a",
      warning: "#fbbf24",
      success: "#10b981",
      info: "#38bdf8",
    },
    fx: {
      glow: "plasma",
      glowColor: "#ff9500",
      glowColor2: "#00f5d4",
      glowIntensity: 0.96,
      blur: 26,
      glass: 0.64,
      saturation: 1.95,
      border: "metal",
      borderOpacity: 0.54,
      radius: "soft",
      motion: "snappy",
      backdropStyle: "oled",
      cursorEffect: "magnetic",
      vignette: "cinema",
      sheen: true,
      noise: true,
      frostedRim: true,
      innerGlow: true,
      neonPulse: true,
      ambient: true,
      parallax: true,
      atmosphere: "dyson_swarm+tokamak_fusion+eigen_consciousness",
      uiElementFx: "godmode_dyson_lattice",
      iconPackStyle: "godmode_quantum",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
    },
  },
  {
    id: "wizard_godmode_chrono_vault",
    label: "⏳ God-Mode Chrono-Crystalline Vault",
    category: "God-Mode 3099",
    desc: "Time-dilated horological sapphire crystal folders with golden astrolabe indices and retrocausal 4D tesseract time loops.",
    dark: true,
    colors: {
      background: "#040812",
      card: "#0b1326",
      text: "#f4f8ff",
      accent: "#38bdf8",
      secondary: "#fbbf24",
      border: "#60a5fa",
      danger: "#fb7185",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      glow: "aurora",
      glowColor: "#38bdf8",
      glowColor2: "#fbbf24",
      glowIntensity: 0.94,
      blur: 28,
      glass: 0.68,
      saturation: 1.9,
      border: "double",
      borderOpacity: 0.48,
      radius: "round",
      motion: "elastic",
      backdropStyle: "frosted",
      cursorEffect: "prism",
      vignette: "ambient",
      sheen: true,
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      ambient: true,
      parallax: true,
      atmosphere: "chronos_retrocausal+tesseract_4d+starburst",
      uiElementFx: "godmode_chrono_crystal",
      iconPackStyle: "godmode_chrono",
      fontProfile: "swiss_grotesk",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
    },
  },
];

export const PREBUILT_WALLPAPER_SCENES = [
  {
    id: "cupertino_ceramic_studio",
    label: "🍎 Cupertino Ceramic & Titanium HIG",
    dark: true,
    colors: {
      background: "#0c0d10",
      card: "#16181d",
      text: "#f5f5f7",
      accent: "#0a84ff",
      secondary: "#5e5ce6",
      border: "#2c2e35",
      danger: "#ff453a",
      warning: "#ffd60a",
      success: "#30d158",
      info: "#64d2ff",
    },
    fx: {
      uiElementFx: "cupertino_ceramic_bevel",
      iconPackStyle: "cupertino_hig_studio",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
      backdropStyle: "liquid",
      radius: "squircle",
      border: "iridescent",
      glow: "bloom",
      glowColor: "#0a84ff",
      glowColor2: "#5e5ce6",
      blur: 28,
      glass: 0.64,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "tahoe_caustics+cinema_bokeh",
    },
  },
  {
    id: "swiss_geneva_chronograph",
    label: "⌚ Swiss Geneva Sapphire & Rose Gold",
    dark: true,
    colors: {
      background: "#080b11",
      card: "#111722",
      text: "#f8f5f0",
      accent: "#e5a967",
      secondary: "#60a5fa",
      border: "#4a3728",
      danger: "#f87171",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#60a5fa",
    },
    fx: {
      uiElementFx: "swiss_sapphire_chronograph",
      iconPackStyle: "swiss_horology_gold",
      fontProfile: "swiss_grotesk",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
      backdropStyle: "glass",
      radius: "soft",
      border: "metal",
      glow: "soft",
      glowColor: "#e5a967",
      glowColor2: "#60a5fa",
      blur: 24,
      glass: 0.58,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "cinema_bokeh+starburst",
    },
  },
  {
    id: "swedish_field_synth_desk",
    label: "🎛️ Swedish Field Synth Anodized",
    dark: true,
    colors: {
      background: "#141518",
      card: "#1e2025",
      text: "#f2f2f5",
      accent: "#ff5500",
      secondary: "#38bdf8",
      border: "#343842",
      danger: "#ff453a",
      warning: "#ffb800",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "teenage_field_anodized",
      iconPackStyle: "teenage_field_synth",
      fontProfile: "swiss_grotesk",
      cornerProfile: "chamfered",
      iconGlow: "subtle",
      backdropStyle: "matte",
      radius: "soft",
      border: "bevel",
      glow: "soft",
      glowColor: "#ff5500",
      glowColor2: "#38bdf8",
      blur: 16,
      glass: 0.36,
      sheen: true,
      frostedRim: true,
    },
  },
  {
    id: "architectural_cyanotype_studio",
    label: "📐 Architectural Cyanotype & CAD",
    dark: true,
    colors: {
      background: "#061326",
      card: "#0b203d",
      text: "#e6f4ff",
      accent: "#38bdf8",
      secondary: "#facc15",
      border: "#1e4b85",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "blueprint_cad_cyanotype",
      iconPackStyle: "blueprint_cad_pro",
      fontProfile: "drafting_cad",
      cornerProfile: "sharp",
      iconGlow: "xdr_specular",
      backdropStyle: "glass",
      radius: "sharp",
      border: "double",
      glow: "laser",
      glowColor: "#38bdf8",
      glowColor2: "#facc15",
      blur: 18,
      glass: 0.48,
      sheen: true,
      innerGlow: true,
      atmosphere: "hud_reticle",
    },
  },
  {
    id: "kyoto_arashiyama_washi",
    label: "🎋 Kyoto Washi Paper & Sumi Ink",
    dark: false,
    colors: {
      background: "#f7f3eb",
      card: "#fffdf9",
      text: "#1c1917",
      accent: "#c83e2b",
      secondary: "#2d6a4f",
      border: "#d6cbb9",
      danger: "#b91c1c",
      warning: "#b45309",
      success: "#166534",
      info: "#1d4ed8",
    },
    fx: {
      uiElementFx: "kyoto_washi_sumi",
      iconPackStyle: "kyoto_zen_ink",
      fontProfile: "editorial",
      cornerProfile: "rounded",
      iconGlow: "subtle",
      backdropStyle: "frosted",
      radius: "soft",
      border: "flat",
      glow: "soft",
      glowColor: "#c83e2b",
      glowColor2: "#2d6a4f",
      blur: 16,
      glass: 0.38,
      sheen: true,
      atmosphere: "sakura_drift+sunbeams",
    },
  },
  {
    id: "forged_carbon_paddock",
    label: "🏎️ Forged Carbon & Alcantara Paddock",
    dark: true,
    colors: {
      background: "#08090c",
      card: "#12141a",
      text: "#f3f4f6",
      accent: "#ef4444",
      secondary: "#f59e0b",
      border: "#2e323d",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#10b981",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "carbon_kevlar_weave",
      iconPackStyle: "carbon_aerospace",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
      backdropStyle: "oled",
      radius: "soft",
      border: "metal",
      glow: "laser",
      glowColor: "#ef4444",
      glowColor2: "#f59e0b",
      blur: 20,
      glass: 0.54,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "hud_reticle+embers",
    },
  },
  {
    id: "tahoe_aerial_coast",
    label: "🍎 Tahoe Aerial Coast 8K",
    dark: true,
    colors: {
      background: "#060e1c",
      card: "#0d1b30",
      text: "#eef6ff",
      accent: "#00c8ff",
      secondary: "#3b82f6",
      border: "#1f385c",
      danger: "#ff6b81",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "tahoe_glass_folders",
      iconPackStyle: "macos_tahoe_3d",
      backdropStyle: "liquid",
      radius: "squircle",
      glow: "bloom",
      glowColor: "#00c8ff",
      glowColor2: "#3b82f6",
      blur: 28,
      glass: 0.68,
      sheen: true,
      frostedRim: true,
    },
  },
  {
    id: "pro_display_xdr_nebula",
    label: "💻 Pro Display XDR Nebula",
    dark: true,
    colors: {
      background: "#05060a",
      card: "#0d1018",
      text: "#f5f7ff",
      accent: "#5e9eff",
      secondary: "#a855f7",
      border: "#242c40",
      danger: "#ff6b81",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "xdr_titanium_folders",
      iconPackStyle: "pro_studio_xdr",
      backdropStyle: "oled",
      radius: "round",
      glow: "bloom",
      glowColor: "#5e9eff",
      glowColor2: "#a855f7",
      blur: 26,
      glass: 0.6,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
    },
  },
  {
    id: "win11_bloom_rtx",
    label: "🪟 Win 11 Bloom RTX 5090",
    dark: true,
    colors: {
      background: "#080d1a",
      card: "#10192e",
      text: "#eef4ff",
      accent: "#60cdff",
      secondary: "#8b5cf6",
      border: "#243556",
      danger: "#ff7b72",
      warning: "#f2cc60",
      success: "#3fb950",
      info: "#58a6ff",
    },
    fx: {
      uiElementFx: "fluent_mica_folders",
      iconPackStyle: "win11_fluent_pro",
      backdropStyle: "mica",
      radius: "round",
      glow: "aurora",
      glowColor: "#60cdff",
      glowColor2: "#8b5cf6",
      blur: 28,
      glass: 0.62,
      sheen: true,
      frostedRim: true,
    },
  },
  {
    id: "hasselblad_golden_hour",
    label: "📸 8K Hasselblad Golden Hour",
    dark: true,
    colors: {
      background: "#0b0907",
      card: "#16120e",
      text: "#faf4ed",
      accent: "#f59e0b",
      secondary: "#ec4899",
      border: "#332920",
      danger: "#fb7185",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "xdr_titanium_folders",
      iconPackStyle: "hdr_photo_studio",
      backdropStyle: "frosted",
      radius: "round",
      glow: "bloom",
      glowColor: "#f59e0b",
      glowColor2: "#ec4899",
      blur: 24,
      glass: 0.56,
      sheen: true,
      frostedRim: true,
    },
  },
  {
    id: "dolomites_alpine_light",
    label: "🏔️ Dolomites Studio Daylight",
    dark: false,
    colors: {
      background: "#f5f8fc",
      card: "#ffffff",
      text: "#0f172a",
      accent: "#0284c7",
      secondary: "#4f46e5",
      border: "#cbd5e1",
      danger: "#dc2626",
      warning: "#d97706",
      success: "#059669",
      info: "#0284c7",
    },
    fx: {
      uiElementFx: "tahoe_glass_folders",
      iconPackStyle: "nordic_minimal",
      backdropStyle: "liquid",
      radius: "round",
      glow: "soft",
      glowColor: "#0284c7",
      glowColor2: "#4f46e5",
      blur: 24,
      glass: 0.52,
      sheen: true,
      frostedRim: true,
    },
  },
  {
    id: "linux_papirus_workstation",
    label: "🐧 Linux Papirus 4K HiDPI",
    dark: true,
    colors: {
      background: "#0d131a",
      card: "#151f2b",
      text: "#e6edf3",
      accent: "#10b981",
      secondary: "#06b6d4",
      border: "#26374a",
      danger: "#f87171",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "tahoe_glass_folders",
      iconPackStyle: "linux_papirus_pro",
      backdropStyle: "frosted",
      radius: "round",
      glow: "soft",
      glowColor: "#10b981",
      glowColor2: "#06b6d4",
      blur: 20,
      glass: 0.54,
      sheen: true,
    },
  },
  {
    id: "kaleidoscope_mandala_dome",
    label: "🌈 Kaleidoscope Mandala Dome",
    dark: true,
    colors: {
      background: "#0b0318",
      card: "#17072e",
      text: "#fdf4ff",
      accent: "#ff2a85",
      secondary: "#00f5d4",
      border: "#a855f7",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "kaleidoscope_prism",
      iconPackStyle: "psychedelic_trip",
      backdropStyle: "liquid",
      radius: "squircle",
      glow: "aurora",
      glowColor: "#ff2a85",
      glowColor2: "#00f5d4",
      blur: 28,
      glass: 0.68,
      sheen: true,
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      atmosphere: "sacred_mandala+calabi_yau+prism_spectrum",
    },
  },
  {
    id: "lava_lamp_lounge_69",
    label: "🫧 1969 Lava Lamp Lounge",
    dark: true,
    colors: {
      background: "#140414",
      card: "#260926",
      text: "#fff5eb",
      accent: "#ff6b00",
      secondary: "#ff1493",
      border: "#f97316",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#34d399",
      info: "#ff7733",
    },
    fx: {
      uiElementFx: "lava_wax",
      iconPackStyle: "lava_groovy",
      backdropStyle: "liquid",
      radius: "pill",
      glow: "bloom",
      glowColor: "#ff6b00",
      glowColor2: "#ff1493",
      blur: 30,
      glass: 0.66,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "will_o_wisp+cinema_bokeh+aurora",
    },
  },
  {
    id: "mahogany_clockwork_study",
    label: "🕰️ Grandfather Mahogany Clockwork",
    dark: true,
    colors: {
      background: "#120905",
      card: "#21110a",
      text: "#fdf5e6",
      accent: "#e5a93c",
      secondary: "#cd7f32",
      border: "#6e4223",
      danger: "#ef4444",
      warning: "#f59e0b",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "realworld_mahogany_brass",
      iconPackStyle: "realworld_objects",
      backdropStyle: "acrylic",
      radius: "soft",
      border: "metal",
      glow: "ember",
      glowColor: "#e5a93c",
      glowColor2: "#cd7f32",
      blur: 18,
      glass: 0.52,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      iconGlow: "subtle",
      atmosphere: "steampunk_gears+dust_motes",
    },
  },
  {
    id: "cathedral_rose_window",
    label: "⛪ Chartres Stained-Glass Rose Window",
    dark: true,
    colors: {
      background: "#090714",
      card: "#141029",
      text: "#fefce8",
      accent: "#fbbf24",
      secondary: "#38bdf8",
      border: "#6d28d9",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "realworld_stained_glass",
      iconPackStyle: "realworld_objects",
      backdropStyle: "liquid",
      radius: "round",
      border: "iridescent",
      glow: "aurora",
      glowColor: "#fbbf24",
      glowColor2: "#38bdf8",
      blur: 26,
      glass: 0.68,
      sheen: true,
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      iconGlow: "hyper",
      atmosphere: "prism_spectrum+god_rays",
    },
  },
  {
    id: "christmas_evergreen_hearth",
    label: "🎄 Christmas Evergreen & Fairy Lights",
    dark: true,
    colors: {
      background: "#07140c",
      card: "#0e2416",
      text: "#f7fee7",
      accent: "#ef4444",
      secondary: "#facc15",
      border: "#15803d",
      danger: "#f87171",
      warning: "#facc15",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "holiday_festive_glow",
      iconPackStyle: "us_holidays_festive",
      backdropStyle: "frosted",
      radius: "round",
      border: "iridescent",
      glow: "bloom",
      glowColor: "#ef4444",
      glowColor2: "#facc15",
      blur: 26,
      glass: 0.64,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      iconGlow: "neon",
      atmosphere: "snow+embers+fireflies",
    },
  },
  {
    id: "dnd_arcane_grimoire",
    label: "🎲 D&D 5e Arcane Grimoire & d20",
    dark: true,
    colors: {
      background: "#11091c",
      card: "#1d1030",
      text: "#faf5ff",
      accent: "#f59e0b",
      secondary: "#c084fc",
      border: "#6b21a8",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "nerd_arcane_runes",
      iconPackStyle: "nerd_rpg_arcane",
      backdropStyle: "glass",
      radius: "soft",
      border: "double",
      glow: "aurora",
      glowColor: "#f59e0b",
      glowColor2: "#c084fc",
      blur: 24,
      glass: 0.6,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      iconGlow: "hyper",
      atmosphere: "runes+embers",
    },
  },
  {
    id: "starfleet_lcars_bridge",
    label: "🖖 Starfleet LCARS Galaxy Bridge",
    dark: true,
    colors: {
      background: "#05070f",
      card: "#0d1224",
      text: "#f8fafc",
      accent: "#ff9900",
      secondary: "#cc99cc",
      border: "#ff9900",
      danger: "#f43f5e",
      warning: "#fbbf24",
      success: "#34d399",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "nerd_lcars_hud",
      iconPackStyle: "nerd_scifi_fleet",
      backdropStyle: "oled",
      radius: "pill",
      border: "neon",
      glow: "laser",
      glowColor: "#ff9900",
      glowColor2: "#cc99cc",
      blur: 18,
      glass: 0.54,
      sheen: true,
      innerGlow: true,
      iconGlow: "neon",
      atmosphere: "warp_speed+starfield",
    },
  },
  {
    id: "nosferatu_gothic_crypt",
    label: "🧛 Nosferatu Gothic Blood Moon",
    dark: true,
    colors: {
      background: "#090204",
      card: "#160509",
      text: "#ffe4e6",
      accent: "#e11d48",
      secondary: "#9f1239",
      border: "#881337",
      danger: "#f43f5e",
      warning: "#f59e0b",
      success: "#10b981",
      info: "#fb7185",
    },
    fx: {
      uiElementFx: "horror_blood_moon",
      iconPackStyle: "horror_crypt",
      backdropStyle: "oled",
      radius: "sharp",
      border: "double",
      glow: "ember",
      glowColor: "#e11d48",
      glowColor2: "#9f1239",
      blur: 22,
      glass: 0.58,
      sheen: true,
      innerGlow: true,
      iconGlow: "hyper",
      atmosphere: "crimson_ash+embers",
    },
  },
  {
    id: "dali_screen_melt_surreal",
    label: "🫠 Dalí Screen-Melting Distortion",
    dark: true,
    colors: {
      background: "#090414",
      card: "#160a2c",
      text: "#fdf4ff",
      accent: "#ff2a85",
      secondary: "#a3e635",
      border: "#9333ea",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#4ade80",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "screen_melt_ooze",
      iconPackStyle: "horror_crypt",
      backdropStyle: "liquid",
      radius: "squircle",
      border: "iridescent",
      glow: "plasma",
      glowColor: "#ff2a85",
      glowColor2: "#a3e635",
      blur: 26,
      glass: 0.68,
      sheen: true,
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      iconGlow: "hyper",
      atmosphere: "will_o_wisp+abyssal_trench",
    },
  },
  {
    id: "molten_furnace_magma",
    label: "🌋 Molten Glass & Magma Melt",
    dark: true,
    colors: {
      background: "#0d0402",
      card: "#1f0904",
      text: "#fff7ed",
      accent: "#ff5500",
      secondary: "#facc15",
      border: "#9a3412",
      danger: "#ef4444",
      warning: "#facc15",
      success: "#34d399",
      info: "#fb923c",
    },
    fx: {
      uiElementFx: "molten_lava_melt",
      iconPackStyle: "realworld_objects",
      backdropStyle: "liquid",
      radius: "round",
      border: "neon",
      glow: "ember",
      glowColor: "#ff5500",
      glowColor2: "#facc15",
      blur: 24,
      glass: 0.64,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      iconGlow: "hyper",
      atmosphere: "embers+cinema_bokeh",
    },
  },
  {
    id: "crt_degauss_broadcast",
    label: "🧲 CRT Magnet De-Gauss Warp",
    dark: true,
    colors: {
      background: "#05070a",
      card: "#0e131a",
      text: "#e2e8f0",
      accent: "#38bdf8",
      secondary: "#f43f5e",
      border: "#334155",
      danger: "#f43f5e",
      warning: "#facc15",
      success: "#22c55e",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "crt_magnetic_warp",
      iconPackStyle: "nerd_hacker_retro",
      fontProfile: "terminal",
      cornerProfile: "sharp",
      iconGlow: "neon",
      backdropStyle: "oled",
      radius: "sharp",
      border: "double",
      glow: "laser",
      glowColor: "#38bdf8",
      glowColor2: "#f43f5e",
      blur: 14,
      glass: 0.48,
      chromatic: true,
      crtCurve: true,
      atmosphere: "vhs_tracking+matrix",
    },
  },
  {
    id: "liquid_mirage_oasis",
    label: "🌊 Hallucinogenic Liquid Mirage",
    dark: true,
    colors: {
      background: "#041019",
      card: "#092032",
      text: "#ecfeff",
      accent: "#00f5d4",
      secondary: "#38bdf8",
      border: "#0e7490",
      danger: "#fb7185",
      warning: "#facc15",
      success: "#2dd4bf",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "fever_dream_ripple",
      iconPackStyle: "liquid_gems",
      fontProfile: "rounded",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
      backdropStyle: "liquid",
      radius: "squircle",
      border: "iridescent",
      glow: "aurora",
      glowColor: "#00f5d4",
      glowColor2: "#38bdf8",
      blur: 28,
      glass: 0.68,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "abyssal_trench+prism_spectrum",
    },
  },
  {
    id: "godmode_omega_singularity_scene",
    label: "🌌 God-Mode Omega Singularity Horizon",
    dark: true,
    colors: {
      background: "#03020a",
      card: "#09061a",
      text: "#fdfaff",
      accent: "#ffd700",
      secondary: "#a855f7",
      border: "#eab308",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "godmode_omega_halo",
      iconPackStyle: "godmode_celestial",
      fontProfile: "scifi",
      cornerProfile: "squircle_hig",
      iconGlow: "hyper",
      backdropStyle: "liquid",
      radius: "squircle",
      border: "iridescent",
      glow: "aurora",
      glowColor: "#ffd700",
      glowColor2: "#a855f7",
      blur: 30,
      glass: 0.72,
      sheen: true,
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "omega_point_2126+calabi_yau+hawking_horizon",
    },
  },
  {
    id: "godmode_photonic_3099_scene",
    label: "💎 God-Mode 3099 Photonic Metamaterial",
    dark: true,
    colors: {
      background: "#020612",
      card: "#071026",
      text: "#f2f9ff",
      accent: "#00f5ff",
      secondary: "#ff2a85",
      border: "#38bdf8",
      danger: "#ff4d6d",
      warning: "#facc15",
      success: "#00f5d4",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "godmode_photonic_crystal",
      iconPackStyle: "godmode_photonic",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
      backdropStyle: "liquid",
      radius: "squircle",
      border: "iridescent",
      glow: "bloom",
      glowColor: "#00f5ff",
      glowColor2: "#ff2a85",
      blur: 30,
      glass: 0.74,
      sheen: true,
      chromatic: true,
      prismEdge: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "prism_spectrum+liquid_glass_caustics+penrose_quasicrystal",
    },
  },
  {
    id: "godmode_matrioshka_dyson_scene",
    label: "☀️ God-Mode Matrioshka Dyson Brain",
    dark: true,
    colors: {
      background: "#070401",
      card: "#140b03",
      text: "#fff8eb",
      accent: "#ff9500",
      secondary: "#00f5d4",
      border: "#f59e0b",
      danger: "#ff453a",
      warning: "#fbbf24",
      success: "#10b981",
      info: "#38bdf8",
    },
    fx: {
      uiElementFx: "godmode_dyson_lattice",
      iconPackStyle: "godmode_quantum",
      fontProfile: "drafting_cad",
      cornerProfile: "chamfered",
      iconGlow: "xdr_specular",
      backdropStyle: "oled",
      radius: "soft",
      border: "metal",
      glow: "plasma",
      glowColor: "#ff9500",
      glowColor2: "#00f5d4",
      blur: 26,
      glass: 0.64,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "dyson_swarm+tokamak_fusion+eigen_consciousness",
    },
  },
  {
    id: "godmode_solarpunk_3000_scene",
    label: "🌿 God-Mode Year 3000 Solarpunk Archology",
    dark: false,
    colors: {
      background: "#f2fbf6",
      card: "#ffffff",
      text: "#042416",
      accent: "#059669",
      secondary: "#d97706",
      border: "#6ee7b7",
      danger: "#dc2626",
      warning: "#d97706",
      success: "#059669",
      info: "#0284c7",
    },
    fx: {
      uiElementFx: "godmode_neural_synapse",
      iconPackStyle: "godmode_chrono",
      fontProfile: "humanist_hig",
      cornerProfile: "squircle_hig",
      iconGlow: "ambient_p3",
      backdropStyle: "liquid",
      radius: "squircle",
      border: "iridescent",
      glow: "bloom",
      glowColor: "#10b981",
      glowColor2: "#f59e0b",
      blur: 28,
      glass: 0.64,
      sheen: true,
      frostedRim: true,
      innerGlow: true,
      atmosphere: "sunbeams+prism_spectrum+fairy_glade",
    },
  },
];

export const MAX_THEME_NAME_LEN = 40;

export function fitThemeName(baseName, suffix = "") {
  const cleanBase =
    String(baseName || "")
      .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Custom Theme";
  const sfx = String(suffix || "");
  if (!sfx)
    return cleanBase.slice(0, MAX_THEME_NAME_LEN).trim() || "Custom Theme";
  const maxBase = Math.max(1, MAX_THEME_NAME_LEN - sfx.length);
  const trimmedBase =
    cleanBase.length > maxBase ? cleanBase.slice(0, maxBase).trim() : cleanBase;
  return (
    `${trimmedBase}${sfx}`.slice(0, MAX_THEME_NAME_LEN).trim() || "Custom Theme"
  );
}

async function loadStart(key) {
  if (STANDARD[key])
    return {
      ...structuredClone(STANDARD[key]),
      name: fitThemeName(STANDARD[key].name),
      base: fitThemeName(STANDARD[key].name),
      editingId: null,
    };
  const r = await call("themes/get", { key });
  const custom = r.custom;
  return {
    name: custom
      ? fitThemeName(custom.name)
      : fitThemeName(r.theme.name, " (mine)"),
    dark: r.source.dark,
    colors: { ...r.source.colors },
    fx: r.source.fx ? structuredClone(r.source.fx) : undefined,
    base: fitThemeName(custom ? custom.base : r.theme.name),
    editingId: custom ? custom.id : null,
  };
}

export async function openEditor({ from = "", seedKey = "" } = {}) {
  closeTelemetryPopoutHud();
  const initialKey = from || seedKey;
  let themes;
  try {
    themes = (await call("themes/list")).themes;
  } catch (err) {
    toast(err?.message || "The themes couldn't be loaded.", { kind: "error" });
    return;
  }
  const isDark =
    document.documentElement.dataset.theme === "dark" ||
    (!document.documentElement.dataset.theme &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches);
  let start;
  try {
    start = await loadStart(
      initialKey || (isDark ? "standard-dark" : "standard-light"),
    );
  } catch {
    start = await loadStart("standard-dark");
  }
  let draft = start;
  let closed = false;
  let previewVersion = 0;
  const defaultEffects = () => ({
    glow: "soft",
    glowColor: draft.colors.accent,
    glowColor2: draft.colors.secondary || draft.colors.accent,
    blur: 16,
    glass: 0.4,
    glowIntensity: 1,
    borderOpacity: 0.16,
    grain: "none",
    scanlines: "none",
    sheen: false,
    radius: "soft",
    border: "flat",
    motion: "calm",
    noise: false,
    chromatic: false,
    ambient: false,
    atmosphere: "none",
    uiElementFx: "off",
    iconPackStyle: "default",
    fontProfile: "default",
    cornerProfile: "default",
    iconGlow: "off",
  });
  const FIELD_FALLBACKS = {
    backdropStyle: "glass",
    cursorEffect: "spotlight",
    vignette: "none",
    saturation: 1.35,
    uiElementFx: "off",
    iconPackStyle: "default",
    fontProfile: "default",
    cornerProfile: "default",
    iconGlow: "off",
  };

  // -- the form ----------------------------------------------------------------------------------------------------
  const nameInput = h("input", {
    type: "text",
    class: "prop-input theme-name-primary-input",
    maxlength: "40",
    placeholder: "Type a theme name (up to 40 letters)…",
    "aria-label": "Theme name",
    title: "The name shown in the theme gallery (up to 40 characters).",
    value: fitThemeName(draft.name),
  });
  const nameCharCountEl = h(
    "span",
    {
      class: "theme-name-char-count",
      "data-theme-name-count": "true",
      title: "Maximum 40 characters",
    },
    `${fitThemeName(draft.name).length}/${MAX_THEME_NAME_LEN}`,
  );
  const darkBox = h("input", {
    type: "checkbox",
    checked: draft.dark,
    "aria-label": "This is a dark theme",
    title:
      "Tick this when the background is dark. It decides the shadows and the color of the browser's own controls.",
  });
  const notes = h("p", { class: "hint theme-notes", role: "status" });
  const status = h("p", { class: "dialog-error", role: "alert", hidden: true });
  const startSelect = h("select", {
    class: "prop-input",
    "aria-label": "Start from",
    title:
      "Copy the colors and effects of another theme template to work from.",
  });
  const heading = h("p", { class: "hint theme-editor-heading-note" });
  const effectsEnabled = h("input", {
    type: "checkbox",
    checked: !!draft.fx,
    "aria-label": "Enable visual effects",
  });
  const effectControls = h("fieldset", { class: "theme-effect-controls" });
  const effectInputs = new Map();
  const effectField = (key, label, choices, range) => {
    const input = choices
      ? h(
          "select",
          { class: "prop-input", "aria-label": label },
          choices.map((value) => h("option", { value }, value)),
        )
      : h("input", {
          type: range ? "range" : "color",
          min: range?.[0],
          max: range?.[1],
          step: range?.[2],
          "aria-label": label,
        });
    const output = h("output", {});
    const read = () => {
      const fx = draft.fx || defaultEffects();
      const value =
        key === "opacity"
          ? Math.round((1 - fx.glass * 0.6) * 100)
          : (fx[key] ?? defaultEffects()[key] ?? FIELD_FALLBACKS[key]);
      input.value = String(value);
      output.textContent = range
        ? `${value}${key === "opacity" ? "%" : key === "blur" ? "px" : key === "saturation" ? "x" : ""}`
        : "";
    };
    input.addEventListener("input", () => {
      if (!draft.fx) return;
      const value = range ? Number(input.value) : input.value;
      if (key === "opacity") draft.fx.glass = (100 - Number(value)) / 60;
      else draft.fx[key] = value;
      output.textContent = range
        ? `${value}${key === "opacity" ? "%" : key === "blur" ? "px" : key === "saturation" ? "x" : ""}`
        : "";
      refresh();
    });
    effectInputs.set(key, read);
    return h("label", {}, h("span", {}, label), input, output);
  };
  effectControls.append(
    effectField("opacity", "Panel opacity", null, [40, 100, 1]),
    effectField("blur", "Glass blur", null, [0, 32, 1]),
    effectField("glowIntensity", "Glow intensity", null, [0, 1, 0.05]),
    effectField("borderOpacity", "Border strength", null, [0, 1, 0.05]),
    effectField("saturation", "Backdrop saturation", null, [0.5, 2.2, 0.05]),
    effectField("backdropStyle", "Surface material", [
      "glass",
      "liquid",
      "mica",
      "acrylic",
      "frosted",
      "oled",
      "matte",
    ]),
    effectField("glow", "Glow style", [
      "none",
      "soft",
      "neon",
      "bloom",
      "aurora",
      "laser",
      "plasma",
      "ember",
    ]),
    effectField("glowColor", "Glow color"),
    effectField("glowColor2", "Secondary glow color"),
    effectField("radius", "Corner style", [
      "sharp",
      "soft",
      "round",
      "pill",
      "squircle",
    ]),
    effectField("border", "Border style", [
      "flat",
      "gradient",
      "metal",
      "hologram",
      "neon",
      "iridescent",
      "bevel",
      "double",
    ]),
    effectField("motion", "Animation feel", [
      "calm",
      "spring",
      "snappy",
      "elastic",
      "cinematic",
      "zero",
    ]),
    effectField("cursorEffect", "Cursor interaction", [
      "spotlight",
      "ripple",
      "magnetic",
      "prism",
      "none",
    ]),
    effectField("vignette", "Screen vignette", [
      "none",
      "subtle",
      "cinema",
      "ambient",
    ]),
  );
  const effectFlags = [
    ["ambient", "Ambient"],
    ["sheen", "Sheen"],
    ["chromatic", "Chromatic"],
    ["noise", "Noise"],
    ["prismEdge", "Prismatic edge"],
    ["innerGlow", "Inner glow"],
    ["frostedRim", "Specular XDR rim"],
    ["neonPulse", "Neon pulse"],
    ["crtCurve", "CRT curvature"],
    ["parallax", "3D Parallax"],
  ];
  for (const [key, labelText] of effectFlags) {
    const input = h("input", {
      type: "checkbox",
      "aria-label": `${key} effect`,
    });
    effectInputs.set(key, () => {
      input.checked = draft.fx?.[key] ?? false;
    });
    input.addEventListener("change", () => {
      if (draft.fx) {
        draft.fx[key] = input.checked;
        refresh();
      }
    });
    effectControls.append(
      h("label", { class: "check" }, input, h("span", {}, labelText)),
    );
  }
  effectControls.append(
    effectField("grain", "Film grain", ["none", "subtle", "film", "halftone"]),
    effectField("scanlines", "Scanlines", [
      "none",
      "subtle",
      "crt",
      "interlace",
    ]),
    effectField("atmosphere", "Atmospheric effect", [
      ...ATMOSPHERE_IDS,
      ...ATMOSPHERE_MIX_PRESETS.map((m) => m.id),
    ]),
    effectField("uiElementFx", "Folder & toolbar shader", [
      "off",
      "flash_3000_vector_hud",
      "spinning_3d_holo_folders",
      "c4d_mograph_extrude_folders",
      "houdini_procedural_vex_hud",
      "cupertino_ceramic_bevel",
      "swiss_sapphire_chronograph",
      "teenage_field_anodized",
      "blueprint_cad_cyanotype",
      "kyoto_washi_sumi",
      "carbon_kevlar_weave",
      "tahoe_glass_folders",
      "fluent_mica_folders",
      "xdr_titanium_folders",
      "google_material_folders",
      "realworld_mahogany_brass",
      "realworld_stained_glass",
      "holiday_festive_glow",
      "nerd_arcane_runes",
      "nerd_lcars_hud",
      "horror_blood_moon",
      "horror_vhs_static",
      "screen_melt_ooze",
      "molten_lava_melt",
      "crt_magnetic_warp",
      "fever_dream_ripple",
      "fire_folders",
      "slime_drip",
      "storm_wind",
      "cryo_frost",
      "tesla_arcs",
      "mercury_chrome",
      "holo_glitch",
      "void_tentacles",
      "kaleidoscope_prism",
      "lava_wax",
      "acid_warp",
      "oil_slick_chrome",
      "shroom_spores",
      "godmode_omega_halo",
      "godmode_photonic_crystal",
      "godmode_dyson_lattice",
      "godmode_chrono_crystal",
      "godmode_neural_synapse",
      "godmode_zero_point_arc",
    ]),
    effectField("iconPackStyle", "Custom icon pack", [
      "default",
      "godmode_omni_pantheon",
      "macos_sequoia_hig",
      "apple_vision_glass_3d",
      "dev_polyglot_pro",
      "creative_cinema_8k",
      "cyberdeck_matrix_hud",
      "royal_24k_gold_obsidian",
      "anime_mecha_neon",
      "steampunk_brass_clockwork",
      "bioluminescent_eden",
      "holo_prismatic_foil",
      "stained_glass_cathedral_pro",
      "synthwave_outrun_1984",
      "nasa_apollo_telemetry",
      "obsidian_blood_ruby",
      "aurora_nordic_ice",
      "vaporwave_marble_plaza",
      "quantum_superconductor",
      "classic_os_win95",
      "handheld_gameboy",
      "art_deco_gold",
      "bauhaus_primary",
      "memphis_80s_pop",
      "neo_brutalist_flat",
      "ukiyoe_woodblock",
      "pop_art_comic",
      "sketch_chalkboard",
      "clay_soft_3d",
      "origami_papercraft",
      "lowpoly_isometric",
      "thin_line_duotone",
      "mono_high_contrast",
      "terminal_ascii_tui",
      "deep_sea_biolum",
      "desert_sandstone",
      "cottagecore_botanical",
      "cupertino_hig_studio",
      "swiss_horology_gold",
      "teenage_field_synth",
      "blueprint_cad_pro",
      "kyoto_zen_ink",
      "carbon_aerospace",
      "macos_tahoe_3d",
      "win11_fluent_pro",
      "pro_studio_xdr",
      "hdr_photo_studio",
      "linux_papirus_pro",
      "nordic_minimal",
      "google_material_3d",
      "realworld_objects",
      "us_holidays_festive",
      "nerd_rpg_arcane",
      "nerd_scifi_fleet",
      "nerd_hacker_retro",
      "horror_crypt",
      "inferno",
      "slime",
      "storm_tempest",
      "neon_cyber",
      "liquid_gems",
      "cryo_crystal",
      "retro_pixel",
      "xenotech_2126",
      "psychedelic_trip",
      "lava_groovy",
      "op_art_illusion",
      "godmode_celestial",
      "godmode_photonic",
      "godmode_quantum",
      "godmode_chrono",
    ]),
    effectField("iconAnimation", "3D Icon & Folder Animation", [
      "off",
      "folder_3d_spin_turntable",
      "flash_2advanced_vector_hud",
      "folder_3d_flip_origami",
      "gyro_3d_cube_matrix",
      "flash_fwa_kinetic_eq",
      "hologram_3d_projector_beam",
      "quantum_3d_phase_split",
      "m4_liquid_metal_morph",
      "c4d_mograph_cloner_wave",
      "houdini_vex_particle_burst",
      "after_effects_graph_overshoot",
      "unreal_nanite_mesh_lod",
      "blender_geometry_nodes_bloom",
      "raytraced_caustic_refraction",
      "spring_pop_3d",
      "levitate_float",
      "holo_foil_shimmer",
      "orbital_halo_spin",
      "cyber_glitch_pulse",
      "heartbeat_biolum",
      "clockwork_gear_tick",
      "liquid_jelly_morph",
      "plasma_arc_surge",
      "fire_ember_flicker",
      "godmode_pantheon_ascend",
    ]),
    effectField("fontProfile", "Typography profile", [
      "default",
      "humanist_hig",
      "swiss_grotesk",
      "drafting_cad",
      "scifi",
      "terminal",
      "editorial",
      "rounded",
    ]),
    effectField("cornerProfile", "Corner geometry", [
      "default",
      "squircle_hig",
      "chamfered",
      "sharp",
      "rounded",
      "pill",
    ]),
    effectField("iconGlow", "Icon glow", [
      "off",
      "subtle",
      "ambient_p3",
      "xdr_specular",
      "neon",
      "hyper",
    ]),
  );

  // -- Theme Hacker Studio: Deep CSS Token Overrides (customVars) & Personal Custom CSS (customCss) ----------------
  const HACKABLE_TOKENS = [
    ["surface-elevated", "Elevated surface (--surface-elevated)"],
    ["surface-sunken", "Sunken surface (--surface-sunken)"],
    ["selected", "Selected row fill (--selected)"],
    ["selected-text", "Selected row text (--selected-text)"],
    ["hover", "Row hover fill (--hover)"],
    ["border-strong", "Strong border (--border-strong)"],
    ["shadow", "Window shadow (--shadow)"],
  ];
  const customVarInputs = new Map();
  const customVarGrid = h(
    "div",
    { class: "theme-hacker-tokens" },
    ...HACKABLE_TOKENS.map(([tokenKey, labelText]) => {
      const inp = h("input", {
        type: "text",
        class: "prop-input",
        "data-custom-var": tokenKey,
        "aria-label": labelText,
        maxlength: "120",
        placeholder: "Auto (or #hex / rgba / shadow)…",
      });
      inp.addEventListener("input", () => {
        effectsEnabled.checked = true;
        effectControls.disabled = false;
        draft.fx ??= defaultEffects();
        draft.fx.customVars ??= {};
        const val = inp.value.trim();
        if (val) draft.fx.customVars[tokenKey] = val;
        else delete draft.fx.customVars[tokenKey];
        if (!Object.keys(draft.fx.customVars).length)
          delete draft.fx.customVars;
        refresh();
      });
      customVarInputs.set(tokenKey, inp);
      return h(
        "label",
        { class: "field" },
        h("span", { class: "field-label" }, labelText),
        inp,
      );
    }),
  );

  const customCssInput = h("textarea", {
    class: "prop-input theme-export",
    rows: "4",
    "data-custom-css-input": "true",
    "aria-label": "Personal custom CSS overrides",
    maxlength: "6000",
    placeholder:
      "/* Hack any File Manager selector! e.g. .row.is-folder, #toolbar-row, .c-icon */\n.row.is-folder:hover { transform: scale(1.01); }",
  });
  customCssInput.addEventListener("input", () => {
    effectsEnabled.checked = true;
    effectControls.disabled = false;
    draft.fx ??= defaultEffects();
    const val = customCssInput.value.trim();
    if (val) draft.fx.customCss = val;
    else delete draft.fx.customCss;
    refresh();
  });

  const syncHackerInputs = () => {
    const cv = draft.fx?.customVars ?? {};
    for (const [k, inp] of customVarInputs) {
      inp.value = cv[k] ?? "";
    }
    customCssInput.value = draft.fx?.customCss ?? "";
  };

  const applyHackMutator = (mut) => {
    effectsEnabled.checked = true;
    effectControls.disabled = false;
    draft.dark = mut.dark;
    darkBox.checked = mut.dark;
    draft.colors = { ...draft.colors, ...mut.colors };
    draft.fx = {
      ...defaultEffects(),
      ...(draft.fx ?? {}),
      ...structuredClone(mut.fx),
      ...(mut.customCss ? { customCss: mut.customCss } : {}),
    };
    for (const [key, { picker, text }] of rows) {
      const v = draft.colors[key] ?? "";
      text.removeAttribute("aria-invalid");
      text.value = v;
      if (isHex(v)) picker.value = v;
    }
    for (const read of effectInputs.values()) read();
    syncHackerInputs();
    refresh();
    toast(`Injected hack preset: ${mut.label}`, { kind: "info" });
  };

  // -- 🪄 Special Effects Design Wizard ---------------------------------------------------------------------------
  const WIZARD_SURFACE_SHADERS = [
    ["flash_3000_vector_hud", "⚡ Futuristic Flash 3000 Vector HUD"],
    ["spinning_3d_holo_folders", "🌪️ 3D Spinning Folder Holo-Turntable"],
    ["c4d_mograph_extrude_folders", "🎛️ Cinema 4D MoGraph Step-Effector"],
    ["houdini_procedural_vex_hud", "💥 Houdini VEX Procedural Spline HUD"],
    ["cupertino_ceramic_bevel", " Cupertino Ceramic & Specular Glass"],
    ["swiss_sapphire_chronograph", "⌚ Swiss Horology Sapphire & Brass"],
    ["teenage_field_anodized", "🎛️ Teenage Field Anodized Alloy"],
    ["blueprint_cad_cyanotype", "📐 Blueprint Cyanotype CAD Grid"],
    ["kyoto_washi_sumi", "🍵 Kyoto Washi Paper & Sumi Ink"],
    ["carbon_kevlar_weave", "🏎️ Aerospace Carbon & Kevlar Weave"],
    ["screen_melt_ooze", "🫠 Dalí Screen-Melting Ooze"],
    ["molten_lava_melt", "🌋 Molten Glass & Magma Melt"],
    ["crt_magnetic_warp", "🧲 CRT Degauss Magnetic Warp"],
    ["fever_dream_ripple", "🌊 Hallucinogenic Liquid Ripple"],
    ["realworld_mahogany_brass", "🕰️ Mahogany & Brass"],
    ["realworld_stained_glass", "⛪ Stained Glass & Lead"],
    ["holiday_festive_glow", "🎄 Holiday Fairy Lights"],
    ["nerd_arcane_runes", "🎲 Arcane Gold Runes"],
    ["nerd_lcars_hud", "🖖 Starfleet LCARS HUD"],
    ["horror_blood_moon", "🧛 Gothic Blood Moon"],
    ["horror_vhs_static", "📼 VHS Tracking Glitch"],
    ["tahoe_glass_folders", "🍎 Tahoe Liquid Glass"],
    ["xdr_titanium_folders", "💎 M4 XDR Titanium"],
    ["fire_folders", "🔥 Compiz Inferno"],
    ["slime_drip", "🧪 Bio-Slime Ooze"],
    ["kaleidoscope_prism", "🌈 Kaleidoscope Prism"],
  ];

  const WIZARD_ICON_PACKS = [
    ["godmode_omni_pantheon", "⚡ God-Mode Omni-Pantheon Supreme"],
    ["creative_cinema_8k", "🎬 8K Cinema, DAW & 3D Studio"],
    ["dev_polyglot_pro", "🧑‍💻 Polyglot Dev, AI & DevOps"],
    ["cyberdeck_matrix_hud", "📟 Cyberdeck Matrix & Netrunner"],
    ["classic_os_win95", "🖥️ Classic OS Desktop"],
    ["handheld_gameboy", "🎮 Game Boy LCD"],
    ["art_deco_gold", "🏛️ Art Deco Gold"],
    ["bauhaus_primary", "🔺 Bauhaus"],
    ["memphis_80s_pop", "🎉 Memphis 80s"],
    ["neo_brutalist_flat", "◼️ Neo-Brutalist"],
    ["ukiyoe_woodblock", "🌊 Ukiyo-e"],
    ["pop_art_comic", "💥 Pop-Art Comic"],
    ["sketch_chalkboard", "✏️ Chalkboard Sketch"],
    ["clay_soft_3d", "🧸 Soft Clay 3D"],
    ["origami_papercraft", "🦢 Origami Paper"],
    ["lowpoly_isometric", "🔷 Low-Poly Isometric"],
    ["thin_line_duotone", "〰️ Thin Line Duotone"],
    ["mono_high_contrast", "◐ High-Contrast Mono"],
    ["terminal_ascii_tui", "⌨️ Terminal TUI"],
    ["deep_sea_biolum", "🐙 Deep Sea Glow"],
    ["desert_sandstone", "🏜️ Desert Sandstone"],
    ["cottagecore_botanical", "🌿 Cottagecore Botanical"],
    ["holo_prismatic_foil", "🃏 Holographic Prismatic Foil"],
    ["cupertino_hig_studio", " Cupertino HIG Studio"],
    ["swiss_horology_gold", "⌚ Swiss Horology Gold"],
    ["teenage_field_synth", "🎛️ Teenage Field Synth"],
    ["blueprint_cad_pro", "📐 Blueprint CAD Pro"],
    ["kyoto_zen_ink", "🍵 Kyoto Zen Ink"],
    ["carbon_aerospace", "🏎️ Carbon Aerospace"],
    ["realworld_objects", "🕰️ Real-World Objects"],
    ["us_holidays_festive", "🎄 US Holidays Festive"],
    ["nerd_rpg_arcane", "🎲 D&D & Arcane RPG"],
    ["nerd_scifi_fleet", "🖖 Starfleet & Sci-Fi"],
    ["nerd_hacker_retro", "🕹️ Hacker & 16-Bit Retro"],
    ["horror_crypt", "🧛 Gothic Horror Crypt"],
    ["macos_tahoe_3d", "🍎 macOS Tahoe 3D"],
    ["pro_studio_xdr", "💎 Pro Studio XDR"],
  ];

  const WIZARD_PARTICLE_LAYERS = [
    ["none", "None"],
    ["steampunk_gears", "⚙️ Clockwork Brass Gears"],
    ["dust_motes", "✨ Sunlit Dust Motes"],
    ["prism_spectrum", "🌈 Stained-Glass Prism Rays"],
    ["god_rays", "☀️ Volumetric God Rays"],
    ["embers", "🔥 Hearth & Forge Embers"],
    ["snow", "❄️ Winter Snowfall"],
    ["fireflies", "🏮 Festive Fairy Fireflies"],
    ["starburst", "🎆 Fireworks Starburst"],
    ["autumn_leaves", "🍂 Autumn Harvest Leaves"],
    ["sakura", "🌸 Spring Blossoms"],
    ["runes", "🔮 Arcane Spell Runes"],
    ["warp_speed", "🚀 Relativistic Warp Stars"],
    ["matrix", "💻 Mainframe Cipher Rain"],
    ["crimson_ash", "🩸 Gothic Crimson Ash"],
    ["will_o_wisp", "🎃 Haunted Will-o'-Wisps"],
    ["vhs_tracking", "📼 VHS Tracking Static"],
    ["abyssal_trench", "🐙 Abyssal Trench Biolume"],
    ["cinema_bokeh", "🎬 85mm Anamorphic Bokeh"],
  ];

  const wizardAtmo1 = h(
    "select",
    {
      class: "prop-input",
      "data-sfx-wizard-atmo-layer1": "true",
      "aria-label": "Primary particle layer",
    },
    WIZARD_PARTICLE_LAYERS.map(([id, label]) =>
      h("option", { value: id }, label),
    ),
  );
  const wizardAtmo2 = h(
    "select",
    {
      class: "prop-input",
      "data-sfx-wizard-atmo-layer2": "true",
      "aria-label": "Secondary particle layer",
    },
    WIZARD_PARTICLE_LAYERS.map(([id, label]) =>
      h("option", { value: id }, label),
    ),
  );
  const wizardAtmo3 = h(
    "select",
    {
      class: "prop-input",
      "data-sfx-wizard-atmo-layer3": "true",
      "aria-label": "Tertiary particle layer",
    },
    WIZARD_PARTICLE_LAYERS.map(([id, label]) =>
      h("option", { value: id }, label),
    ),
  );
  wizardAtmo1.value = "steampunk_gears";
  wizardAtmo2.value = "dust_motes";
  wizardAtmo3.value = "none";

  const applyWizardRecipe = (recipe) => {
    effectsEnabled.checked = true;
    effectControls.disabled = false;
    draft.dark = recipe.dark;
    darkBox.checked = recipe.dark;
    draft.colors = { ...draft.colors, ...recipe.colors };
    draft.fx = {
      ...defaultEffects(),
      ...(draft.fx ?? {}),
      ...structuredClone(recipe.fx),
    };
    const parts = String(recipe.fx.atmosphere || "")
      .split("+")
      .filter(Boolean);
    if (parts[0] && WIZARD_PARTICLE_LAYERS.some(([k]) => k === parts[0]))
      wizardAtmo1.value = parts[0];
    if (parts[1] && WIZARD_PARTICLE_LAYERS.some(([k]) => k === parts[1]))
      wizardAtmo2.value = parts[1];
    else wizardAtmo2.value = "none";
    if (parts[2] && WIZARD_PARTICLE_LAYERS.some(([k]) => k === parts[2]))
      wizardAtmo3.value = parts[2];
    else wizardAtmo3.value = "none";
    for (const [key, { picker, text }] of rows) {
      const v = draft.colors[key] ?? "";
      text.removeAttribute("aria-invalid");
      text.value = v;
      if (isHex(v)) picker.value = v;
    }
    for (const read of effectInputs.values()) read();
    syncHackerInputs();
    refresh();
    toast(`🪄 Special Effects Wizard applied: ${recipe.label}`, {
      kind: "success",
    });
  };

  const sfxDesignWizard = h(
    "details",
    { class: "theme-sfx-wizard", "data-sfx-wizard": "true", open: true },
    h(
      "summary",
      { class: "theme-sfx-wizard-summary" },
      "🪄 Special Effects Design Wizard — Real-World Objects, Tactile Shaders & Multi-Layer Particle Alchemy",
    ),
    h(
      "p",
      { class: "hint" },
      "Compose rich, tactile real-world objects (Mahogany Clockwork, Stained Glass, Vinyl Jukebox, Pinball Backglass), US Holiday lights, Nerd RPG/Sci-Fi HUDs, or Gothic Horror effects in 4 guided steps — or launch any 1-click Wizard Recipe below.",
    ),
    h(
      "div",
      { class: "theme-sfx-wizard-steps" },
      h(
        "div",
        { class: "theme-sfx-wizard-step" },
        h(
          "div",
          { class: "theme-sfx-wizard-step-title" },
          "Step 1 · Tactile Object & Folder Surface Shader",
        ),
        h(
          "div",
          {
            class: "theme-preset-strip",
            role: "group",
            "aria-label": "Wizard surface shaders",
          },
          ...WIZARD_SURFACE_SHADERS.map(([shaderId, shaderLabel]) =>
            h(
              "button",
              {
                type: "button",
                class: "theme-filter-pill",
                "data-sfx-wizard-surface": shaderId,
                onclick: () => {
                  effectsEnabled.checked = true;
                  effectControls.disabled = false;
                  draft.fx ??= defaultEffects();
                  draft.fx.uiElementFx = shaderId;
                  draft.fx.sheen = true;
                  draft.fx.frostedRim = true;
                  draft.fx.innerGlow = true;
                  for (const read of effectInputs.values()) read();
                  refresh();
                  toast(`Surface shader set to ${shaderLabel}`, {
                    kind: "info",
                  });
                },
              },
              shaderLabel,
            ),
          ),
        ),
      ),
      h(
        "div",
        { class: "theme-sfx-wizard-step" },
        h(
          "div",
          { class: "theme-sfx-wizard-step-title" },
          "Step 2 · 3D Object & Collection Icon Pack",
        ),
        h(
          "div",
          {
            class: "theme-preset-strip",
            role: "group",
            "aria-label": "Wizard 3D icon packs",
          },
          ...WIZARD_ICON_PACKS.map(([packId, packLabel]) =>
            h(
              "button",
              {
                type: "button",
                class: "theme-filter-pill",
                "data-sfx-wizard-icons": packId,
                onclick: () => {
                  effectsEnabled.checked = true;
                  effectControls.disabled = false;
                  draft.fx ??= defaultEffects();
                  draft.fx.iconPackStyle = packId;
                  if (!draft.fx.iconGlow || draft.fx.iconGlow === "off")
                    draft.fx.iconGlow = "neon";
                  for (const read of effectInputs.values()) read();
                  refresh();
                  toast(`3D Icon Pack set to ${packLabel}`, { kind: "info" });
                },
              },
              packLabel,
            ),
          ),
        ),
      ),
      h(
        "div",
        { class: "theme-sfx-wizard-step" },
        h(
          "div",
          { class: "theme-sfx-wizard-step-title" },
          "Step 3 · Multi-Layer Atmospheric Particle Combiner",
        ),
        h(
          "div",
          { class: "theme-sfx-wizard-atmo-row" },
          h(
            "label",
            { class: "field" },
            h("span", { class: "field-label" }, "Layer 1 (Primary)"),
            wizardAtmo1,
          ),
          h(
            "label",
            { class: "field" },
            h("span", { class: "field-label" }, "Layer 2 (Overlay)"),
            wizardAtmo2,
          ),
          h(
            "label",
            { class: "field" },
            h("span", { class: "field-label" }, "Layer 3 (Accent)"),
            wizardAtmo3,
          ),
          h(
            "button",
            {
              type: "button",
              class: "btn primary",
              "data-sfx-wizard-combine-atmo": "true",
              onclick: () => {
                effectsEnabled.checked = true;
                effectControls.disabled = false;
                draft.fx ??= defaultEffects();
                const chosen = [
                  ...new Set(
                    [
                      wizardAtmo1.value,
                      wizardAtmo2.value,
                      wizardAtmo3.value,
                    ].filter((v) => v && v !== "none"),
                  ),
                ];
                draft.fx.atmosphere = chosen.length ? chosen.join("+") : "none";
                draft.fx.ambient = chosen.length > 0;
                for (const read of effectInputs.values()) read();
                refresh();
                toast(`Combined particle stack: ${draft.fx.atmosphere}`, {
                  kind: "success",
                });
              },
            },
            "✨ Fuse Particle Stack",
          ),
        ),
      ),
      h(
        "div",
        { class: "theme-sfx-wizard-step" },
        h(
          "div",
          { class: "theme-sfx-wizard-step-title" },
          "Step 4 · 1-Click Special Effects Wizard Recipes",
        ),
        h(
          "div",
          {
            class: "theme-sfx-wizard-grid",
            role: "group",
            "aria-label": "Special Effects Design Wizard recipes",
          },
          ...SPECIAL_EFFECTS_DESIGN_WIZARD_RECIPES.map((recipe) =>
            h(
              "button",
              {
                type: "button",
                class: "theme-sfx-wizard-card",
                "data-sfx-wizard-recipe": recipe.id,
                title: recipe.desc,
                onclick: () => applyWizardRecipe(recipe),
              },
              h(
                "span",
                { class: "theme-sfx-wizard-card-cat" },
                recipe.category,
              ),
              h(
                "strong",
                { class: "theme-sfx-wizard-card-title" },
                recipe.label,
              ),
              h("span", { class: "theme-sfx-wizard-card-desc" }, recipe.desc),
            ),
          ),
        ),
        h(
          "div",
          { class: "theme-pill-row" },
          h(
            "button",
            {
              type: "button",
              class: "btn",
              "data-sfx-wizard-random": "true",
              onclick: () => {
                const rndRecipe =
                  SPECIAL_EFFECTS_DESIGN_WIZARD_RECIPES[
                    Math.floor(
                      Math.random() *
                        SPECIAL_EFFECTS_DESIGN_WIZARD_RECIPES.length,
                    )
                  ];
                applyWizardRecipe(rndRecipe);
              },
            },
            "🎲 Surprise Wizard Alchemy",
          ),
        ),
      ),
    ),
  );

  const hackerStudio = h(
    "details",
    { class: "theme-hacker-studio", "data-hacker-studio": "true", open: true },
    h(
      "summary",
      { class: "theme-hacker-summary" },
      "🛠️ Theme Hacker Lab — 1-Click Nostalgia/Storm Mutators, Deep Token Overrides & Custom CSS",
    ),
    h(
      "p",
      { class: "hint" },
      "Hack any premade or custom theme to death! Inject Compiz burning folders, 90s Linux/CDE bevels, green-phosphor CRT shaders, override internal --* design tokens, or write custom CSS rules that travel with your theme when shared.",
    ),
    h(
      "div",
      {
        class: "theme-preset-strip",
        role: "group",
        "aria-label": "1-Click Theme Hacker Mutators",
      },
      ...THEME_HACK_MUTATORS.map((mut) =>
        h(
          "button",
          {
            type: "button",
            class: "theme-preset-pill",
            "data-hack-mutate": mut.id,
            "data-hack-mutator": mut.id,
            title: mut.desc,
            onclick: () => applyHackMutator(mut),
          },
          mut.label,
        ),
      ),
      h(
        "button",
        {
          type: "button",
          class: "theme-preset-pill",
          "data-hack-mutate": "chaos_hack",
          title:
            "Randomize colors, multi-layer weather/storm FX, folder shader, and icon pack for a 1-of-a-kind personal creation.",
          onclick: () => {
            const rndMut =
              THEME_HACK_MUTATORS[
                Math.floor(Math.random() * THEME_HACK_MUTATORS.length)
              ];
            const rndHue = Math.floor(Math.random() * 360);
            const nextCols = harmonizeFromAccent(
              hslToHex(rndHue, 90, 60),
              true,
            );
            applyHackMutator({
              ...rndMut,
              label: "🎲 Chaos Hack",
              colors: nextCols,
              fx: {
                ...rndMut.fx,
                glowColor: nextCols.accent,
                glowColor2: nextCols.secondary,
              },
            });
          },
        },
        "🎲 Total Chaos Mutator",
      ),
    ),
    customVarGrid,
    h(
      "div",
      { class: "theme-hacker-css-wrap" },
      h(
        "div",
        { class: "theme-pill-row" },
        h("span", { class: "theme-pill-label" }, "💉 Inject CSS Snippet:"),
        ...CUSTOM_CSS_SNIPPETS.map((snip) =>
          h(
            "button",
            {
              type: "button",
              class: "theme-filter-pill",
              "data-css-snippet": snip.id || snip.label,
              onclick: () => {
                effectsEnabled.checked = true;
                effectControls.disabled = false;
                draft.fx ??= defaultEffects();
                const cur = customCssInput.value.trim();
                customCssInput.value = cur ? `${cur}\n${snip.css}` : snip.css;
                draft.fx.customCss = customCssInput.value;
                refresh();
              },
            },
            snip.label,
          ),
        ),
      ),
      customCssInput,
    ),
  );

  effectsEnabled.addEventListener("change", () => {
    draft.fx = effectsEnabled.checked ? defaultEffects() : undefined;
    effectControls.disabled = !draft.fx;
    for (const read of effectInputs.values()) read();
    syncHackerInputs();
    refresh();
  });

  const rows = new Map();
  const field = ([key, label, tip]) => {
    const picker = h("input", {
      type: "color",
      class: "theme-color",
      "aria-label": `${label} color picker`,
      title: tip,
      value: draft.colors[key] ?? "#808080",
    });
    const text = h("input", {
      type: "text",
      class: "prop-input theme-hex",
      maxlength: "7",
      spellcheck: "false",
      "aria-label": `${label} as a hex code`,
      title: `${tip} Type a code like #1a2b3c.`,
      value: draft.colors[key] ?? "",
    });
    const set = (value) => {
      if (!isHex(value)) {
        text.setAttribute("aria-invalid", "true");
        return;
      }
      text.removeAttribute("aria-invalid");
      draft.colors[key] = value.toLowerCase();
      picker.value = draft.colors[key];
      text.value = draft.colors[key];
      refresh();
    };
    picker.addEventListener("input", () => set(picker.value));
    text.addEventListener("input", () => {
      if (isHex(text.value)) set(text.value);
      else text.setAttribute("aria-invalid", String(text.value !== ""));
    });
    rows.set(key, { picker, text });
    return h(
      "div",
      { class: "theme-field" },
      h("span", { class: "theme-field-label", title: tip }, label),
      picker,
      text,
    );
  };

  const applyColorHarmony = (nextColors, nextDark = draft.dark) => {
    draft.dark = nextDark;
    darkBox.checked = nextDark;
    draft.colors = { ...draft.colors, ...nextColors };
    if (draft.fx) {
      draft.fx.glowColor = draft.colors.accent;
      draft.fx.glowColor2 = draft.colors.secondary || draft.colors.accent;
    }
    for (const [key, { picker, text }] of rows) {
      const v = draft.colors[key] ?? "";
      text.removeAttribute("aria-invalid");
      text.value = v;
      if (isHex(v)) picker.value = v;
    }
    for (const read of effectInputs.values()) read();
    refresh();
  };

  // Wallpaper / Image Chameleon Palette Extractor input
  const imageInput = h("input", {
    type: "file",
    accept: "image/*",
    "data-extract-image-input": "true",
    "aria-label": "Choose an image or wallpaper to extract theme colors from",
    style: "display:none",
  });
  imageInput.addEventListener("change", () => {
    const file = imageInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = 64;
          c.height = 64;
          const ctx2d = c.getContext("2d");
          ctx2d.drawImage(img, 0, 0, 64, 64);
          const pixels = ctx2d.getImageData(0, 0, 64, 64).data;
          const extracted = extractPaletteFromPixels(pixels, {
            name:
              file.name.replace(/\.[^.]+$/, "").slice(0, 32) ||
              "Wallpaper Theme",
          });
          applyColorHarmony(extracted.colors, extracted.dark);
          toast(`Extracted theme palette from "${file.name}"!`, {
            kind: "success",
          });
        } catch {
          toast("Could not sample image pixels.", { kind: "error" });
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });

  const harmonyBar = h(
    "div",
    {
      class: "theme-harmony-bar",
      role: "group",
      "aria-label": "Color harmony tools",
    },
    h("span", { class: "theme-pill-label" }, "Palette tools:"),
    h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-harmony": "accent",
        title:
          "Generate harmonious background, panel, border, text and status colors from your current Accent color.",
        onclick: () =>
          applyColorHarmony(
            harmonizeFromAccent(
              draft.colors.accent || "#6ea8ff",
              darkBox.checked,
            ),
            darkBox.checked,
          ),
      },
      "🎨 Auto-harmonize from Accent",
    ),
    h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-harmony": "invert",
        title:
          "Flip this theme between Dark and Light mode while keeping your Accent color harmony.",
        onclick: () => {
          const nextDark = !darkBox.checked;
          applyColorHarmony(
            harmonizeFromAccent(draft.colors.accent || "#6ea8ff", nextDark),
            nextDark,
          );
        },
      },
      "🔄 Invert Dark / Light",
    ),
    h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-harmony": "random",
        title: "Generate a fresh random accent and harmonized color palette.",
        onclick: () => {
          const rndAccent = hslToHex(
            Math.floor(Math.random() * 360),
            82,
            darkBox.checked ? 62 : 45,
          );
          applyColorHarmony(
            harmonizeFromAccent(rndAccent, darkBox.checked),
            darkBox.checked,
          );
        },
      },
      "🎲 Randomize palette",
    ),
    ...COLOR_HARMONY_CHORDS.map((chord) =>
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill",
          "data-harmony-chord": chord.id,
          title: `${chord.label}: ${chord.desc}`,
          onclick: () => {
            const res = computeColorHarmonyChord(
              draft.colors.accent || "#6ea8ff",
              chord.id,
              darkBox.checked,
            );
            applyColorHarmony(res.colors, res.dark);
            toast(
              `${chord.label} applied (WCAG ${res.contrastRatio}:1 · UI ${res.uiContrastRatio}:1)`,
              { kind: "info" },
            );
          },
        },
        chord.label,
      ),
    ),
    h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-extract-image-btn": "true",
        title:
          "Pick any wallpaper or image file to automatically extract a matching OKLab theme palette.",
        onclick: () => imageInput.click(),
      },
      "🖼️ Extract from Wallpaper…",
    ),
    h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-editor-paste-theme": "true",
        title:
          "Paste a CCFM-THEME-v1 code, CCFM-PACK-v1 bundle, CSS, or Theme JSON directly from your clipboard (⌘V / Ctrl+V).",
        onclick: async () => {
          await pasteImportThemesFromClipboard({
            applyFirst: true,
            onImported: (res) => {
              if (res?.first) {
                load({
                  name: res.first.name,
                  dark: res.first.dark,
                  colors: { ...draft.colors, ...res.first.colors },
                  fx: res.first.fx,
                  base: res.first.base || "Clipboard Paste",
                  editingId: res.first.id,
                });
              }
            },
          });
        },
      },
      "📋 Paste Theme (⌘V)",
    ),
    h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-editor-copy-share": "true",
        title:
          "Copy a 1-line CCFM-THEME-v1 share code for the theme you are currently editing to your clipboard.",
        onclick: async (e) => {
          try {
            const currentDraft = {
              ...draftBody(),
              name: nameInput.value.trim() || "Untitled",
            };
            const { shareCode } = await call("themes/custom/export", {
              theme: currentDraft,
            });
            const ok = await copyToClipboard(shareCode);
            if (ok) {
              flashCopied(e.currentTarget, "✓ Copied Code!");
              toast("Copied 1-line CCFM-THEME-v1 share code to clipboard!", {
                kind: "success",
              });
            } else {
              await exportText();
            }
          } catch (err) {
            toast(err?.message || "Could not copy share code.", {
              kind: "error",
            });
          }
        },
      },
      "📤 Copy Share Code",
    ),
    h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-editor-save-file": "true",
        title:
          "Save the current theme as a .theme.json file directly into your active folder.",
        onclick: async (e) => {
          const currentDraft = {
            ...draftBody(),
            name: nameInput.value.trim() || "Untitled",
          };
          const jsonText = JSON.stringify(
            { format: EXPORT_FORMAT, version: 1, ...currentDraft },
            null,
            2,
          );
          const slug =
            (currentDraft.name || "custom-theme")
              .toLowerCase()
              .replace(/[^a-z0-9_-]+/g, "-")
              .replace(/^-+|-+$/g, "") || "custom-theme";
          const saved = await saveThemeFileToFolder({
            filename: `${slug}.theme.json`,
            content: jsonText,
          });
          if (saved) flashCopied(e.currentTarget, "✓ Saved File!");
        },
      },
      "💾 Save .theme.json",
    ),
    imageInput,
  );

  const prebuiltPictureStrip = h(
    "div",
    {
      class: "theme-preset-strip",
      role: "group",
      "aria-label": "Pre-built high-end picture and wallpaper palettes",
    },
    h(
      "span",
      { class: "theme-pill-label" },
      "🖼️ Pre-Built Studio Pictures & 3D Folders:",
    ),
    ...PREBUILT_WALLPAPER_SCENES.map((scene) =>
      h(
        "button",
        {
          type: "button",
          class: "theme-preset-pill",
          "data-prebuilt-picture": scene.id,
          title: `Apply pre-built ${scene.label} wallpaper palette + matching 3D Regular Folder & Picture Icon Pack with zero manual setup.`,
          onclick: () => {
            effectsEnabled.checked = true;
            effectControls.disabled = false;
            draft.fx = {
              ...defaultEffects(),
              ...(draft.fx ?? {}),
              ...structuredClone(scene.fx),
            };
            applyColorHarmony(scene.colors, scene.dark);
            syncHackerInputs();
            toast(
              `Applied pre-built studio picture & 3D folder kit: ${scene.label}`,
              { kind: "success" },
            );
          },
        },
        scene.label,
      ),
    ),
  );

  const presetStrip = h(
    "div",
    {
      class: "theme-preset-strip",
      role: "group",
      "aria-label": "Effect style presets",
    },
    ...EDITOR_FX_PRESETS.map((preset) =>
      h(
        "button",
        {
          type: "button",
          class: "theme-preset-pill",
          "data-fx-preset": preset.id,
          title: `Apply ${preset.label} effect settings while keeping your current colors.`,
          onclick: () => {
            effectsEnabled.checked = true;
            effectControls.disabled = false;
            const curAtmo = draft.fx?.atmosphere;
            draft.fx = {
              ...defaultEffects(),
              ...preset.fx,
              glowColor: draft.colors.accent || "#6ea8ff",
              glowColor2:
                draft.colors.secondary || draft.colors.accent || "#6ea8ff",
              ...(curAtmo && curAtmo !== "none" ? { atmosphere: curAtmo } : {}),
            };
            for (const read of effectInputs.values()) read();
            syncHackerInputs();
            refresh();
          },
        },
        preset.label,
      ),
    ),
  );

  const syncNameCharCount = () => {
    const len = nameInput.value.length;
    nameCharCountEl.textContent = `${len}/${MAX_THEME_NAME_LEN}`;
    nameCharCountEl.classList.toggle("is-near-limit", len >= 36);
  };

  /** Fills the form from `next` (a theme to start from, or imported text). */
  const load = (next) => {
    draft = {
      ...next,
      name: fitThemeName(next?.name || "My Custom Theme", ""),
    };
    nameInput.value = draft.name;
    syncNameCharCount();
    darkBox.checked = draft.dark;
    effectsEnabled.checked = !!draft.fx;
    effectControls.disabled = !draft.fx;
    for (const read of effectInputs.values()) read();
    syncHackerInputs();
    for (const [key, { picker, text }] of rows) {
      const v = draft.colors[key] ?? "";
      text.removeAttribute("aria-invalid");
      text.value = v;
      if (isHex(v)) picker.value = v;
    }
    heading.textContent = draft.editingId
      ? `You are changing your theme "${draft.name}". Save replaces it; Save as a copy keeps it.`
      : draft.base
        ? `This is a new theme, started from ${draft.base}.`
        : "This is a new theme.";
    renderTemplateBrowserCards();
    refresh();
  };

  const contrastBar = h("div", {
    class: "theme-contrast-inspector",
    "aria-label": "WCAG contrast ratios",
  });
  const renderContrast = (items) => {
    if (!Array.isArray(items) || !items.length) {
      contrastBar.replaceChildren();
      return;
    }
    contrastBar.replaceChildren(
      h("span", { class: "theme-contrast-title" }, "WCAG contrast:"),
      ...items.map((item) => {
        const dot = h("span", { class: "theme-contrast-dot" });
        dot.style.background = item.fg;
        dot.style.boxShadow = `inset 0 0 0 2px ${item.bg}`;
        return h(
          "span",
          {
            class: "theme-contrast-chip",
            title: `${item.label}: ${item.fg} on ${item.bg} — contrast ratio ${item.ratio}:1 (${item.grade})`,
          },
          dot,
          h("span", {}, item.label),
          h("span", { class: "theme-contrast-ratio" }, `${item.ratio}:1`),
          h(
            "span",
            { class: "theme-contrast-grade", "data-grade": item.grade },
            item.grade,
          ),
        );
      }),
    );
  };

  const draftBody = () => {
    const safeName = fitThemeName(
      nameInput.value.trim() || draft.name || "My Custom Theme",
      "",
    );
    return {
      name: safeName,
      dark: darkBox.checked,
      base: draft.base ?? "",
      colors: draft.colors,
      ...(draft.fx ? { fx: draft.fx } : {}),
    };
  };

  // -- 1-Click Active Effects Remover & Quick Random FX Helpers in Theme Editor -------------------------------------
  const editorActiveFxStrip = h("div", {
    class: "theme-editor-active-fx-strip",
    "data-editor-active-fx-strip": "true",
    role: "region",
    "aria-label": "Active theme effects — click any pill to remove that effect",
  });

  const syncAllEffectControlsFromDraft = () => {
    effectsEnabled.checked = !!draft.fx;
    effectControls.disabled = !draft.fx;
    for (const read of effectInputs.values()) read();
    syncHackerInputs();
    refresh();
  };

  const removeSingleDraftEffect = (kind, value = "") => {
    if (!draft.fx) return;
    const fx = { ...draft.fx };
    if (kind === "atmoLayer") {
      const nextLayers = parseAtmosphereIds(fx.atmosphere || "none").filter(
        (id) => id !== value,
      );
      fx.atmosphere = normalizeAtmosphereSpec(nextLayers);
    } else if (kind === "atmosphere") {
      fx.atmosphere = "none";
    } else if (kind === "uiElementFx") {
      fx.uiElementFx = "off";
    } else if (kind === "iconPackStyle") {
      fx.iconPackStyle = "default";
    } else if (kind === "iconGlow") {
      fx.iconGlow = "off";
    } else if (kind === "fontProfile") {
      fx.fontProfile = "default";
    } else if (kind === "cornerProfile") {
      fx.cornerProfile = "default";
      fx.radius = "round";
    } else if (kind === "retroGlitch") {
      fx.scanlines = "none";
      fx.grain = "none";
      fx.chromatic = false;
      fx.noise = false;
      fx.crtCurve = false;
    } else if (kind === "glowSheen") {
      fx.glow = "none";
      fx.glowIntensity = 0;
      fx.sheen = false;
      fx.ambient = false;
      fx.border = "flat";
    } else if (kind === "customCss") {
      fx.customCss = "";
      fx.customVars = {};
    }
    draft.fx = fx;
    syncAllEffectControlsFromDraft();
  };

  const removeAllDraftEffects = () => {
    draft.fx = null;
    syncAllEffectControlsFromDraft();
    toast("Removed all visual effects — keeping your color palette clean.", {
      kind: "info",
    });
  };

  const renderEditorActiveFxStrip = () => {
    const fx = draft.fx;
    if (!fx) {
      editorActiveFxStrip.replaceChildren(
        h(
          "span",
          { class: "theme-pill-label" },
          "⚡ Active FX: None (Clean Static Colors)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-editor-enable-fx-quick": "true",
            title: "Turn visual effects back on for this draft.",
            onclick: () => {
              draft.fx = defaultEffects();
              syncAllEffectControlsFromDraft();
            },
          },
          "✨ Enable Visual Effects",
        ),
      );
      return;
    }

    const pills = [];
    const atmoLayers = parseAtmosphereIds(fx.atmosphere || "none");
    for (const layerId of atmoLayers) {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-atmo-layer": layerId,
            "data-editor-remove-fx": "atmoLayer",
            title: `Click to remove weather/particle layer "${formatAtmosphereLabel(layerId)}"`,
            onclick: () => removeSingleDraftEffect("atmoLayer", layerId),
          },
          `🌌 ${formatAtmosphereLabel(layerId)} ✕`,
        ),
      );
    }
    if (fx.uiElementFx && fx.uiElementFx !== "off") {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-fx": "uiElementFx",
            title: `Click to turn off 3D folder/screen effect (${fx.uiElementFx})`,
            onclick: () => removeSingleDraftEffect("uiElementFx"),
          },
          `🔥 Folder/UI: ${fx.uiElementFx} ✕`,
        ),
      );
    }
    if (fx.iconPackStyle && fx.iconPackStyle !== "default") {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-fx": "iconPackStyle",
            title: `Click to reset icon pack (${fx.iconPackStyle}) back to Default`,
            onclick: () => removeSingleDraftEffect("iconPackStyle"),
          },
          `🎭 Icons: ${fx.iconPackStyle} ✕`,
        ),
      );
    }
    if (fx.iconGlow && fx.iconGlow !== "off") {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-fx": "iconGlow",
            title: `Click to turn off icon glow (${fx.iconGlow})`,
            onclick: () => removeSingleDraftEffect("iconGlow"),
          },
          `💫 Icon Glow: ${fx.iconGlow} ✕`,
        ),
      );
    }
    if (fx.fontProfile && fx.fontProfile !== "default") {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-fx": "fontProfile",
            title: `Click to reset font profile (${fx.fontProfile}) back to Default`,
            onclick: () => removeSingleDraftEffect("fontProfile"),
          },
          `🔤 Font: ${fx.fontProfile} ✕`,
        ),
      );
    }
    if (
      (fx.cornerProfile && fx.cornerProfile !== "default") ||
      (fx.radius && fx.radius !== "round" && fx.radius !== "soft")
    ) {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-fx": "cornerProfile",
            title: "Click to reset corner geometry back to Standard Rounded",
            onclick: () => removeSingleDraftEffect("cornerProfile"),
          },
          `📐 Corners: ${fx.cornerProfile && fx.cornerProfile !== "default" ? fx.cornerProfile : fx.radius} ✕`,
        ),
      );
    }
    if (
      (fx.scanlines && fx.scanlines !== "none") ||
      (fx.grain && fx.grain !== "none") ||
      fx.chromatic ||
      fx.noise ||
      fx.crtCurve
    ) {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-fx": "retroGlitch",
            title:
              "Click to remove scanlines, film grain, noise, CRT curvature, and chromatic RGB split",
            onclick: () => removeSingleDraftEffect("retroGlitch"),
          },
          "📺 Scanlines / Grain / Glitch ✕",
        ),
      );
    }
    if (
      (fx.glow && fx.glow !== "none" && (fx.glowIntensity ?? 1) > 0) ||
      fx.sheen ||
      (fx.border && fx.border !== "flat")
    ) {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-fx": "glowSheen",
            title:
              "Click to turn off neon glow, animated border, and glass sheen",
            onclick: () => removeSingleDraftEffect("glowSheen"),
          },
          `✨ Glow & Border (${fx.glow || "flat"}) ✕`,
        ),
      );
    }
    if (
      (fx.customCss && fx.customCss.trim()) ||
      (fx.customVars && Object.keys(fx.customVars).length > 0)
    ) {
      pills.push(
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-fx-remove-pill",
            "data-editor-remove-fx": "customCss",
            title: "Click to clear custom CSS rules and --* token overrides",
            onclick: () => removeSingleDraftEffect("customCss"),
          },
          "🛠️ Custom CSS/Tokens ✕",
        ),
      );
    }

    editorActiveFxStrip.replaceChildren(
      h(
        "span",
        { class: "theme-pill-label" },
        "⚡ Active Effects (click ✕ to remove any effect you don't want):",
      ),
      ...(pills.length
        ? pills
        : [h("span", { class: "hint" }, "Subtle glass blur only")]),
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill theme-fx-remove-all-pill",
          "data-editor-remove-all-fx": "true",
          title:
            "Strip all visual effects at once and keep only your color palette",
          onclick: removeAllDraftEffects,
        },
        "🛑 Remove All FX (Keep Colors)",
      ),
    );
  };

  // -- Apple-Style Live Interactive Custom Theme Preview Stage ------------------------------------------------------
  const PREVIEW_SAMPLE_ENTRIES = [
    {
      name: "Design_System",
      isDir: true,
      meta: "Folder · 24 items",
      selected: true,
    },
    {
      name: "4K_Camera_Roll",
      isDir: true,
      meta: "Pictures · 148 RAW",
      selected: false,
    },
    {
      name: "themeEngine.ts",
      isDir: false,
      meta: "TypeScript · 18 KB",
      selected: false,
    },
    {
      name: "Release_Notes.md",
      isDir: false,
      meta: "Markdown · 4 KB",
      selected: false,
    },
    {
      name: "Studio_Assets.zip",
      isDir: false,
      meta: "Archive · 142 MB",
      selected: false,
    },
  ];

  const previewTitleEl = h(
    "strong",
    { class: "theme-live-preview-title", "data-preview-theme-name": "true" },
    draft.name || "Untitled",
  );
  const previewModeBadge = h(
    "span",
    { class: "theme-live-preview-badge", "data-preview-mode-badge": "true" },
    draft.dark ? "🌙 Dark" : "☀️ Light",
  );
  const previewTelemetryBadge = h(
    "span",
    {
      class: "theme-live-preview-badge is-telemetry",
      "data-preview-telemetry-badge": "true",
    },
    "⚡ CPU 2% · 🎮 GPU 0%",
  );
  const previewShaderBadge = h(
    "span",
    { class: "theme-live-preview-badge", "data-preview-shader-badge": "true" },
    "Folder FX: off · Icons: default",
  );
  const previewAtmoBadge = h(
    "span",
    { class: "theme-live-preview-badge", "data-preview-atmo-badge": "true" },
    "🌌 Off",
  );

  const previewRowEls = PREVIEW_SAMPLE_ENTRIES.map((entry, idx) => {
    const iconSpan = h(
      "span",
      {
        class: "c-icon preview-row-icon",
        "data-is-folder": entry.isDir ? "1" : "0",
        "data-preview-row-icon": String(idx),
      },
      iconFor(entry.name, entry.isDir, draft.fx?.iconPackStyle || "default"),
    );
    const nameSpan = h(
      "span",
      { class: "name-text preview-row-name" },
      entry.name,
    );
    const metaSpan = h("span", { class: "preview-row-meta" }, entry.meta);
    const rowEl = h(
      "div",
      {
        class: `row preview-row${entry.isDir ? " is-folder" : ""}${entry.selected ? " selected" : ""}`,
        "data-preview-row": entry.name,
        "data-is-folder": entry.isDir ? "1" : "0",
        tabindex: "0",
        role: "button",
        "aria-pressed": String(entry.selected),
        title:
          "Click to toggle selection in the live preview so you can inspect selected vs unselected contrast & 3D folder shaders.",
        onclick: () => {
          const nowSel = !rowEl.classList.contains("selected");
          rowEl.classList.toggle("selected", nowSel);
          rowEl.setAttribute("aria-pressed", String(nowSel));
          paintInstantDraftPreview();
        },
      },
      iconSpan,
      nameSpan,
      metaSpan,
    );
    return { entry, iconSpan, nameSpan, metaSpan, rowEl };
  });

  const previewWindowCanvas = h(
    "div",
    {
      class: "theme-live-preview-window",
      "data-preview-window-canvas": "true",
    },
    h(
      "div",
      { class: "theme-live-preview-toolbar", "data-preview-toolbar": "true" },
      h(
        "div",
        { class: "theme-live-preview-nav-btns" },
        h("span", { class: "preview-tool-pill" }, "◀"),
        h("span", { class: "preview-tool-pill" }, "▶"),
        h("span", { class: "preview-tool-pill" }, "⬆️"),
      ),
      h(
        "div",
        { class: "theme-live-preview-crumbs" },
        h("span", { class: "crumb" }, "📁 Workspace"),
        h("span", { class: "crumb-sep" }, "▸"),
        h(
          "span",
          { class: "crumb is-active", "data-preview-active-crumb": "true" },
          "🎨 Custom Studio",
        ),
      ),
      h(
        "div",
        { class: "theme-live-preview-status-pills" },
        h(
          "span",
          {
            class: "preview-status-dot is-success",
            title: "Success color token",
          },
          "● Ready",
        ),
        h(
          "span",
          {
            class: "preview-status-dot is-warning",
            title: "Warning color token",
          },
          "▲ Warn",
        ),
        h(
          "span",
          {
            class: "preview-status-dot is-danger",
            title: "Danger color token",
          },
          "■ Alert",
        ),
        h(
          "span",
          { class: "preview-status-dot is-info", title: "Info color token" },
          "ℹ Info",
        ),
      ),
    ),
    h(
      "div",
      { class: "theme-live-preview-workspace" },
      h(
        "aside",
        { class: "theme-live-preview-sidebar", "data-preview-sidebar": "true" },
        h("div", { class: "preview-sidebar-item is-active" }, "🏠 Home"),
        h("div", { class: "preview-sidebar-item" }, "🖼️ Pictures"),
        h("div", { class: "preview-sidebar-item" }, "💻 Projects"),
        h("div", { class: "preview-sidebar-item" }, "⭐ Favorites"),
      ),
      h(
        "div",
        {
          class: "theme-live-preview-filelist",
          "data-preview-file-list": "true",
        },
        ...previewRowEls.map((r) => r.rowEl),
      ),
    ),
    h(
      "div",
      { class: "theme-live-preview-footer" },
      h(
        "div",
        { class: "theme-sample", "aria-label": "Sample of the colors" },
        h(
          "button",
          { type: "button", class: "btn primary", tabindex: "-1" },
          "Main button",
        ),
        h("button", { type: "button", class: "btn", tabindex: "-1" }, "Button"),
        h(
          "button",
          { type: "button", class: "btn danger", tabindex: "-1" },
          "Delete",
        ),
        h("span", { class: "hint" }, "Sample text in a hint"),
      ),
      h(
        "div",
        {
          class: "theme-live-preview-quick-jumps",
          "aria-label": "Jump to theme editor section from preview",
        },
        h("span", { class: "theme-pill-label" }, "🎯 Click to focus section:"),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-preview-jump-section": "basics",
            onclick: () => focusEditorSection("basics"),
          },
          "🏷️ Name & Kits",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-preview-jump-section": "colors",
            onclick: () => focusEditorSection("colors"),
          },
          "🎨 Colors",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-preview-jump-section": "effects",
            onclick: () => focusEditorSection("effects"),
          },
          "💎 3D Folders & Icons",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-preview-jump-section": "wizard",
            onclick: () => focusEditorSection("wizard"),
          },
          "🪄 Special FX Wizard",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-preview-jump-section": "hacker",
            onclick: () => focusEditorSection("hacker"),
          },
          "🛠️ CSS & Hacker",
        ),
      ),
    ),
  );

  let currentPreviewDock = "top"; // "top" | "split" | "mini"
  let isPeekMode = false;

  const setPreviewDock = (dockMode) => {
    currentPreviewDock = dockMode;
    body.dataset.previewDock = dockMode;
    livePreviewStage.dataset.previewDock = dockMode;
    for (const btn of livePreviewStage.querySelectorAll(
      "[data-preview-dock]",
    )) {
      btn.setAttribute(
        "aria-pressed",
        String(btn.getAttribute("data-preview-dock") === dockMode),
      );
    }
  };

  const peekBtn = h(
    "button",
    {
      type: "button",
      class: "theme-filter-pill",
      "data-editor-peek-btn": "true",
      "aria-pressed": "false",
      title:
        "Dock the Theme Editor to the side and make the backdrop transparent so you can see the full File Manager window live while editing.",
      onclick: () => {
        isPeekMode = !isPeekMode;
        peekBtn.setAttribute("aria-pressed", String(isPeekMode));
        peekBtn.textContent = isPeekMode
          ? "🪟 Exit Peek (Full Editor)"
          : "👁️ Peek Full Workspace";
        body.dataset.editorPeek = String(isPeekMode);
        const modalBackdrop =
          body.closest(".modal-backdrop") ||
          document.querySelector(".modal-backdrop");
        if (modalBackdrop) {
          if (isPeekMode)
            modalBackdrop.setAttribute("data-editor-peek", "true");
          else modalBackdrop.removeAttribute("data-editor-peek");
        }
      },
    },
    "👁️ Peek Full Workspace",
  );

  const livePreviewStage = h(
    "section",
    {
      class: "theme-editor-live-preview",
      "data-editor-live-preview": "true",
      "data-preview-dock": "top",
      "aria-label": "Live custom theme preview",
    },
    h(
      "div",
      { class: "theme-live-preview-header" },
      h(
        "div",
        { class: "theme-live-preview-traffic" },
        h("span", { class: "traffic-dot is-red" }),
        h("span", { class: "traffic-dot is-yellow" }),
        h("span", { class: "traffic-dot is-green" }),
        h("span", { class: "theme-live-preview-eyebrow" }, " LIVE PREVIEW"),
        previewTitleEl,
      ),
      h(
        "div",
        { class: "theme-live-preview-badges" },
        previewModeBadge,
        previewTelemetryBadge,
        previewShaderBadge,
        previewAtmoBadge,
      ),
      h(
        "div",
        {
          class: "theme-live-preview-dock-bar",
          role: "group",
          "aria-label": "Preview layout and viewing controls",
        },
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-preview-dock": "top",
            "aria-pressed": "true",
            title: "Pin the Live Preview at the top of the Theme Editor.",
            onclick: () => setPreviewDock("top"),
          },
          "📌 Top Stage",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-preview-dock": "split",
            "aria-pressed": "false",
            title:
              "Side-by-side split view: keep the Live Preview on the left while scrolling or focusing sections on the right.",
            onclick: () => setPreviewDock("split"),
          },
          "◧ Split View",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-preview-dock": "mini",
            "aria-pressed": "false",
            title:
              "Compact status bar preview for maximum vertical control space.",
            onclick: () => setPreviewDock("mini"),
          },
          "🔽 Compact",
        ),
        peekBtn,
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-editor-peek-plain-btn": "true",
            "data-theme-peek-btn": "true",
            title:
              "Hold (or click) to temporarily strip glass, filters & shaders and inspect raw text readability",
            onpointerdown: () => startThemePeekCompare("plain"),
            onpointerup: () => stopThemePeekCompare(),
            onpointerleave: () => stopThemePeekCompare(),
            onclick: () => toggleThemePeekCompare("plain"),
          },
          "👁️ Hold to Peek Plain",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-editor-export-poster": "true",
            title:
              "Download a 1920×1080 vector SVG Theme Poster Card for your current draft theme",
            onclick: async () => {
              const out = await downloadThemePosterCard({
                name: nameInput.value.trim() || draft.name || "Custom Theme",
                dark: darkBox.checked,
                colors: draft.colors,
              });
              toast(
                `📸 Exported 1920×1080 Theme Poster Card: ${out.filename}`,
                { kind: "success" },
              );
            },
          },
          "📸 Poster Card",
        ),
      ),
    ),
    previewWindowCanvas,
  );

  /** Updates the Live Preview Stage and client-side workspace variables in 0ms on every control input. */
  const paintInstantDraftPreview = () => {
    const cols = draft.colors || {};
    const bg = cols.background || (darkBox.checked ? "#16191d" : "#ffffff");
    const card = cols.card || (darkBox.checked ? "#1e2329" : "#f3f5f8");
    const text = cols.text || (darkBox.checked ? "#e8eaed" : "#1b1f24");
    const accent = cols.accent || "#6ea8ff";
    const secondary = cols.secondary || accent;
    const border = cols.border || (darkBox.checked ? "#353c46" : "#ccd2db");
    const danger = cols.danger || "#ff6b81";
    const warning = cols.warning || "#fbbf24";
    const success = cols.success || "#34d399";
    const info = cols.info || "#38bdf8";
    const fx = draft.fx || null;
    const uiFx = fx?.uiElementFx || "off";
    const iconPack = fx?.iconPackStyle || "default";
    const fontProf = fx?.fontProfile || "default";
    const cornerProf = fx?.cornerProfile || "default";
    const iconGlow = fx?.iconGlow || "off";
    const atmo = fx?.atmosphere || "none";
    const radiusPx =
      cornerProf === "sharp" || fx?.radius === "sharp"
        ? "0px"
        : cornerProf === "pill" || fx?.radius === "pill"
          ? "999px"
          : cornerProf === "squircle_hig" || fx?.radius === "squircle"
            ? "13px"
            : cornerProf === "chamfered"
              ? "5px"
              : cornerProf === "rounded" || fx?.radius === "round"
                ? "12px"
                : "8px";

    livePreviewStage.dataset.previewDark = darkBox.checked ? "true" : "false";
    livePreviewStage.dataset.previewUiFx = uiFx;
    livePreviewStage.dataset.previewIconPack = iconPack;
    livePreviewStage.dataset.previewFontProfile = fontProf;
    livePreviewStage.dataset.previewCornerProfile = cornerProf;
    livePreviewStage.dataset.previewIconGlow = iconGlow;
    livePreviewStage.dataset.previewAtmosphere = atmo;

    const st = livePreviewStage.style;
    st.setProperty("--preview-bg", bg);
    st.setProperty("--preview-card", card);
    st.setProperty("--preview-text", text);
    st.setProperty("--preview-accent", accent);
    st.setProperty("--preview-secondary", secondary);
    st.setProperty("--preview-border", border);
    st.setProperty("--preview-danger", danger);
    st.setProperty("--preview-warning", warning);
    st.setProperty("--preview-success", success);
    st.setProperty("--preview-info", info);
    st.setProperty("--preview-radius", radiusPx);
    st.setProperty("--preview-blur", `${fx ? (fx.blur ?? 16) : 0}px`);
    st.setProperty("--preview-glow-color", fx?.glowColor || accent);
    st.setProperty("--preview-glow-color-2", fx?.glowColor2 || secondary);

    previewWindowCanvas.style.background = bg;
    previewWindowCanvas.style.color = text;
    previewWindowCanvas.style.borderColor = border;
    previewWindowCanvas.style.borderRadius =
      radiusPx === "999px" ? "18px" : radiusPx;
    if (fx && fx.glow && fx.glow !== "none" && (fx.glowIntensity ?? 1) > 0) {
      previewWindowCanvas.style.boxShadow = `0 12px 32px -10px ${fx.glowColor || accent}66, inset 0 1px 0 rgba(255,255,255,0.22)`;
    } else {
      previewWindowCanvas.style.boxShadow =
        "0 10px 26px -12px rgba(0,0,0,0.45)";
    }

    previewTitleEl.textContent =
      nameInput.value.trim() || draft.name || "Untitled";
    previewModeBadge.textContent = darkBox.checked ? "🌙 Dark" : "☀️ Light";

    const tel = estimateThemeResourceTelemetry({
      name: previewTitleEl.textContent,
      dark: darkBox.checked,
      hasEffects: !!fx,
      atmosphere: atmo,
      uiElementFx: uiFx,
      iconPackStyle: iconPack,
      iconGlow,
      group: fx ? "Futuristic & shaders" : "Plain",
    });
    previewTelemetryBadge.textContent = `⚡ CPU ${tel.cpuPct}% · 🎮 GPU ${tel.gpuPct}% (${tel.tierLabel})`;
    previewShaderBadge.textContent = `💎 FX: ${uiFx} · Icons: ${iconPack}`;
    previewAtmoBadge.textContent = `🌌 ${atmo && atmo !== "none" ? formatAtmosphereLabel(atmo) : "Off"}`;

    for (const item of previewRowEls) {
      item.iconSpan.textContent = iconFor(
        item.entry.name,
        item.entry.isDir,
        iconPack,
      );
      const isSelected = item.rowEl.classList.contains("selected");
      item.rowEl.style.borderRadius = radiusPx;
      if (isSelected) {
        item.rowEl.style.background = `linear-gradient(90deg, ${accent}38, ${secondary}24)`;
        item.rowEl.style.borderColor = accent;
        item.rowEl.style.color = text;
        item.rowEl.style.boxShadow = `inset 3px 0 0 ${accent}, 0 0 0 1px ${accent}55`;
      } else if (item.entry.isDir) {
        item.rowEl.style.background = card;
        item.rowEl.style.borderColor = border;
        item.rowEl.style.color = text;
        item.rowEl.style.boxShadow =
          uiFx !== "off"
            ? `inset 0 1px 0 rgba(255,255,255,0.22), 0 4px 12px -4px ${accent}33`
            : "none";
      } else {
        item.rowEl.style.background = "transparent";
        item.rowEl.style.borderColor = "transparent";
        item.rowEl.style.color = text;
        item.rowEl.style.boxShadow = "none";
      }
    }

    renderEditorActiveFxStrip();

    // Also update document immersion profiles and live atmosphere immediately so the real workspace behind the dialog stays in sync!
    applyUiImmersionProfiles({
      uiElementFx: uiFx,
      iconPackStyle: iconPack,
      fontProfile: fontProf,
      cornerProfile: cornerProf,
      iconGlow,
    });
    syncSubStudioThemeTokens(
      {
        bg,
        panel: card,
        text,
        accent,
        selected: secondary,
        danger,
        warning,
        ok: success,
        info,
      },
      darkBox.checked,
    );
    applyAtmosphere(fx ? atmo : "none");
  };

  const triggerServerPreview = debounce(async () => {
    if (closed) return;
    const version = ++previewVersion;
    try {
      const { theme } = await call("themes/preview", { theme: draftBody() });
      if (closed || version !== previewVersion) return;
      paint(theme, "preview");
      renderContrast(theme.contrast);
      notes.textContent = theme.notes.join(" ");
      status.hidden = true;
    } catch (err) {
      if (closed || version !== previewVersion) return;
      status.textContent =
        err instanceof ApiError ? err.message : "That color can't be shown.";
      status.hidden = false;
    }
  }, 90);

  const refresh = () => {
    if (closed) return;
    paintInstantDraftPreview();
    triggerServerPreview();
  };

  darkBox.addEventListener("change", () => {
    draft.dark = darkBox.checked;
    refresh();
  });
  nameInput.addEventListener("input", () => {
    if (nameInput.value.length > MAX_THEME_NAME_LEN) {
      nameInput.value = nameInput.value.slice(0, MAX_THEME_NAME_LEN);
    }
    draft.name = nameInput.value;
    syncNameCharCount();
    paintInstantDraftPreview();
  });

  const groups = new Map();
  for (const t of themes)
    groups.set(t.group, [...(groups.get(t.group) ?? []), t]);
  startSelect.append(
    h(
      "optgroup",
      { label: "Plain" },
      Object.entries(STANDARD).map(([k, v]) =>
        h("option", { value: k }, v.name),
      ),
    ),
    ...[...groups].map(([group, list]) =>
      h(
        "optgroup",
        { label: group },
        list.map((t) => h("option", { value: t.key }, t.name)),
      ),
    ),
  );
  startSelect.value =
    STANDARD[from] || themes.some((t) => t.key === from)
      ? from
      : isDark
        ? "standard-dark"
        : "standard-light";

  let keepCurrentFxOnColorSwap = false;

  /**
   * Applies ONLY the color palette (`colors` + `dark`) from `next` while keeping `draft.fx` and `draft.name` intact,
   * and harmonizes `draft.fx.glowColor` / `glowColor2` with the new accent & secondary colors.
   */
  const applyTemplateColorsKeepingDraftFx = (next, sourceName = "") => {
    if (!next || !next.colors) return;
    draft.colors = { ...draft.colors, ...next.colors };
    draft.dark = Boolean(next.dark);
    darkBox.checked = draft.dark;
    if (draft.fx) {
      draft.fx = {
        ...draft.fx,
        glowColor: draft.colors.accent || draft.fx.glowColor || "#6ea8ff",
        glowColor2:
          draft.colors.secondary ||
          draft.colors.accent ||
          draft.fx.glowColor2 ||
          "#a855f7",
      };
      for (const read of effectInputs.values()) read();
      syncHackerInputs();
    }
    for (const [key, { picker, text }] of rows) {
      const v = draft.colors[key] ?? "";
      text.removeAttribute("aria-invalid");
      text.value = v;
      if (isHex(v)) picker.value = v;
    }
    renderTemplateBrowserCards();
    refresh();
    if (sourceName) {
      toast(
        `🌈 Applied "${sourceName}" colors while keeping your current active effects!`,
        { kind: "info" },
      );
    }
  };

  startSelect.addEventListener("change", async () => {
    try {
      const loaded = await loadStart(startSelect.value);
      if (closed) return;
      if (keepCurrentFxOnColorSwap) {
        applyTemplateColorsKeepingDraftFx(
          loaded,
          loaded.name || startSelect.value,
        );
      } else {
        load(loaded);
      }
    } catch (err) {
      toast(err?.message || "That theme couldn't be loaded.", {
        kind: "error",
      });
    }
  });

  // Quick Random FX & Color-Only Rollers inside the Theme Editor
  const rollRandomTemplateInEditor = async (mode = "fx") => {
    const pool =
      mode === "plain"
        ? themes.filter((t) => !t.hasEffects)
        : mode === "fx"
          ? themes.filter((t) => t.hasEffects)
          : themes;
    const candidates = pool.length ? pool : themes;
    if (!candidates.length) return;
    const currentKey = startSelect.value;
    const filtered =
      candidates.length > 1
        ? candidates.filter((t) => t.key !== currentKey)
        : candidates;
    const picked =
      filtered[Math.floor(Math.random() * filtered.length)] || candidates[0];
    startSelect.value = picked.key;
    try {
      const loaded = await loadStart(picked.key);
      if (closed) return;
      if (keepCurrentFxOnColorSwap && mode !== "fx") {
        applyTemplateColorsKeepingDraftFx(loaded, picked.name);
      } else {
        load(loaded);
      }
    } catch (err) {
      toast(err?.message || "Couldn't load random template.", {
        kind: "error",
      });
    }
  };

  const rollRandomColorsKeepDraftFx = async () => {
    if (!themes.length) return;
    const currentKey = startSelect.value;
    const filtered =
      themes.length > 1 ? themes.filter((t) => t.key !== currentKey) : themes;
    const picked =
      filtered[Math.floor(Math.random() * filtered.length)] || themes[0];
    startSelect.value = picked.key;
    try {
      const loaded = await loadStart(picked.key);
      if (closed) return;
      applyTemplateColorsKeepingDraftFx(loaded, picked.name);
    } catch (err) {
      toast(err?.message || "Couldn't load random color palette.", {
        kind: "error",
      });
    }
  };

  const rollRandomFxMixOnCurrentDraft = () => {
    const atmoOptions = ATMOSPHERE_OPTIONS.filter((o) => o.id !== "none");
    const uiFxOptions = UI_ELEMENT_FX_OPTIONS.filter(
      (o) => o.id !== "off" && o.id !== "auto",
    );
    const iconOptions = ICON_PACK_OPTIONS.filter((o) => o.id !== "default");
    const glowOptions = [
      "soft",
      "neon",
      "bloom",
      "aurora",
      "laser",
      "plasma",
      "ember",
    ];
    const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const a1 = pickOne(atmoOptions)?.id || "stars";
    const a2 = Math.random() > 0.45 ? pickOne(atmoOptions)?.id : null;
    const combinedAtmo = normalizeAtmosphereSpec(
      a2 && a2 !== a1 ? [a1, a2] : [a1],
    );
    const uiFx = pickOne(uiFxOptions)?.id || "tahoe_glass_folders";
    const iconPack = pickOne(iconOptions)?.id || "macos_tahoe_3d";
    const glow = pickOne(glowOptions);
    draft.fx = {
      ...defaultEffects(),
      ...(draft.fx || {}),
      glow,
      glowColor: draft.colors.accent || "#38bdf8",
      glowColor2: draft.colors.secondary || draft.colors.accent || "#a855f7",
      glowIntensity: 0.9,
      blur: 22,
      glass: 0.62,
      sheen: true,
      ambient: true,
      atmosphere: combinedAtmo,
      uiElementFx: uiFx,
      iconPackStyle: iconPack,
      iconGlow: Math.random() > 0.4 ? "neon" : "hyper",
    };
    syncAllEffectControlsFromDraft();
  };

  const keepFxLockBtn = h(
    "button",
    {
      type: "button",
      class: "theme-filter-pill theme-keep-fx-lock-btn",
      "data-editor-keep-fx-lock": "true",
      "aria-pressed": "false",
      title:
        "When locked, picking any starting template or template card swaps ONLY the color palette while keeping your current active effects, 3D folders, and icons unchanged!",
      onclick: () => {
        keepCurrentFxOnColorSwap = !keepCurrentFxOnColorSwap;
        keepFxLockBtn.classList.toggle("is-active", keepCurrentFxOnColorSwap);
        keepFxLockBtn.setAttribute(
          "aria-pressed",
          String(keepCurrentFxOnColorSwap),
        );
        keepFxLockBtn.textContent = keepCurrentFxOnColorSwap
          ? "🔒 FX Locked (Template = Colors Only)"
          : "🔓 Lock Current FX (Swap Colors Only)";
      },
    },
    "🔓 Lock Current FX (Swap Colors Only)",
  );

  // Always-Visible Top Identity & Active FX Bar (stays visible across ALL section tabs!)
  const editorIdentityBar = h(
    "section",
    {
      class: "theme-editor-identity-bar",
      "data-editor-identity-bar": "true",
      "aria-label":
        "Theme Name, Starting Template, Random FX Rollers, and Active Effect Remover",
    },
    h(
      "div",
      { class: "theme-editor-identity-top" },
      heading,
      h(
        "div",
        {
          class: "theme-editor-quick-rollers",
          role: "group",
          "aria-label": "Quick Random FX Rollers",
        },
        keepFxLockBtn,
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-editor-roll-colors-keep-fx": "true",
            title:
              "Pick a random color palette from all 310 templates while keeping your current special effects, weather, 3D folders, and icons unchanged!",
            onclick: () => {
              void rollRandomColorsKeepDraftFx();
            },
          },
          "🌈 Random Colors (Keep FX)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-editor-random-fx-template": "true",
            title:
              "Load a random FX template into the editor — then click any ✕ pill below to strip effects you don't want!",
            onclick: () => rollRandomTemplateInEditor("fx"),
          },
          "🎲 Random FX Template",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-editor-random-fx-mix": "true",
            title:
              "Keep your current colors & name, and roll a fresh random combination of weather/particles, 3D folder shader, and icon pack!",
            onclick: rollRandomFxMixOnCurrentDraft,
          },
          "🎰 Random FX Mix",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-editor-random-plain-template": "true",
            title:
              "Load a random clean/static template with zero visual effects.",
            onclick: () => rollRandomTemplateInEditor("plain"),
          },
          "⏹️ Random Plain Template",
        ),
      ),
    ),
    h(
      "div",
      { class: "theme-meta" },
      h(
        "label",
        { class: "field theme-name-field" },
        h(
          "span",
          { class: "field-label theme-name-label-row" },
          h("span", {}, "Theme Name (1–40 chars)"),
          nameCharCountEl,
        ),
        nameInput,
      ),
      h(
        "label",
        { class: "field" },
        h("span", { class: "field-label" }, "Start from template"),
        startSelect,
      ),
      h(
        "label",
        { class: "check" },
        darkBox,
        h("span", {}, "This is a dark theme"),
      ),
    ),
    editorActiveFxStrip,
  );

  // Visual Starting Templates Browser Grid inside Section 1 so users can visually see & browse templates
  let templateBrowserFilter = "all"; // "all" | "fx" | "plain" | "dark" | "light"
  let templateBrowserQuery = "";
  const templateGridContainer = h("div", {
    class: "theme-editor-template-grid",
    "data-editor-template-grid": "true",
    role: "list",
    "aria-label": "Visual starting templates",
  });
  const templateCountLabel = h(
    "span",
    { class: "hint", "data-editor-template-count": "true" },
    "",
  );

  function renderTemplateBrowserCards() {
    const allTemplates = [
      {
        key: "standard-dark",
        name: "Standard (dark)",
        group: "Plain",
        dark: true,
        hasEffects: false,
        preview: STANDARD["standard-dark"].colors,
      },
      {
        key: "standard-light",
        name: "Standard (light)",
        group: "Plain",
        dark: false,
        hasEffects: false,
        preview: STANDARD["standard-light"].colors,
      },
      ...themes,
    ];
    const q = templateBrowserQuery.trim().toLowerCase();
    const filtered = allTemplates.filter((t) => {
      if (templateBrowserFilter === "fx" && !t.hasEffects) return false;
      if (templateBrowserFilter === "plain" && t.hasEffects) return false;
      if (templateBrowserFilter === "dark" && !t.dark) return false;
      if (templateBrowserFilter === "light" && t.dark) return false;
      if (
        templateBrowserFilter === "ultra" &&
        t.tier !== "ultra" &&
        t.tier !== "high"
      )
        return false;
      if (
        q &&
        !`${t.name} ${t.group || ""} ${t.tier || ""} ${t.atmosphere || ""} ${t.uiElementFx || ""}`
          .toLowerCase()
          .includes(q)
      )
        return false;
      return true;
    });
    templateCountLabel.textContent = `Showing ${Math.min(filtered.length, 48)} of ${filtered.length} templates`;
    templateGridContainer.replaceChildren(
      ...filtered.slice(0, 48).map((t) => {
        const isCurrent = startSelect.value === t.key;
        const p = t.preview || {};
        const bgCol = p.background || (t.dark ? "#16191d" : "#f7f8fa");
        const panelCol = p.card || (t.dark ? "#1e2329" : "#edeff3");
        const textCol = p.text || (t.dark ? "#e8eaed" : "#18202b");
        const accentCol = p.accent || "#6ea8ff";
        const selectedCol = p.selected || panelCol;
        const glowCol = p.glow || p.secondary || accentCol;
        const tierKey = String(t.tier || "").toLowerCase();
        const tierLabel =
          tierKey === "ultra"
            ? "🚀 Ultra"
            : tierKey === "high"
              ? "💎 High"
              : tierKey === "medium"
                ? "⚡ Med"
                : "🪶 Feather";
        return h(
          "button",
          {
            type: "button",
            role: "listitem",
            class: `theme-editor-template-card${isCurrent ? " is-active is-selected-template" : ""}`,
            "data-editor-template-card": t.key,
            "data-template-tier": tierKey || "low",
            "data-template-mode": t.dark ? "dark" : "light",
            "aria-pressed": String(isCurrent),
            title: `${t.name} (${t.group || "Template"} · ${tierLabel})${t.hasEffects ? " · ✨ Has FX" : " · Plain"} — Click to load template · Shift+Click (or Lock FX) to apply ONLY its colors while keeping your current effects`,
            onclick: async (e) => {
              startSelect.value = t.key;
              renderTemplateBrowserCards();
              try {
                const loaded = await loadStart(t.key);
                if (Boolean(e?.shiftKey || keepCurrentFxOnColorSwap)) {
                  applyTemplateColorsKeepingDraftFx(loaded, t.name);
                } else {
                  load(loaded);
                }
              } catch (err) {
                toast(err?.message || "Couldn't load template.", {
                  kind: "error",
                });
              }
            },
          },
          h(
            "span",
            {
              class: "tpl-swatch-window",
              style: `background:${bgCol};color:${textCol}`,
            },
            h(
              "span",
              {
                class: "tpl-swatch-side",
                style: `background:${panelCol}`,
              },
              h("span", {
                class: "swatch",
                style: `display:block;width:6px;height:6px;border-radius:999px;background:${accentCol}`,
              }),
              h("span", {
                style: `display:block;width:78%;height:2px;border-radius:999px;background:${textCol};opacity:0.45`,
              }),
            ),
            h(
              "span",
              { class: "tpl-swatch-body" },
              h(
                "span",
                {
                  style: `display:inline-flex;align-items:center;gap:4px;padding:1px 5px;border-radius:4px;background:${selectedCol};box-shadow:inset 2px 0 0 ${accentCol}`,
                },
                h("span", {
                  style: `width:6px;height:5px;border-radius:1px 2px 1px 1px;background:${accentCol}`,
                }),
                h("span", {
                  style: `width:52%;height:2.5px;border-radius:999px;background:${textCol};opacity:0.85`,
                }),
              ),
            ),
            h("span", {
              class: "tpl-swatch-ribbon",
              style: `background:linear-gradient(90deg, ${bgCol} 0% 20%, ${panelCol} 20% 40%, ${selectedCol} 40% 62%, ${accentCol} 62% 82%, ${glowCol} 82% 100%)`,
            }),
          ),
          h(
            "span",
            { class: "theme-swatches" },
            h("span", {
              class: "swatch",
              title: "Background",
              style: `background:${bgCol}`,
            }),
            h("span", {
              class: "swatch",
              title: "Surface / Panel",
              style: `background:${panelCol}`,
            }),
            h("span", {
              class: "swatch",
              title: "Primary Text",
              style: `background:${textCol}`,
            }),
            h("span", {
              class: "swatch",
              title: "Accent",
              style: `background:${accentCol}`,
            }),
            h("span", {
              class: "swatch",
              title: "Folder / Glow",
              style: `background:${glowCol}`,
            }),
          ),
          h("span", { class: "theme-editor-template-card-name" }, t.name),
          h(
            "span",
            { class: "theme-editor-template-card-meta tpl-badge-row" },
            h(
              "span",
              { class: `tpl-meta-pill${t.hasEffects ? " is-fx" : ""}` },
              t.hasEffects ? "✨ FX" : "⏹️ Plain",
            ),
            h("span", { class: "tpl-meta-pill" }, tierLabel),
            h(
              "span",
              { class: "tpl-meta-pill" },
              t.dark ? "🌙 Dark" : "☀️ Light",
            ),
          ),
        );
      }),
    );
  }

  const templateSearchInput = h("input", {
    type: "search",
    class: "prop-input theme-editor-template-search",
    placeholder:
      "Search starting templates (e.g., cyberpunk, matrix, tornado, glass, nord)…",
    "aria-label": "Search starting templates",
    oninput: () => {
      templateBrowserQuery = templateSearchInput.value;
      renderTemplateBrowserCards();
    },
  });

  const makeTemplateFilterBtn = (id, label) =>
    h(
      "button",
      {
        type: "button",
        class: "theme-filter-pill",
        "data-editor-template-filter": id,
        "aria-pressed": String(templateBrowserFilter === id),
        onclick: (e) => {
          templateBrowserFilter = id;
          const bar = e.currentTarget.parentElement;
          if (bar) {
            for (const b of bar.querySelectorAll(
              "[data-editor-template-filter]",
            )) {
              b.setAttribute(
                "aria-pressed",
                String(b.getAttribute("data-editor-template-filter") === id),
              );
            }
          }
          renderTemplateBrowserCards();
        },
      },
      label,
    );

  const templateBrowserWrap = h(
    "div",
    {
      class: "theme-editor-template-browser",
      "data-editor-template-browser": "true",
    },
    h(
      "div",
      { class: "theme-editor-template-browser-bar" },
      h("span", { class: "theme-pill-label" }, "🗂️ Browse Starting Templates:"),
      makeTemplateFilterBtn("all", "All"),
      makeTemplateFilterBtn("fx", "✨ FX Templates"),
      makeTemplateFilterBtn("ultra", "🚀 Ultra / High"),
      makeTemplateFilterBtn("plain", "⏹️ Plain"),
      makeTemplateFilterBtn("dark", "🌙 Dark"),
      makeTemplateFilterBtn("light", "☀️ Light"),
      templateSearchInput,
      templateCountLabel,
    ),
    templateGridContainer,
  );

  // -- Apple-Style Section Focus & View Mover System ---------------------------------------------------------------
  const SECTION_ORDER = ["basics", "colors", "effects", "wizard", "hacker"];
  let activeFocusSection = "all"; // "simple" | "all" | "basics" | "colors" | "effects" | "wizard" | "hacker"
  let isolateFocusedSection = true;
  const sectionCards = new Map();
  const focusButtonsBySection = new Map();
  const collapseButtonsBySection = new Map();

  const makeEditorSectionCard = ({
    id,
    icon,
    title,
    subtitle,
    contentNodes,
  }) => {
    const focusBtn = h(
      "button",
      {
        type: "button",
        class: "theme-filter-pill theme-section-focus-btn",
        "data-focus-section-btn": id,
        "aria-pressed": "false",
        title: `Focus on "${title}" so you can view and edit this section without visual clutter.`,
        onclick: () => {
          if (activeFocusSection === id && isolateFocusedSection) {
            focusEditorSection("all");
          } else {
            isolateFocusedSection = true;
            isolateToggleBtn.setAttribute("aria-pressed", "true");
            isolateToggleBtn.textContent = "🎯 Mode: Isolate Section";
            focusEditorSection(id);
          }
        },
      },
      "🎯 Focus Section",
    );

    const collapseBtn = h(
      "button",
      {
        type: "button",
        class: "theme-filter-pill theme-section-collapse-btn",
        "data-collapse-section-btn": id,
        "aria-expanded": "true",
        title: `Fold or expand "${title}".`,
        onclick: () => {
          const cardEl = sectionCards.get(id);
          if (!cardEl) return;
          const nextCollapsed = !cardEl.classList.contains(
            "is-section-collapsed",
          );
          cardEl.classList.toggle("is-section-collapsed", nextCollapsed);
          cardEl.dataset.sectionCollapsed = String(nextCollapsed);
          collapseBtn.setAttribute("aria-expanded", String(!nextCollapsed));
          collapseBtn.textContent = nextCollapsed ? "▸ Expand" : "▾ Fold";
        },
      },
      "▾ Fold",
    );

    const topBtn = h(
      "button",
      {
        type: "button",
        class: "theme-filter-pill",
        "data-section-top-btn": id,
        title: "Move view back to the top Live Preview.",
        onclick: () => {
          livePreviewStage.scrollIntoView?.({
            behavior: "smooth",
            block: "start",
          });
        },
      },
      "⬆️ Preview",
    );

    const cardEl = h(
      "section",
      {
        class: "theme-editor-section-card",
        "data-editor-section": id,
        "data-section-focused": "true",
        "data-section-collapsed": "false",
        "aria-label": title,
      },
      h(
        "header",
        { class: "theme-editor-section-header" },
        h(
          "div",
          { class: "theme-editor-section-title-wrap" },
          h("span", { class: "theme-editor-section-icon" }, icon),
          h(
            "div",
            {},
            h("h3", { class: "theme-editor-section-title" }, title),
            h("p", { class: "hint theme-editor-section-subtitle" }, subtitle),
          ),
        ),
        h(
          "div",
          { class: "theme-editor-section-actions" },
          focusBtn,
          collapseBtn,
          topBtn,
        ),
      ),
      h("div", { class: "theme-editor-section-body" }, ...contentNodes),
    );

    sectionCards.set(id, cardEl);
    focusButtonsBySection.set(id, focusBtn);
    collapseButtonsBySection.set(id, collapseBtn);
    return cardEl;
  };

  const sectionBasics = makeEditorSectionCard({
    id: "basics",
    icon: "🏷️",
    title: "1. Theme Identity & Pre-Built Studio Kits",
    subtitle:
      "Pick a starting template from the visual gallery below, or apply a 1-click Pre-Built Studio Picture & 3D Folder Kit.",
    contentNodes: [templateBrowserWrap, prebuiltPictureStrip],
  });

  const sectionColors = makeEditorSectionCard({
    id: "colors",
    icon: "🎨",
    title: "2. Colors, Harmony & WCAG Contrast",
    subtitle:
      "Auto-harmonize from a single accent color, extract colors from any wallpaper image, or fine-tune every surface swatch.",
    contentNodes: [
      harmonyBar,
      h("div", { class: "theme-fields" }, FIELDS.map(field)),
      contrastBar,
    ],
  });

  const sectionEffects = makeEditorSectionCard({
    id: "effects",
    icon: "💎",
    title: "3. 3D Folders, Icon Packs, Typography & Glass",
    subtitle:
      "Pick a 1-click Effect Style Preset below, or customize your 3D folder shader, icon pack, font profile, corner geometry, and glass blur.",
    contentNodes: [
      presetStrip,
      h(
        "label",
        { class: "check" },
        effectsEnabled,
        h("span", {}, "Enable visual effects"),
      ),
      effectControls,
      h(
        "p",
        { class: "hint" },
        "Opacity affects panels, not text or the native window. The preview raises opacity when needed for readable text. Motion follows your computer's reduced-motion preference.",
      ),
    ],
  });

  const sectionWizard = makeEditorSectionCard({
    id: "wizard",
    icon: "🪄",
    title: "4. Special Effects Design Wizard",
    subtitle:
      "Compose tactile real-world objects, 3D icon packs, and multi-layer atmospheric particles in 4 guided steps.",
    contentNodes: [sfxDesignWizard],
  });

  const sectionHacker = makeEditorSectionCard({
    id: "hacker",
    icon: "🛠️",
    title: "5. Theme Hacker Lab & Custom CSS",
    subtitle:
      "Apply 1-click nostalgia/storm mutators, override internal --* design tokens, or write custom CSS rules.",
    contentNodes: [hackerStudio],
  });

  const focusStatusText = h(
    "span",
    { class: "theme-section-focus-status", "data-editor-focus-status": "true" },
    "📋 Viewing: All Sections — Click any section pill below to move your view or isolate a single section.",
  );

  const isolateToggleBtn = h(
    "button",
    {
      type: "button",
      class: "theme-filter-pill",
      "data-editor-isolate-toggle": "true",
      "aria-pressed": "true",
      title:
        "Toggle between isolating the focused section (hiding other sections for a clean view) vs scrolling to it.",
      onclick: () => {
        isolateFocusedSection = !isolateFocusedSection;
        isolateToggleBtn.setAttribute(
          "aria-pressed",
          String(isolateFocusedSection),
        );
        isolateToggleBtn.textContent = isolateFocusedSection
          ? "🎯 Mode: Isolate Section"
          : "📜 Mode: Scroll Jump";
        focusEditorSection(activeFocusSection, { scroll: true });
      },
    },
    "🎯 Mode: Isolate Section",
  );

  const focusTabButtons = new Map();
  const focusNavStrip = h(
    "nav",
    {
      class: "theme-editor-section-nav",
      "data-editor-section-nav": "true",
      "aria-label": "Focus and jump between Theme Editor sections",
    },
    h(
      "div",
      {
        class: "theme-editor-section-tabs",
        role: "tablist",
        "aria-label": "Theme Editor sections",
      },
      ...EDITOR_FOCUS_SECTIONS.map((sec) => {
        const btn = h(
          "button",
          {
            type: "button",
            role: "tab",
            class: "theme-filter-pill theme-editor-focus-tab",
            "data-editor-focus-tab": sec.id,
            "aria-selected": String(sec.id === "all"),
            "aria-pressed": String(sec.id === "all"),
            title: sec.desc,
            onclick: () => focusEditorSection(sec.id, { scroll: true }),
          },
          sec.shortLabel,
        );
        focusTabButtons.set(sec.id, btn);
        return btn;
      }),
    ),
    h(
      "div",
      { class: "theme-editor-section-stepper" },
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill",
          "data-editor-prev-section": "true",
          title: "Move view to the previous Theme Editor section.",
          onclick: () => stepEditorSection(-1),
        },
        "◀ Prev Section",
      ),
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill",
          "data-editor-next-section": "true",
          title: "Move to the next Theme Editor section.",
          onclick: () => stepEditorSection(1),
        },
        "Next Section ▶",
      ),
      isolateToggleBtn,
    ),
    h("div", { class: "theme-editor-focus-banner" }, focusStatusText),
  );

  function focusEditorSection(sectionId, { scroll = true } = {}) {
    const validId = EDITOR_FOCUS_SECTIONS.some((s) => s.id === sectionId)
      ? sectionId
      : "all";
    activeFocusSection = validId;
    body.dataset.editorFocus = validId;
    body.dataset.editorIsolate = String(isolateFocusedSection);

    for (const [id, btn] of focusTabButtons) {
      const active = id === validId;
      btn.setAttribute("aria-selected", String(active));
      btn.setAttribute("aria-pressed", String(active));
      btn.classList.toggle("is-active", active);
    }

    const secMeta =
      EDITOR_FOCUS_SECTIONS.find((s) => s.id === validId) ||
      EDITOR_FOCUS_SECTIONS[1];
    focusStatusText.textContent = `🎯 Viewing: ${secMeta.label} — ${secMeta.desc}`;

    for (const [id, cardEl] of sectionCards) {
      let isVisible = true;
      if (validId === "all") {
        isVisible = true;
      } else if (validId === "simple") {
        isVisible = id === "basics" || id === "colors" || id === "effects";
      } else if (isolateFocusedSection) {
        isVisible = id === validId;
      } else {
        isVisible = true;
      }
      cardEl.dataset.sectionFocused = String(
        id === validId ||
          validId === "all" ||
          (validId === "simple" && isVisible),
      );
      cardEl.classList.toggle("is-unfocused-section", !isVisible);
      if (id === validId) {
        cardEl.classList.remove("is-section-collapsed");
        cardEl.dataset.sectionCollapsed = "false";
        const cBtn = collapseButtonsBySection.get(id);
        if (cBtn) {
          cBtn.setAttribute("aria-expanded", "true");
          cBtn.textContent = "▾ Fold";
        }
      }
      const fBtn = focusButtonsBySection.get(id);
      if (fBtn) {
        const isSolo = validId === id && isolateFocusedSection;
        fBtn.setAttribute("aria-pressed", String(isSolo));
        fBtn.textContent = isSolo ? "📋 Show All Sections" : "🎯 Focus Section";
      }
    }

    if (scroll && SECTION_ORDER.includes(validId)) {
      const targetCard = sectionCards.get(validId);
      targetCard?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  }

  function stepEditorSection(delta) {
    const curIdx = SECTION_ORDER.indexOf(activeFocusSection);
    const nextIdx =
      curIdx === -1
        ? delta > 0
          ? 0
          : SECTION_ORDER.length - 1
        : (curIdx + delta + SECTION_ORDER.length) % SECTION_ORDER.length;
    focusEditorSection(SECTION_ORDER[nextIdx], { scroll: true });
  }

  const sectionsContainer = h(
    "div",
    {
      class: "theme-editor-sections-pane",
      "data-editor-sections-pane": "true",
    },
    sectionBasics,
    sectionColors,
    sectionEffects,
    sectionWizard,
    sectionHacker,
    notes,
    status,
    h(
      "p",
      { class: "hint" },
      "The whole window and Live Preview Stage show your colors and 3D effects while you edit. Nothing is kept until you press Save.",
    ),
  );

  const body = h(
    "div",
    {
      class: "theme-editor",
      "data-editor-focus": "all",
      "data-editor-isolate": "true",
      "data-preview-dock": "top",
    },
    editorIdentityBar,
    livePreviewStage,
    focusNavStrip,
    sectionsContainer,
  );
  load(draft);

  // -- the buttons -------------------------------------------------------------------------------------------------
  const currentButtons = () => [
    { label: "Cancel", value: "cancel" },
    { label: "Import…", value: "import" },
    { label: "Export…", value: "export" },
    ...(draft.editingId
      ? [
          { label: "Delete theme", value: "delete", danger: true },
          { label: "Save as a copy", value: "copy" },
        ]
      : []),
    {
      label: draft.editingId ? "Save" : "Save theme",
      value: "save",
      primary: true,
    },
  ];

  // The import and export windows open over this one, so this one is shown again afterwards.
  const run = async () => {
    for (;;) {
      const answer = await openDialog({
        title: "Theme editor",
        wide: true,
        body,
        buttons: currentButtons(),
        initialFocus: nameInput,
      }).result;
      if (answer === "import") {
        await importText();
        continue;
      }
      if (answer === "export") {
        await exportText();
        continue;
      }
      if (answer === "delete") {
        if (await removeTheme()) return;
        continue;
      }
      if (answer === "save" || answer === "copy") {
        if (await save(answer === "copy")) return;
        continue;
      }
      return;
    }
  };
  async function save(asCopy) {
    try {
      const payload = draftBody();
      nameInput.value = payload.name;
      draft.name = payload.name;
      syncNameCharCount();
      const res = await call("themes/custom/save", {
        theme: payload,
        id: asCopy ? undefined : (draft.editingId ?? undefined),
      });
      forgetThemeList();
      await saveSettings({ palette: res.id });
      toast(`Saved the theme "${res.name}".`, { kind: "success" });
      return true;
    } catch (err) {
      toast(
        err instanceof ApiError ? err.message : "The theme couldn't be saved.",
        { kind: "error" },
      );
      return false;
    }
  }

  async function removeTheme() {
    if (
      !(await confirmBox({
        title: "Delete this theme?",
        message: `"${draft.name}" will be deleted for good. Export it first if you may want it back.`,
        confirmLabel: "Delete theme",
        danger: true,
      }))
    )
      return false;
    try {
      await call("themes/custom/delete", { id: draft.editingId });
      forgetThemeList();
      if (state.settings.palette === draft.editingId)
        await saveSettings({ palette: "" });
      toast("The theme was deleted.", { kind: "success" });
      return true;
    } catch (err) {
      toast(
        err instanceof ApiError
          ? err.message
          : "The theme couldn't be deleted.",
        { kind: "error" },
      );
      return false;
    }
  }

  async function exportText() {
    const currentDraft = {
      ...draftBody(),
      name: nameInput.value.trim() || "Untitled",
    };
    const jsonText = JSON.stringify(
      { format: EXPORT_FORMAT, version: 1, ...currentDraft },
      null,
      2,
    );
    let currentExt = ".theme.json";
    const box = h(
      "textarea",
      {
        class: "prop-input theme-export",
        readonly: true,
        rows: "10",
        "aria-label": "The theme as text",
        title:
          "Copy this text and keep it, or send it to someone. Import… turns it back into a theme.",
        onclick: () => box.select?.(),
      },
      jsonText,
    );
    const setActiveTab = (activeBtn, ext) => {
      currentExt = ext;
      for (const b of tabs.querySelectorAll("button"))
        b.setAttribute("aria-pressed", String(b === activeBtn));
    };
    const jsonBtn = h(
      "button",
      {
        type: "button",
        class: "btn theme-export-tab",
        "aria-pressed": "true",
        onclick: () => {
          setActiveTab(jsonBtn, ".theme.json");
          box.value = jsonText;
        },
      },
      "Theme JSON",
    );
    const codeBtn = h(
      "button",
      {
        type: "button",
        class: "btn theme-export-tab",
        "aria-pressed": "false",
        onclick: async () => {
          setActiveTab(codeBtn, ".ccfm.txt");
          try {
            const { shareCode } = await call("themes/custom/export", {
              theme: currentDraft,
            });
            box.value = shareCode;
          } catch (err) {
            toast(
              err instanceof ApiError
                ? err.message
                : "Couldn't generate share code.",
              { kind: "error" },
            );
          }
        },
      },
      "1-Line Share Code (CCFM-THEME-v1)",
    );
    const cssBtn = h(
      "button",
      {
        type: "button",
        class: "btn theme-export-tab",
        "aria-pressed": "false",
        onclick: async () => {
          setActiveTab(cssBtn, ".theme.css");
          try {
            const { css } = await call("themes/custom/export-css", {
              theme: currentDraft,
            });
            box.value = css;
          } catch (err) {
            toast(
              err instanceof ApiError
                ? err.message
                : "Couldn't generate CSS variables.",
              { kind: "error" },
            );
          }
        },
      },
      "CSS variables (:root)",
    );
    const packBtn = h(
      "button",
      {
        type: "button",
        class: "btn theme-export-tab",
        "aria-pressed": "false",
        onclick: async () => {
          setActiveTab(packBtn, ".theme-pack.json");
          try {
            const { text } = await call("themes/custom/export-pack", {
              theme: currentDraft,
            });
            box.value = text;
          } catch (err) {
            toast(
              err instanceof ApiError
                ? err.message
                : "Couldn't export theme pack.",
              { kind: "error" },
            );
          }
        },
      },
      "Theme pack (all my themes)",
    );
    const saveFileBtn = h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-export-save-file": "true",
        onclick: async () => {
          const slug =
            (currentDraft.name || "custom-theme")
              .toLowerCase()
              .replace(/[^a-z0-9_-]+/g, "-")
              .replace(/^-+|-+$/g, "") || "custom-theme";
          await saveThemeFileToFolder({
            filename: `${slug}${currentExt}`,
            content: box.value,
          });
        },
      },
      "💾 Save to Folder",
    );
    const downloadFileBtn = h(
      "button",
      {
        type: "button",
        class: "btn",
        "data-export-download-file": "true",
        onclick: () => {
          const slug =
            (currentDraft.name || "custom-theme")
              .toLowerCase()
              .replace(/[^a-z0-9_-]+/g, "-")
              .replace(/^-+|-+$/g, "") || "custom-theme";
          downloadThemeFileInBrowser(`${slug}${currentExt}`, box.value);
        },
      },
      "⬇️ Download File",
    );
    const tabs = h(
      "div",
      { class: "theme-export-tabs" },
      jsonBtn,
      codeBtn,
      cssBtn,
      packBtn,
      saveFileBtn,
      downloadFileBtn,
    );
    const d = openDialog({
      title: "Export theme",
      body: [
        h(
          "p",
          {},
          "Copy this text or 1-line CCFM-THEME-v1 Share Code to share with any user, or save it directly to your folder / download as a file.",
        ),
        tabs,
        box,
      ],
      buttons: [
        { label: "Close", value: false },
        { label: "Copy", value: true, primary: true },
      ],
      initialFocus: box,
    });
    if (await d.result) {
      const ok = await copyToClipboard(box.value);
      if (ok) {
        toast("The theme text was copied.", { kind: "success" });
      } else {
        toast("Couldn't copy. Select the text and copy it yourself.", {
          kind: "error",
        });
      }
    }
  }

  async function importText() {
    const box = h("textarea", {
      class: "prop-input theme-export",
      rows: "10",
      "aria-label": "Theme text to import",
      title:
        "Paste text or CCFM-THEME-v1 / CCFM-PACK-v1 codes that were made with Export…",
      placeholder:
        "Paste one or more CCFM-THEME-v1:... share codes, CCFM-PACK-v1:... bundle codes, CSS, or theme JSON here",
    });
    const filePicker = h("input", {
      type: "file",
      accept: ".json,.txt,.ccfm,.css,application/json,text/plain,text/css",
      style: "display:none",
    });
    const quickBar = h(
      "div",
      { class: "theme-export-tabs" },
      filePicker,
      h(
        "button",
        {
          type: "button",
          class: "btn",
          "data-import-paste-clipboard": "true",
          onclick: async () => {
            const clip = (await readFromClipboard())?.trim();
            if (clip) {
              box.value = clip;
              d.close(true);
              return;
            }
            box.focus();
            toast("Press ⌘V / Ctrl+V in the box below to paste your theme.", {
              kind: "info",
            });
          },
        },
        "📋 Paste from Clipboard & Import",
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn",
          "data-import-choose-file": "true",
          onclick: () => filePicker.click(),
        },
        "📂 Choose Theme File…",
      ),
    );
    filePicker.addEventListener("change", async () => {
      const f = filePicker.files?.[0];
      if (!f) return;
      try {
        box.value = (await f.text()).trim();
        if (box.value) d.close(true);
      } catch {
        toast("Could not read the selected file.", { kind: "error" });
      }
    });
    const d = openDialog({
      title: "Import theme",
      body: [
        h(
          "p",
          {},
          "Paste a 1-line CCFM-THEME-v1 share code, a single theme JSON, standalone CSS, or a multi-theme pack — or click a button below to import from your clipboard or a file.",
        ),
        quickBar,
        box,
      ],
      buttons: [
        { label: "Cancel", value: false },
        { label: "Use this theme", value: true, primary: true },
      ],
      initialFocus: box,
    });
    if (!(await d.result)) return;
    const rawText = box.value.trim();
    if (!rawText) return;
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      /* may be a CCFM-THEME-v1, CCFM-PACK-v1, or CSS */
    }
    const shareCodeCount = [
      ...rawText.matchAll(/CCFM-(?:THEME|PACK)-v1:\s*[A-Za-z0-9+/=_-]+/g),
    ].length;
    const isBulk =
      rawText.includes("CCFM-PACK-v1:") ||
      shareCodeCount > 1 ||
      Array.isArray(parsed) ||
      (parsed &&
        typeof parsed === "object" &&
        parsed.format === "bun-rad-studio-file-manager-theme-pack" &&
        Array.isArray(parsed.themes) &&
        parsed.themes.length > 1);
    if (isBulk) {
      const out = await runBulkThemeImportFlow(box.value, {
        applyFirst: true,
        onImported: (res) => {
          if (res?.first) {
            load({
              name: res.first.name,
              dark: res.first.dark,
              colors: { ...draft.colors, ...res.first.colors },
              fx: res.first.fx,
              base: res.first.base || "an imported theme pack",
              editingId: res.first.id,
            });
          }
        },
      });
      if (out?.completed) return;
      return;
    }
    try {
      const { theme } = await call("themes/custom/import", { text: box.value });
      load({
        name: theme.name,
        dark: theme.dark,
        colors: { ...draft.colors, ...theme.colors },
        fx: theme.fx,
        base: "an imported theme",
        editingId: null,
      });
    } catch (err) {
      toast(
        err instanceof ApiError ? err.message : "That text isn't a theme.",
        { kind: "error" },
      );
    }
  }

  try {
    await run();
  } finally {
    closed = true;
    stopThemePeekCompare();
    for (const mb of document.querySelectorAll(
      ".modal-backdrop[data-editor-peek]",
    )) {
      mb.removeAttribute("data-editor-peek");
    }
    // Back to the saved choice: the new theme after Save, otherwise what was chosen before.
    await applyPalette(state.settings.palette || "");
    emit("theme-picker");
  }
}

markThemeEditorLoaded();
on("theme-editor", (detail) => {
  openEditor(detail ?? {});
});
export const openThemeEditor = openEditor;
