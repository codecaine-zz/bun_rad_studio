/**
 * The File Manager's remembered settings: pinned folders, view, sorting, theme, and recently opened items.
 * One small JSON file in the app's data folder, validated on every read and write so a hand-edited or damaged
 * file can never break the app.
 */
import { promises as fsp } from "fs";
import { randomBytes } from "crypto";
import * as nodePath from "path";
import { pathApi, type FmContext } from "./fmCore";
import { sanitizeOverrides } from "../../../resources/file_manager/ui/shortcuts.js";
import {
  ATMOSPHERE_IDS,
  normalizeAtmosphereSpec,
} from "../../../resources/file_manager/ui/atmosphereCatalog.js";

/** Validated user preferences and workspace configuration persisted in `file_manager.json`. */
export interface Settings {
  favorites: string[];
  /** A short name of the person's own for a favorite (the key is one of `favorites`). */
  favoriteNames: Record<string, string>;
  recents: Array<{ path: string; at: string }>;
  /** Whether opening files records them in `recents` and shows them in the sidebar and on the Home page. */
  recentsEnabled: boolean;
  view: "details" | "list" | "icons" | "columns";
  sortBy: "name" | "modified" | "size" | "type";
  sortDir: "asc" | "desc";
  foldersFirst: boolean;
  showHidden: boolean;
  showInfoPanel: boolean;
  theme: "auto" | "light" | "dark";
  /** The key of a color theme from the theme gallery, or "" to use `theme` above. */
  palette: string;
  /** Whether theme special effects, animations, and background canvas shaders are toggled off (`Cmd+0` / `Alt+0`) while keeping the active color palette. */
  themeFxOff: boolean;
  /** Whether to keep ONLY 3D folder & folder-icon effects while suppressing background atmosphere particles, screen filters, grain, vignette, and non-folder overlays. */
  folderFxOnly: boolean;
  /** Optional light theme key used automatically when `theme === "auto"` and `palette === ""` while the OS is in light mode. */
  preferredLightPalette: string;
  /** Optional dark theme key used automatically when `theme === "auto"` and `palette === ""` while the OS is in dark mode. */
  preferredDarkPalette: string;
  /** Whether the 4-stage Solar Cycle (Dawn / Day / Dusk / Midnight) automatic theme schedule is active. */
  solarScheduleEnabled: boolean;
  /** Dawn (05:00–08:59) palette key for the 4-stage Solar Cycle. */
  solarDawnPalette: string;
  /** Day (09:00–16:59) palette key for the 4-stage Solar Cycle. */
  solarDayPalette: string;
  /** Dusk / Golden Hour (17:00–20:59) palette key for the 4-stage Solar Cycle. */
  solarDuskPalette: string;
  /** Midnight (21:00–04:59) palette key for the 4-stage Solar Cycle. */
  solarNightPalette: string;
  /** Per-folder workspace theme profiles: absolute directory path -> theme palette key. */
  folderThemes: Record<string, string>;
  /** Theme keys pinned by the user to appear at the top of the gallery and in the Themes menu. */
  favoriteThemes: string[];
  /** Optional atmospheric special effect or `+`-combined multi-effect mix shown across the File Manager. */
  atmosphere: AtmosphereEffect;
  /** Intensity of the atmospheric special effect from 10 to 100 (default 60). */
  atmosphereIntensity: number;
  /** Hardware graphics tier for atmospheric effects: "auto" detects Apple Silicon / modern ARM / CPU cores, or manual "low" | "medium" | "high" | "ultra". */
  atmosphereTier: AtmosphereTier;
  /** Optional cross-platform compositor profile override ("" = auto-detect OS, or "macos" | "windows" | "linux"). */
  platformProfile: PlatformProfile;
  /** Real-time reactive physics modulation mode ("off", "activity", "telemetry", "audio"). */
  atmosphereReactive: AtmosphereReactiveMode;
  /** User-saved custom named atmospheric special effect presets (single effect or multi-layer mix + intensity + tier + reactive mode + per-layer modifiers). */
  atmospherePresets: AtmospherePreset[];
  /** Per-layer opacity (10..150), speed (0.25..3.0), and custom hex color tint (#rrggbb) for atmospheric effects. */
  atmosphereLayerMods: Record<string, AtmosphereLayerMod>;
  /** Whether the Ambient Playlist automatic rotation of themes and/or atmospheric effects is enabled. */
  ambientPlaylistEnabled: boolean;
  /** Rotation interval in minutes (1..240) for the Ambient Playlist. */
  ambientPlaylistIntervalMin: number;
  /** What the Ambient Playlist rotates ("themes" | "atmosphere" | "both"). */
  ambientPlaylistTarget: AmbientPlaylistTarget;
  /** Which pool of themes/effects the Ambient Playlist draws from ("favorites" | "presets" | "ultra" | "all"). */
  ambientPlaylistPool: AmbientPlaylistPool;
  /** Typography font pairing profile ("default" | "scifi" | "terminal" | "editorial" | "rounded"). */
  themeFontProfile: ThemeFontProfile;
  /** UI corner sharpness profile ("default" | "sharp" | "rounded" | "pill"). */
  themeCornerProfile: ThemeCornerProfile;
  /** File & folder icon neon drop-shadow glow profile ("off" | "subtle" | "neon" | "hyper"). */
  themeIconGlow: ThemeIconGlow;
  /** Interactive 3D & shader animation choreography for file, folder, and toolbar icons. */
  themeIconAnimation: ThemeIconAnimation;
  /** Interactive File Manager UI element shader applied to folders, toolbars, breadcrumbs, and rows. */
  uiElementFx: UiElementFx;
  /** Custom visual icon pack style that transforms folder, file, and toolbar icons across the File Manager. */
  iconPackStyle: IconPackStyle;
  /** Optional display & camera lens screen filter (CRT Trinitron, Amber/Green Phosphor, VHS, Game Boy, Kodachrome, Night Vision, FLIR Thermal, E-Ink, XDR Vivid, etc.) layered on top of any theme. */
  screenFilter: ScreenFilterMode;
  /** Physical OS computer icon material finish ("off" | "macos_aqua_glass" | "win11_fluent_acrylic" | "pro_titanium_anodized" | "neumorphic_tactile_studio" | "holographic_collector_grade" | "holiday_grand_celebration"). */
  iconFinishMode: IconFinishMode;
  /** Interactive 3D Desktop Stage & Ambilux Backlight mode ("off" | "ambilux_xdr_halo" | "stage_manager_3d_tilt" | "coverflow_3d_reflection" | "anamorphic_cinema_letterbox" | "isometric_architect_table" | "holodeck_grid_horizon" | "holiday_snowglobe_dome"). */
  workspaceStageMode: WorkspaceStageMode;
  /** Procedural WebAudio tactile UI soundscape & foley profile ("off" | "apple_hig_tactile" | "mechanical_thock_pro" | "teenage_synth_op1" | "scifi_lcars_bridge" | "retro_crt_arcade" | "cinema_sub_boom" | "holiday_chimes_festive"). */
  uiSoundProfile: UiSoundProfile;
  /** Interactive holographic pointer spotlight & 120Hz cursor trail mode ("off" | "holo_prism_spotlight" | "stardust_comet_tail" | "flash_2advanced_crosshair" | "matrix_digital_wake" | "cyber_plasma_arc" | "sakura_petal_breeze" | "holiday_magic_wand"). */
  cursorTrailMode: CursorTrailMode;
  /** Spring-loaded 3D folder hover/selection behavior ("off" | "macos_spring_loaded" | "spatial_glass_extrude" | "magnetic_dock_magnify" | "xray_content_wireframe" | "holiday_gift_unwrap"). */
  folderSpringMode: FolderSpringMode;
  /** Procedural 8K desktop wallpaper backplate scene ("off" | "sequoia_redwood_dawn" | "tahoe_alpine_lake" | "win11_bloom_sculpture" | "tokyo_neon_rain_alley" | "cern_quantum_chamber" | "deep_space_jwst_pillars" | "holiday_winter_village"). */
  desktopWallpaperScene: DesktopWallpaperScene;
  /** Dual-pane active vs. target visual distinction mode ("off" | "spotlight" | "neon_rim" | "dim_inactive" | "source_target_badges"). */
  dualPaneFocusMode: DualPaneFocusMode;
  /** Chameleon folder mood auto-accent mode ("off" | "auto" | "code" | "media" | "data" | "docs" | "archives" | "security"). */
  chameleonFolderMode: ChameleonFolderMode;
  /** Smart unfocused window & battery zero-watt governor mode ("auto" | "always_120hz" | "eco_saver"). */
  zeroWattGovernorMode: ZeroWattGovernorMode;
  /** Studio colorist Kelvin white-point & OLED true-black mastering mode ("neutral_6500k" | "candle_2700k" | "golden_hour_3500k" | "halogen_4300k" | "daylight_d50_5000k" | "cyber_cool_7500k" | "arctic_blue_9300k" | "oled_true_black"). */
  colorTempMode: ColorTempMode;
  /** Color-vision deficiency (Daltonism) & high-contrast accessibility mode ("off" | "protanopia_safe" | "deuteranopia_safe" | "tritanopia_safe" | "achromatopsia_mono" | "high_contrast_aaa"). */
  colorVisionMode: ColorVisionMode;
  /** Visual presentation mode for the built-in Theme Show / Screensaver. */
  themeShowMode: ThemeShowMode;
  /** Curated theme & special effects channel for the Theme Show / Screensaver. */
  themeShowChannel: ThemeShowChannel;
  /** Seconds per theme/scene in the Theme Show / Screensaver (5..600, default 15). */
  themeShowIntervalSec: number;
  /** Minutes of user inactivity before auto-starting the Theme Show screensaver (0 = off, 1..120). */
  themeShowIdleMinutes: number;
  /** Transition style between scenes in the Theme Show ("oklab_morph" | "arc_surge" | "glitch_cut"). */
  themeShowTransition: ThemeShowTransition;
  /** Whether mouse movement or key press immediately wakes/exits the Theme Show (classic screensaver behavior). */
  themeShowExitOnMove: boolean;
  /** Whether to display the ambient digital clock, date, and now-playing theme telemetry badge during the Theme Show. */
  themeShowClock: boolean;
  /** Hardware tier override while the Theme Show is active ("extreme" | "ultra" | "keep"). */
  themeShowBoostTier: ThemeShowBoostTier;
  textSize: number;
  lastPath: string;
  seenWelcome: boolean;
  /** The file list follows the terminal when you `cd` in it. */
  terminalFollow: boolean;
  /** Whether the built-in terminal panel at the bottom of the window is open. */
  terminalOpen: boolean;
  /** Whether the built-in terminal panel is expanded to fill the whole window (`term-max`). */
  terminalExpanded: boolean;
  /** Remembered height in pixels of the built-in terminal panel (120..1200, default 300). */
  terminalHeight: number;
  /** Last working folder of the built-in terminal panel ("" = follow the current folder). */
  terminalPath: string;
  workspace: Workspace;
  startWith: "files" | "home" | "last";
  splitSide: "right" | "bottom";
  splitSize: number;
  sidebarCollapsed: boolean;
  focusMode: boolean;
  /** The Power tools tab last used in the Tools view, and in the Split view ("" = none yet). */
  activeTool: string;
  splitTool: string;
  /** Power tool IDs pinned by the user for one-click access in the Tools bar and on Home. */
  favoriteTools: string[];
  /** Recently opened Power tool IDs (newest first, up to 8). */
  recentTools: string[];
  /** The folder shown in the right-hand pane of the Dual view ("" = same as the left). */
  dualPath: string;
  /** Mark files that aren't what their name says, and ask before opening the dangerous ones. */
  typeWarnings: boolean;
  /** Windows and Linux only: the key a Mac keyboard calls Delete sends Backspace, so Backspace deletes instead of going up a folder. */
  backspaceDeletes: boolean;
  /** Desktop app: Ctrl/Cmd+Q and Ctrl/Cmd+W don't close the window, only its close button does. */
  shortcutsCantClose: boolean;
  /** The code editor "Open in editor" starts: "default" uses $VISUAL / $EDITOR, or the first known editor found. */
  editor: "default" | "vscode" | "subl" | "webstorm" | "idea";
  /** The Serve tool's remembered form choices. The network (LAN) is never remembered. */
  serveOptions: {
    kind: "auto" | "static" | "php";
    liveReload: boolean;
    openBrowser: boolean;
  };
  /** Where Delete sends things: the File Manager's own Recycle Bin, or the Rip graveyard (shared with the `rip` tools). */
  deleteTo: "bin" | "graveyard";
  /** Where the quick-open buttons for saved database connections show the studio: its own desktop window, or the web browser. */
  dbShortcut: "window" | "browser";
  /**
   * Where plain text and source files open when you double-click them, press Enter or choose Open: the File Manager's own
   * Code editor ("builtin", the default), the editor chosen in `editor` ("editor"), or the program the computer normally
   * uses for them ("system"). Programs, documents and everything else use the computer's own program.
   */
  textOpensIn: "builtin" | "editor" | "system";
  /**
   * Where pictures, sound and video open on double-click, Enter or Open: the File Manager's own viewer and player
   * ("manager", the default) or the program the computer normally uses for them ("system").
   */
  mediaOpensIn: "manager" | "system";
  /**
   * Keyboard shortcuts the person changed: action id -> shortcuts ("Mod+Alt+T"; an empty list switches the action off).
   * Actions that aren't listed keep their defaults. Changes that are invalid or would clash with another action are
   * dropped here, so the file can never hold two actions on one key (see ui/shortcuts.js for the rules).
   */
  shortcuts: Record<string, string[]>;
  /** Looks saved in the Image Studio and the Media Studio, to use again on one file or on many at once. */
  studioPresets: { image: StudioPreset[]; media: StudioPreset[] };
  /** Extra columns shown in the Details view ("permissions", "ext"). */
  columns: ExtraColumn[];
  /** How items in a folder are grouped ("none", "kind", "date", "size"). */
  groupBy: GroupByMode;
  /** Row spacing density in file lists ("compact", "comfortable", "spacious"). */
  rowDensity: RowDensity;
  /** Color tags assigned to files or folders: absolute path -> tag color key. */
  tags: Record<string, TagColor>;
  /** Personal sticky notes / annotations assigned to files or folders: absolute path -> note text. */
  notes: Record<string, string>;
  /** Whether the collapsible Folder Tree section in the sidebar is expanded. */
  treeExpanded: boolean;
  /** Default Ollama Phonon voice name used when reading text aloud or exporting audio. */
  phononVoice: string;
  /** Default audio or read-along video output format for Ollama Phonon speech export ("wav" | "mp3" | "m4a" | "aac" | "flac" | "ogg" | "opus" | "aiff" | "wma" | "mp4" | "webm" | "mov" | "mkv"). */
  phononFormat: PhononAudioFormat;
  /** Default playback / synthesis tempo multiplier for Ollama Phonon (0.5..2.5, default 1). */
  phononSpeed: number;
  /** Whether Ollama Phonon automatically normalizes and strips markup/code/noise when converting text to plain text for speech. */
  phononCleanText: boolean;
  /** Silence gap in milliseconds inserted between paragraphs when synthesizing multi-chunk speech (0..2000, default 200). */
  phononPauseMs: number;
  /** Voice pitch shift in semitones (-6..6, default 0). */
  phononPitch: number;
  /** Fine-tune offset in milliseconds for follow-along text highlight synchronization (-300..300, default 0). */
  phononSyncOffsetMs: number;
  /** Broadcast / audiobook DSP mastering preset ("none" | "podcast" | "acx" | "broadcast"). */
  phononMasterPreset: PhononMasterPresetSetting;
  /** Saved folder tabs from the previous session for automatic restore on startup. */
  sessionTabs: SessionTab[];
  /** Index of the active tab within `sessionTabs` (clamped non-negative integer). */
  activeTabIndex: number;
  /** Saved Dual right-pane folder tabs from the previous session for automatic restore on startup. */
  dualSessionTabs: SessionTab[];
  /** Index of the active tab within `dualSessionTabs` (clamped non-negative integer). */
  dualActiveTabIndex: number;
  /** User-saved smart folders shown in the sidebar. */
  smartFolders: SmartFolderSetting[];
}

/** A single persisted folder or Recycle Bin tab entry in `sessionTabs`. */
export interface SessionTab {
  kind: "folder" | "trash";
  path?: string;
  quickFilter?: string;
  kindFilter?: string;
  scrollTop?: number;
}

/** A single user-saved smart folder query in `smartFolders`. */
export interface SmartFolderSetting {
  id: string;
  label: string;
  preset?: string;
  query?: string;
  mode?: "name" | "contents";
  minBytes?: number;
  maxAgeHours?: number;
  ext?: string;
  showHidden?: boolean;
}

/** Maximum number of persisted session tabs stored in settings (`24`). */
export const MAX_SESSION_TABS = 24;

/** Maximum number of saved smart folders stored in settings (`32`). */
export const MAX_SMART_FOLDERS = 32;

export const PHONON_MASTER_PRESET_SETTINGS = [
  "none",
  "podcast",
  "acx",
  "broadcast",
] as const;
export type PhononMasterPresetSetting =
  (typeof PHONON_MASTER_PRESET_SETTINGS)[number];

/** Supported audio and read-along video export formats for Ollama Phonon speech synthesis. */
export const PHONON_AUDIO_FORMATS = [
  "wav",
  "mp3",
  "m4a",
  "m4b",
  "aac",
  "flac",
  "ogg",
  "opus",
  "aiff",
  "wma",
  "mp4",
  "webm",
  "mov",
  "mkv",
] as const;
/** Audio or video container format identifier for Ollama Phonon speech export. */
export type PhononAudioFormat = (typeof PHONON_AUDIO_FORMATS)[number];

/** Optional extra column identifiers that can be toggled in the Details file view. */
export const EXTRA_COLUMNS = ["permissions", "ext"] as const;
/** Optional column identifier for the Details file view (`"permissions"` or `"ext"`). */
export type ExtraColumn = (typeof EXTRA_COLUMNS)[number];
/** Available folder item grouping modes (`"none"`, `"kind"`, `"date"`, `"size"`). */
export const GROUP_BY_MODES = ["none", "kind", "date", "size"] as const;
/** Grouping mode for items in a directory listing. */
export type GroupByMode = (typeof GROUP_BY_MODES)[number];
/** Supported row spacing density presets for file lists. */
export const ROW_DENSITIES = ["compact", "comfortable", "spacious"] as const;
/** Row spacing density preset for file lists. */
export type RowDensity = (typeof ROW_DENSITIES)[number];
/** Allowed color keys for user-assigned file and folder tags. */
export const TAG_COLORS = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "gray",
] as const;
/** Color key for a file or folder tag. */
export type TagColor = (typeof TAG_COLORS)[number];
/** Maximum number of tagged file/folder paths stored in settings (`500`). */
export const MAX_TAGS = 500;
/** Maximum number of file/folder sticky notes stored in settings (`500`). */
export const MAX_NOTES = 500;
/** Maximum character length of a single file/folder sticky note (`500`). */
export const MAX_NOTE_LENGTH = 500;

/** Named preset of conversion/editing options saved in the Image Studio or Media Studio. */
export interface StudioPreset {
  name: string;
  /** Studio option id -> value. The studio and the conversion job check them again when they are used. */
  options: Record<string, string | number | boolean>;
}

/** Per-layer opacity, speed, and hex color tint override for an atmospheric effect layer. */
export interface AtmosphereLayerMod {
  opacity?: number;
  speed?: number;
  color?: string;
}

/** User-saved atmospheric effect preset combining effect spec, intensity, hardware tier, reactivity, and layer modifiers. */
export interface AtmospherePreset {
  name: string;
  effect: AtmosphereEffect;
  intensity: number;
  tier: AtmosphereTier;
  reactive: AtmosphereReactiveMode;
  layerMods?: Record<string, AtmosphereLayerMod>;
}

/** Available top-level workspace layouts in the File Manager UI. */
export const WORKSPACES = ["files", "home", "tools", "split", "dual"] as const;
/** Top-level workspace layout identifier. */
export type Workspace = (typeof WORKSPACES)[number];
/** All registered atmospheric background effect IDs from the atmosphere catalog. */
export const ATMOSPHERE_EFFECTS: readonly string[] = ATMOSPHERE_IDS;
/** Atmospheric effect identifier or `+`-joined multi-layer effect specification. */
export type AtmosphereEffect = string;
/** Hardware graphics quality tiers for atmospheric canvas shaders. */
export const ATMOSPHERE_TIERS = [
  "auto",
  "low",
  "medium",
  "high",
  "ultra",
  "extreme",
] as const;
/** Hardware graphics quality tier for atmospheric effects. */
export type AtmosphereTier = (typeof ATMOSPHERE_TIERS)[number];
/** Supported cross-platform compositor profile overrides (`""` for auto-detect). */
export const PLATFORM_PROFILES = ["", "macos", "windows", "linux"] as const;
/** Cross-platform compositor profile override identifier. */
export type PlatformProfile = (typeof PLATFORM_PROFILES)[number];
/** Real-time reactive physics modulation modes for atmospheric effects. */
export const ATMOSPHERE_REACTIVE_MODES = [
  "off",
  "activity",
  "telemetry",
  "audio",
] as const;
/** Real-time reactive physics modulation mode for atmospheric effects. */
export type AtmosphereReactiveMode = (typeof ATMOSPHERE_REACTIVE_MODES)[number];
/** Targets that the Ambient Playlist automatic rotation can cycle through. */
export const AMBIENT_PLAYLIST_TARGETS = [
  "themes",
  "atmosphere",
  "both",
] as const;
/** Target aspect rotated by the Ambient Playlist (`"themes"`, `"atmosphere"`, or `"both"`). */
export type AmbientPlaylistTarget = (typeof AMBIENT_PLAYLIST_TARGETS)[number];
/** Source pools from which the Ambient Playlist selects themes or atmospheric effects. */
export const AMBIENT_PLAYLIST_POOLS = [
  "favorites",
  "presets",
  "ultra",
  "all",
] as const;
/** Source pool identifier for the Ambient Playlist. */
export type AmbientPlaylistPool = (typeof AMBIENT_PLAYLIST_POOLS)[number];
/** Available UI typography font pairing profile IDs. */
export const THEME_FONT_PROFILES = [
  "default",
  "scifi",
  "cyberpunk",
  "terminal",
  "editorial",
  "technical",
  "rounded",
  "humanist_hig",
  "swiss_grotesk",
  "drafting_cad",
] as const;
/** Typography font pairing profile identifier. */
export type ThemeFontProfile = (typeof THEME_FONT_PROFILES)[number];
/** Available UI border-radius / corner geometry profile IDs. */
export const THEME_CORNER_PROFILES = [
  "default",
  "sharp",
  "chamfer",
  "chamfered",
  "rounded",
  "squircle_hig",
  "pill",
  "organic",
] as const;
/** UI corner geometry profile identifier. */
export type ThemeCornerProfile = (typeof THEME_CORNER_PROFILES)[number];
/** Available icon drop-shadow and neon glow intensity profiles. */
export const THEME_ICON_GLOWS = [
  "off",
  "subtle",
  "soft",
  "ambient_p3",
  "xdr_specular",
  "neon",
  "plasma",
  "hyper",
] as const;
/** Icon drop-shadow and glow profile identifier. */
export type ThemeIconGlow = (typeof THEME_ICON_GLOWS)[number];
/** Available interactive 3D and shader animation choreography modes for icons. */
export const THEME_ICON_ANIMATIONS = [
  "off",
  "spring_pop_3d",
  "levitate_float",
  "holo_foil_shimmer",
  "orbital_halo_spin",
  "cyber_glitch_pulse",
  "heartbeat_biolum",
  "clockwork_gear_tick",
  "liquid_jelly_morph",
  "jelly_squish_3d",
  "plasma_arc_surge",
  "fire_ember_flicker",
  "godmode_pantheon_ascend",
  "folder_3d_spin_turntable",
  "flash_2advanced_vector_hud",
  "folder_3d_flip_origami",
  "gyro_3d_cube_matrix",
  "flash_fwa_kinetic_eq",
  "hologram_3d_projector_beam",
  "quantum_3d_phase_split",
  "m4_liquid_metal_morph",
  "houdini_vex_particle_burst",
  "c4d_mograph_cloner_wave",
  "after_effects_graph_overshoot",
  "unreal_nanite_mesh_lod",
  "blender_geometry_nodes_bloom",
  "raytraced_caustic_refraction",
] as const;
/** Interactive icon animation choreography identifier. */
export type ThemeIconAnimation = (typeof THEME_ICON_ANIMATIONS)[number];
/** Available UI element shader and material FX modes for folders, toolbars, and rows. */
export const UI_ELEMENT_FX_MODES = [
  "auto",
  "off",
  "tahoe_glass_folders",
  "fluent_mica_folders",
  "xdr_titanium_folders",
  "google_material_folders",
  "cupertino_ceramic_bevel",
  "swiss_sapphire_chronograph",
  "teenage_field_anodized",
  "blueprint_cad_cyanotype",
  "kyoto_washi_sumi",
  "carbon_kevlar_weave",
  "fire_folders",
  "slime_drip",
  "cryo_frost",
  "tesla_arcs",
  "storm_wind",
  "mercury_chrome",
  "holo_glitch",
  "void_tentacles",
  "kaleidoscope_prism",
  "lava_wax",
  "acid_warp",
  "oil_slick_chrome",
  "shroom_spores",
  "holiday_festive_glow",
  "nerd_arcane_runes",
  "nerd_lcars_hud",
  "horror_blood_moon",
  "horror_vhs_static",
  "realworld_mahogany_brass",
  "realworld_stained_glass",
  "screen_melt_ooze",
  "molten_lava_melt",
  "crt_magnetic_warp",
  "fever_dream_ripple",
  "godmode_omega_halo",
  "godmode_photonic_crystal",
  "godmode_dyson_lattice",
  "godmode_chrono_crystal",
  "godmode_neural_synapse",
  "godmode_zero_point_arc",
  "flash_3000_vector_hud",
  "spinning_3d_holo_folders",
  "c4d_mograph_extrude_folders",
  "houdini_procedural_vex_hud",
] as const;
/** UI element shader and material FX mode identifier. */
export type UiElementFx = (typeof UI_ELEMENT_FX_MODES)[number];
/** Available visual icon pack style IDs for folders, files, and toolbars. */
export const ICON_PACK_STYLES = [
  "auto",
  "default",
  "macos_tahoe_3d",
  "win11_fluent_pro",
  "pro_studio_xdr",
  "hdr_photo_studio",
  "linux_papirus_pro",
  "nordic_minimal",
  "google_material_3d",
  "cupertino_hig_studio",
  "swiss_horology_gold",
  "teenage_field_synth",
  "blueprint_cad_pro",
  "kyoto_zen_ink",
  "carbon_aerospace",
  "inferno",
  "inferno_burn",
  "slime",
  "bio_slime",
  "storm_tempest",
  "storm_weather",
  "neon_cyber",
  "liquid_gems",
  "liquid_chrome",
  "cryo_crystal",
  "retro_pixel",
  "arcane_glyphs",
  "xenotech_2126",
  "psychedelic_trip",
  "lava_groovy",
  "op_art_illusion",
  "us_holidays_festive",
  "nerd_rpg_arcane",
  "nerd_scifi_fleet",
  "nerd_hacker_retro",
  "horror_crypt",
  "realworld_objects",
  "godmode_celestial",
  "godmode_photonic",
  "godmode_quantum",
  "godmode_chrono",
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
] as const;
/** Visual icon pack style identifier. */
export type IconPackStyle = (typeof ICON_PACK_STYLES)[number];
/** Available display and camera lens post-processing screen filter IDs. */
export const SCREEN_FILTER_MODES = [
  "off",
  "crt_trinitron_95",
  "crt_amber_monochrome",
  "crt_green_p1_apple2",
  "vhs_camcorder_1994",
  "gameboy_dmg_olive",
  "virtual_boy_red_led",
  "kodachrome_64_film",
  "technicolor_3strip",
  "imax_70mm_anamorphic",
  "cyberpunk_chromatic_rgb",
  "night_vision_gen3",
  "flir_thermal_infrared",
  "blueprint_xray_neg",
  "sepia_daguerreotype_1888",
  "noir_sin_city_ink",
  "e_ink_carta_paper",
  "night_shift_warm_2700k",
  "pro_display_xdr_vivid",
  "nano_texture_matte_glass",
  "dreamcore_bloom_soft",
  "vhs_arcade_crt_curvature",
  "matrix_code_phosphor",
  "halftone_comic_spiderverse",
  "underwater_aquatic_refraction",
  "synthwave_sunset_grade",
  "hologram_pepper_ghost",
  "kaleidoscope_prism_lens",
  "davinci_aces_cct_grade",
  "nuke_anamorphic_flare_streak",
  "octane_spectral_iridescence",
  "red_v_raptor_8k_log",
  "arcane_painterly_brushwork",
  "substance_pbr_albedo_normal",
] as const;
/** Display and lens post-processing screen filter mode identifier. */
export type ScreenFilterMode = (typeof SCREEN_FILTER_MODES)[number];
/** Available physical icon material finish mode IDs. */
export const ICON_FINISH_MODES = [
  "off",
  "macos_aqua_glass",
  "win11_fluent_acrylic",
  "pro_titanium_anodized",
  "neumorphic_tactile_studio",
  "holographic_collector_grade",
  "holiday_grand_celebration",
] as const;
/** Physical icon material finish mode identifier. */
export type IconFinishMode = (typeof ICON_FINISH_MODES)[number];
/** Available 3D Desktop Stage and Ambilux backlight mode IDs. */
export const WORKSPACE_STAGE_MODE_IDS = [
  "off",
  "ambilux_xdr_halo",
  "stage_manager_3d_tilt",
  "coverflow_3d_reflection",
  "anamorphic_cinema_letterbox",
  "isometric_architect_table",
  "holodeck_grid_horizon",
  "holiday_snowglobe_dome",
] as const;
/** 3D Desktop Stage and Ambilux backlight mode identifier. */
export type WorkspaceStageMode = (typeof WORKSPACE_STAGE_MODE_IDS)[number];
/** Available procedural WebAudio tactile UI soundscape profile IDs. */
export const UI_SOUND_PROFILE_IDS = [
  "off",
  "apple_hig_tactile",
  "mechanical_thock_pro",
  "teenage_synth_op1",
  "scifi_lcars_bridge",
  "retro_crt_arcade",
  "cinema_sub_boom",
  "holiday_chimes_festive",
] as const;
/** Procedural WebAudio UI soundscape profile identifier. */
export type UiSoundProfile = (typeof UI_SOUND_PROFILE_IDS)[number];
/** Available interactive pointer spotlight and 120Hz cursor trail mode IDs. */
export const CURSOR_TRAIL_MODE_IDS = [
  "off",
  "holo_prism_spotlight",
  "stardust_comet_tail",
  "flash_2advanced_crosshair",
  "matrix_digital_wake",
  "cyber_plasma_arc",
  "sakura_petal_breeze",
  "holiday_magic_wand",
] as const;
/** Interactive pointer spotlight and cursor trail mode identifier. */
export type CursorTrailMode = (typeof CURSOR_TRAIL_MODE_IDS)[number];
/** Available spring-loaded 3D folder hover and selection behavior IDs. */
export const FOLDER_SPRING_MODE_IDS = [
  "off",
  "macos_spring_loaded",
  "spatial_glass_extrude",
  "magnetic_dock_magnify",
  "xray_content_wireframe",
  "holiday_gift_unwrap",
] as const;
/** Spring-loaded 3D folder hover/selection mode identifier. */
export type FolderSpringMode = (typeof FOLDER_SPRING_MODE_IDS)[number];
/** Available procedural 8K desktop wallpaper backplate scene IDs. */
export const DESKTOP_WALLPAPER_SCENE_IDS = [
  "off",
  "sequoia_redwood_dawn",
  "tahoe_alpine_lake",
  "win11_bloom_sculpture",
  "tokyo_neon_rain_alley",
  "cern_quantum_chamber",
  "deep_space_jwst_pillars",
  "holiday_winter_village",
] as const;
/** Procedural desktop wallpaper backplate scene identifier. */
export type DesktopWallpaperScene =
  (typeof DESKTOP_WALLPAPER_SCENE_IDS)[number];
/** Available dual-pane active vs. target visual distinction mode IDs. */
export const DUAL_PANE_FOCUS_MODE_IDS = [
  "off",
  "spotlight",
  "neon_rim",
  "dim_inactive",
  "source_target_badges",
] as const;
/** Dual-pane focus visual distinction mode identifier. */
export type DualPaneFocusMode = (typeof DUAL_PANE_FOCUS_MODE_IDS)[number];
/** Available Chameleon folder mood auto-accent mode IDs. */
export const CHAMELEON_FOLDER_MODE_IDS = [
  "off",
  "auto",
  "code",
  "media",
  "data",
  "docs",
  "archives",
  "security",
] as const;
/** Chameleon folder mood auto-accent mode identifier. */
export type ChameleonFolderMode = (typeof CHAMELEON_FOLDER_MODE_IDS)[number];
/** Available unfocused window and battery zero-watt governor mode IDs. */
export const ZERO_WATT_GOVERNOR_MODE_IDS = [
  "auto",
  "always_120hz",
  "eco_saver",
] as const;
/** Unfocused window and battery power governor mode identifier. */
export type ZeroWattGovernorMode = (typeof ZERO_WATT_GOVERNOR_MODE_IDS)[number];
/** Available Kelvin white-point and OLED true-black mastering mode IDs. */
export const COLOR_TEMP_MODE_IDS = [
  "neutral_6500k",
  "candle_2700k",
  "golden_hour_3500k",
  "halogen_4300k",
  "daylight_d50_5000k",
  "cyber_cool_7500k",
  "arctic_blue_9300k",
  "oled_true_black",
] as const;
/** Kelvin white-point / OLED mastering color temperature mode identifier. */
export type ColorTempMode = (typeof COLOR_TEMP_MODE_IDS)[number];
/** Available color-vision deficiency (Daltonism) and high-contrast accessibility mode IDs. */
export const COLOR_VISION_MODE_IDS = [
  "off",
  "protanopia_safe",
  "deuteranopia_safe",
  "tritanopia_safe",
  "achromatopsia_mono",
  "high_contrast_aaa",
] as const;
/** Color-vision accessibility mode identifier. */
export type ColorVisionMode = (typeof COLOR_VISION_MODE_IDS)[number];
/** Available presentation modes for the built-in Theme Show / Screensaver. */
export const THEME_SHOW_MODES = [
  "cinema_hud",
  "pure_canvas",
  "living_desktop",
  "retro_afterdark",
] as const;
/** Presentation mode identifier for the Theme Show / Screensaver. */
export type ThemeShowMode = (typeof THEME_SHOW_MODES)[number];
/** Available curated theme and FX channels for the Theme Show / Screensaver. */
export const THEME_SHOW_CHANNELS = [
  "all_ultra",
  "storms_debris",
  "year_2126",
  "tesla_physics",
  "visceral_fx",
  "linux_retro",
  "us_holidays",
  "nerd_complete",
  "horror_nightmare",
  "realworld_objects",
  "favorites",
] as const;
/** Channel identifier for the Theme Show / Screensaver. */
export type ThemeShowChannel = (typeof THEME_SHOW_CHANNELS)[number];
/** Available scene transition styles for the Theme Show / Screensaver. */
export const THEME_SHOW_TRANSITIONS = [
  "oklab_morph",
  "arc_surge",
  "glitch_cut",
] as const;
/** Scene transition style identifier for the Theme Show / Screensaver. */
export type ThemeShowTransition = (typeof THEME_SHOW_TRANSITIONS)[number];
/** Available hardware tier boost overrides while the Theme Show is active. */
export const THEME_SHOW_BOOST_TIERS = ["extreme", "ultra", "keep"] as const;
/** Hardware tier boost override identifier for the Theme Show. */
export type ThemeShowBoostTier = (typeof THEME_SHOW_BOOST_TIERS)[number];
/** Maximum number of per-folder custom theme assignments stored in settings (`100`). */
export const MAX_FOLDER_THEMES = 100;
/** Maximum number of user-saved atmosphere presets stored in settings (`50`). */
export const MAX_ATMOSPHERE_PRESETS = 50;
/** Maximum number of per-layer atmosphere modifiers stored in a preset or settings (`32`). */
export const MAX_LAYER_MODS = 32;
/** Minimum percentage width/height of the split pane (`20`). */
export const SPLIT_MIN = 20;
/** Maximum percentage width/height of the split pane (`80`). */
export const SPLIT_MAX = 80;
/** Minimum height in pixels of the built-in bottom terminal panel (`120`). */
export const TERMINAL_HEIGHT_MIN = 120;
/** Maximum height in pixels of the built-in bottom terminal panel (`1200`). */
export const TERMINAL_HEIGHT_MAX = 1200;
/** Default height in pixels of the built-in bottom terminal panel (`300`). */
export const TERMINAL_HEIGHT_DEFAULT = 300;
const TOOL_ID = /^[a-z][a-z0-9-]{0,24}$/;

/**
 * Curated flagship Master built-in theme keys seeded into `favoriteThemes` on fresh profiles
 * (spanning Ultra, High, Medium, and Low hardware tiers across Dark and Light studio palettes).
 */
export const DEFAULT_FAVORITE_THEMES: readonly string[] = [
  "ccfm_tahoe_liquid_glass_xdr",
  "ccfm_xdr_oled_titanium_pro",
  "ccfm_sovereign_obsidian_gold",
  "ccfm_tokyo_cyberpunk_rain",
  "ccfm_obsidian_carbon_studio",
  "ccfm_xdr_oled_slate",
  "ccfm_alpine_crystal_daylight",
  "ccfm_cupertino_ceramic_day",
  "ccfm_nordic_glacier_daylight",
  "ccfm_warm_archival_vellum",
] as const;

/** Alias for `DEFAULT_FAVORITE_THEMES` matching `fmThemes.ts` export conventions. */
export const DEFAULT_FAVORITE_THEME_IDS: readonly string[] =
  DEFAULT_FAVORITE_THEMES;

/** Default File Manager settings used when `file_manager.json` is absent or a field is invalid. */
export const DEFAULT_SETTINGS: Settings = {
  favorites: [],
  favoriteNames: {},
  recents: [],
  recentsEnabled: true,
  view: "details",
  sortBy: "name",
  sortDir: "asc",
  foldersFirst: true,
  showHidden: false,
  showInfoPanel: false,
  theme: "auto",
  palette: "",
  themeFxOff: false,
  folderFxOnly: false,
  preferredLightPalette: "",
  preferredDarkPalette: "",
  solarScheduleEnabled: false,
  solarDawnPalette: "",
  solarDayPalette: "",
  solarDuskPalette: "",
  solarNightPalette: "",
  folderThemes: {},
  favoriteThemes: [...DEFAULT_FAVORITE_THEMES],
  atmosphere: "none",
  atmosphereIntensity: 60,
  atmosphereTier: "auto",
  platformProfile: "",
  atmosphereReactive: "off",
  atmospherePresets: [],
  atmosphereLayerMods: {},
  ambientPlaylistEnabled: false,
  ambientPlaylistIntervalMin: 15,
  ambientPlaylistTarget: "both",
  ambientPlaylistPool: "favorites",
  themeFontProfile: "default",
  themeCornerProfile: "default",
  themeIconGlow: "off",
  themeIconAnimation: "off",
  uiElementFx: "off",
  iconPackStyle: "default",
  screenFilter: "off",
  iconFinishMode: "off",
  workspaceStageMode: "off",
  uiSoundProfile: "off",
  cursorTrailMode: "off",
  folderSpringMode: "off",
  desktopWallpaperScene: "off",
  dualPaneFocusMode: "spotlight",
  chameleonFolderMode: "off",
  zeroWattGovernorMode: "auto",
  colorTempMode: "neutral_6500k",
  colorVisionMode: "off",
  themeShowMode: "cinema_hud",
  themeShowChannel: "all_ultra",
  themeShowIntervalSec: 15,
  themeShowIdleMinutes: 0,
  themeShowTransition: "oklab_morph",
  themeShowExitOnMove: false,
  themeShowClock: true,
  themeShowBoostTier: "extreme",
  textSize: 100,
  lastPath: "",
  seenWelcome: false,
  terminalFollow: true,
  terminalOpen: false,
  terminalExpanded: false,
  terminalHeight: TERMINAL_HEIGHT_DEFAULT,
  terminalPath: "",
  workspace: "files",
  startWith: "files",
  splitSide: "right",
  splitSize: 50,
  sidebarCollapsed: false,
  focusMode: false,
  activeTool: "",
  splitTool: "",
  favoriteTools: [],
  recentTools: [],
  dualPath: "",
  typeWarnings: true,
  backspaceDeletes: true,
  shortcutsCantClose: false,
  editor: "default",
  serveOptions: { kind: "auto", liveReload: true, openBrowser: true },
  deleteTo: "bin",
  dbShortcut: "window",
  textOpensIn: "builtin",
  mediaOpensIn: "manager",
  shortcuts: {},
  studioPresets: { image: [], media: [] },
  columns: [],
  groupBy: "none",
  rowDensity: "comfortable",
  tags: {},
  notes: {},
  treeExpanded: false,
  phononVoice: "Zoey",
  phononFormat: "wav",
  phononSpeed: 1,
  phononCleanText: true,
  phononPauseMs: 200,
  phononPitch: 0,
  phononSyncOffsetMs: 0,
  phononMasterPreset: "none",
  sessionTabs: [],
  activeTabIndex: 0,
  dualSessionTabs: [],
  dualActiveTabIndex: 0,
  smartFolders: [],
};

/** Maximum number of pinned favorite folders stored in settings (`100`). */
export const MAX_FAVORITES = 100;
/** Maximum character length of a custom display name for a favorite folder (`60`). */
export const MAX_FAVORITE_NAME = 60;
/** Maximum number of favorite theme keys pinned by the user (`50`). */
export const MAX_FAVORITE_THEMES = 50;
/** Maximum number of recently opened file paths retained in settings (`30`). */
export const MAX_RECENTS = 30;
/** Maximum number of saved presets per Studio tool (`50`). */
export const MAX_STUDIO_PRESETS = 50;
/** Maximum character length of a saved Studio or Atmosphere preset name (`40`). */
export const MAX_PRESET_NAME = 40;

const oneOf = <T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
): T => (allowed.includes(value as T) ? (value as T) : fallback);

/** Keeps only what is valid, with defaults for the rest. Paths must be absolute for the platform. */
export function sanitizeSettings(raw: unknown, ctx: FmContext): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const p = pathApi(ctx);
  const isPath = (v: unknown): v is string =>
    typeof v === "string" &&
    v.length > 0 &&
    v.length < 4096 &&
    !v.includes("\0") &&
    p.isAbsolute(v);
  const favorites: string[] = [];
  for (const f of Array.isArray(r.favorites) ? r.favorites : [])
    if (
      isPath(f) &&
      !favorites.includes(p.resolve(f)) &&
      favorites.length < MAX_FAVORITES
    )
      favorites.push(p.resolve(f));
  const names: Record<string, string> = {};
  const rawNames =
    r.favoriteNames &&
    typeof r.favoriteNames === "object" &&
    !Array.isArray(r.favoriteNames)
      ? (r.favoriteNames as Record<string, unknown>)
      : {};
  for (const [key, value] of Object.entries(rawNames)) {
    if (!isPath(key) || typeof value !== "string") continue;
    const path = p.resolve(key);
    // eslint-disable-next-line no-control-regex
    const name = value
      .replace(/[\x00-\x1f\x7f]/g, " ")
      .trim()
      .slice(0, MAX_FAVORITE_NAME);
    if (favorites.includes(path) && name) names[path] = name;
  }
  const recents: Settings["recents"] = [];
  for (const x of Array.isArray(r.recents) ? r.recents : []) {
    const item = x as { path?: unknown; at?: unknown };
    if (
      isPath(item?.path) &&
      recents.length < MAX_RECENTS &&
      !recents.some((q) => q.path === p.resolve(item.path as string))
    ) {
      recents.push({
        path: p.resolve(item.path as string),
        at:
          typeof item.at === "string" && !isNaN(Date.parse(item.at))
            ? item.at
            : new Date(0).toISOString(),
      });
    }
  }
  const favoriteThemes: string[] = [];
  const rawFavoriteThemes = Array.isArray(r.favoriteThemes)
    ? r.favoriteThemes
    : DEFAULT_FAVORITE_THEMES;
  for (const k of rawFavoriteThemes) {
    if (
      typeof k === "string" &&
      /^[a-z0-9_]{1,60}$/.test(k) &&
      !favoriteThemes.includes(k) &&
      favoriteThemes.length < MAX_FAVORITE_THEMES
    ) {
      favoriteThemes.push(k);
    }
  }
  const sanitizeToolIdList = (rawList: unknown, max: number): string[] => {
    const out: string[] = [];
    for (const id of Array.isArray(rawList) ? rawList : []) {
      if (
        typeof id === "string" &&
        /^[a-z][a-z0-9_-]{0,31}$/.test(id) &&
        !out.includes(id) &&
        out.length < max
      ) {
        out.push(id);
      }
    }
    return out;
  };
  const favoriteTools = sanitizeToolIdList(r.favoriteTools, 24);
  const recentTools = sanitizeToolIdList(r.recentTools, 8);
  const columns: ExtraColumn[] = [];
  for (const c of Array.isArray(r.columns) ? r.columns : []) {
    if (
      (EXTRA_COLUMNS as readonly string[]).includes(c as string) &&
      !columns.includes(c as ExtraColumn)
    ) {
      columns.push(c as ExtraColumn);
    }
  }
  const tags: Record<string, TagColor> = {};
  const rawTags =
    r.tags && typeof r.tags === "object" && !Array.isArray(r.tags)
      ? (r.tags as Record<string, unknown>)
      : {};
  for (const [key, value] of Object.entries(rawTags)) {
    if (Object.keys(tags).length >= MAX_TAGS) break;
    if (!isPath(key) || typeof value !== "string") continue;
    if ((TAG_COLORS as readonly string[]).includes(value)) {
      tags[p.resolve(key)] = value as TagColor;
    }
  }
  const notes: Record<string, string> = {};
  const rawNotes =
    r.notes && typeof r.notes === "object" && !Array.isArray(r.notes)
      ? (r.notes as Record<string, unknown>)
      : {};
  for (const [key, value] of Object.entries(rawNotes)) {
    if (Object.keys(notes).length >= MAX_NOTES) break;
    if (!isPath(key) || typeof value !== "string") continue;
    // eslint-disable-next-line no-control-regex
    const cleanNote = value
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, " ")
      .trim()
      .slice(0, MAX_NOTE_LENGTH);
    if (cleanNote) {
      notes[p.resolve(key)] = cleanNote;
    }
  }
  const size =
    typeof r.textSize === "number" && isFinite(r.textSize)
      ? Math.round(Math.min(160, Math.max(80, r.textSize)))
      : DEFAULT_SETTINGS.textSize;
  const atmosphereIntensity =
    typeof r.atmosphereIntensity === "number" && isFinite(r.atmosphereIntensity)
      ? Math.round(Math.min(100, Math.max(10, r.atmosphereIntensity)))
      : DEFAULT_SETTINGS.atmosphereIntensity;
  const terminalHeight =
    typeof r.terminalHeight === "number" && isFinite(r.terminalHeight)
      ? Math.round(
          Math.min(
            TERMINAL_HEIGHT_MAX,
            Math.max(TERMINAL_HEIGHT_MIN, r.terminalHeight),
          ),
        )
      : DEFAULT_SETTINGS.terminalHeight;
  const isPaletteKey = (v: unknown): v is string =>
    typeof v === "string" && /^[a-z0-9_]{1,60}$/.test(v);
  const folderThemes: Record<string, string> = {};
  const rawFolderThemes =
    r.folderThemes &&
    typeof r.folderThemes === "object" &&
    !Array.isArray(r.folderThemes)
      ? (r.folderThemes as Record<string, unknown>)
      : {};
  for (const [key, value] of Object.entries(rawFolderThemes)) {
    if (Object.keys(folderThemes).length >= MAX_FOLDER_THEMES) break;
    if (!isPath(key) || !isPaletteKey(value)) continue;
    folderThemes[p.resolve(key)] = value;
  }
  const sessionTabs: SessionTab[] = [];
  for (const rawTab of Array.isArray(r.sessionTabs) ? r.sessionTabs : []) {
    if (sessionTabs.length >= MAX_SESSION_TABS) break;
    if (!rawTab || typeof rawTab !== "object" || Array.isArray(rawTab))
      continue;
    const t = rawTab as Record<string, unknown>;
    if (t.kind !== "folder" && t.kind !== "trash") continue;
    const entry: SessionTab =
      t.kind === "trash" ? { kind: "trash" } : { kind: "folder" };
    if (t.kind === "folder") {
      if (!isPath(t.path)) continue;
      entry.path = p.resolve(t.path);
    }
    if (typeof t.quickFilter === "string") {
      // eslint-disable-next-line no-control-regex
      const qf = t.quickFilter
        .replace(/[\x00-\x1f\x7f]/g, " ")
        .trim()
        .slice(0, 200);
      if (qf) entry.quickFilter = qf;
    }
    if (
      typeof t.kindFilter === "string" &&
      /^[a-z]{1,20}$/.test(t.kindFilter)
    ) {
      entry.kindFilter = t.kindFilter;
    }
    if (
      typeof t.scrollTop === "number" &&
      Number.isFinite(t.scrollTop) &&
      t.scrollTop >= 0
    ) {
      entry.scrollTop = Math.round(Math.min(10_000_000, t.scrollTop));
    }
    sessionTabs.push(entry);
  }
  const rawActiveTabIndex =
    typeof r.activeTabIndex === "number" && Number.isFinite(r.activeTabIndex)
      ? Math.max(0, Math.floor(r.activeTabIndex))
      : DEFAULT_SETTINGS.activeTabIndex;
  const activeTabIndex =
    sessionTabs.length > 0
      ? Math.min(rawActiveTabIndex, sessionTabs.length - 1)
      : 0;
  const dualSessionTabs: SessionTab[] = [];
  for (const rawTab of Array.isArray(r.dualSessionTabs)
    ? r.dualSessionTabs
    : []) {
    if (dualSessionTabs.length >= MAX_SESSION_TABS) break;
    if (!rawTab || typeof rawTab !== "object" || Array.isArray(rawTab))
      continue;
    const t = rawTab as Record<string, unknown>;
    if (t.kind !== "folder" || !isPath(t.path)) continue;
    dualSessionTabs.push({ kind: "folder", path: p.resolve(t.path) });
  }
  const rawDualActiveTabIndex =
    typeof r.dualActiveTabIndex === "number" &&
    Number.isFinite(r.dualActiveTabIndex)
      ? Math.max(0, Math.floor(r.dualActiveTabIndex))
      : DEFAULT_SETTINGS.dualActiveTabIndex;
  const dualActiveTabIndex =
    dualSessionTabs.length > 0
      ? Math.min(rawDualActiveTabIndex, dualSessionTabs.length - 1)
      : 0;
  const smartFolders: SmartFolderSetting[] = [];
  const seenSfIds = new Set<string>();
  for (const rawSf of Array.isArray(r.smartFolders) ? r.smartFolders : []) {
    if (smartFolders.length >= MAX_SMART_FOLDERS) break;
    if (!rawSf || typeof rawSf !== "object" || Array.isArray(rawSf)) continue;
    const sf = rawSf as Record<string, unknown>;
    if (typeof sf.id !== "string" || typeof sf.label !== "string") continue;
    // eslint-disable-next-line no-control-regex
    const id = sf.id
      .replace(/[\x00-\x1f\x7f]/g, "")
      .trim()
      .slice(0, 80);
    // eslint-disable-next-line no-control-regex
    const label = sf.label
      .replace(/[\x00-\x1f\x7f]/g, " ")
      .trim()
      .slice(0, 120);
    if (!id || !label || seenSfIds.has(id)) continue;
    seenSfIds.add(id);
    const item: SmartFolderSetting = { id, label };
    if (typeof sf.preset === "string") {
      // eslint-disable-next-line no-control-regex
      const preset = sf.preset
        .replace(/[\x00-\x1f\x7f]/g, "")
        .trim()
        .slice(0, 60);
      if (preset) item.preset = preset;
    }
    if (typeof sf.query === "string") {
      // eslint-disable-next-line no-control-regex
      const query = sf.query
        .replace(/[\x00-\x1f\x7f]/g, " ")
        .trim()
        .slice(0, 200);
      if (query) item.query = query;
    }
    if (sf.mode === "name" || sf.mode === "contents") {
      item.mode = sf.mode;
    }
    if (
      typeof sf.minBytes === "number" &&
      Number.isFinite(sf.minBytes) &&
      sf.minBytes >= 0
    ) {
      item.minBytes = Math.round(sf.minBytes);
    }
    if (
      typeof sf.maxAgeHours === "number" &&
      Number.isFinite(sf.maxAgeHours) &&
      sf.maxAgeHours > 0
    ) {
      item.maxAgeHours = sf.maxAgeHours;
    }
    if (typeof sf.ext === "string") {
      const ext = sf.ext.replace(/[^a-zA-Z0-9,._-]/g, "").slice(0, 100);
      if (ext) item.ext = ext;
    }
    if (sf.showHidden === true) item.showHidden = true;
    smartFolders.push(item);
  }
  return {
    favorites,
    favoriteNames: names,
    recents,
    recentsEnabled:
      typeof r.recentsEnabled === "boolean"
        ? r.recentsEnabled
        : DEFAULT_SETTINGS.recentsEnabled,
    view: oneOf(
      r.view,
      ["details", "list", "icons", "columns"],
      DEFAULT_SETTINGS.view,
    ),
    sortBy: oneOf(
      r.sortBy,
      ["name", "modified", "size", "type"],
      DEFAULT_SETTINGS.sortBy,
    ),
    sortDir: oneOf(r.sortDir, ["asc", "desc"], DEFAULT_SETTINGS.sortDir),
    foldersFirst:
      typeof r.foldersFirst === "boolean"
        ? r.foldersFirst
        : DEFAULT_SETTINGS.foldersFirst,
    showHidden:
      typeof r.showHidden === "boolean"
        ? r.showHidden
        : DEFAULT_SETTINGS.showHidden,
    showInfoPanel:
      typeof r.showInfoPanel === "boolean"
        ? r.showInfoPanel
        : DEFAULT_SETTINGS.showInfoPanel,
    theme: oneOf(r.theme, ["auto", "light", "dark"], DEFAULT_SETTINGS.theme),
    palette: isPaletteKey(r.palette) ? r.palette : "",
    themeFxOff:
      typeof r.themeFxOff === "boolean"
        ? r.themeFxOff
        : DEFAULT_SETTINGS.themeFxOff,
    folderFxOnly:
      typeof r.folderFxOnly === "boolean"
        ? r.folderFxOnly
        : DEFAULT_SETTINGS.folderFxOnly,
    preferredLightPalette: isPaletteKey(r.preferredLightPalette)
      ? r.preferredLightPalette
      : "",
    preferredDarkPalette: isPaletteKey(r.preferredDarkPalette)
      ? r.preferredDarkPalette
      : "",
    solarScheduleEnabled:
      typeof r.solarScheduleEnabled === "boolean"
        ? r.solarScheduleEnabled
        : DEFAULT_SETTINGS.solarScheduleEnabled,
    solarDawnPalette: isPaletteKey(r.solarDawnPalette)
      ? r.solarDawnPalette
      : "",
    solarDayPalette: isPaletteKey(r.solarDayPalette) ? r.solarDayPalette : "",
    solarDuskPalette: isPaletteKey(r.solarDuskPalette)
      ? r.solarDuskPalette
      : "",
    solarNightPalette: isPaletteKey(r.solarNightPalette)
      ? r.solarNightPalette
      : "",
    folderThemes,
    favoriteThemes,
    atmosphere:
      normalizeAtmosphereSpec(r.atmosphere) || DEFAULT_SETTINGS.atmosphere,
    atmosphereIntensity,
    atmosphereTier: oneOf(
      r.atmosphereTier,
      ATMOSPHERE_TIERS,
      DEFAULT_SETTINGS.atmosphereTier,
    ),
    platformProfile: oneOf(
      r.platformProfile === "auto" ? "" : r.platformProfile,
      PLATFORM_PROFILES,
      DEFAULT_SETTINGS.platformProfile,
    ),
    atmosphereReactive: oneOf(
      r.atmosphereReactive,
      ATMOSPHERE_REACTIVE_MODES,
      DEFAULT_SETTINGS.atmosphereReactive,
    ),
    atmospherePresets: sanitizeAtmospherePresets(r.atmospherePresets),
    atmosphereLayerMods: sanitizeAtmosphereLayerMods(r.atmosphereLayerMods),
    ambientPlaylistEnabled:
      typeof r.ambientPlaylistEnabled === "boolean"
        ? r.ambientPlaylistEnabled
        : DEFAULT_SETTINGS.ambientPlaylistEnabled,
    ambientPlaylistIntervalMin:
      typeof r.ambientPlaylistIntervalMin === "number" &&
      isFinite(r.ambientPlaylistIntervalMin)
        ? Math.round(Math.min(240, Math.max(1, r.ambientPlaylistIntervalMin)))
        : DEFAULT_SETTINGS.ambientPlaylistIntervalMin,
    ambientPlaylistTarget: oneOf(
      r.ambientPlaylistTarget,
      AMBIENT_PLAYLIST_TARGETS,
      DEFAULT_SETTINGS.ambientPlaylistTarget,
    ),
    ambientPlaylistPool: oneOf(
      r.ambientPlaylistPool,
      AMBIENT_PLAYLIST_POOLS,
      DEFAULT_SETTINGS.ambientPlaylistPool,
    ),
    themeFontProfile: oneOf(
      r.themeFontProfile,
      THEME_FONT_PROFILES,
      DEFAULT_SETTINGS.themeFontProfile,
    ),
    themeCornerProfile: oneOf(
      r.themeCornerProfile,
      THEME_CORNER_PROFILES,
      DEFAULT_SETTINGS.themeCornerProfile,
    ),
    themeIconGlow: oneOf(
      r.themeIconGlow,
      THEME_ICON_GLOWS,
      DEFAULT_SETTINGS.themeIconGlow,
    ),
    themeIconAnimation: oneOf(
      r.themeIconAnimation,
      THEME_ICON_ANIMATIONS,
      DEFAULT_SETTINGS.themeIconAnimation,
    ),
    uiElementFx: oneOf(
      r.uiElementFx,
      UI_ELEMENT_FX_MODES,
      DEFAULT_SETTINGS.uiElementFx,
    ),
    iconPackStyle: oneOf(
      r.iconPackStyle,
      ICON_PACK_STYLES,
      DEFAULT_SETTINGS.iconPackStyle,
    ),
    screenFilter: oneOf(
      r.screenFilter,
      SCREEN_FILTER_MODES,
      DEFAULT_SETTINGS.screenFilter,
    ),
    iconFinishMode: oneOf(
      r.iconFinishMode,
      ICON_FINISH_MODES,
      DEFAULT_SETTINGS.iconFinishMode,
    ),
    workspaceStageMode: oneOf(
      r.workspaceStageMode,
      WORKSPACE_STAGE_MODE_IDS,
      DEFAULT_SETTINGS.workspaceStageMode,
    ),
    uiSoundProfile: oneOf(
      r.uiSoundProfile,
      UI_SOUND_PROFILE_IDS,
      DEFAULT_SETTINGS.uiSoundProfile,
    ),
    cursorTrailMode: oneOf(
      r.cursorTrailMode,
      CURSOR_TRAIL_MODE_IDS,
      DEFAULT_SETTINGS.cursorTrailMode,
    ),
    folderSpringMode: oneOf(
      r.folderSpringMode,
      FOLDER_SPRING_MODE_IDS,
      DEFAULT_SETTINGS.folderSpringMode,
    ),
    desktopWallpaperScene: oneOf(
      r.desktopWallpaperScene,
      DESKTOP_WALLPAPER_SCENE_IDS,
      DEFAULT_SETTINGS.desktopWallpaperScene,
    ),
    dualPaneFocusMode: oneOf(
      r.dualPaneFocusMode,
      DUAL_PANE_FOCUS_MODE_IDS,
      DEFAULT_SETTINGS.dualPaneFocusMode,
    ),
    chameleonFolderMode: oneOf(
      r.chameleonFolderMode,
      CHAMELEON_FOLDER_MODE_IDS,
      DEFAULT_SETTINGS.chameleonFolderMode,
    ),
    zeroWattGovernorMode: oneOf(
      r.zeroWattGovernorMode,
      ZERO_WATT_GOVERNOR_MODE_IDS,
      DEFAULT_SETTINGS.zeroWattGovernorMode,
    ),
    colorTempMode: oneOf(
      r.colorTempMode,
      COLOR_TEMP_MODE_IDS,
      DEFAULT_SETTINGS.colorTempMode,
    ),
    colorVisionMode: oneOf(
      r.colorVisionMode,
      COLOR_VISION_MODE_IDS,
      DEFAULT_SETTINGS.colorVisionMode,
    ),
    themeShowMode: oneOf(
      r.themeShowMode,
      THEME_SHOW_MODES,
      DEFAULT_SETTINGS.themeShowMode,
    ),
    themeShowChannel: oneOf(
      r.themeShowChannel,
      THEME_SHOW_CHANNELS,
      DEFAULT_SETTINGS.themeShowChannel,
    ),
    themeShowIntervalSec:
      typeof r.themeShowIntervalSec === "number" &&
      isFinite(r.themeShowIntervalSec)
        ? Math.round(Math.min(600, Math.max(5, r.themeShowIntervalSec)))
        : DEFAULT_SETTINGS.themeShowIntervalSec,
    themeShowIdleMinutes:
      typeof r.themeShowIdleMinutes === "number" &&
      isFinite(r.themeShowIdleMinutes)
        ? Math.round(Math.min(120, Math.max(0, r.themeShowIdleMinutes)))
        : DEFAULT_SETTINGS.themeShowIdleMinutes,
    themeShowTransition: oneOf(
      r.themeShowTransition,
      THEME_SHOW_TRANSITIONS,
      DEFAULT_SETTINGS.themeShowTransition,
    ),
    themeShowExitOnMove:
      typeof r.themeShowExitOnMove === "boolean"
        ? r.themeShowExitOnMove
        : DEFAULT_SETTINGS.themeShowExitOnMove,
    themeShowClock:
      typeof r.themeShowClock === "boolean"
        ? r.themeShowClock
        : DEFAULT_SETTINGS.themeShowClock,
    themeShowBoostTier: oneOf(
      r.themeShowBoostTier,
      THEME_SHOW_BOOST_TIERS,
      DEFAULT_SETTINGS.themeShowBoostTier,
    ),
    textSize: size,
    lastPath: isPath(r.lastPath) ? p.resolve(r.lastPath) : "",
    seenWelcome:
      typeof r.seenWelcome === "boolean"
        ? r.seenWelcome
        : DEFAULT_SETTINGS.seenWelcome,
    terminalFollow:
      typeof r.terminalFollow === "boolean"
        ? r.terminalFollow
        : DEFAULT_SETTINGS.terminalFollow,
    terminalOpen:
      typeof r.terminalOpen === "boolean"
        ? r.terminalOpen
        : DEFAULT_SETTINGS.terminalOpen,
    terminalExpanded:
      typeof r.terminalExpanded === "boolean"
        ? r.terminalExpanded
        : DEFAULT_SETTINGS.terminalExpanded,
    terminalHeight,
    terminalPath: isPath(r.terminalPath) ? p.resolve(r.terminalPath) : "",
    workspace: oneOf(r.workspace, WORKSPACES, DEFAULT_SETTINGS.workspace),
    startWith: oneOf(
      r.startWith,
      ["files", "home", "last"],
      DEFAULT_SETTINGS.startWith,
    ),
    splitSide: oneOf(
      r.splitSide,
      ["right", "bottom"],
      DEFAULT_SETTINGS.splitSide,
    ),
    splitSize:
      typeof r.splitSize === "number" && isFinite(r.splitSize)
        ? Math.round(Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, r.splitSize)))
        : DEFAULT_SETTINGS.splitSize,
    sidebarCollapsed:
      typeof r.sidebarCollapsed === "boolean"
        ? r.sidebarCollapsed
        : DEFAULT_SETTINGS.sidebarCollapsed,
    focusMode:
      typeof r.focusMode === "boolean"
        ? r.focusMode
        : DEFAULT_SETTINGS.focusMode,
    activeTool:
      typeof r.activeTool === "string" && TOOL_ID.test(r.activeTool)
        ? r.activeTool
        : "",
    splitTool:
      typeof r.splitTool === "string" && TOOL_ID.test(r.splitTool)
        ? r.splitTool
        : "",
    favoriteTools,
    recentTools,
    dualPath: isPath(r.dualPath) ? p.resolve(r.dualPath) : "",
    typeWarnings:
      typeof r.typeWarnings === "boolean"
        ? r.typeWarnings
        : DEFAULT_SETTINGS.typeWarnings,
    backspaceDeletes:
      typeof r.backspaceDeletes === "boolean"
        ? r.backspaceDeletes
        : DEFAULT_SETTINGS.backspaceDeletes,
    shortcutsCantClose:
      typeof r.shortcutsCantClose === "boolean"
        ? r.shortcutsCantClose
        : DEFAULT_SETTINGS.shortcutsCantClose,
    editor: oneOf(
      r.editor,
      ["default", "vscode", "subl", "webstorm", "idea"],
      DEFAULT_SETTINGS.editor,
    ),
    serveOptions: sanitizeServeOptions(r.serveOptions),
    deleteTo: oneOf(
      r.deleteTo,
      ["bin", "graveyard"],
      DEFAULT_SETTINGS.deleteTo,
    ),
    dbShortcut: oneOf(
      r.dbShortcut,
      ["window", "browser"],
      DEFAULT_SETTINGS.dbShortcut,
    ),
    textOpensIn: oneOf(
      r.textOpensIn,
      ["builtin", "editor", "system"],
      DEFAULT_SETTINGS.textOpensIn,
    ),
    mediaOpensIn: oneOf(
      r.mediaOpensIn,
      ["manager", "system"],
      DEFAULT_SETTINGS.mediaOpensIn,
    ),
    shortcuts: sanitizeOverrides(r.shortcuts, ctx.platform) as Record<
      string,
      string[]
    >,
    studioPresets: sanitizeStudioPresets(r.studioPresets),
    columns,
    groupBy: oneOf(r.groupBy, GROUP_BY_MODES, DEFAULT_SETTINGS.groupBy),
    rowDensity: oneOf(r.rowDensity, ROW_DENSITIES, DEFAULT_SETTINGS.rowDensity),
    tags,
    notes,
    treeExpanded:
      typeof r.treeExpanded === "boolean"
        ? r.treeExpanded
        : DEFAULT_SETTINGS.treeExpanded,
    phononVoice:
      typeof r.phononVoice === "string" &&
      /^[A-Za-z0-9 _-]{1,48}$/.test(r.phononVoice.trim())
        ? r.phononVoice.trim()
        : DEFAULT_SETTINGS.phononVoice,
    phononFormat: oneOf(
      r.phononFormat,
      PHONON_AUDIO_FORMATS,
      DEFAULT_SETTINGS.phononFormat,
    ),
    phononSpeed:
      typeof r.phononSpeed === "number" && isFinite(r.phononSpeed)
        ? Math.round(Math.min(2.5, Math.max(0.5, r.phononSpeed)) * 100) / 100
        : DEFAULT_SETTINGS.phononSpeed,
    phononCleanText:
      typeof r.phononCleanText === "boolean"
        ? r.phononCleanText
        : DEFAULT_SETTINGS.phononCleanText,
    phononPauseMs:
      typeof r.phononPauseMs === "number" && isFinite(r.phononPauseMs)
        ? Math.round(Math.min(2000, Math.max(0, r.phononPauseMs)))
        : DEFAULT_SETTINGS.phononPauseMs,
    phononPitch:
      typeof r.phononPitch === "number" && isFinite(r.phononPitch)
        ? Math.round(Math.min(6, Math.max(-6, r.phononPitch)) * 2) / 2
        : DEFAULT_SETTINGS.phononPitch,
    phononSyncOffsetMs:
      typeof r.phononSyncOffsetMs === "number" && isFinite(r.phononSyncOffsetMs)
        ? Math.round(Math.min(300, Math.max(-300, r.phononSyncOffsetMs)))
        : DEFAULT_SETTINGS.phononSyncOffsetMs,
    phononMasterPreset: oneOf(
      r.phononMasterPreset,
      PHONON_MASTER_PRESET_SETTINGS,
      DEFAULT_SETTINGS.phononMasterPreset,
    ),
    sessionTabs,
    activeTabIndex,
    dualSessionTabs,
    dualActiveTabIndex,
    smartFolders,
  };
}

function sanitizeAtmosphereLayerMods(
  raw: unknown,
): Record<string, AtmosphereLayerMod> {
  const out: Record<string, AtmosphereLayerMod> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_LAYER_MODS) break;
    if (
      !id ||
      id === "none" ||
      !ATMOSPHERE_EFFECTS.includes(id) ||
      !val ||
      typeof val !== "object"
    )
      continue;
    const v = val as Record<string, unknown>;
    const mod: AtmosphereLayerMod = {};
    if (typeof v.opacity === "number" && isFinite(v.opacity)) {
      mod.opacity = Math.round(Math.min(150, Math.max(10, v.opacity)));
    }
    if (typeof v.speed === "number" && isFinite(v.speed)) {
      mod.speed =
        Math.round(Math.min(3.0, Math.max(0.25, v.speed)) * 100) / 100;
    }
    if (
      typeof v.color === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(v.color.trim())
    ) {
      mod.color = v.color.trim().toLowerCase();
    }
    if (
      mod.opacity !== undefined ||
      mod.speed !== undefined ||
      mod.color !== undefined
    ) {
      out[id] = mod;
    }
  }
  return out;
}

function sanitizeAtmospherePresets(raw: unknown): AtmospherePreset[] {
  const out: AtmospherePreset[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (
      out.length >= MAX_ATMOSPHERE_PRESETS ||
      !item ||
      typeof item !== "object"
    )
      continue;
    const x = item as Record<string, unknown>;
    // eslint-disable-next-line no-control-regex
    const name =
      typeof x.name === "string"
        ? x.name
            .replace(/[\x00-\x1f\x7f]/g, " ")
            .trim()
            .slice(0, MAX_PRESET_NAME)
        : "";
    const effect = normalizeAtmosphereSpec(x.effect);
    if (
      !name ||
      !effect ||
      effect === "none" ||
      out.some((p) => p.name.toLowerCase() === name.toLowerCase())
    )
      continue;
    const intensity =
      typeof x.intensity === "number" && isFinite(x.intensity)
        ? Math.round(Math.min(100, Math.max(10, x.intensity)))
        : DEFAULT_SETTINGS.atmosphereIntensity;
    const tier = oneOf(
      x.tier,
      ATMOSPHERE_TIERS,
      DEFAULT_SETTINGS.atmosphereTier,
    );
    const reactive = oneOf(
      x.reactive,
      ATMOSPHERE_REACTIVE_MODES,
      DEFAULT_SETTINGS.atmosphereReactive,
    );
    const layerMods = sanitizeAtmosphereLayerMods(x.layerMods);
    out.push(
      Object.keys(layerMods).length
        ? { name, effect, intensity, tier, reactive, layerMods }
        : { name, effect, intensity, tier, reactive },
    );
  }
  return out;
}

function sanitizePresetList(raw: unknown): StudioPreset[] {
  const out: StudioPreset[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (out.length >= MAX_STUDIO_PRESETS || !item || typeof item !== "object")
      continue;
    const x = item as { name?: unknown; options?: unknown };
    // eslint-disable-next-line no-control-regex
    const name =
      typeof x.name === "string"
        ? x.name
            .replace(/[\x00-\x1f\x7f]/g, " ")
            .trim()
            .slice(0, MAX_PRESET_NAME)
        : "";
    if (!name || out.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      continue;
    const options: StudioPreset["options"] = {};
    const rawOpts =
      x.options && typeof x.options === "object" && !Array.isArray(x.options)
        ? (x.options as Record<string, unknown>)
        : {};
    for (const [k, v] of Object.entries(rawOpts).slice(0, 60)) {
      if (!/^[a-zA-Z][a-zA-Z0-9]{0,23}$/.test(k)) continue;
      if (
        typeof v === "boolean" ||
        (typeof v === "number" && Number.isFinite(v))
      )
        options[k] = v;
      else if (typeof v === "string" && v.length <= 60 && !v.includes("\0"))
        options[k] = v;
    }
    out.push({ name, options });
  }
  return out;
}

function sanitizeStudioPresets(raw: unknown): Settings["studioPresets"] {
  const r = (
    raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}
  ) as Record<string, unknown>;
  return {
    image: sanitizePresetList(r.image),
    media: sanitizePresetList(r.media),
  };
}

function sanitizeServeOptions(raw: unknown): Settings["serveOptions"] {
  const d = DEFAULT_SETTINGS.serveOptions;
  const r = (
    raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}
  ) as Record<string, unknown>;
  return {
    kind: oneOf(r.kind, ["auto", "static", "php"], d.kind),
    liveReload: typeof r.liveReload === "boolean" ? r.liveReload : d.liveReload,
    openBrowser:
      typeof r.openBrowser === "boolean" ? r.openBrowser : d.openBrowser,
  };
}

const settingsFile = (ctx: FmContext) =>
  nodePath.join(ctx.dataDir, "file_manager.json");

const writingQueues = new Map<string, Promise<unknown>>();

function serializeSettings<T>(
  ctx: FmContext,
  fn: () => Promise<T>,
): Promise<T> {
  const key = settingsFile(ctx);
  const prev = writingQueues.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  writingQueues.set(
    key,
    next.catch(() => {}),
  );
  return next;
}

async function readSettingsRaw(ctx: FmContext): Promise<Settings> {
  try {
    const raw = JSON.parse(await fsp.readFile(settingsFile(ctx), "utf8"));
    if (
      raw &&
      typeof raw === "object" &&
      !Array.isArray(raw) &&
      raw.backspaceDeletes === false &&
      raw.backspaceGoesUp !== true
    ) {
      delete raw.backspaceDeletes;
    }
    return sanitizeSettings(raw, ctx);
  } catch {
    return sanitizeSettings({}, ctx);
  }
}

/** Reads and sanitizes `file_manager.json` after awaiting any in-flight write for the same path. */
export async function loadSettings(ctx: FmContext): Promise<Settings> {
  await (writingQueues.get(settingsFile(ctx)) ?? Promise.resolve());
  return readSettingsRaw(ctx);
}

/** Callback that inspects the current `Settings` and returns a partial patch to apply, or `null` to skip saving. */
export type SettingsMutator = (
  current: Settings,
) => Record<string, unknown> | null | Promise<Record<string, unknown> | null>;

/** Applies a mutator callback to the current settings, sanitizes the result, and atomically saves it. */
export async function updateSettings(
  ctx: FmContext,
  change: SettingsMutator,
): Promise<Settings>;
/** Applies a partial settings patch object, sanitizes the result, and atomically saves it. Unknown keys are ignored. */
export async function updateSettings(
  ctx: FmContext,
  change: unknown,
): Promise<Settings>;
/** Applies a partial change (or mutator function) and saves it. Unknown keys are ignored. */
export async function updateSettings(
  ctx: FmContext,
  change: unknown,
): Promise<Settings> {
  return serializeSettings(ctx, async () => {
    const current = await readSettingsRaw(ctx);
    const resolvedChange =
      typeof change === "function"
        ? await (change as SettingsMutator)(current)
        : change;
    if (resolvedChange === null) return current;
    const patch =
      resolvedChange && typeof resolvedChange === "object"
        ? (resolvedChange as Record<string, unknown>)
        : {};
    const keys = Object.keys(DEFAULT_SETTINGS);
    const merged: Record<string, unknown> = { ...current };
    for (const k of keys) if (k in patch) merged[k] = patch[k];
    const next = sanitizeSettings(merged, ctx);
    await fsp.mkdir(ctx.dataDir, { recursive: true });
    const tmp = `${settingsFile(ctx)}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
    const stored =
      next.backspaceDeletes === false
        ? { ...next, backspaceGoesUp: true }
        : next;
    const body = JSON.stringify(stored, null, 2);
    const targetFile = settingsFile(ctx);
    await fsp.writeFile(tmp, body, { mode: 0o600 });
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await fsp.rename(tmp, targetFile);
          break;
        } catch (err) {
          const code =
            err instanceof Error && "code" in err
              ? String((err as NodeJS.ErrnoException).code)
              : "";
          if (!["EPERM", "EACCES", "EBUSY"].includes(code) || attempt >= 10) {
            throw err;
          }
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
      }
    } catch (err) {
      await fsp.rm(tmp, { force: true }).catch(() => {});
      throw err;
    }
    return next;
  });
}

/** Remembers that an item was opened (newest first, no duplicates, at most 30). No-op when `recentsEnabled` is false. */
export async function addRecent(
  ctx: FmContext,
  path: string,
): Promise<Settings> {
  const p = pathApi(ctx);
  const resolved = p.resolve(path);
  return updateSettings(ctx, (current) => {
    if (!current.recentsEnabled) return null;
    const recents = [
      { path: resolved, at: new Date().toISOString() },
      ...current.recents.filter((r) => r.path !== resolved),
    ].slice(0, MAX_RECENTS);
    return { recents };
  });
}

/** Removes one item from the Recent list by path. */
export async function removeRecent(
  ctx: FmContext,
  path: string,
): Promise<Settings> {
  const p = pathApi(ctx);
  const resolved = p.resolve(path);
  return updateSettings(ctx, (current) => {
    const recents = current.recents.filter((r) => r.path !== resolved);
    return { recents };
  });
}

/** Clears every remembered item from the Recent list. */
export async function clearRecents(ctx: FmContext): Promise<Settings> {
  return updateSettings(ctx, { recents: [] });
}

/** Removes items from the Recent list whose file is no longer on disk. */
export async function pruneRecents(
  ctx: FmContext,
): Promise<{ settings: Settings; removed: number }> {
  let removed = 0;
  const settings = await updateSettings(ctx, async (current) => {
    const kept: Settings["recents"] = [];
    for (const item of current.recents) {
      try {
        const st = await fsp.stat(item.path);
        if (!st.isDirectory()) kept.push(item);
      } catch {
        // missing or unreadable file is dropped
      }
    }
    removed = current.recents.length - kept.length;
    return removed > 0 ? { recents: kept } : null;
  });
  return { settings, removed };
}
