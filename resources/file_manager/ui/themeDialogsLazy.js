// Lazy-loaded interactive theme dialogs, gallery, telemetry HUD, import/share flows, and Theme Show screensaver.
import { call } from "./api.js";
import { applyAtmosphere, triggerReactiveImpulse } from "./atmosphereBoot.js";
import { copyToClipboard, flashCopied, readFromClipboard } from "./copyclip.js";
import { openDialog } from "./dialogs.js";
import {
  buttonIconFor,
  debounce,
  h,
  iconForEntry,
  syncVisibleIcons,
} from "./dom.js";
import { toast } from "./menus.js";
import { refresh, saveSettings } from "./nav.js";
import { currentPath, emit, on, state } from "./state.js";
import { baseName, isWindowsPath } from "./util.js";
import {
  AAA_DIRECTOR_CUT_PRESETS,
  CHAMELEON_FOLDER_MOODS,
  COLOR_TEMP_MODES,
  COLOR_VISION_MODES,
  COMPUTER_ICON_FINISH_MODES,
  CORNER_PROFILES,
  CURSOR_TRAIL_MODES,
  DESKTOP_WALLPAPER_SCENES,
  DUAL_PANE_FOCUS_MODES,
  FOLDER_SPRING_MODES,
  FONT_PROFILES,
  GROUP_ORDER,
  HEAVY_DISTORTION_FX_SET,
  HOLIDAY_CELEBRATION_CATALOG,
  ICON_ANIMATION_PROFILES,
  ICON_GLOW_PROFILES,
  ICON_PACK_OPTIONS,
  JUMPSTART_WORKSTATION_KITS,
  OPTIMIZE_PLATFORM_PRESETS,
  POPULAR_PLAIN_THEME_PICKS,
  PREVIEW_STAGE_BUTTONS,
  PREVIEW_STAGE_ENTRIES,
  QUICK_COLOR_PALETTE_SWATCHES,
  SCREEN_FILTER_PRESETS,
  TELEMETRY_INSTRUMENT_SKINS,
  TELEMETRY_PHOSPHOR_MODES,
  THEME_GRAFT_ASPECTS,
  THEME_SHOW_CHANNELS_META,
  THEME_SHOW_MODES_META,
  UI_ELEMENT_FX_OPTIONS,
  UI_SOUND_PROFILES,
  WORKSPACE_STAGE_MODES,
  ZERO_WATT_GOVERNOR_MODES,
  applyAaaDirectorCutPreset,
  applyChameleonFolderMood,
  applyColorTempMode,
  applyColorVisionMode,
  applyComputerIconFinish,
  applyCursorTrailMode,
  applyDesktopWallpaperScene,
  applyDualPaneFocusMode,
  applyFolderSpringMode,
  applyHolidayCelebrationTheme,
  applyJumpstartKit,
  applyPalette,
  applyPlatformOptimizationPreset,
  applyScreenFilter,
  applyThemeColorsKeepingCurrentEffects,
  applyThemePlainColorsOnly,
  applyUiImmersionProfiles,
  applyWorkspaceStageMode,
  blendThemePair,
  choose,
  computeAaaProductionScore,
  cycleAaaDirectorCutPreset,
  cycleHighEnd3dFolderAnimation,
  cycleHolidayTheme,
  cycleScreenFilter,
  defaultSwatch,
  detectCalendarHolidayTheme,
  disableAllThemeAnimations,
  downloadThemeFileInBrowser,
  downloadThemePosterCard,
  estimateThemeResourceTelemetry,
  favoriteKeys,
  forgetThemeList,
  getActivePickerRefresh,
  getActiveWorkspaceEffects,
  getThemeRuntimeFlags,
  graftThemeAspect,
  hideQuickCycleHud,
  inspectThemeDna,
  isFavoriteTheme,
  looksLikeThemeImportPayload,
  mixHexOklab,
  normalizeFolderKey,
  paint,
  probeClientHardware,
  randomScreenFilter,
  recentKeys,
  redoThemeHistory,
  removeActiveWorkspaceEffect,
  resetFavoriteThemesToDefaults,
  resolveTemplateTier,
  setActivePickerRefresh,
  setFolderTheme,
  setUiSoundProfile,
  setZeroWattGovernorMode,
  shuffleSystemIconsKeepTheme,
  startThemePeekCompare,
  stepAmbientPlaylist,
  stopThemePeekCompare,
  svgEl,
  swatch,
  syncAmbientPlaylistTimer,
  syncThemeHistoryButtons,
  themeList,
  themeMatchesAnimation,
  themeMatchesMaterial,
  themeMatchesTier,
  themeMatchesVibe,
  toggleFavoriteTheme,
  toggleKeepEffectsColorSwapMode,
  toggleKeepIconsOnThemeSwitchMode,
  toggleThemePeekCompare,
  triggerHolidayCelebrationBurst,
  undoThemeHistory,
} from "./themes.js";

/** Builds the interactive "🔥 Folder, Toolbar & Icon Immersion Studio" bar for the Theme Gallery and Atmosphere Studio. */
export function buildImmersionStudioBar() {
  const curUiFx = () => state.settings?.uiElementFx || "off";
  const curIconPack = () => state.settings?.iconPackStyle || "default";
  const curFont = () => state.settings?.themeFontProfile || "default";
  const curCorner = () => state.settings?.themeCornerProfile || "default";
  const curGlow = () => state.settings?.themeIconGlow || "off";
  const curAnim = () => state.settings?.themeIconAnimation || "off";
  const curScreenFilter = () => state.settings?.screenFilter || "off";
  const curIconFinish = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.iconFinish) ||
    state.settings?.iconFinishMode ||
    "";
  const curStageMode = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.stageMode) ||
    state.settings?.workspaceStageMode ||
    "off";
  const curSoundProfile = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.soundProfile) ||
    state.settings?.uiSoundProfile ||
    "off";
  const curCursorTrail = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.cursorTrail) ||
    state.settings?.cursorTrailMode ||
    "off";
  const curFolderSpring = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.folderSpring) ||
    state.settings?.folderSpringMode ||
    "off";
  const curWallpaper = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.wallpaperScene) ||
    state.settings?.desktopWallpaperScene ||
    "off";
  const curPalette = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.palette) ||
    state.settings?.palette ||
    "";
  const curKit = () => {
    const p = state.settings?.palette || "";
    const u = curUiFx();
    const ic = curIconPack();
    return (
      JUMPSTART_WORKSTATION_KITS.find(
        (k) => k.palette === p && k.uiElementFx === u && k.iconPackStyle === ic,
      )?.id || ""
    );
  };

  const directorCutButtons = AAA_DIRECTOR_CUT_PRESETS.map((preset) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill theme-jumpstart-pill${curPalette() === preset.palette && curStageMode() === preset.workspaceStageMode ? " is-active" : ""}`,
        "data-aaa-director-preset": preset.id,
        "aria-pressed": String(
          curPalette() === preset.palette &&
            curStageMode() === preset.workspaceStageMode,
        ),
        title: `${preset.desc} (1-click 10-engine AAA Master Preset · Alt+M / ⌥M)`,
        onclick: async () => {
          await applyAaaDirectorCutPreset(preset.id);
          syncBarState();
        },
      },
      preset.label,
    ),
  );

  const jumpstartButtons = JUMPSTART_WORKSTATION_KITS.map((kit) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill theme-jumpstart-pill${curKit() === kit.id ? " is-active" : ""}`,
        "data-jumpstart-kit": kit.id,
        "aria-pressed": String(curKit() === kit.id),
        title: `${kit.desc} (1-click zero-manual-work setup)`,
        onclick: async () => {
          await applyJumpstartKit(kit.id);
          syncBarState();
        },
      },
      kit.label,
    ),
  );

  const uiFxButtons = UI_ELEMENT_FX_OPTIONS.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curUiFx() === opt.id ? " is-active" : ""}`,
        "data-ui-fx": opt.id,
        "aria-pressed": String(curUiFx() === opt.id),
        title: opt.desc,
        onclick: async () => {
          if (state.settings) state.settings.uiElementFx = opt.id;
          applyUiImmersionProfiles({ uiElementFx: opt.id });
          syncBarState();
          await saveSettings({ uiElementFx: opt.id });
        },
      },
      opt.label,
    ),
  );

  const iconPackButtons = ICON_PACK_OPTIONS.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curIconPack() === opt.id ? " is-active" : ""}`,
        "data-icon-pack": opt.id,
        "aria-pressed": String(curIconPack() === opt.id),
        title: opt.desc,
        onclick: async () => {
          if (state.settings) state.settings.iconPackStyle = opt.id;
          if (
            getThemeRuntimeFlags().keepCurrentIconsLock &&
            getThemeRuntimeFlags().lockedIconsSnapshot
          )
            getThemeRuntimeFlags().lockedIconsSnapshot.iconPackStyle = opt.id;
          applyUiImmersionProfiles({ iconPackStyle: opt.id });
          syncBarState();
          await saveSettings({ iconPackStyle: opt.id });
        },
      },
      opt.label,
    ),
  );

  const animButtons = ICON_ANIMATION_PROFILES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${opt.highEnd3d ? " is-high-end-3d-pill" : ""}${curAnim() === opt.id ? " is-active" : ""}`,
        "data-icon-anim": opt.id,
        "aria-pressed": String(curAnim() === opt.id),
        title: opt.desc,
        onclick: async () => {
          if (state.settings) state.settings.themeIconAnimation = opt.id;
          if (
            getThemeRuntimeFlags().keepCurrentIconsLock &&
            getThemeRuntimeFlags().lockedIconsSnapshot
          )
            getThemeRuntimeFlags().lockedIconsSnapshot.themeIconAnimation =
              opt.id;
          applyUiImmersionProfiles({ themeIconAnimation: opt.id });
          syncBarState();
          await saveSettings({ themeIconAnimation: opt.id });
        },
      },
      opt.label,
    ),
  );

  const screenFilterButtons = SCREEN_FILTER_PRESETS.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curScreenFilter() === opt.id ? " is-active" : ""}`,
        "data-screen-filter": opt.id,
        "aria-pressed": String(curScreenFilter() === opt.id),
        title: `${opt.label} (${opt.category}): ${opt.desc}`,
        onclick: async () => {
          await applyScreenFilter(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const iconFinishButtons = COMPUTER_ICON_FINISH_MODES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curIconFinish() === opt.id ? " is-active" : ""}`,
        "data-icon-finish-pill": opt.id,
        "aria-pressed": String(curIconFinish() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await applyComputerIconFinish(
            curIconFinish() === opt.id ? "off" : opt.id,
          );
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const holidayButtons = HOLIDAY_CELEBRATION_CATALOG.map((item) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill theme-holiday-pill${curPalette() === item.key ? " is-active" : ""}`,
        "data-holiday-pill": item.key,
        "aria-pressed": String(curPalette() === item.key),
        title: `${item.crest} ${item.label} — Activates bespoke ${item.anim} 3D animation, C9 fairy-light toolbar garland, folder crest badge & festive celebration burst!`,
        onclick: async () => {
          await applyHolidayCelebrationTheme(item.key);
          syncBarState();
        },
      },
      `${item.crest} ${item.label}`,
    ),
  );

  const stageModeButtons = WORKSPACE_STAGE_MODES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curStageMode() === opt.id ? " is-active" : ""}`,
        "data-stage-mode-pill": opt.id,
        "aria-pressed": String(curStageMode() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await applyWorkspaceStageMode(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const cursorTrailButtons = CURSOR_TRAIL_MODES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curCursorTrail() === opt.id ? " is-active" : ""}`,
        "data-cursor-trail-pill": opt.id,
        "aria-pressed": String(curCursorTrail() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await applyCursorTrailMode(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const folderSpringButtons = FOLDER_SPRING_MODES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curFolderSpring() === opt.id ? " is-active" : ""}`,
        "data-folder-spring-pill": opt.id,
        "aria-pressed": String(curFolderSpring() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await applyFolderSpringMode(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const wallpaperButtons = DESKTOP_WALLPAPER_SCENES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curWallpaper() === opt.id ? " is-active" : ""}`,
        "data-wallpaper-scene-pill": opt.id,
        "aria-pressed": String(curWallpaper() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await applyDesktopWallpaperScene(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const soundProfileButtons = UI_SOUND_PROFILES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curSoundProfile() === opt.id ? " is-active" : ""}`,
        "data-sound-profile-pill": opt.id,
        "aria-pressed": String(curSoundProfile() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await setUiSoundProfile(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const curDualFocus = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.dualFocus) ||
    state.settings?.dualPaneFocusMode ||
    "spotlight";
  const curChameleon = () =>
    state.settings?.chameleonFolderMode ||
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.chameleonMood) ||
    "off";
  const curZeroWatt = () =>
    state.settings?.zeroWattGovernorMode ||
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.zeroWattMode) ||
    "auto";
  const curColorTemp = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.colorTemp) ||
    state.settings?.colorTempMode ||
    "neutral_6500k";
  const curColorVision = () =>
    (typeof document !== "undefined" &&
      document.documentElement?.dataset?.visionMode) ||
    state.settings?.colorVisionMode ||
    "off";

  const colorTempButtons = COLOR_TEMP_MODES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curColorTemp() === opt.id ? " is-active" : ""}`,
        "data-color-temp-pill": opt.id,
        "aria-pressed": String(curColorTemp() === opt.id),
        title: `${opt.desc} (${opt.kelvin}K)`,
        onclick: async () => {
          await applyColorTempMode(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const colorVisionButtons = COLOR_VISION_MODES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curColorVision() === opt.id ? " is-active" : ""}`,
        "data-vision-mode-pill": opt.id,
        "aria-pressed": String(curColorVision() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await applyColorVisionMode(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const dualFocusButtons = DUAL_PANE_FOCUS_MODES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curDualFocus() === opt.id ? " is-active" : ""}`,
        "data-dual-focus-pill": opt.id,
        "aria-pressed": String(curDualFocus() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await applyDualPaneFocusMode(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const chameleonButtons = CHAMELEON_FOLDER_MOODS.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curChameleon() === opt.id ? " is-active" : ""}`,
        "data-chameleon-mode-pill": opt.id,
        "aria-pressed": String(curChameleon() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await applyChameleonFolderMood(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const zeroWattButtons = ZERO_WATT_GOVERNOR_MODES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curZeroWatt() === opt.id ? " is-active" : ""}`,
        "data-zero-watt-pill": opt.id,
        "aria-pressed": String(curZeroWatt() === opt.id),
        title: opt.desc,
        onclick: async () => {
          await setZeroWattGovernorMode(opt.id);
          syncBarState();
        },
      },
      opt.label,
    ),
  );

  const fontButtons = FONT_PROFILES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curFont() === opt.id ? " is-active" : ""}`,
        "data-font-profile": opt.id,
        "aria-pressed": String(curFont() === opt.id),
        onclick: async () => {
          if (state.settings) state.settings.themeFontProfile = opt.id;
          applyUiImmersionProfiles({ themeFontProfile: opt.id });
          syncBarState();
          await saveSettings({ themeFontProfile: opt.id });
        },
      },
      opt.label,
    ),
  );

  const cornerButtons = CORNER_PROFILES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curCorner() === opt.id ? " is-active" : ""}`,
        "data-corner-profile": opt.id,
        "aria-pressed": String(curCorner() === opt.id),
        onclick: async () => {
          if (state.settings) state.settings.themeCornerProfile = opt.id;
          applyUiImmersionProfiles({ themeCornerProfile: opt.id });
          syncBarState();
          await saveSettings({ themeCornerProfile: opt.id });
        },
      },
      opt.label,
    ),
  );

  const glowButtons = ICON_GLOW_PROFILES.map((opt) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${curGlow() === opt.id ? " is-active" : ""}`,
        "data-icon-glow": opt.id,
        "aria-pressed": String(curGlow() === opt.id),
        onclick: async () => {
          if (state.settings) state.settings.themeIconGlow = opt.id;
          if (
            getThemeRuntimeFlags().keepCurrentIconsLock &&
            getThemeRuntimeFlags().lockedIconsSnapshot
          )
            getThemeRuntimeFlags().lockedIconsSnapshot.themeIconGlow = opt.id;
          applyUiImmersionProfiles({ themeIconGlow: opt.id });
          syncBarState();
          await saveSettings({ themeIconGlow: opt.id });
        },
      },
      opt.label,
    ),
  );

  const shuffleIconsBtn = h(
    "button",
    {
      type: "button",
      class: "theme-filter-pill theme-random-fx-pill",
      "data-shuffle-icons-keep-theme": "true",
      title:
        "Shuffle system icons, custom icon pack & 3D icon choreography while keeping 100% of your current theme colors & effects (Alt+I / ⌥I)!",
      onclick: async () => {
        await shuffleSystemIconsKeepTheme();
        syncBarState();
      },
    },
    "🎲 Shuffle System Icons (Keep Theme · ⌥I)",
  );

  const spin3dFoldersBtn = h(
    "button",
    {
      type: "button",
      class: "theme-filter-pill theme-random-fx-pill",
      "data-toggle-3d-spinning-folders": "true",
      title:
        "High-End GPU Mode: Cycle 3D Spinning Folder Turntable, Futuristic Flash 2Advanced Vector HUD, 3D Pop-Up Origami Flip & Gyro Cube Spin (Alt+9 / ⌥9)!",
      onclick: async () => {
        await cycleHighEnd3dFolderAnimation(1);
        syncBarState();
      },
    },
    "🌪️ 3D Spinning Folders & Flash HUD (⌥9)",
  );

  const lockIconsBtn = h(
    "button",
    {
      type: "button",
      class: `theme-filter-pill${getThemeRuntimeFlags().keepCurrentIconsLock ? " is-active" : ""}`,
      "data-keep-icons-lock": "true",
      "aria-pressed": String(getThemeRuntimeFlags().keepCurrentIconsLock),
      title:
        "Lock your current Custom Icon Pack, Icon Glow & 3D Icon Animation so switching themes never overwrites your icons (Alt+Shift+I / ⌥⇧I)!",
      onclick: () => {
        toggleKeepIconsOnThemeSwitchMode();
        syncBarState();
      },
    },
    getThemeRuntimeFlags().keepCurrentIconsLock
      ? "🔒 Icons Locked"
      : "🔓 Lock My Icons (⌥⇧I)",
  );

  const previewStageStatus = h("span", {
    class: "theme-icon-stage-status",
    "data-icon-stage-status": "true",
  });
  const previewStageRowItems = PREVIEW_STAGE_ENTRIES.map((item) => {
    const ic = iconForEntry({
      name: item.name,
      isDir: item.isDir,
      icon: item.isDir ? "📁" : "📄",
    });
    const glyph =
      typeof ic === "string" ? ic : ic?.glyph || (item.isDir ? "📁" : "📄");
    const kind =
      typeof ic === "object" && ic?.kind
        ? ic.kind
        : item.isDir
          ? "folder"
          : "file";
    return h(
      "div",
      {
        class: `row theme-icon-stage-specimen${item.isDir ? " is-folder" : ""}`,
        "data-stage-specimen": item.name,
        "data-is-dir": String(item.isDir),
        "data-icon-kind": kind,
        title: `Live 3D Icon Specimen: ${item.label} (hover to test 3D folder pocket & click to cycle 20 icon choreographies)`,
        onclick: async () => {
          const activeList = ICON_ANIMATION_PROFILES.filter(
            (p) => p.id !== "off" && p.id !== "auto",
          );
          const curIdx = activeList.findIndex((p) => p.id === curAnim());
          const nextOpt =
            activeList[(curIdx + 1) % activeList.length] || activeList[0];
          if (nextOpt) {
            if (state.settings) state.settings.themeIconAnimation = nextOpt.id;
            applyUiImmersionProfiles({ themeIconAnimation: nextOpt.id });
            syncBarState();
            await saveSettings({ themeIconAnimation: nextOpt.id });
          }
        },
      },
      h(
        "span",
        {
          class: "c-icon",
          "data-entry-name": item.name,
          "data-is-dir": String(item.isDir),
          "data-is-folder": item.isDir ? "1" : "0",
          "data-icon-kind": kind,
        },
        glyph,
      ),
      h("span", { class: "c-name theme-icon-stage-label" }, item.label),
    );
  });

  const previewStageBtnItems = PREVIEW_STAGE_BUTTONS.map((btn) =>
    h(
      "button",
      {
        type: "button",
        class: "btn tb-btn theme-icon-stage-btn",
        title: `Live Toolbar Button Specimen: ${btn.label}`,
      },
      h(
        "span",
        { class: "tb-icon", "data-btn-icon": btn.id },
        buttonIconFor(btn.id),
      ),
      h("span", { class: "tb-label" }, btn.label),
    ),
  );

  const previewStage = h(
    "div",
    {
      class: "theme-icon-preview-stage",
      "data-icon-preview-stage": "true",
      role: "region",
      "aria-label":
        "Live 3D Folder, File and Toolbar Button Icon Preview Stage",
    },
    h(
      "div",
      { class: "theme-icon-stage-head" },
      h(
        "strong",
        {},
        `🔬 Live 3D Icon, Spinning Folder & Futuristic Flash Stage (260+ Icons · ${ICON_PACK_OPTIONS.length} Packs · ${ICON_ANIMATION_PROFILES.length} Animations)`,
      ),
      h(
        "div",
        { class: "theme-icon-stage-quick-actions" },
        shuffleIconsBtn,
        spin3dFoldersBtn,
        lockIconsBtn,
        previewStageStatus,
      ),
    ),
    h(
      "div",
      { class: "theme-icon-stage-grid" },
      ...previewStageRowItems,
      ...previewStageBtnItems,
    ),
  );

  function syncBarState() {
    const activeKit = curKit();
    for (const b of directorCutButtons) {
      const preset = AAA_DIRECTOR_CUT_PRESETS.find(
        (p) => p.id === b.dataset.aaaDirectorPreset,
      );
      const on = Boolean(
        preset &&
        curPalette() === preset.palette &&
        curStageMode() === preset.workspaceStageMode,
      );
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of jumpstartButtons) {
      const on = b.dataset.jumpstartKit === activeKit;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of uiFxButtons) {
      const on = b.dataset.uiFx === curUiFx();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of iconPackButtons) {
      const on = b.dataset.iconPack === curIconPack();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of animButtons) {
      const on = b.dataset.iconAnim === curAnim();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of screenFilterButtons) {
      const on = b.dataset.screenFilter === curScreenFilter();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of iconFinishButtons) {
      const on = b.dataset.iconFinishPill === curIconFinish();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of holidayButtons) {
      const on = b.dataset.holidayPill === curPalette();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of stageModeButtons) {
      const on = b.dataset.stageModePill === curStageMode();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of cursorTrailButtons) {
      const on = b.dataset.cursorTrailPill === curCursorTrail();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of folderSpringButtons) {
      const on = b.dataset.folderSpringPill === curFolderSpring();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of wallpaperButtons) {
      const on = b.dataset.wallpaperScenePill === curWallpaper();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of soundProfileButtons) {
      const on = b.dataset.soundProfilePill === curSoundProfile();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of dualFocusButtons) {
      const on = b.dataset.dualFocusPill === curDualFocus();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of chameleonButtons) {
      const on = b.dataset.chameleonModePill === curChameleon();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of zeroWattButtons) {
      const on = b.dataset.zeroWattPill === curZeroWatt();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of colorTempButtons) {
      const on = b.dataset.colorTempPill === curColorTemp();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of colorVisionButtons) {
      const on = b.dataset.visionModePill === curColorVision();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of fontButtons) {
      const on = b.dataset.fontProfile === curFont();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of cornerButtons) {
      const on = b.dataset.cornerProfile === curCorner();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of glowButtons) {
      const on = b.dataset.iconGlow === curGlow();
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    lockIconsBtn.classList.toggle(
      "is-active",
      getThemeRuntimeFlags().keepCurrentIconsLock,
    );
    lockIconsBtn.setAttribute(
      "aria-pressed",
      String(getThemeRuntimeFlags().keepCurrentIconsLock),
    );
    lockIconsBtn.textContent = getThemeRuntimeFlags().keepCurrentIconsLock
      ? "🔒 Icons Locked"
      : "🔓 Lock My Icons (⌥⇧I)";
    const packObj =
      ICON_PACK_OPTIONS.find((o) => o.id === curIconPack()) ||
      ICON_PACK_OPTIONS[0];
    const animObj =
      ICON_ANIMATION_PROFILES.find((o) => o.id === curAnim()) ||
      ICON_ANIMATION_PROFILES[0];
    const filterObj =
      SCREEN_FILTER_PRESETS.find((o) => o.id === curScreenFilter()) ||
      SCREEN_FILTER_PRESETS[0];
    const aaaReport = computeAaaProductionScore();
    previewStageStatus.textContent = `Pack: ${packObj.label} · Motion: ${animObj.label} · Filter: ${filterObj.label} · Studio: ${aaaReport.grade} (${aaaReport.score}/100)`;
    syncVisibleIcons(previewStage);
  }
  syncBarState();

  return h(
    "div",
    {
      class: "theme-immersion-bar",
      role: "region",
      "aria-label": "File Manager folder, toolbar and icon immersion effects",
    },
    previewStage,
    h(
      "div",
      {
        class: "theme-pill-row theme-jumpstart-row",
        "data-aaa-director-bar": "true",
      },
      h(
        "span",
        { class: "theme-pill-label" },
        `🎬 AAA Director's Cut Master Presets (${AAA_DIRECTOR_CUT_PRESETS.length} · ⌥M)`,
      ),
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill theme-random-fx-pill",
          "data-aaa-director-cycle": "1",
          title:
            "Cycle through all 8 Master AAA Director's Cut Presets that orchestrate all 10 engines simultaneously (Alt+M / ⌥M)!",
          onclick: async () => {
            await cycleAaaDirectorCutPreset(1);
            syncBarState();
          },
        },
        "⏭️ Next AAA Master (⌥M)",
      ),
      ...directorCutButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row theme-jumpstart-row" },
      h("span", { class: "theme-pill-label" }, "⚡ 1-Click Jumpstart Kits"),
      ...jumpstartButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-holiday-studio-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🎄 Super-Special Holiday Celebrations (${HOLIDAY_CELEBRATION_CATALOG.length} · ⌥H)`,
      ),
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill theme-random-fx-pill",
          "data-holiday-match-today": "true",
          title:
            "Automatically detect and activate the closest US Holiday theme for today's calendar date with bespoke 3D animations & celebration burst!",
          onclick: async () => {
            const matched = detectCalendarHolidayTheme(new Date());
            if (matched) await applyHolidayCelebrationTheme(matched.key);
            syncBarState();
          },
        },
        "📅 Today's Holiday",
      ),
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill theme-random-fx-pill",
          "data-holiday-cycle-next": "true",
          title:
            "Cycle through all 18 Super-Special US Holiday themes in calendar order (Alt+H / ⌥H)!",
          onclick: async () => {
            await cycleHolidayTheme(1);
            syncBarState();
          },
        },
        "⏭️ Next Holiday (⌥H)",
      ),
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill theme-random-fx-pill",
          "data-holiday-celebrate-burst": "true",
          title:
            "Launch a festive Holiday Celebration Burst across your screen!",
          onclick: () => {
            triggerHolidayCelebrationBurst();
          },
        },
        "🎉 Celebrate Burst!",
      ),
      ...holidayButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-icon-finish-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🖥️ Computer Icon Finish (${COMPUTER_ICON_FINISH_MODES.length})`,
      ),
      ...iconFinishButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-folder-spring-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🗂️ 3D Folder Spring & Peek (${FOLDER_SPRING_MODES.length})`,
      ),
      ...folderSpringButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "🔥 Folder & Toolbar FX"),
      ...uiFxButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🎭 Custom Icon Pack (${ICON_PACK_OPTIONS.length})`,
      ),
      ...iconPackButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🎬 3D Icon & Flash Animation (${ICON_ANIMATION_PROFILES.length})`,
      ),
      ...animButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-screen-filter-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `📺 CRT, Cinema & Optical Screen Filters (${SCREEN_FILTER_PRESETS.length} · ⌥F)`,
      ),
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill theme-random-fx-pill",
          "data-cycle-screen-filter": "1",
          title:
            "Cycle through all 34 built-in CRT, VHS, Game Boy, Kodachrome, IMAX, Night Vision, X-Ray, E-Ink & XDR screen filters (Alt+F / ⌥F)!",
          onclick: async () => {
            await cycleScreenFilter(1);
            syncBarState();
          },
        },
        "⏭️ Next Screen Filter (⌥F)",
      ),
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill theme-random-fx-pill",
          "data-random-screen-filter": "true",
          title:
            "Pick a random built-in CRT, Cinema, Retro Handheld, or Optical Lens screen filter (Alt+Shift+F / ⌥⇧F)!",
          onclick: async () => {
            await randomScreenFilter();
            syncBarState();
          },
        },
        "🎲 Random Filter (⌥⇧F)",
      ),
      ...screenFilterButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-stage-mode-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🎭 3D Desktop Stage & Ambilux (${WORKSPACE_STAGE_MODES.length} · ⌥S)`,
      ),
      ...stageModeButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-cursor-trail-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🔦 Pointer Spotlight & 120Hz Trail (${CURSOR_TRAIL_MODES.length} · ⌥T)`,
      ),
      ...cursorTrailButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-wallpaper-scene-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🌅 8K Desktop Wallpaper Backplate (${DESKTOP_WALLPAPER_SCENES.length} · ⌥W)`,
      ),
      ...wallpaperButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-sound-profile-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🔊 Tactile UI Soundscape (${UI_SOUND_PROFILES.length})`,
      ),
      ...soundProfileButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-dual-focus-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🧭 Dual-Pane Source/Target Focus (${DUAL_PANE_FOCUS_MODES.length})`,
      ),
      ...dualFocusButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-chameleon-mood-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🦎 Chameleon Folder Mood (${CHAMELEON_FOLDER_MOODS.length})`,
      ),
      ...chameleonButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-zero-watt-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🔋 Smart Zero-Watt Power Governor (${ZERO_WATT_GOVERNOR_MODES.length})`,
      ),
      ...zeroWattButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-color-temp-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `🌡️ Kelvin White-Point & OLED Mastering (${COLOR_TEMP_MODES.length})`,
      ),
      ...colorTempButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row", "data-vision-mode-bar": "true" },
      h(
        "span",
        { class: "theme-pill-label" },
        `👁️‍🗨️ Color-Vision & AAA Contrast Guard (${COLOR_VISION_MODES.length})`,
      ),
      ...colorVisionButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "🔤 Typography"),
      ...fontButtons,
      h(
        "span",
        { class: "theme-pill-label", style: "margin-left:0.6rem" },
        "📐 Corners",
      ),
      ...cornerButtons,
      h(
        "span",
        { class: "theme-pill-label", style: "margin-left:0.6rem" },
        "💡 Icon Glow",
      ),
      ...glowButtons,
    ),
  );
}

let telemetryActivePhosphor = "full_color";
let telemetryActiveSkin = "vfd_logical_cores";
/** @type {ReturnType<typeof setInterval> | number} */
let telemetryPopoutInterval = 0;
let telemetryPopoutEscHandler = null;

/** Returns true if the floating Desktop Telemetry HUD is currently open in the DOM. */
export function isTelemetryPopoutHudOpen() {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.getElementById("fm-telemetry-popout-hud") ||
    document.getElementById("fm-tmog-popout-hud") ||
    document.querySelector(".fm-telemetry-popout-hud, .theme-tmog-popout-hud"),
  );
}

/**
 * Builds the interactive **Live Theme CPU & GPU Telemetry Studio** deck
 * (`[data-telemetry-deck="true"]`). Equipped with P-Core/E-Core logical bars,
 * GPU shader bars, 60-sample Dual-Trace Oscilloscope with Sample Gap markers,
 * 4-Quadrant Radial Dials, 16-Band Shader Spectrum, and 1-Click Subsystem Load Shedder.
 */
export function buildThemeTelemetryDeck({
  themes = [],
  getTargetKey = () => state.settings?.palette || "",
  onStateMutated = () => {},
  isPopout = false,
  onCloseDrawer = null,
} = {}) {
  let inspectedKey = getTargetKey();
  let paused = false;
  let tickPhase = 1;
  let shedSubsystems = new Set();
  const historySamples = [];
  const peakCoreHold = {
    p: new Array(8).fill(0),
    e: new Array(8).fill(0),
    g: new Array(8).fill(0),
    spec: new Array(16).fill(0),
  };
  let peakCpu = 0;
  let peakGpu = 0;

  const resolveInspectedTheme = () => {
    const k = inspectedKey ?? getTargetKey() ?? "";
    return k ? themes.find((t) => t.key === k) || null : null;
  };

  const computeEffectiveOverrides = (tObj) => {
    const isWorkspaceTheme =
      (tObj?.key || "") === (state.settings?.palette || "");
    const ov = {};
    if (isWorkspaceTheme && state.settings) {
      if (state.settings.uiElementFx && state.settings.uiElementFx !== "auto")
        ov.uiElementFx = state.settings.uiElementFx;
      if (state.settings.atmosphere) ov.atmosphere = state.settings.atmosphere;
      if (state.settings.themeIconGlow)
        ov.iconGlow = state.settings.themeIconGlow;
    }
    if (shedSubsystems.has("backdrop_glass")) ov.backdropStyle = "solid";
    if (shedSubsystems.has("folder_shader")) ov.uiElementFx = "off";
    if (shedSubsystems.has("atmosphere_canvas")) ov.atmosphere = "none";
    if (
      shedSubsystems.has("svg_distortion") &&
      HEAVY_DISTORTION_FX_SET.has(ov.uiElementFx || tObj?.uiElementFx)
    ) {
      ov.uiElementFx = "cupertino_ceramic_bevel";
    }
    if (shedSubsystems.has("specular_glow")) ov.iconGlow = "off";
    ov.jitterPhase = paused ? 0 : tickPhase;
    return ov;
  };

  // Seed initial 36 oscilloscope samples so the waveform looks rich immediately
  const seedHistory = (tObj) => {
    historySamples.length = 0;
    peakCpu = 0;
    peakGpu = 0;
    for (let i = 0; i < 36; i++) {
      const snap = estimateThemeResourceTelemetry(tObj, {
        ...computeEffectiveOverrides(tObj),
        jitterPhase: i + 1,
      });
      historySamples.push({ cpu: snap.cpuPct, gpu: snap.gpuPct, gap: false });
      if (snap.cpuPct > peakCpu) peakCpu = snap.cpuPct;
      if (snap.gpuPct > peakGpu) peakGpu = snap.gpuPct;
    }
  };
  seedHistory(resolveInspectedTheme());

  const deckRoot = h("div", {
    class: `telemetry-studio-deck${isPopout ? " is-popout" : ""}`,
    "data-telemetry-deck": "true",
    "data-telemetry-phosphor": telemetryActivePhosphor,
    "data-telemetry-skin": telemetryActiveSkin,
    role: "region",
    "aria-label": "Live Theme CPU and GPU Telemetry Monitor",
  });

  const titleNameEl = h("strong", {
    class: "telemetry-deck-theme-name",
    "data-telemetry-theme-name": "true",
  });
  const gradePillEl = h("span", {
    class: "telemetry-deck-grade-pill",
    "data-telemetry-grade": "true",
  });
  const cpuValEl = h("span", {
    class: "telemetry-vfd-big-num",
    "data-telemetry-cpu-val": "true",
  });
  const cpuPeakEl = h("span", {
    class: "telemetry-vfd-sub-meta",
    "data-telemetry-cpu-peak": "true",
  });
  const gpuValEl = h("span", {
    class: "telemetry-vfd-big-num",
    "data-telemetry-gpu-val": "true",
  });
  const gpuPeakEl = h("span", {
    class: "telemetry-vfd-sub-meta",
    "data-telemetry-gpu-peak": "true",
  });
  const frameValEl = h("span", {
    class: "telemetry-vfd-big-num",
    "data-telemetry-frametime-val": "true",
  });
  const frameSubEl = h("span", {
    class: "telemetry-vfd-sub-meta",
    "data-telemetry-fps-val": "true",
  });
  const powerValEl = h("span", {
    class: "telemetry-vfd-big-num",
    "data-telemetry-power-val": "true",
  });
  const vramSubEl = h("span", {
    class: "telemetry-vfd-sub-meta",
    "data-telemetry-vram-val": "true",
  });
  const stageEl = h("div", {
    class: "telemetry-instrument-stage",
    "data-telemetry-stage": "true",
  });

  const skinButtons = TELEMETRY_INSTRUMENT_SKINS.map((sk) =>
    h(
      "button",
      {
        type: "button",
        class: `telemetry-pill-btn${telemetryActiveSkin === sk.id ? " is-active" : ""}`,
        "data-telemetry-skin-btn": sk.id,
        "aria-pressed": String(telemetryActiveSkin === sk.id),
        title: sk.desc,
        onclick: (e) => {
          e.stopPropagation();
          telemetryActiveSkin = sk.id;
          deckRoot.setAttribute("data-telemetry-skin", sk.id);
          renderDeck();
        },
      },
      sk.label,
    ),
  );

  const phosphorButtons = TELEMETRY_PHOSPHOR_MODES.map((pm) =>
    h(
      "button",
      {
        type: "button",
        class: `telemetry-pill-btn telemetry-phosphor-pill${telemetryActivePhosphor === pm.id ? " is-active" : ""}`,
        "data-telemetry-phosphor-btn": pm.id,
        "aria-pressed": String(telemetryActivePhosphor === pm.id),
        title: pm.desc,
        onclick: (e) => {
          e.stopPropagation();
          telemetryActivePhosphor = pm.id;
          deckRoot.setAttribute("data-telemetry-phosphor", pm.id);
          renderDeck();
        },
      },
      pm.shortLabel,
    ),
  );

  const pauseBtn = h(
    "button",
    {
      type: "button",
      class: "telemetry-pill-btn",
      "data-telemetry-pause-btn": "true",
      "aria-pressed": "false",
      title:
        "Pause / resume oscilloscope sampling (records a sample gap marker while paused)",
      onclick: (e) => {
        e.stopPropagation();
        paused = !paused;
        if (paused) {
          historySamples.push({ cpu: 0, gpu: 0, gap: true });
          if (historySamples.length > 48) historySamples.shift();
        }
        pauseBtn.textContent = paused ? "▶ Resume Scope" : "⏸ Pause (Gap)";
        pauseBtn.setAttribute("aria-pressed", String(paused));
        renderDeck();
      },
    },
    "⏸ Pause (Gap)",
  );

  const shedAllBtn = h(
    "button",
    {
      type: "button",
      class: "telemetry-pill-btn telemetry-eco-btn",
      "data-telemetry-shed-all-btn": "true",
      title:
        "Immediately shed all GPU shaders, canvas animations & blur to run at 0.0% GPU / 0.1% CPU",
      onclick: async (e) => {
        e.stopPropagation();
        shedSubsystems = new Set([
          "backdrop_glass",
          "folder_shader",
          "atmosphere_canvas",
          "svg_distortion",
          "specular_glow",
        ]);
        await disableAllThemeAnimations({
          quiet: false,
          keepTelemetryHud: true,
        });
        const tObj = resolveInspectedTheme();
        seedHistory(tObj);
        renderDeck();
        onStateMutated();
      },
    },
    "⚡ 0% GPU Eco Mode",
  );

  const popoutToggleBtn = !isPopout
    ? h(
        "button",
        {
          type: "button",
          class: `telemetry-pill-btn telemetry-popout-btn${isTelemetryPopoutHudOpen() ? " is-active" : ""}`,
          "data-telemetry-popout-btn": "true",
          "aria-pressed": String(isTelemetryPopoutHudOpen()),
          title:
            "Toggle the floating Live CPU & GPU Telemetry HUD over the File Manager workspace on or off",
          onclick: (e) => {
            e.stopPropagation();
            if (isTelemetryPopoutHudOpen()) {
              closeTelemetryPopoutHud();
              toast("Closed floating CPU & GPU Telemetry HUD.", {
                kind: "info",
              });
            } else {
              void showTelemetryPopoutHud(themes);
              toast(
                "Pinned floating Live CPU & GPU Telemetry HUD to workspace.",
                { kind: "info" },
              );
            }
          },
        },
        isTelemetryPopoutHudOpen()
          ? "✕ Hide Floating HUD"
          : "📌 Pin Floating HUD",
      )
    : h(
        "button",
        {
          type: "button",
          class: "telemetry-pill-btn telemetry-close-popout-btn",
          "data-telemetry-close-popout": "true",
          title: "Close floating Live CPU & GPU Telemetry HUD (Esc)",
          onclick: (e) => {
            e.stopPropagation();
            closeTelemetryPopoutHud();
          },
        },
        "✕ Close HUD",
      );

  const drawerCloseBtn = !isPopout
    ? h(
        "button",
        {
          type: "button",
          class: "telemetry-pill-btn telemetry-close-popout-btn",
          "data-telemetry-close-drawer": "true",
          title: "Hide the CPU & GPU Telemetry Monitor",
          onclick: (e) => {
            e.stopPropagation();
            closeTelemetryPopoutHud();
            if (typeof onCloseDrawer === "function") {
              onCloseDrawer();
            } else {
              const parentDetails = deckRoot.closest?.("details");
              if (parentDetails) parentDetails.open = false;
            }
          },
        },
        "✕ Hide Monitor",
      )
    : null;

  function buildScopeSvg(snap) {
    const w = 360;
    const hPx = 76;
    const pts = historySamples.slice(-36);
    const maxScale = Math.max(16, peakGpu + 4, peakCpu + 4);
    const cpuPoints = [];
    const gpuPoints = [];
    const gapRects = [];
    pts.forEach((pt, idx) => {
      const x = Math.round((idx / Math.max(1, pts.length - 1)) * (w - 12) + 6);
      if (pt.gap) {
        gapRects.push(
          svgEl("rect", {
            x: x - 3,
            y: 4,
            width: 6,
            height: hPx - 8,
            fill: "rgba(255,90,90,0.28)",
          }),
        );
      }
      const yCpu = Math.round(
        hPx - 8 - (Math.min(maxScale, pt.cpu) / maxScale) * (hPx - 18),
      );
      const yGpu = Math.round(
        hPx - 8 - (Math.min(maxScale, pt.gpu) / maxScale) * (hPx - 18),
      );
      cpuPoints.push(`${x},${yCpu}`);
      gpuPoints.push(`${x},${yGpu}`);
    });
    const gpuArea =
      gpuPoints.length > 1
        ? `M 6,${hPx - 6} L ${gpuPoints.join(" L ")} L ${w - 6},${hPx - 6} Z`
        : "";
    const cpuLine = cpuPoints.length > 1 ? `M ${cpuPoints.join(" L ")}` : "";
    const gpuLine = gpuPoints.length > 1 ? `M ${gpuPoints.join(" L ")}` : "";

    const wrap = h(
      "div",
      { class: "telemetry-scope-box", "data-telemetry-scope-svg": "true" },
      svgEl(
        "svg",
        {
          viewBox: `0 0 ${w} ${hPx}`,
          width: "100%",
          height: hPx,
          class: "telemetry-scope-svg",
          "aria-label": "Oscilloscope CPU and GPU History Waveform",
        },
        svgEl(
          "defs",
          {},
          svgEl(
            "pattern",
            {
              id: "telemetry-grid-pat",
              width: "18",
              height: "18",
              patternUnits: "userSpaceOnUse",
            },
            svgEl("path", {
              d: "M 18 0 L 0 0 0 18",
              fill: "none",
              stroke: "currentColor",
              "stroke-opacity": "0.14",
              "stroke-width": "0.7",
            }),
          ),
        ),
        svgEl("rect", {
          x: "0",
          y: "0",
          width: w,
          height: hPx,
          fill: "url(#telemetry-grid-pat)",
        }),
        svgEl("line", {
          x1: "0",
          y1: Math.round(hPx * 0.35),
          x2: w,
          y2: Math.round(hPx * 0.35),
          stroke: "currentColor",
          "stroke-opacity": "0.22",
          "stroke-dasharray": "3 3",
          "stroke-width": "0.8",
        }),
        ...gapRects,
        gpuArea
          ? svgEl("path", { d: gpuArea, class: "telemetry-scope-gpu-area" })
          : null,
        gpuLine
          ? svgEl("path", {
              d: gpuLine,
              class: "telemetry-scope-gpu-line",
              fill: "none",
              "stroke-width": "2",
            })
          : null,
        cpuLine
          ? svgEl("path", {
              d: cpuLine,
              class: "telemetry-scope-cpu-line",
              fill: "none",
              "stroke-width": "1.8",
            })
          : null,
      ),
    );
    const legend = h(
      "div",
      { class: "telemetry-scope-legend" },
      h(
        "span",
        {},
        `📈 Dual-Trace Scope (60-Sample Ring · Scale 0–${Math.round(maxScale)}%)`,
      ),
      h(
        "span",
        {},
        `CPU ${snap.cpuPct.toFixed(1)}% · GPU ${snap.gpuPct.toFixed(1)}%${paused ? " · [SAMPLE GAP PAUSED]" : ""}`,
      ),
    );
    wrap.append(legend);
    return wrap;
  }

  function renderVfdLogicalCoresSkin(snap) {
    snap.pCores.forEach((v, i) => {
      if (v > peakCoreHold.p[i]) peakCoreHold.p[i] = v;
    });
    snap.eCores.forEach((v, i) => {
      if (v > peakCoreHold.e[i]) peakCoreHold.e[i] = v;
    });
    snap.gpuCores.forEach((v, i) => {
      if (v > peakCoreHold.g[i]) peakCoreHold.g[i] = v;
    });

    const makeCoreStrip = (title, values, peaks, corePrefix) =>
      h(
        "div",
        {
          class: "telemetry-core-cluster",
          "data-telemetry-core-cluster": corePrefix,
        },
        h("div", { class: "telemetry-core-cluster-title" }, title),
        h(
          "div",
          { class: "telemetry-core-bars" },
          ...values.map((val, idx) =>
            h(
              "div",
              {
                class: "telemetry-core-col",
                "data-telemetry-core-bar": `${corePrefix}${idx}`,
                title: `${corePrefix.toUpperCase()}${idx}: ${val}% (Peak ${peaks[idx]}%)`,
              },
              h(
                "div",
                { class: "telemetry-core-track" },
                h("span", {
                  class: "telemetry-core-peak-cap",
                  style: `bottom:${Math.min(96, peaks[idx])}%`,
                }),
                h("span", {
                  class: "telemetry-core-fill",
                  style: `height:${val}%`,
                }),
              ),
              h("span", { class: "telemetry-core-idx" }, `${corePrefix}${idx}`),
            ),
          ),
        ),
      );

    return h(
      "div",
      { class: "telemetry-skin-vfd-grid" },
      makeCoreStrip(
        "⚡ P-CORES (PERFORMANCE 0–7)",
        snap.pCores,
        peakCoreHold.p,
        "P",
      ),
      makeCoreStrip(
        "🍃 E-CORES (EFFICIENCY 0–7)",
        snap.eCores,
        peakCoreHold.e,
        "E",
      ),
      makeCoreStrip(
        "💠 GPU SHADER CORES (0–7)",
        snap.gpuCores,
        peakCoreHold.g,
        "G",
      ),
      buildScopeSvg(snap),
    );
  }

  function renderQuadrantGaugesSkin(snap) {
    const dials = [
      {
        id: "cpu",
        label: "THEME CPU LOAD",
        value: `${snap.cpuPct.toFixed(1)}%`,
        pct: Math.min(100, snap.cpuPct * 12),
        sub: `Peak ${peakCpu.toFixed(1)}% · 16 Threads`,
      },
      {
        id: "gpu",
        label: "GPU COMPOSITOR",
        value: `${snap.gpuPct.toFixed(1)}%`,
        pct: Math.min(100, snap.gpuPct * 6.5),
        sub: `Peak ${peakGpu.toFixed(1)}% · ${snap.vramMb} MB VRAM`,
      },
      {
        id: "fps",
        label: "FRAME PACING",
        value: `${snap.fps} FPS`,
        pct: Math.min(100, Math.round((snap.fps / 120) * 100)),
        sub: `${snap.frameTimeMs} ms / frame budget`,
      },
      {
        id: "watts",
        label: "ENERGY & THERMAL",
        value: `${snap.watts.toFixed(1)} W`,
        pct: Math.min(100, Math.round(snap.watts * 18)),
        sub: snap.gradeLabel,
      },
    ];
    return h(
      "div",
      { class: "telemetry-quadrant-grid" },
      ...dials.map((d) => {
        const radius = 28;
        const circum = 2 * Math.PI * radius;
        const dash = ((d.pct / 100) * circum).toFixed(1);
        const dialBox = h("div", {
          class: "telemetry-radial-card",
          "data-telemetry-dial": d.id,
        });
        const svgWrap = h(
          "div",
          { class: "telemetry-radial-svg-wrap" },
          svgEl(
            "svg",
            {
              viewBox: "0 0 72 72",
              width: "68",
              height: "68",
              "aria-hidden": "true",
            },
            svgEl("circle", {
              cx: "36",
              cy: "36",
              r: radius,
              fill: "none",
              stroke: "currentColor",
              "stroke-opacity": "0.16",
              "stroke-width": "6",
            }),
            svgEl("circle", {
              cx: "36",
              cy: "36",
              r: radius,
              fill: "none",
              stroke: "currentColor",
              "stroke-width": "6",
              "stroke-linecap": "round",
              "stroke-dasharray": `${dash} ${circum.toFixed(1)}`,
              transform: "rotate(-90 36 36)",
              class: "telemetry-radial-arc",
            }),
          ),
        );
        svgWrap.append(
          h("span", { class: "telemetry-radial-center-val" }, d.value),
        );
        dialBox.append(
          h("div", { class: "telemetry-radial-title" }, d.label),
          svgWrap,
          h("div", { class: "telemetry-radial-sub" }, d.sub),
        );
        return dialBox;
      }),
    );
  }

  function renderWinampSpectrumSkin(snap) {
    const bandLabels = [
      "PAL",
      "VARS",
      "BLUR",
      "GLAS",
      "3DFX",
      "BEVL",
      "ICON",
      "GLOW",
      "ATMO",
      "PTCL",
      "PHYS",
      "WARP",
      "TURB",
      "DISP",
      "COMP",
      "SYNC",
    ];
    snap.spectrumBands.forEach((v, i) => {
      if (v > peakCoreHold.spec[i]) peakCoreHold.spec[i] = v;
    });
    return h(
      "div",
      { class: "telemetry-spectrum-wrap" },
      h(
        "div",
        { class: "telemetry-spectrum-head" },
        h(
          "span",
          {},
          "📊 16-BAND SHADER & COMPOSITOR SPECTRUM ANALYZER (PEAK HOLD ACTIVE)",
        ),
        h("span", {}, `${snap.fps} HZ · ${snap.frameTimeMs} MS`),
      ),
      h(
        "div",
        { class: "telemetry-spectrum-bars" },
        ...snap.spectrumBands.map((val, idx) =>
          h(
            "div",
            {
              class: "telemetry-spectrum-col",
              "data-telemetry-spectrum-band": String(idx),
              title: `Band ${bandLabels[idx]}: ${val}% (Peak ${peakCoreHold.spec[idx]}%)`,
            },
            h(
              "div",
              { class: "telemetry-spectrum-track" },
              h("span", {
                class: "telemetry-core-peak-cap",
                style: `bottom:${Math.min(96, peakCoreHold.spec[idx])}%`,
              }),
              h("span", {
                class: "telemetry-spectrum-fill",
                style: `height:${val}%`,
              }),
            ),
            h("span", { class: "telemetry-spectrum-lbl" }, bandLabels[idx]),
          ),
        ),
      ),
    );
  }

  function renderSubsystemProfilerSkin(snap) {
    return h(
      "div",
      { class: "telemetry-subsystems-wrap" },
      h(
        "div",
        { class: "telemetry-subsystems-list" },
        ...snap.subsystems.map((sub) => {
          const canShed = sub.id !== "css_tokens";
          const isShed = shedSubsystems.has(sub.id);
          return h(
            "div",
            {
              class: `telemetry-subsystem-row${sub.active ? " is-active" : " is-idle"}`,
              "data-telemetry-subsystem-row": sub.id,
            },
            h(
              "div",
              { class: "telemetry-subsystem-main" },
              h(
                "strong",
                { class: "telemetry-subsystem-title" },
                `${sub.active ? "🟢" : "⚫"} ${sub.label}`,
              ),
              h("span", { class: "telemetry-subsystem-desc" }, sub.desc),
            ),
            h(
              "div",
              { class: "telemetry-subsystem-metrics" },
              h(
                "span",
                { class: "telemetry-subsystem-chip" },
                `CPU ${sub.cpuPct.toFixed(1)}%`,
              ),
              h(
                "span",
                { class: "telemetry-subsystem-chip" },
                `GPU ${sub.gpuPct.toFixed(1)}%`,
              ),
              h(
                "span",
                { class: "telemetry-subsystem-chip" },
                `${sub.vramMb.toFixed(1)} MB`,
              ),
              canShed
                ? h(
                    "button",
                    {
                      type: "button",
                      class: `telemetry-pill-btn telemetry-shed-sub-btn${isShed ? " is-active" : ""}`,
                      "data-telemetry-subsystem-toggle": sub.id,
                      title: isShed
                        ? `Restore ${sub.label}`
                        : `Shed ${sub.label} to reduce CPU & GPU usage`,
                      onclick: async (e) => {
                        e.stopPropagation();
                        if (shedSubsystems.has(sub.id))
                          shedSubsystems.delete(sub.id);
                        else shedSubsystems.add(sub.id);
                        if (
                          sub.id === "atmosphere_canvas" &&
                          shedSubsystems.has(sub.id)
                        ) {
                          try {
                            applyAtmosphere("none");
                          } catch {}
                          if (state.settings)
                            state.settings.atmosphere = "none";
                        } else if (
                          sub.id === "folder_shader" &&
                          shedSubsystems.has(sub.id)
                        ) {
                          if (state.settings)
                            state.settings.uiElementFx = "off";
                          applyUiImmersionProfiles({ uiElementFx: "off" });
                        } else if (
                          sub.id === "specular_glow" &&
                          shedSubsystems.has(sub.id)
                        ) {
                          if (state.settings)
                            state.settings.themeIconGlow = "off";
                          applyUiImmersionProfiles({ themeIconGlow: "off" });
                        }
                        renderDeck();
                        onStateMutated();
                      },
                    },
                    isShed ? "↺ Restore" : "⚡ Shed Load",
                  )
                : h(
                    "span",
                    { class: "telemetry-subsystem-base-tag" },
                    "Core Base",
                  ),
            ),
          );
        }),
      ),
    );
  }

  function renderDeck() {
    const tObj = resolveInspectedTheme();
    const snap = estimateThemeResourceTelemetry(
      tObj,
      computeEffectiveOverrides(tObj),
    );
    if (snap.cpuPct > peakCpu) peakCpu = snap.cpuPct;
    if (snap.gpuPct > peakGpu) peakGpu = snap.gpuPct;

    titleNameEl.textContent = `📟 Live CPU & GPU Telemetry — ${snap.themeName}`;
    gradePillEl.textContent = snap.gradeLabel;
    gradePillEl.setAttribute("data-grade", snap.grade);

    cpuValEl.textContent = `${snap.cpuPct.toFixed(1)}%`;
    cpuPeakEl.textContent = `PEAK ${peakCpu.toFixed(1)}% · 8P+8E CORES`;
    gpuValEl.textContent = `${snap.gpuPct.toFixed(1)}%`;
    gpuPeakEl.textContent = `PEAK ${peakGpu.toFixed(1)}% · SHADER/COMP`;
    frameValEl.textContent = `${snap.frameTimeMs.toFixed(1)} ms`;
    frameSubEl.textContent = `${snap.fps} FPS TARGET`;
    powerValEl.textContent = `${snap.watts.toFixed(1)} W`;
    vramSubEl.textContent = `${snap.vramMb.toFixed(1)} MB VRAM`;

    for (const b of skinButtons) {
      const on = b.dataset.telemetrySkinBtn === telemetryActiveSkin;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }
    for (const b of phosphorButtons) {
      const on = b.dataset.telemetryPhosphorBtn === telemetryActivePhosphor;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-pressed", String(on));
    }

    if (telemetryActiveSkin === "quadrant_gauges") {
      stageEl.replaceChildren(renderQuadrantGaugesSkin(snap));
    } else if (telemetryActiveSkin === "winamp_spectrum") {
      stageEl.replaceChildren(renderWinampSpectrumSkin(snap));
    } else if (telemetryActiveSkin === "subsystem_profiler") {
      stageEl.replaceChildren(renderSubsystemProfilerSkin(snap));
    } else {
      stageEl.replaceChildren(renderVfdLogicalCoresSkin(snap));
    }
  }

  deckRoot.append(
    h(
      "div",
      { class: "telemetry-deck-header" },
      h(
        "div",
        { class: "telemetry-deck-title-wrap" },
        titleNameEl,
        gradePillEl,
      ),
      h(
        "div",
        { class: "telemetry-deck-controls" },
        h(
          "div",
          {
            class: "telemetry-btn-group",
            role: "group",
            "aria-label": "Telemetry Instrument Skin",
          },
          ...skinButtons,
        ),
        h(
          "div",
          {
            class: "telemetry-btn-group",
            role: "group",
            "aria-label": "Telemetry Phosphor Color Mode",
          },
          ...phosphorButtons,
        ),
        pauseBtn,
        shedAllBtn,
        popoutToggleBtn,
        drawerCloseBtn,
      ),
    ),
    h(
      "div",
      {
        class: "telemetry-vfd-readout-strip",
        "data-telemetry-readouts": "true",
      },
      h(
        "div",
        { class: "telemetry-vfd-cell" },
        h("span", { class: "telemetry-vfd-label" }, "THEME CPU USAGE"),
        cpuValEl,
        cpuPeakEl,
      ),
      h(
        "div",
        { class: "telemetry-vfd-cell" },
        h("span", { class: "telemetry-vfd-label" }, "THEME GPU / SHADER"),
        gpuValEl,
        gpuPeakEl,
      ),
      h(
        "div",
        { class: "telemetry-vfd-cell" },
        h("span", { class: "telemetry-vfd-label" }, "COMPOSITOR FRAME TIME"),
        frameValEl,
        frameSubEl,
      ),
      h(
        "div",
        { class: "telemetry-vfd-cell" },
        h("span", { class: "telemetry-vfd-label" }, "EST. POWER & VRAM"),
        powerValEl,
        vramSubEl,
      ),
    ),
    stageEl,
  );

  renderDeck();

  const deck = /** @type {import("./types.js").FmTelemetryDeckElement} */ (
    deckRoot
  );
  deck.inspectTheme = (newKey, force = false) => {
    const nextKey = newKey ?? "";
    if (!force && inspectedKey === nextKey) return;
    inspectedKey = nextKey;
    shedSubsystems.clear();
    const parentDetails = !isPopout ? deckRoot.closest?.("details") : null;
    if (parentDetails && !parentDetails.open) return;
    Object.values(peakCoreHold).forEach((arr) => arr.fill(0));
    seedHistory(resolveInspectedTheme());
    renderDeck();
  };

  deck.stepSample = () => {
    if (paused) return;
    tickPhase += 1;
    const tObj = resolveInspectedTheme();
    const snap = estimateThemeResourceTelemetry(
      tObj,
      computeEffectiveOverrides(tObj),
    );
    historySamples.push({ cpu: snap.cpuPct, gpu: snap.gpuPct, gap: false });
    if (historySamples.length > 48) historySamples.shift();
    renderDeck();
  };

  return deckRoot;
}

/** Closes the floating Desktop Telemetry HUD if open, and cleans up timers/listeners. */
export function closeTelemetryPopoutHud() {
  if (telemetryPopoutInterval) {
    clearInterval(telemetryPopoutInterval);
    telemetryPopoutInterval = 0;
  }
  if (telemetryPopoutEscHandler && typeof window !== "undefined") {
    window.removeEventListener("keydown", telemetryPopoutEscHandler, true);
    telemetryPopoutEscHandler = null;
  }
  if (typeof document !== "undefined") {
    for (const el of document.querySelectorAll(
      "#fm-telemetry-popout-hud, #fm-tmog-popout-hud, .fm-telemetry-popout-hud, .theme-tmog-popout-hud",
    )) {
      el.remove();
    }
    for (const btn of document.querySelectorAll(
      "[data-telemetry-popout-btn]",
    )) {
      btn.textContent = "📌 Pin Floating HUD";
      btn.classList.remove("is-active");
      btn.setAttribute("aria-pressed", "false");
    }
  }
}

/** Toggles the floating Desktop Telemetry HUD open or closed. */
export async function toggleTelemetryPopoutHud(existingThemes) {
  if (isTelemetryPopoutHudOpen()) {
    closeTelemetryPopoutHud();
    return null;
  }
  return showTelemetryPopoutHud(existingThemes);
}

/**
 * Launches or updates the floating desktop **Live Theme CPU & GPU Telemetry Popout HUD**
 * (`#fm-telemetry-popout-hud`) over the File Manager workspace so users can monitor theme CPU/GPU usage live.
 */
export async function showTelemetryPopoutHud(existingThemes) {
  if (typeof document === "undefined" || !document.body) return null;
  closeTelemetryPopoutHud();
  let themes = existingThemes;
  if (!Array.isArray(themes) || !themes.length) {
    try {
      themes = await themeList();
    } catch {
      themes = [];
    }
  }
  const deck = buildThemeTelemetryDeck({
    themes,
    getTargetKey: () => state.settings?.palette || "",
    isPopout: true,
  });

  let minimized = false;
  const minBtn = h(
    "button",
    {
      type: "button",
      class: "telemetry-pill-btn telemetry-top-min-btn",
      "data-telemetry-minimize": "true",
      title: "Minimize or expand the floating CPU & GPU Telemetry HUD",
      onclick: (e) => {
        e.stopPropagation();
        minimized = !minimized;
        wrap.classList.toggle("is-minimized", minimized);
        minBtn.textContent = minimized ? "➕ Expand" : "➖ Minimize";
      },
    },
    "➖ Minimize",
  );

  const topBar = h(
    "div",
    { class: "fm-telemetry-popout-topbar" },
    h(
      "div",
      { class: "fm-telemetry-popout-title" },
      h("button", {
        type: "button",
        class: "traffic-dot is-red telemetry-traffic-close",
        "data-telemetry-traffic-close": "true",
        "aria-label": "Close CPU and GPU Telemetry HUD",
        title: "Close CPU & GPU Telemetry HUD (Esc)",
        onclick: (e) => {
          e.stopPropagation();
          closeTelemetryPopoutHud();
        },
      }),
      h("span", {}, "📟 CPU & GPU Hardware Monitor"),
    ),
    h(
      "div",
      { class: "fm-telemetry-popout-actions" },
      minBtn,
      h(
        "button",
        {
          type: "button",
          class:
            "telemetry-pill-btn telemetry-close-popout-btn telemetry-top-close-btn",
          "data-telemetry-top-close": "true",
          "aria-label": "Close CPU and GPU Telemetry HUD",
          title: "Close floating CPU & GPU Telemetry HUD (Esc)",
          onclick: (e) => {
            e.stopPropagation();
            closeTelemetryPopoutHud();
          },
        },
        "✕ Close (Esc)",
      ),
    ),
  );

  const wrap = h(
    "aside",
    {
      id: "fm-telemetry-popout-hud",
      class: "fm-telemetry-popout-hud",
      role: "complementary",
      "aria-label": "Floating Live CPU and GPU Telemetry HUD",
    },
    topBar,
    deck,
  );
  document.body.appendChild(wrap);

  for (const btn of document.querySelectorAll("[data-telemetry-popout-btn]")) {
    btn.textContent = "✕ Hide Floating HUD";
    btn.classList.add("is-active");
    btn.setAttribute("aria-pressed", "true");
  }

  if (typeof window !== "undefined") {
    telemetryPopoutEscHandler = (e) => {
      if (e.key === "Escape") {
        closeTelemetryPopoutHud();
      }
    };
    window.addEventListener("keydown", telemetryPopoutEscHandler, true);
  }

  telemetryPopoutInterval = setInterval(() => {
    if (!document.getElementById("fm-telemetry-popout-hud")) {
      closeTelemetryPopoutHud();
      return;
    }
    /** @type {import("./types.js").FmTelemetryDeckElement} */ (
      deck
    ).stepSample?.();
  }, 1200);
  return wrap;
}

let activePickerDialog = null;

/** The theme gallery: search, filter by light or dark, category, template tier, animations, surface material, color vibe or effects, pin favorites, and click a theme to try it. */
export async function showThemePicker(opts = {}) {
  hideQuickCycleHud();
  if (activePickerDialog) {
    try {
      activePickerDialog.close(true);
    } catch {}
    activePickerDialog = null;
  }
  if (typeof document !== "undefined") {
    for (const staleBackdrop of document.querySelectorAll(".modal-backdrop")) {
      if (staleBackdrop.querySelector(".theme-list")) {
        staleBackdrop.remove();
      }
    }
    if (!document.querySelector(".modal-backdrop")) {
      document.body?.classList?.remove("modal-open");
    }
  }
  let themes;
  try {
    themes = await themeList();
  } catch (err) {
    toast(err?.message || "The themes couldn't be loaded.", { kind: "error" });
    return;
  }
  const search = h("input", {
    type: "search",
    class: "prop-input theme-search",
    placeholder:
      "Search themes (e.g. plain, dracula, nord, macos, win95 — or press ⌘V to paste)",
    "aria-label": "Search themes",
    title:
      "Type part of a theme's name, like plain, dark, nord, dracula, m4, tahoe, or windows — or press ⌘V / Ctrl+V to paste a shared theme code.",
  });
  const mode = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Show light or dark themes",
      title: "Show only light themes, only dark ones, or both.",
    },
    [
      ["all", "Light and dark"],
      ["light", "Light only"],
      ["dark", "Dark only"],
    ].map(([v, l]) => h("option", { value: v }, l)),
  );
  const categoryOptions = [
    ["all", "All categories"],
    ["favorites", "★ Favorites"],
    ["recent", "⏱ Recently used"],
    ...(themes.some((t) => t.group === "My themes")
      ? [["My themes", "My themes"]]
      : []),
    ["Futuristic", "Futuristic"],
    ["Editors and classics", "Editors and classics"],
    ["Linux", "Linux"],
    ["Windows", "Windows"],
    ["macOS", "macOS"],
    ["Rare and beloved systems", "Rare and beloved systems"],
  ];
  const groupFilter = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Show themes from a category",
      title:
        "Show themes from all categories, only your pinned favorites, recently used, or one category like Futuristic, Linux or Windows.",
    },
    categoryOptions.map(([v, l]) => h("option", { value: v }, l)),
  );
  const fxFilter = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Show themes with or without special effects",
      title:
        "Special effects are glass panels, glow, moving light, scanlines and grain. Plain themes change only the colors.",
    },
    [
      ["any", "With or without effects"],
      ["fx", "✨ Special effects only"],
      ["plain", "Plain colors only"],
    ].map(([v, l]) => h("option", { value: v }, l)),
  );
  const tierFilter = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Filter templates by tier",
      title:
        "Filter templates by performance & shader tier: Ultra (M4/RTX & Live FX), Medium (Balanced Glass & Glow), or Low (Zero-GPU Eco Colors).",
    },
    [
      ["all", "All template tiers"],
      ["ultra", "🚀 Ultra tier (M4 / Live FX)"],
      ["medium", "✨ Medium tier (Balanced Glass)"],
      ["low", "⚡ Low / Eco tier (Colors only)"],
    ].map(([v, l]) => h("option", { value: v }, l)),
  );
  const animFilter = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Filter templates by animations",
      title:
        "Filter templates by live canvas animations, Tesla/Physics simulations, or UI motion curves.",
    },
    [
      ["all", "All animations & motion"],
      ["atmosphere", "🌌 Live Canvas FX"],
      ["physics", "⚡ Tesla & Sci-Fi Physics"],
      ["spring", "🌊 Spring Physics Motion"],
      ["snappy", "⚡ Snappy HUD Motion"],
      ["calm", "🍃 Calm Ambient Drift"],
      ["static", "⏹️ Static (No Motion)"],
    ].map(([v, l]) => h("option", { value: v }, l)),
  );
  const sortFilter = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Sort templates",
      title:
        "Sort templates by default category groups, Lowest CPU & GPU load, Highest GPU Shader load, Ultra tier first, Lightweight Eco tier first, or alphabetically.",
    },
    [
      ["group", "Sort: Default groups"],
      ["cpu-asc", "Sort: 📟 Lowest CPU & GPU Load"],
      ["gpu-desc", "Sort: 🔥 Highest GPU Shader Load"],
      ["ultra-first", "Sort: 🚀 Ultra tier first"],
      ["eco-first", "Sort: ⚡ Low / Eco first"],
      ["name-asc", "Sort: Name (A–Z)"],
    ].map(([v, l]) => h("option", { value: v }, l)),
  );
  let activeVibe = "all";
  let activeMaterial = "all";
  let activeCollection = "all";
  let lastShown = themes;
  let dialogRef = null;
  let latestPickSeq = 0;
  const list = h("div", { class: "theme-list" });
  const sectionJumpBar = h("div", {
    class: "theme-section-jump-bar",
    role: "navigation",
    "aria-label": "Jump to theme section",
  });
  const count = h("p", { class: "hint theme-count-bar", role: "status" });
  const supportsHas =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("selector(:has(*))");

  const plainThemesList = themes.filter((t) => !t.hasEffects);
  const plainDarkCount = plainThemesList.filter((t) => t.dark).length;
  const plainLightCount = plainThemesList.filter((t) => !t.dark).length;
  const plainEditorsCount = plainThemesList.filter(
    (t) => t.group === "Editors and classics",
  ).length;
  const plainOsCount = plainThemesList.filter((t) =>
    ["macOS", "Windows", "Linux", "Rare and beloved systems"].includes(t.group),
  ).length;
  const fxThemesCount = themes.filter((t) => t.hasEffects).length;

  const browseModesDef = [
    [
      "all",
      `🌐 All Themes (${themes.length})`,
      "Show all plain and animated themes",
    ],
    [
      "plain",
      `⏹️ Plain Themes — No Animations (${plainThemesList.length})`,
      "Show only clean, static color themes with zero animations or GPU effects",
    ],
    [
      "plain-dark",
      `🌙 Plain Dark (${plainDarkCount})`,
      "Show only dark plain themes without animations",
    ],
    [
      "plain-light",
      `☀️ Plain Light (${plainLightCount})`,
      "Show only light plain themes without animations",
    ],
    [
      "plain-editors",
      `⌨️ Plain IDEs & Classics (${plainEditorsCount})`,
      "Show classic code editor and terminal color schemes (Dracula, Nord, Tokyo Night, Gruvbox, Solarized…)",
    ],
    [
      "plain-os",
      `🖥️ Plain OS Classics (${plainOsCount})`,
      "Show classic macOS, Windows, Linux, and retro operating system themes without animations",
    ],
    [
      "fx",
      `✨ Animated & 3D FX (${fxThemesCount})`,
      "Show themes with 3D glass, glow, storms, and live canvas effects",
    ],
  ];

  const resolveActiveBrowseMode = () => {
    if (fxFilter.value === "plain" && activeCollection === "plain_os")
      return "plain-os";
    if (
      fxFilter.value === "plain" &&
      groupFilter.value === "Editors and classics"
    )
      return "plain-editors";
    if (fxFilter.value === "plain" && mode.value === "dark")
      return "plain-dark";
    if (fxFilter.value === "plain" && mode.value === "light")
      return "plain-light";
    if (fxFilter.value === "plain" || activeCollection === "plain_static")
      return "plain";
    if (fxFilter.value === "fx") return "fx";
    return "all";
  };

  const applyBrowseMode = (bm) => {
    search.value = "";
    tierFilter.value = "all";
    animFilter.value = "all";
    activeVibe = "all";
    activeMaterial = "all";
    if (bm === "plain") {
      fxFilter.value = "plain";
      mode.value = "all";
      groupFilter.value = "all";
      activeCollection = "all";
    } else if (bm === "plain-dark") {
      fxFilter.value = "plain";
      mode.value = "dark";
      groupFilter.value = "all";
      activeCollection = "all";
    } else if (bm === "plain-light") {
      fxFilter.value = "plain";
      mode.value = "light";
      groupFilter.value = "all";
      activeCollection = "all";
    } else if (bm === "plain-editors") {
      fxFilter.value = "plain";
      mode.value = "all";
      groupFilter.value = "Editors and classics";
      activeCollection = "all";
    } else if (bm === "plain-os") {
      fxFilter.value = "plain";
      mode.value = "all";
      groupFilter.value = "all";
      activeCollection = "plain_os";
    } else if (bm === "fx") {
      fxFilter.value = "fx";
      mode.value = "all";
      groupFilter.value = "all";
      activeCollection = "all";
    } else {
      fxFilter.value = "any";
      mode.value = "all";
      groupFilter.value = "all";
      activeCollection = "all";
    }
    draw();
  };

  const browseModeButtons = browseModesDef.map(([bm, label, tip]) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-browse-mode-btn${bm === "all" ? " is-active" : ""}`,
        "data-browse-mode": bm,
        "aria-pressed": String(bm === "all"),
        title: tip,
        onclick: () => applyBrowseMode(bm),
      },
      label,
    ),
  );

  const killAnimationsBtn = h(
    "button",
    {
      type: "button",
      class: "theme-browse-mode-btn theme-kill-anim-btn",
      "data-kill-animations": "true",
      title:
        "Immediately turn off all background animations, floating particles, 3D folder distortions, and special effects while keeping your current colors.",
      onclick: async () => {
        const targetKey = previewKey ?? state.settings?.palette ?? undefined;
        previewKey = null;
        await disableAllThemeAnimations(
          targetKey !== undefined
            ? { palette: targetKey, lockKey: targetKey }
            : {},
        );
        draw();
      },
    },
    "🛑 Turn Off All Animations & FX",
  );

  const activePlatformProfile = () =>
    state.settings?.platformProfile ||
    document.documentElement?.dataset?.platform ||
    probeClientHardware().platform;
  const platformOptimizeButtons = OPTIMIZE_PLATFORM_PRESETS.map((preset) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-browse-mode-btn theme-platform-opt-btn${activePlatformProfile() === preset.id ? " is-active" : ""}`,
        "data-optimize-platform": preset.id,
        "aria-pressed": String(activePlatformProfile() === preset.id),
        title: preset.title,
        onclick: async () => {
          await applyPlatformOptimizationPreset(preset.id);
          for (const btn of platformOptimizeButtons) {
            const on = btn.dataset.optimizePlatform === preset.id;
            btn.classList.toggle("is-active", on);
            btn.setAttribute("aria-pressed", String(on));
          }
        },
      },
      preset.label,
    ),
  );

  const plainQuickButtons = POPULAR_PLAIN_THEME_PICKS.map((item) => {
    const tObj = item.key ? themes.find((t) => t.key === item.key) : null;
    if (item.key && !tObj) return null;
    const [, , accent] = tObj?.swatch ?? [
      "#16191d",
      "#1e2329",
      "#6ea8ff",
      "#e8eaed",
    ];
    return h(
      "button",
      {
        type: "button",
        class: "theme-filter-pill theme-plain-quick-chip",
        "data-plain-quick": item.key,
        "aria-pressed": String((state.settings?.palette || "") === item.key),
        title: tObj
          ? `${tObj.name} (${tObj.dark ? "Dark" : "Light"} · Plain colors only, no animations)`
          : "Standard system light/dark colors (no animations)",
        onclick: async () => {
          await disableAllThemeAnimations({
            quiet: true,
            stripThemeEffects: false,
          });
          await pick(item.key);
        },
      },
      tObj
        ? h("span", {
            class: "theme-plain-quick-dot",
            style: `background:${accent}`,
          })
        : null,
      h("span", {}, item.label),
    );
  }).filter(Boolean);

  // 🎲 Random FX Finder & ⚡ Active Effects 1-Click Remover Strip in Full Theme Mode
  const activeFxStrip = h("div", {
    class: "theme-active-fx-strip",
    "data-active-fx-strip": "true",
    role: "region",
    "aria-label": "Random FX Finder and 1-Click Active Effect Remover",
  });

  const rollRandomInPicker = async (poolMode = "fx") => {
    const basePool = lastShown.length ? lastShown : themes;
    let pool = basePool;
    if (poolMode === "fx") {
      pool = basePool.filter((t) => Boolean(t.hasEffects));
      if (!pool.length) pool = themes.filter((t) => Boolean(t.hasEffects));
    } else if (poolMode === "ultra") {
      pool = basePool.filter((t) => resolveTemplateTier(t) === "ultra");
      if (!pool.length)
        pool = themes.filter((t) => resolveTemplateTier(t) === "ultra");
    } else if (poolMode === "plain") {
      await disableAllThemeAnimations({
        quiet: true,
        stripThemeEffects: false,
      });
      pool = basePool.filter((t) => !t.hasEffects);
      if (!pool.length) pool = themes.filter((t) => !t.hasEffects);
    }
    if (!pool.length) pool = themes;
    const curKey = previewKey ?? state.settings?.palette ?? "";
    const candidates =
      pool.length > 1 ? pool.filter((t) => t.key !== curKey) : pool;
    const chosen =
      candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
    if (chosen) {
      await pick(chosen.key);
      updatePinFolderLabel(pinFolderBtn);
    }
  };

  function renderActiveFxStrip() {
    const activeEffects = getActiveWorkspaceEffects();
    const curKey = previewKey ?? state.settings?.palette ?? "";
    const curTheme = curKey ? themes.find((t) => t.key === curKey) : null;
    const themeLabel = curTheme ? curTheme.name : "Standard";
    const fxPills = activeEffects.map((eff) =>
      h(
        "button",
        {
          type: "button",
          class: "theme-filter-pill theme-fx-remove-pill",
          "data-remove-active-fx": eff.kind,
          "data-remove-active-fx-id": eff.id,
          title: eff.title,
          onclick: async () => {
            await removeActiveWorkspaceEffect(eff.kind, eff.id);
            renderActiveFxStrip();
          },
        },
        `${eff.label} ✕`,
      ),
    );
    const colorSwatchChips = QUICK_COLOR_PALETTE_SWATCHES.map((sw) => {
      const isCur = curKey === sw.key;
      return h(
        "button",
        {
          type: "button",
          class: `theme-filter-pill theme-color-swap-chip${isCur ? " is-active" : ""}`,
          "data-swap-color-only": sw.key,
          "aria-pressed": String(isCur),
          title: `Keep 100% of your current active effects (3D folders, weather shaders, icon pack & glass) and swap ONLY the colors to ${sw.label}!`,
          onclick: async () => {
            await pick(sw.key, { keepEffectsOnly: true });
            updatePinFolderLabel(pinFolderBtn);
          },
        },
        h("span", {
          class: "theme-color-swap-dot",
          style: `background:linear-gradient(135deg, ${sw.bg} 45%, ${sw.accent} 55%)`,
        }),
        h("span", {}, sw.label),
      );
    });

    activeFxStrip.replaceChildren(
      h(
        "div",
        { class: "theme-active-fx-rollers" },
        h("span", { class: "theme-pill-label" }, "🎲 Random FX Finder:"),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-random-fx-pill",
            "data-picker-roll-random-fx": "true",
            title:
              "Roll a random theme with animated 3D / weather effects (⌥E) — then click any ✕ pill on the right to remove effects you don't want!",
            onclick: () => rollRandomInPicker("fx"),
          },
          "🎲 Roll Random FX Theme",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-random-fx-pill",
            "data-picker-roll-random-ultra": "true",
            title:
              "Roll a random Ultra / God-Mode theme (⌥U) — then click any ✕ pill on the right to strip effects you don't want!",
            onclick: () => rollRandomInPicker("ultra"),
          },
          "🚀 Roll Random Ultra / God-Mode",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-picker-roll-random-plain": "true",
            title: "Roll a random clean static theme with zero effects (⌥P).",
            onclick: () => rollRandomInPicker("plain"),
          },
          "⏹️ Roll Random Plain",
        ),
      ),
      h(
        "div",
        { class: "theme-active-fx-pills", "data-active-fx-pills-list": "true" },
        h(
          "span",
          { class: "theme-pill-label" },
          `⚡ Active FX on "${themeLabel}":`,
        ),
        ...(fxPills.length
          ? [
              ...fxPills,
              h(
                "button",
                {
                  type: "button",
                  class: "theme-filter-pill theme-fx-remove-all-pill",
                  "data-remove-all-active-fx": "true",
                  title:
                    "Strip all active effects at once and keep only the current color palette.",
                  onclick: async () => {
                    await removeActiveWorkspaceEffect("all");
                    renderActiveFxStrip();
                  },
                },
                "🛑 Strip All FX (Keep Colors)",
              ),
            ]
          : [
              h(
                "span",
                { class: "hint" },
                "None (0.0% GPU Plain Colors — click 🎲 Roll Random FX Theme to try effects)",
              ),
            ]),
      ),
      h(
        "div",
        {
          class: `theme-keep-fx-color-bar${getThemeRuntimeFlags().keepCurrentEffectsLock ? " is-locked" : ""}`,
          "data-keep-fx-color-bar": "true",
          role: "group",
          "aria-label": "Keep Current Effects and Change Colors Only",
        },
        h(
          "span",
          { class: "theme-pill-label" },
          "🎨 Keep Effects, Swap Colors:",
        ),
        h(
          "button",
          {
            type: "button",
            class: `theme-filter-pill theme-keep-fx-lock-btn${getThemeRuntimeFlags().keepCurrentEffectsLock ? " is-active" : ""}`,
            "data-keep-fx-lock": "true",
            "aria-pressed": String(
              getThemeRuntimeFlags().keepCurrentEffectsLock,
            ),
            title:
              "When locked, clicking ANY of the 310 themes below swaps ONLY its colors while keeping your exact active weather shaders, 3D folders, icon pack, and glass!",
            onclick: () => {
              toggleKeepEffectsColorSwapMode();
              renderActiveFxStrip();
            },
          },
          getThemeRuntimeFlags().keepCurrentEffectsLock
            ? "🔒 FX Locked (Click Any Theme for Colors Only)"
            : "🔓 Lock My Current Effects (Swap Colors Only)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-random-fx-pill",
            "data-roll-color-keep-fx": "true",
            title:
              "Keep 100% of your current effects and roll a fresh random color palette (⌥C)!",
            onclick: async () => {
              const basePool = lastShown.length ? lastShown : themes;
              const candidates =
                basePool.length > 1
                  ? basePool.filter((t) => t.key !== curKey)
                  : basePool;
              const chosen =
                candidates[Math.floor(Math.random() * candidates.length)] ||
                themes[0];
              if (chosen) {
                await pick(chosen.key, { keepEffectsOnly: true });
                updatePinFolderLabel(pinFolderBtn);
              }
            },
          },
          "🎲 Random Colors (Keep FX · ⌥C)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-random-fx-pill",
            "data-picker-shuffle-icons": "true",
            title:
              "Shuffle System Icon Packs, 3D Icon Glow & Animations while keeping your current theme & FX (Alt+I / ⌥I)!",
            onclick: async () => {
              await shuffleSystemIconsKeepTheme();
              renderActiveFxStrip();
            },
          },
          "🎭 Shuffle System Icons (Keep Theme · ⌥I)",
        ),
        h(
          "button",
          {
            type: "button",
            class: `theme-filter-pill theme-keep-fx-lock-btn${getThemeRuntimeFlags().keepCurrentIconsLock ? " is-active" : ""}`,
            "data-picker-keep-icons-lock": "true",
            "aria-pressed": String(getThemeRuntimeFlags().keepCurrentIconsLock),
            title:
              "Lock your chosen System Icon Pack & 3D Icon Animation so switching themes never overwrites your icons (Alt+Shift+I / ⌥⇧I)!",
            onclick: () => {
              toggleKeepIconsOnThemeSwitchMode();
              renderActiveFxStrip();
            },
          },
          getThemeRuntimeFlags().keepCurrentIconsLock
            ? "🔒 Icons Locked"
            : "🔓 Lock Icons (⌥⇧I)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-random-fx-pill",
            "data-picker-cycle-3d-folders": "true",
            title:
              "Cycle High-End 3D Spinning Folders & Futuristic Flash-Reloaded 3000 120Hz Animations (Alt+9 / ⌥9)!",
            onclick: async () => {
              await cycleHighEnd3dFolderAnimation(1);
              renderActiveFxStrip();
            },
          },
          "💿 3D Spinning Folders & Flash 3000 (⌥9)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill theme-random-fx-pill",
            "data-picker-cycle-screen-filter": "true",
            title:
              "Cycle CRT Trinitron, Amber/Green Phosphor, 1999 VHS, Game Boy DMG, Cyber NVG, Matrix & Thermal Screen Filters (Alt+F / ⌥F · Shift+Click for Random ⌥⇧F)!",
            onclick: async (e) => {
              if (e?.shiftKey) await randomScreenFilter();
              else await cycleScreenFilter(1);
              renderActiveFxStrip();
            },
          },
          "📺 CRT / Screen Filter (⌥F)",
        ),
        ...colorSwatchChips,
      ),
    );
  }

  const topDoneBtn = h(
    "button",
    {
      type: "button",
      class: "theme-browse-mode-btn theme-picker-top-done-btn",
      "data-theme-picker-done": "true",
      "aria-label": "Done — close Themes dialog and keep current theme",
      title:
        "Close the Themes dialog and keep your selected theme (or press Esc / Enter)",
      onclick: (e) => {
        e.stopPropagation();
        dialogRef?.close(true);
      },
    },
    "✓ Done (Esc)",
  );

  const browseModeBar = h(
    "div",
    {
      class: "theme-browse-mode-bar",
      role: "region",
      "aria-label": "Browse Plain Themes or Animated Effects",
    },
    h(
      "div",
      { class: "theme-browse-mode-tabs" },
      h("span", { class: "theme-browse-mode-title" }, "🧭 Browse Mode:"),
      ...browseModeButtons,
      ...platformOptimizeButtons,
      killAnimationsBtn,
      topDoneBtn,
    ),
    activeFxStrip,
    h(
      "div",
      { class: "theme-plain-quick-strip" },
      h(
        "span",
        { class: "theme-pill-label" },
        "⭐ Instant Plain Themes (No Animations):",
      ),
      ...plainQuickButtons,
    ),
  );

  const collectionPillsDef = [
    ["all", "All Collections"],
    ["god_mode_3000", "🌌 God-Mode 3000+ (12)"],
    ["flagship_mac_xdr", "🍎 Flagship Mac XDR (10)"],
    ["plain_static", `⏹️ Plain & Static (${plainThemesList.length})`],
    ["plain_os", `🖥️ Classic OS (${plainOsCount})`],
    ["us_holidays", "🎄 US Holidays (18)"],
    ["nerd_complete", "🎲 Nerd Complete (10)"],
    ["horror_nightmare", "🧛 Horror & Crypt (10)"],
    ["realworld_objects", "🕰️ Real-World Objects (6)"],
  ];
  const collectionPillButtons = collectionPillsDef.map(([val, label]) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${val === "all" ? " is-active" : ""}`,
        "data-collection-pill": val,
        "aria-pressed": String(val === "all"),
        onclick: () => {
          activeCollection = val;
          if (val === "plain_static" || val === "plain_os")
            fxFilter.value = "plain";
          else if (fxFilter.value === "plain") fxFilter.value = "any";
          draw();
        },
      },
      label,
    ),
  );

  const catPillsDef = [
    ["all", "All"],
    ["favorites", "★ Favorites"],
    ["recent", "⏱ Recent"],
    ...(themes.some((t) => t.group === "My themes")
      ? [["My themes", "🎨 My themes"]]
      : []),
    ["Editors and classics", "⌨️ Editors"],
    ["macOS", "🍎 macOS"],
    ["Windows", "🪟 Windows"],
    ["Linux", "🐧 Linux"],
    ["Rare and beloved systems", "💎 Rare"],
    ["Futuristic", "✨ Futuristic"],
  ];
  const catPillButtons = catPillsDef.map(([val, label]) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${val === "all" ? " is-active" : ""}`,
        "data-cat-pill": val,
        "aria-pressed": String(val === "all"),
        onclick: () => {
          groupFilter.value = val;
          draw();
        },
      },
      label,
    ),
  );

  const tierPillsDef = [
    ["all", "All Tiers"],
    ["ultra", "🚀 Ultra Tier"],
    ["medium", "✨ Medium / Glass"],
    ["low", "⚡ Low / Eco"],
  ];
  const tierPillButtons = tierPillsDef.map(([val, label]) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${val === "all" ? " is-active" : ""}`,
        "data-tier-pill": val,
        "aria-pressed": String(val === "all"),
        onclick: () => {
          tierFilter.value = val;
          draw();
        },
      },
      label,
    ),
  );

  const animPillsDef = [
    ["all", "All Animations"],
    ["atmosphere", "🌌 Live Canvas FX"],
    ["physics", "⚡ Tesla & Physics"],
    ["spring", "🌊 Spring Motion"],
    ["snappy", "⚡ Snappy HUD"],
    ["calm", "🍃 Calm Drift"],
    ["static", "⏹️ Static"],
  ];
  const animPillButtons = animPillsDef.map(([val, label]) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${val === "all" ? " is-active" : ""}`,
        "data-anim-pill": val,
        "aria-pressed": String(val === "all"),
        onclick: () => {
          animFilter.value = val;
          draw();
        },
      },
      label,
    ),
  );

  const materialPillsDef = [
    ["all", "All Surfaces"],
    ["liquid", "💧 Liquid Glass"],
    ["mica", "🪟 Mica & Acrylic"],
    ["frosted", "❄️ Frosted Glass"],
    ["solid", "🧱 Solid & OLED"],
  ];
  const materialPillButtons = materialPillsDef.map(([val, label]) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${val === "all" ? " is-active" : ""}`,
        "data-material-pill": val,
        "aria-pressed": String(val === "all"),
        onclick: () => {
          activeMaterial = val;
          draw();
        },
      },
      label,
    ),
  );

  const vibePillsDef = [
    ["all", "All Vibes"],
    ["oled", "⚫ OLED Black"],
    ["cyan", "🔵 Cyan & Ocean"],
    ["violet", "🟣 Violet & Neon"],
    ["emerald", "🟢 Emerald"],
    ["warm", "🟠 Amber & Warm"],
    ["light", "☀️ Crisp Light"],
  ];
  const vibePillButtons = vibePillsDef.map(([val, label]) =>
    h(
      "button",
      {
        type: "button",
        class: `theme-filter-pill${val === "all" ? " is-active" : ""}`,
        "data-vibe-pill": val,
        "aria-pressed": String(val === "all"),
        onclick: () => {
          activeVibe = val;
          draw();
        },
      },
      label,
    ),
  );

  const hw = probeClientHardware();
  const recommendedTier =
    hw.tier === "ultra" ? "ultra" : hw.tier === "low" ? "low" : "medium";
  const hwMatchBtn = h(
    "button",
    {
      type: "button",
      class: "theme-filter-pill",
      "data-hw-recommend": recommendedTier,
      title: `Filter templates tailored for your detected hardware tier (${recommendedTier.toUpperCase()})`,
      onclick: () => {
        tierFilter.value = recommendedTier;
        draw();
      },
    },
    `🎯 For My System (${recommendedTier.toUpperCase()})`,
  );

  const resetFiltersBtn = h(
    "button",
    {
      type: "button",
      class: "theme-filter-pill theme-reset-pill",
      "data-reset-filters": "true",
      title:
        "Reset all category, tier, animation, material, and color vibe filters",
      onclick: () => {
        search.value = "";
        mode.value = "all";
        groupFilter.value = "all";
        fxFilter.value = "any";
        tierFilter.value = "all";
        animFilter.value = "all";
        sortFilter.value = "group";
        activeVibe = "all";
        activeMaterial = "all";
        activeCollection = "all";
        draw();
      },
    },
    "↺ Reset Filters",
  );

  const navBar = h(
    "div",
    {
      class: "theme-nav-bar",
      role: "region",
      "aria-label": "Quick theme filters",
    },
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "Category"),
      ...catPillButtons,
      resetFiltersBtn,
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "Collections"),
      ...collectionPillButtons,
    ),
  );

  const advancedFiltersNav = h(
    "div",
    { class: "theme-advanced-filters-grid" },
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "Template Tier"),
      ...tierPillButtons,
      hwMatchBtn,
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "Animations"),
      ...animPillButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "Surface Shader"),
      ...materialPillButtons,
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "Color Vibe"),
      ...vibePillButtons,
    ),
  );

  const card = (t) => {
    const on = state.settings.palette === t.key;
    const pinned = isFavoriteTheme(t.key);
    const tier = resolveTemplateTier(t);
    const tierLabel =
      tier === "ultra"
        ? "🚀 Ultra"
        : tier === "medium"
          ? "✨ Medium"
          : "⚡ Low";
    const tele = estimateThemeResourceTelemetry(t);
    const animBadge =
      t.atmosphere && t.atmosphere !== "none"
        ? h(
            "span",
            {
              class: "theme-anim-badge",
              "data-anim-badge": t.atmosphere,
              title: `Built-in live canvas animation: ${t.atmosphere}`,
            },
            "🌌 Live FX",
          )
        : t.hasEffects && t.motion && t.motion !== "none" && t.motion !== "zero"
          ? h(
              "span",
              {
                class: "theme-anim-badge",
                "data-anim-badge": t.motion,
                title: `UI motion profile: ${t.motion}`,
              },
              t.motion === "spring"
                ? "🌊 Spring"
                : t.motion === "snappy"
                  ? "⚡ Snappy"
                  : "🍃 Calm",
            )
          : null;
    const uiFxBadgeLabel =
      t.uiElementFx === "fire_folders"
        ? "🔥 Fire UI"
        : t.uiElementFx === "slime_drip"
          ? "🧪 Slime UI"
          : t.uiElementFx === "storm_wind"
            ? "🌪️ Storm UI"
            : t.uiElementFx === "cryo_frost"
              ? "🧊 Cryo UI"
              : t.uiElementFx === "tesla_arcs"
                ? "⚡ Tesla UI"
                : t.uiElementFx === "mercury_chrome"
                  ? "💧 Chrome UI"
                  : t.uiElementFx === "holo_glitch"
                    ? "📺 Holo UI"
                    : t.uiElementFx === "void_tentacles"
                      ? "🦑 Void UI"
                      : t.uiElementFx === "kaleidoscope_prism"
                        ? "🌈 Kaleido UI"
                        : t.uiElementFx === "lava_wax"
                          ? "🫧 Lava UI"
                          : t.uiElementFx === "acid_warp"
                            ? "🌀 Acid UI"
                            : t.uiElementFx === "oil_slick_chrome"
                              ? "🛢️ Oil-Slick UI"
                              : t.uiElementFx === "shroom_spores"
                                ? "🍄 Spore UI"
                                : t.uiElementFx === "holiday_festive_glow"
                                  ? "🎄 Holiday UI"
                                  : t.uiElementFx === "nerd_arcane_runes"
                                    ? "🎲 Arcane UI"
                                    : t.uiElementFx === "nerd_lcars_hud"
                                      ? "🖖 LCARS UI"
                                      : t.uiElementFx === "horror_blood_moon"
                                        ? "🧛 Crypt UI"
                                        : t.uiElementFx === "horror_vhs_static"
                                          ? "📼 VHS UI"
                                          : t.uiElementFx ===
                                              "realworld_mahogany_brass"
                                            ? "🕰️ Mahogany UI"
                                            : t.uiElementFx ===
                                                "realworld_stained_glass"
                                              ? "🪟 Stained-Glass UI"
                                              : t.uiElementFx ===
                                                  "screen_melt_ooze"
                                                ? "🫠 Screen-Melt UI"
                                                : t.uiElementFx ===
                                                    "molten_lava_melt"
                                                  ? "🌋 Molten-Melt UI"
                                                  : t.uiElementFx ===
                                                      "crt_magnetic_warp"
                                                    ? "🧲 CRT-Warp UI"
                                                    : t.uiElementFx ===
                                                        "fever_dream_ripple"
                                                      ? "🌊 Mirage-Ripple UI"
                                                      : t.uiElementFx ===
                                                          "cupertino_ceramic_bevel"
                                                        ? "🍎 Ceramic HIG UI"
                                                        : t.uiElementFx ===
                                                            "swiss_sapphire_chronograph"
                                                          ? "⌚ Sapphire UI"
                                                          : t.uiElementFx ===
                                                              "teenage_field_anodized"
                                                            ? "🎛️ Field-Synth UI"
                                                            : t.uiElementFx ===
                                                                "blueprint_cad_cyanotype"
                                                              ? "📐 Cyanotype CAD UI"
                                                              : t.uiElementFx ===
                                                                  "kyoto_washi_sumi"
                                                                ? "🎋 Kyoto Washi UI"
                                                                : t.uiElementFx ===
                                                                    "carbon_kevlar_weave"
                                                                  ? "🏎️ Forged Carbon UI"
                                                                  : t.uiElementFx ===
                                                                      "godmode_omega_halo"
                                                                    ? "✨ Omega Halo UI"
                                                                    : t.uiElementFx ===
                                                                        "godmode_photonic_crystal"
                                                                      ? "💎 Photonic 3099 UI"
                                                                      : t.uiElementFx ===
                                                                          "godmode_dyson_lattice"
                                                                        ? "🌞 Dyson Lattice UI"
                                                                        : t.uiElementFx ===
                                                                            "godmode_chrono_crystal"
                                                                          ? "⏳ Chrono-Crystal UI"
                                                                          : t.uiElementFx ===
                                                                              "godmode_akashic_synapse"
                                                                            ? "🧬 Akashic UI"
                                                                            : t.uiElementFx ===
                                                                                "godmode_tachyon_warp"
                                                                              ? "🚀 Tachyon Warp UI"
                                                                              : t.uiElementFx ===
                                                                                  "flash_3000_vector_hud"
                                                                                ? "⚡ Flash 3000 Vector UI"
                                                                                : t.uiElementFx ===
                                                                                    "spinning_3d_holo_folders"
                                                                                  ? "💿 3D Spinning Holo UI"
                                                                                  : t.uiElementFx ===
                                                                                      "xdr_titanium_folders"
                                                                                    ? "🖥️ XDR Titanium UI"
                                                                                    : t.uiElementFx ===
                                                                                        "tahoe_glass_folders"
                                                                                      ? "🌊 Tahoe 3D Glass UI"
                                                                                      : t.uiElementFx ===
                                                                                          "fluent_mica_folders"
                                                                                        ? "🪟 Fluent 3D UI"
                                                                                        : t.uiElementFx ===
                                                                                            "google_material_folders"
                                                                                          ? "🎨 Material 3D UI"
                                                                                          : "";
    const uiFxBadge = uiFxBadgeLabel
      ? h(
          "span",
          {
            class: "theme-uifx-badge",
            "data-uifx-badge": t.uiElementFx,
            title: `Includes interactive File Manager folder & toolbar shader (${t.uiElementFx})`,
          },
          uiFxBadgeLabel,
        )
      : null;
    const telemetryBadge = h(
      "span",
      {
        class: `theme-telemetry-badge is-grade-${tele.grade.toLowerCase()}`,
        "data-theme-telemetry": t.key,
        "data-theme-cpu": String(tele.cpuPct),
        "data-theme-gpu": String(tele.gpuPct),
        "data-telemetry-grade": tele.grade,
        title: `Live Hardware Resource Telemetry — CPU: ${tele.cpuPct.toFixed(1)}% · GPU: ${tele.gpuPct.toFixed(1)}% · VRAM: ${tele.vramMb} MB · Power: ${tele.watts} W · ${tele.fps} FPS (${tele.frameTimeMs} ms)`,
      },
      `📟 CPU ${tele.cpuPct.toFixed(1)}% · GPU ${tele.gpuPct.toFixed(1)}%`,
    );
    const b = h(
      "button",
      {
        type: "button",
        class: "theme-card",
        "data-key": t.key,
        "data-tier": tier,
        "aria-pressed": String(on),
        title: `${t.name}: ${t.description} (Click to preview/apply · Shift+Click or 🌈 to swap colors while keeping your current active effects · Double-click to apply & close)`,
        onclick: (e) =>
          pick(t.key, {
            keepEffectsOnly: Boolean(
              e?.shiftKey || getThemeRuntimeFlags().keepCurrentEffectsLock,
            ),
          }),
        ondblclick: async (e) => {
          previewKey = null;
          dialogRef?.close(true);
          await pick(t.key, {
            keepEffectsOnly: Boolean(
              e?.shiftKey || getThemeRuntimeFlags().keepCurrentEffectsLock,
            ),
          });
        },
      },
      swatch(t),
      h("span", { class: "theme-name" }, t.name),
      h("span", { class: "theme-kind" }, t.dark ? "Dark" : "Light"),
      h(
        "span",
        { class: "theme-card-badges" },
        t.hasEffects
          ? h(
              "span",
              {
                class: "theme-fx-badge",
                title:
                  "This theme has special effects: glass, glow, motion and texture.",
              },
              "✨ Effects",
            )
          : h("span", { class: "theme-plain-badge" }, "Colors only"),
        h(
          "span",
          {
            class: `theme-tier-badge theme-tier-${tier}`,
            "data-tier-badge": tier,
            title: `Template Tier: ${tierLabel}`,
          },
          tierLabel,
        ),
        telemetryBadge,
        animBadge,
        uiFxBadge,
      ),
    );
    const keepFxColorBtn = h(
      "button",
      {
        type: "button",
        class: "theme-keep-fx-color-quick",
        "data-keep-fx-color-key": t.key,
        "aria-label": `Apply ${t.name} colors while keeping current effects`,
        title: `🌈 Keep My Current Effects, Swap Colors to ${t.name} (changes only the color palette while preserving your active background weather, 3D folders, icon pack & icon animations!)`,
        onclick: async (e) => {
          e.stopPropagation();
          await pick(t.key, { keepEffectsOnly: true });
        },
      },
      "🌈",
    );
    const plainOnlyBtn = t.hasEffects
      ? h(
          "button",
          {
            type: "button",
            class: "theme-plain-only-quick",
            "data-plain-only-key": t.key,
            "aria-label": `Apply ${t.name} colors only without animations`,
            title: `Apply ${t.name} as Plain Colors Only (turns off all animations, glass blur & 3D FX — drops GPU usage to 0.0%)`,
            onclick: async (e) => {
              e.stopPropagation();
              latestPickSeq++;
              previewKey = null;
              await applyThemePlainColorsOnly(t.key);
              telemetryDeck?.inspectTheme?.(t.key);
              draw();
            },
          },
          "⏹️",
        )
      : null;
    const editBtn = h(
      "button",
      {
        type: "button",
        class: "theme-edit-quick",
        "data-edit-key": t.key,
        "aria-label": `Customize ${t.name}`,
        title: `Clone & hack ${t.name} in the Theme Editor…`,
        onclick: (e) => {
          e.stopPropagation();
          dialogRef?.close();
          emit("theme-editor", { from: t.key });
        },
      },
      "✎",
    );
    const shareBtn = h(
      "button",
      {
        type: "button",
        class: "theme-share-quick",
        "data-share-key": t.key,
        "aria-label": `Share ${t.name}`,
        title: `Copy 1-line Share Code for ${t.name} & open Export / Import Studio…`,
        onclick: async (e) => {
          e.stopPropagation();
          try {
            const exp = await call("themes/custom/export", { key: t.key });
            if (exp?.shareCode) {
              await copyToClipboard(exp.shareCode, {
                what: `${t.name} share code`,
                quiet: true,
              });
              flashCopied(shareBtn, "✓");
            }
          } catch {}
          void showThemeShareDialog(t.key, themes);
        },
      },
      "🔗",
    );
    const pin = h(
      "button",
      {
        type: "button",
        class: "theme-pin",
        "data-pin-key": t.key,
        "aria-pressed": String(pinned),
        "aria-label": pinned
          ? `Unpin ${t.name} from Favorites`
          : `Pin ${t.name} to Favorites`,
        title: pinned
          ? `Pinned to Favorites. Click to unpin ${t.name}.`
          : `Pin ${t.name} to Favorites so it appears at the top of the gallery and in the Themes menu.`,
        onclick: async (e) => {
          e.stopPropagation();
          const keepPreview = previewKey;
          const nowPinned = await toggleFavoriteTheme(t.key);
          if (!supportsHas) wrap.classList.toggle("is-pinned", nowPinned);
          if (keepPreview !== null) {
            previewKey = keepPreview;
            await applyPalette(keepPreview);
          }
          draw();
          const pinBtn = /** @type {HTMLElement | null} */ (
            list.querySelector(`.theme-pin[data-pin-key="${t.key}"]`)
          );
          pinBtn?.focus({ preventScroll: true });
        },
      },
      pinned ? "★" : "☆",
    );
    const wrap = h(
      "div",
      { class: `theme-card-item${!supportsHas && pinned ? " is-pinned" : ""}` },
      b,
      keepFxColorBtn,
      plainOnlyBtn,
      shareBtn,
      editBtn,
      pin,
    );
    return wrap;
  };
  const defaultCard = () => {
    const on = !state.settings.palette;
    return h(
      "div",
      { class: "theme-card-item" },
      h(
        "button",
        {
          type: "button",
          class: "theme-card",
          "data-key": "",
          "aria-pressed": String(on),
          title:
            "The standard colors: they follow your computer's light or dark setting, or the Colors choice in Settings. (Double-click to apply & close)",
          onclick: () => pick(""),
          ondblclick: async () => {
            await pick("");
            dialogRef?.close(true);
          },
        },
        defaultSwatch(),
        h("span", { class: "theme-name" }, "Standard"),
        h("span", { class: "theme-kind" }, "Light or dark"),
        h(
          "span",
          { class: "theme-card-badges" },
          h("span", { class: "theme-plain-badge" }, "Colors only"),
          h(
            "span",
            {
              class: "theme-telemetry-badge is-grade-zero-overhead",
              "data-theme-telemetry": "",
              "data-theme-cpu": "0.1",
              "data-theme-gpu": "0",
            },
            "📟 CPU 0.1% · GPU 0.0%",
          ),
        ),
      ),
    );
  };

  const GOD_MODE_COLLECTION_KEYS = new Set([
    "omega_point_singularity",
    "matrioshka_dyson_brain",
    "photonic_metamaterial_3099",
    "chrono_crystalline_aethelgard",
    "akashic_neural_noosphere",
    "zero_point_vacuum_genesis",
    "kardashev_type_iii_citadel",
    "hyperborean_aether_sanctum_day",
    "tachyon_slipstream_navigator",
    "seraphim_halo_relativity",
    "quantum_superposition_cathedral",
    "eden_solarpunk_archology_3000",
  ]);
  const FLAGSHIP_MAC_COLLECTION_KEYS = new Set([
    "mac_studio_m4_ultra",
    "mac_pro_rack_xdr",
    "macbook_pro_space_black",
    "apple_studio_display_5k",
    "imac_m4_spectrum_p3",
    "macos_sequoia_redwood_xdr",
    "macos_vision_spatial_mac",
    "mac_mini_m4_pro_carbon",
    "m4_pro_display_xdr",
    "tahoe_studio_3d",
  ]);
  const TIER_RANK = { ultra: 3, medium: 2, low: 1 };
  const matchesCollection = (t) => {
    if (activeCollection === "all") return true;
    if (
      activeCollection === " plain_static" ||
      activeCollection === "plain_static"
    )
      return !t.hasEffects;
    if (activeCollection === "plain_os")
      return (
        !t.hasEffects &&
        ["macOS", "Windows", "Linux", "Rare and beloved systems"].includes(
          t.group,
        )
      );
    const k = String(t.key || "");
    if (activeCollection === "god_mode_3000")
      return GOD_MODE_COLLECTION_KEYS.has(k);
    if (activeCollection === "flagship_mac_xdr")
      return FLAGSHIP_MAC_COLLECTION_KEYS.has(k);
    if (activeCollection === "us_holidays") return k.startsWith("holiday_");
    if (activeCollection === "nerd_complete") return k.startsWith("nerd_");
    if (activeCollection === "horror_nightmare") return k.startsWith("horror_");
    if (activeCollection === "realworld_objects")
      return k.startsWith("realworld_");
    return true;
  };

  function draw() {
    const q = search.value.trim().toLowerCase();
    const m = mode.value;
    const grp = groupFilter.value;
    const fx = fxFilter.value;
    const tier = tierFilter.value;
    const anim = animFilter.value;
    const sortBy = sortFilter.value;
    const activeBm = resolveActiveBrowseMode();
    for (const btn of browseModeButtons) {
      const active = btn.dataset.browseMode === activeBm;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    for (const chip of plainQuickButtons) {
      const active =
        (state.settings?.palette || "") === (chip.dataset.plainQuick || "");
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-pressed", String(active));
    }
    for (const btn of catPillButtons) {
      const active = btn.dataset.catPill === grp;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    for (const btn of collectionPillButtons) {
      const active = btn.dataset.collectionPill === activeCollection;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    for (const btn of tierPillButtons) {
      const active = btn.dataset.tierPill === tier;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    for (const btn of animPillButtons) {
      const active = btn.dataset.animPill === anim;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    for (const btn of materialPillButtons) {
      const active = btn.dataset.materialPill === activeMaterial;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    for (const btn of vibePillButtons) {
      const active = btn.dataset.vibePill === activeVibe;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
    const favSet = new Set(favoriteKeys());
    const recKeys = recentKeys();
    const recSet = new Set(recKeys);
    const shown = themes.filter(
      (t) =>
        (m === "all" || (m === "dark") === t.dark) &&
        (fx === "any" || (fx === "fx") === !!t.hasEffects) &&
        (grp === "all" ||
          (grp === "favorites"
            ? favSet.has(t.key)
            : grp === "recent"
              ? recSet.has(t.key)
              : t.group === grp)) &&
        matchesCollection(t) &&
        themeMatchesTier(t, tier) &&
        themeMatchesAnimation(t, anim) &&
        themeMatchesMaterial(t, activeMaterial) &&
        themeMatchesVibe(t, activeVibe) &&
        (!q ||
          `${t.name} ${t.group} ${t.key} ${t.description} ${resolveTemplateTier(t)} ${t.motion || ""} ${t.atmosphere || ""} ${t.backdropStyle || ""} ${t.uiElementFx || ""} ${t.iconPackStyle || ""} ${favSet.has(t.key) ? "favorite favorite pinned star" : ""} ${t.hasEffects ? "effects special effects fx glow glass motion" : "plain static no animation simple clean classic zero gpu"}`
            .toLowerCase()
            .includes(q)),
    );
    if (sortBy === "cpu-asc") {
      shown.sort((a, b) => {
        const ta = estimateThemeResourceTelemetry(a);
        const tb = estimateThemeResourceTelemetry(b);
        return (
          ta.cpuPct + ta.gpuPct - (tb.cpuPct + tb.gpuPct) ||
          a.name.localeCompare(b.name)
        );
      });
    } else if (sortBy === "gpu-desc") {
      shown.sort((a, b) => {
        const ta = estimateThemeResourceTelemetry(a);
        const tb = estimateThemeResourceTelemetry(b);
        return (
          tb.gpuPct + tb.cpuPct - (ta.gpuPct + ta.cpuPct) ||
          a.name.localeCompare(b.name)
        );
      });
    } else if (sortBy === "ultra-first") {
      shown.sort(
        (a, b) =>
          TIER_RANK[resolveTemplateTier(b)] -
            TIER_RANK[resolveTemplateTier(a)] || a.name.localeCompare(b.name),
      );
    } else if (sortBy === "eco-first") {
      shown.sort(
        (a, b) =>
          TIER_RANK[resolveTemplateTier(a)] -
            TIER_RANK[resolveTemplateTier(b)] || a.name.localeCompare(b.name),
      );
    } else if (sortBy === "name-asc") {
      shown.sort((a, b) => a.name.localeCompare(b.name));
    }
    lastShown = shown;
    const sections = [];
    const jumpTargets = [];
    const addSection = (secEl, label, secId) => {
      secEl.dataset.sectionId = secId;
      sections.push(secEl);
      jumpTargets.push({ label, secEl, secId });
    };
    const favShown = favoriteKeys()
      .map((k) => shown.find((t) => t.key === k))
      .filter(Boolean);
    if (
      (grp === "all" || grp === "favorites") &&
      favShown.length &&
      sortBy === "group"
    ) {
      addSection(
        h(
          "section",
          { class: "theme-section-favorites" },
          h("h3", {}, `Favorites (${favShown.length})`),
          h("div", { class: "theme-grid" }, favShown.map(card)),
        ),
        `★ Favorites (${favShown.length})`,
        "favorites",
      );
    }
    if (grp === "recent") {
      const recShown = recKeys
        .map((k) => shown.find((t) => t.key === k))
        .filter(Boolean);
      if (recShown.length) {
        addSection(
          h(
            "section",
            { class: "theme-section-recent" },
            h("h3", {}, `Recently used (${recShown.length})`),
            h("div", { class: "theme-grid" }, recShown.map(card)),
          ),
          `⏱ Recent (${recShown.length})`,
          "recent",
        );
      }
    }
    if (
      !q &&
      m === "all" &&
      fx !== "fx" &&
      grp === "all" &&
      (activeCollection === "all" || activeCollection === "plain_static") &&
      activeVibe === "all" &&
      activeMaterial === "all" &&
      tier === "all" &&
      anim === "all" &&
      sortBy === "group"
    ) {
      addSection(
        h(
          "section",
          {},
          h("h3", {}, "Default"),
          h("div", { class: "theme-grid" }, defaultCard()),
        ),
        "Default",
        "default",
      );
    }
    if (grp !== "favorites" && grp !== "recent") {
      if (sortBy !== "group") {
        if (shown.length) {
          const sortHeading =
            sortBy === "cpu-asc"
              ? "Sorted by Lowest CPU & GPU Load (📟 Zero-GPU First)"
              : sortBy === "gpu-desc"
                ? "Sorted by Highest GPU Shader Load (🔥 Ultra FX First)"
                : sortBy === "ultra-first"
                  ? "Sorted by Tier (🚀 Ultra First)"
                  : sortBy === "eco-first"
                    ? "Sorted by Tier (⚡ Low / Eco First)"
                    : "All Matching Themes (A–Z)";
          addSection(
            h(
              "section",
              {},
              h("h3", {}, `${sortHeading} (${shown.length})`),
              h("div", { class: "theme-grid" }, shown.map(card)),
            ),
            `${sortHeading} (${shown.length})`,
            "sorted",
          );
        }
      } else {
        for (const group of GROUP_ORDER) {
          const inGroup = shown.filter((t) => t.group === group);
          if (inGroup.length) {
            addSection(
              h(
                "section",
                {},
                h("h3", {}, `${group} (${inGroup.length})`),
                h("div", { class: "theme-grid" }, inGroup.map(card)),
              ),
              `${group} (${inGroup.length})`,
              group,
            );
          }
        }
      }
    } else if (grp === "favorites" && sortBy !== "group" && favShown.length) {
      addSection(
        h(
          "section",
          { class: "theme-section-favorites" },
          h("h3", {}, `Favorites (${favShown.length})`),
          h("div", { class: "theme-grid" }, favShown.map(card)),
        ),
        `★ Favorites (${favShown.length})`,
        "favorites",
      );
    }
    if (jumpTargets.length > 1) {
      sectionJumpBar.hidden = false;
      sectionJumpBar.replaceChildren(
        h("span", { class: "theme-pill-label" }, "Jump to section:"),
        ...jumpTargets.map((jt) =>
          h(
            "button",
            {
              type: "button",
              class: "theme-filter-pill theme-jump-section-pill",
              "data-jump-section": jt.secId,
              title: `Scroll directly to ${jt.label}`,
              onclick: () => {
                jt.secEl.scrollIntoView?.({
                  behavior: "smooth",
                  block: "start",
                });
              },
            },
            jt.label,
          ),
        ),
      );
    } else {
      sectionJumpBar.hidden = true;
      sectionJumpBar.replaceChildren();
    }
    const emptyMsg =
      grp === "favorites" && !favSet.size
        ? "No favorite themes yet. Click ☆ on any theme card to pin it here."
        : grp === "recent" && !recSet.size
          ? "No recently used themes yet. Click any theme card to try it."
          : "No theme matches. Click ↺ Reset Filters or try another Template Tier, Animation, Surface Shader, or Color Vibe.";
    const emptyNode =
      grp === "favorites" && !favSet.size
        ? h(
            "div",
            { class: "theme-empty-favorites" },
            h("p", { class: "hint" }, emptyMsg),
            h(
              "button",
              {
                type: "button",
                class: "btn theme-restore-favorites-btn",
                title:
                  "Re-pin the 10 curated flagship Master built-in themes to Favorites",
                onclick: async () => {
                  await resetFavoriteThemesToDefaults();
                  draw();
                },
              },
              "★ Restore Master Favorites",
            ),
          )
        : h("p", { class: "hint" }, emptyMsg);
    list.replaceChildren(...(sections.length ? sections : [emptyNode]));
    const withFx = shown.filter((t) => t.hasEffects).length;
    count.textContent = `${shown.length} of ${themes.length} themes · ${withFx} with special effects ✨, ${shown.length - withFx} plain colors`;
    renderActiveFxStrip();
  }
  // Keyboard: the arrow keys, PageUp/PageDown, Home, End, and [ / ] move between cards and show each theme straight away (not saved yet).
  // Enter or Space keeps the focused theme, Done keeps the one on show, and Escape goes back to the saved theme.
  let previewKey = null;
  let telemetryDeck = null;
  const reloadGalleryThemes = async () => {
    try {
      themes = await themeList();
      previewKey = null;
      if (
        themes.some((t) => t.group === "My themes") &&
        ![...groupFilter.options].some((o) => o.value === "My themes")
      ) {
        const opt = h("option", { value: "My themes" }, "My themes");
        groupFilter.insertBefore(opt, groupFilter.options[3] || null);
      }
      draw();
    } catch {}
  };
  setActivePickerRefresh(reloadGalleryThemes);
  const cards = () => [...list.querySelectorAll(".theme-card")];
  const preview = debounce((key) => {
    if (previewKey === key) {
      if (getThemeRuntimeFlags().keepCurrentEffectsLock) {
        void applyThemeColorsKeepingCurrentEffects(key, { quiet: true }).then(
          () => renderActiveFxStrip(),
        );
      } else {
        void applyPalette(key).then(() => renderActiveFxStrip());
      }
    }
  }, 20);
  async function pick(key, pickOpts = {}) {
    const mySeq = ++latestPickSeq;
    previewKey = null;
    if (
      Boolean(
        pickOpts.keepEffectsOnly ||
        getThemeRuntimeFlags().keepCurrentEffectsLock,
      )
    ) {
      await applyThemeColorsKeepingCurrentEffects(key, {
        quiet: Boolean(pickOpts.quiet),
      });
    } else {
      const pickedTheme = key ? themes.find((t) => t.key === key) : null;
      if (!key || !pickedTheme?.hasEffects) {
        // Choosing Standard or any Plain Theme automatically stops leftover background canvas atmospheres & folder FX
        try {
          applyAtmosphere("none");
        } catch {}
        if (state.settings) {
          state.settings.atmosphere = "none";
          state.settings.uiElementFx = "off";
          state.settings.iconPackStyle = "default";
          state.settings.themeIconGlow = "off";
          state.settings.themeIconAnimation = "off";
        }
        applyUiImmersionProfiles({
          uiElementFx: "off",
          iconPackStyle: "default",
          themeIconGlow: "off",
          themeIconAnimation: "off",
        });
      }
      await choose(key);
      await applyPalette(key);
    }
    if (mySeq !== latestPickSeq) return;
    telemetryDeck?.inspectTheme?.(key);
    renderActiveFxStrip();
    if (groupFilter.value === "recent") {
      draw();
    } else {
      for (const rawC of list.querySelectorAll(".theme-card")) {
        const c = /** @type {HTMLElement} */ (rawC);
        c.setAttribute("aria-pressed", String((c.dataset.key ?? "") === key));
      }
      for (const chip of plainQuickButtons) {
        const active = (chip.dataset.plainQuick || "") === key;
        chip.classList.toggle("is-active", active);
        chip.setAttribute("aria-pressed", String(active));
      }
    }
    const focusCard = /** @type {HTMLElement | undefined} */ (
      cards().find((c) => {
        const el = /** @type {HTMLElement} */ (c);
        return (el.dataset.key ?? "") === key;
      })
    );
    focusCard?.focus({ preventScroll: true });
  }
  list.addEventListener("focusin", (e) => {
    const t = /** @type {Element | null} */ (e.target);
    const c = /** @type {HTMLElement | null} */ (t?.closest?.(".theme-card"));
    if (!c) return;
    const key = c.dataset.key ?? "";
    telemetryDeck?.inspectTheme?.(key);
    if (key === (state.settings.palette || "") && previewKey === null) return;
    previewKey = key;
    preview(key);
  });
  const step = (from, key) => {
    const all = cards();
    if (!all.length) return from;
    const i = Math.max(0, all.indexOf(from));
    if (key === "Home") return all[0];
    if (key === "End") return all.at(-1);
    if (key === "ArrowLeft") return all[(i - 1 + all.length) % all.length];
    if (key === "ArrowRight") return all[(i + 1) % all.length];
    if (key === "PageUp") return all[Math.max(0, i - 8)];
    if (key === "PageDown") return all[Math.min(all.length - 1, i + 8)];
    // Up and Down: the nearest card in the row above or below, across group headings too.
    const r = from.getBoundingClientRect?.() ?? {
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    };
    const down = key === "ArrowDown";
    if (r.width > 0 && r.height > 0) {
      const x = r.left + r.width / 2;
      const rows = all
        .map(
          (c) =>
            /** @type {[Element, DOMRect]} */ ([c, c.getBoundingClientRect()]),
        )
        .filter(([, b]) => (down ? b.top > r.top + 4 : b.top < r.top - 4));
      if (rows.length) {
        const rowTop = down
          ? Math.min(...rows.map(([, b]) => b.top))
          : Math.max(...rows.map(([, b]) => b.top));
        const row = rows.filter(([, b]) => Math.abs(b.top - rowTop) < 4);
        return row.reduce((best, cur) =>
          Math.abs(cur[1].left + cur[1].width / 2 - x) <
          Math.abs(best[1].left + best[1].width / 2 - x)
            ? cur
            : best,
        )[0];
      }
    }
    return all[Math.max(0, Math.min(all.length - 1, i + (down ? 4 : -4)))];
  };
  const focusAndPreviewCard = (targetCard) => {
    if (!targetCard) return;
    const key = targetCard.dataset.key ?? "";
    previewKey = key;
    telemetryDeck?.inspectTheme?.(key);
    void applyPalette(key).then(() => renderActiveFxStrip());
    targetCard.focus({ preventScroll: true });
    targetCard.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };
  const stepThemeByDelta = (delta) => {
    const all = cards();
    if (!all.length) return;
    const currentKey = previewKey ?? state.settings.palette ?? "";
    const curIdx = all.findIndex((c) => {
      const el = /** @type {HTMLElement} */ (c);
      return (el.dataset.key ?? "") === currentKey;
    });
    const nextIdx =
      curIdx < 0
        ? delta > 0
          ? 0
          : all.length - 1
        : (curIdx + delta + all.length) % all.length;
    focusAndPreviewCard(all[nextIdx]);
  };
  list.addEventListener("keydown", (e) => {
    const t = /** @type {Element | null} */ (e.target);
    const from = t?.closest?.(".theme-card");
    if (
      !from ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
        "PageUp",
        "PageDown",
      ].includes(e.key)
    )
      return;
    e.preventDefault();
    focusAndPreviewCard(step(from, e.key));
  });
  const enterCards = (e) => {
    if (e.key !== "ArrowDown" || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    focusAndPreviewCard(
      list.querySelector('.theme-card[aria-pressed="true"]') ?? cards()[0],
    );
  };
  search.addEventListener("keydown", enterCards);

  search.addEventListener(
    "input",
    debounce(async () => {
      const val = search.value.trim();
      if (looksLikeThemeImportPayload(val)) {
        search.value = "";
        await pasteImportThemesFromText(val, { applyFirst: true });
        await reloadGalleryThemes();
        return;
      }
      draw();
    }, 120),
  );
  mode.addEventListener("change", draw);
  groupFilter.addEventListener("change", draw);
  fxFilter.addEventListener("change", draw);
  tierFilter.addEventListener("change", draw);
  animFilter.addEventListener("change", draw);
  sortFilter.addEventListener("change", draw);

  if (
    opts?.filter &&
    [
      "plain",
      "plain-dark",
      "plain-light",
      "plain-editors",
      "plain-os",
      "fx",
      "all",
    ].includes(opts.filter)
  ) {
    applyBrowseMode(opts.filter);
  } else if (opts?.filter && ["ultra", "medium", "low"].includes(opts.filter)) {
    tierFilter.value = opts.filter;
    draw();
  } else {
    draw();
  }

  const activeFolderPath = normalizeFolderKey(currentPath() || state.cwd || "");
  const updatePinFolderLabel = (btn) => {
    if (!btn) return;
    const curFolder = normalizeFolderKey(currentPath() || state.cwd || "");
    const pinnedKey = curFolder
      ? state.settings?.folderThemes?.[curFolder]
      : "";
    btn.textContent = pinnedKey
      ? `📁 Folder Pinned (${pinnedKey})`
      : "📁 Pin to Folder";
    btn.classList.toggle("is-active", Boolean(pinnedKey));
  };
  const pinFolderBtn = h(
    "button",
    {
      type: "button",
      class: "btn theme-pin-folder-btn",
      "data-pin-folder": activeFolderPath || "/",
      title:
        "Pin the active theme to the current workspace folder (and its subfolders), or click again to unpin.",
      onclick: async () => {
        const targetDir = normalizeFolderKey(currentPath() || state.cwd || "/");
        const currentKey = previewKey ?? state.settings?.palette ?? "";
        const existing = state.settings?.folderThemes?.[targetDir] || "";
        if (existing && (!currentKey || existing === currentKey)) {
          await setFolderTheme(targetDir, "");
          toast(`Unpinned folder theme from ${targetDir}.`, { kind: "info" });
        } else if (currentKey) {
          await setFolderTheme(targetDir, currentKey);
          toast(`Pinned theme "${currentKey}" to folder ${targetDir}.`, {
            kind: "success",
          });
        } else {
          toast("Pick a theme first to pin it to this folder.", {
            kind: "info",
          });
        }
        updatePinFolderLabel(pinFolderBtn);
      },
    },
    "📁 Pin to Folder",
  );
  updatePinFolderLabel(pinFolderBtn);

  let telemetryCollapsibleTray = null;
  let telemetryStudioBtn = null;
  const syncTelemetryBtnLabel = () => {
    if (!telemetryStudioBtn) return;
    const isOpen =
      Boolean(telemetryCollapsibleTray?.open) || isTelemetryPopoutHudOpen();
    telemetryStudioBtn.classList.toggle("is-active", isOpen);
    telemetryStudioBtn.setAttribute("aria-pressed", String(isOpen));
    telemetryStudioBtn.textContent = isOpen
      ? "✕ Hide CPU/GPU Monitor"
      : "📟 CPU/GPU Monitor";
  };

  telemetryDeck = buildThemeTelemetryDeck({
    themes,
    getTargetKey: () => previewKey ?? state.settings?.palette ?? "",
    onStateMutated: () => draw(),
    onCloseDrawer: () => {
      if (telemetryCollapsibleTray) telemetryCollapsibleTray.open = false;
      closeTelemetryPopoutHud();
      syncTelemetryBtnLabel();
    },
  });
  telemetryCollapsibleTray = h(
    "details",
    {
      class: "theme-collapsible-tray telemetry-collapsible-tray",
      "data-telemetry-studio-drawer": "true",
      open: Boolean(opts?.openTelemetry),
      ontoggle: () => {
        if (telemetryCollapsibleTray?.open) {
          /** @type {import("./types.js").FmTelemetryDeckElement | null | undefined} */ (
            telemetryDeck
          )?.inspectTheme?.(previewKey ?? state.settings?.palette ?? "", true);
        }
        syncTelemetryBtnLabel();
      },
    },
    h(
      "summary",
      { class: "theme-collapsible-summary telemetry-collapsible-summary" },
      "📟 Live Theme CPU & GPU Telemetry Studio — VFD P/E Core Bars, Oscilloscope Trace, 4-Quadrant Dials & Load Shedder",
    ),
    telemetryDeck,
  );

  const immersionBar = buildImmersionStudioBar();
  const studioCollapsibleTray = h(
    "details",
    {
      class: "theme-collapsible-tray",
      "data-fx-studio-drawer": "true",
    },
    h(
      "summary",
      { class: "theme-collapsible-summary" },
      "🎛️ Advanced Shader Filters, 1-Click 3D Jumpstart Kits & Folder/Icon FX Studio (Click to expand/collapse)",
    ),
    advancedFiltersNav,
    immersionBar,
  );

  telemetryStudioBtn = h(
    "button",
    {
      type: "button",
      class: "btn theme-telemetry-btn",
      "data-open-telemetry-studio": "true",
      "aria-pressed": String(
        Boolean(opts?.openTelemetry) || isTelemetryPopoutHudOpen(),
      ),
      title:
        "Toggle the Live Theme CPU & GPU Telemetry Studio (or close any open CPU/GPU HUD).",
      onclick: () => {
        if (isTelemetryPopoutHudOpen() && !telemetryCollapsibleTray.open) {
          closeTelemetryPopoutHud();
          syncTelemetryBtnLabel();
          return;
        }
        telemetryCollapsibleTray.open = !telemetryCollapsibleTray.open;
        if (telemetryCollapsibleTray.open) {
          /** @type {import("./types.js").FmTelemetryDeckElement} */ (
            telemetryDeck
          ).stepSample?.();
          telemetryCollapsibleTray.scrollIntoView?.({
            behavior: "smooth",
            block: "nearest",
          });
        } else {
          closeTelemetryPopoutHud();
        }
        syncTelemetryBtnLabel();
      },
    },
    "📟 CPU/GPU Monitor",
  );
  syncTelemetryBtnLabel();

  const dialog = openDialog({
    title: "Themes",
    wide: true,
    body: [
      browseModeBar,
      h(
        "div",
        { class: "theme-tools" },
        search,
        mode,
        groupFilter,
        fxFilter,
        tierFilter,
        animFilter,
        sortFilter,
        h(
          "button",
          {
            type: "button",
            class: "btn theme-step-btn",
            "data-theme-step": "-1",
            title: "Preview previous theme ( [ or Left Arrow )",
            onclick: () => stepThemeByDelta(-1),
          },
          "◀ Prev",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-step-btn",
            "data-theme-step": "1",
            title: "Preview next theme ( ] or Right Arrow )",
            onclick: () => stepThemeByDelta(1),
          },
          "Next ▶",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-history-undo-btn",
            "data-theme-history-undo": "true",
            title: "Undo to previous theme / FX roll (Alt+Z / ⌥Z)",
            onclick: async () => {
              const snap = await undoThemeHistory();
              if (snap) {
                previewKey = snap.palette || "";
                draw();
                updatePinFolderLabel(pinFolderBtn);
              }
            },
          },
          "⏪ Undo Look",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-history-redo-btn",
            "data-theme-history-redo": "true",
            title: "Redo theme / FX roll (Alt+Shift+Z / ⌥⇧Z)",
            onclick: async () => {
              const snap = await redoThemeHistory();
              if (snap) {
                previewKey = snap.palette || "";
                draw();
                updatePinFolderLabel(pinFolderBtn);
              }
            },
          },
          "⏩ Redo Look",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-peek-plain-btn",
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
            class: "btn theme-poster-export-btn",
            "data-export-theme-poster": "svg",
            title:
              "Export a 1920×1080 vector SVG Theme Poster Card with 3D folder specimens, AAA Studio Score, and 1-line Share Code",
            onclick: async () => {
              const activeKey =
                previewKey ||
                state.settings.palette ||
                lastShown[0]?.key ||
                themes[0]?.key ||
                "";
              const activeTheme =
                themes.find((t) => t.key === activeKey) || null;
              const out = await downloadThemePosterCard({
                key: activeKey,
                theme: activeTheme,
              });
              toast(
                `📸 Exported 1920×1080 Theme Poster Card: ${out.filename}`,
                { kind: "success" },
              );
            },
          },
          "📸 Poster Card",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-random-btn",
            "data-random-any-btn": "true",
            title:
              "Pick a random theme from the currently shown themes (or press Alt+R / ⌥R anywhere with no dialog needed).",
            onclick: async () => {
              const pool = lastShown.length ? lastShown : themes;
              if (!pool.length) return;
              const candidates = pool.filter(
                (t) => t.key !== state.settings.palette,
              );
              const chosen = (candidates.length ? candidates : pool)[
                Math.floor(Math.random() * (candidates.length || pool.length))
              ];
              if (chosen) await pick(chosen.key);
              updatePinFolderLabel(pinFolderBtn);
            },
          },
          "🎲 Surprise me (⌥R)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-random-fx-btn",
            "data-random-fx-btn": "true",
            title:
              "Pick a random animated / 3D FX theme (or press Alt+E / ⌥E or ⌥⇧R anywhere with no dialog needed).",
            onclick: async () => {
              const pool = (lastShown.length ? lastShown : themes).filter((t) =>
                Boolean(t.hasEffects),
              );
              const fallback = pool.length
                ? pool
                : themes.filter((t) => Boolean(t.hasEffects));
              if (!fallback.length) return;
              const candidates = fallback.filter(
                (t) => t.key !== state.settings.palette,
              );
              const chosen = (candidates.length ? candidates : fallback)[
                Math.floor(
                  Math.random() * (candidates.length || fallback.length),
                )
              ];
              if (chosen) await pick(chosen.key);
              updatePinFolderLabel(pinFolderBtn);
            },
          },
          "✨ Random FX (⌥E)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-random-plain-btn",
            "data-random-plain-btn": "true",
            title:
              "Pick a random Plain / No-Animation theme with 0.0% GPU load (or press Alt+P / ⌥P anywhere with no dialog needed).",
            onclick: async () => {
              await disableAllThemeAnimations({
                quiet: true,
                stripThemeEffects: false,
              });
              const pool = (lastShown.length ? lastShown : themes).filter(
                (t) => !t.hasEffects,
              );
              const fallback = pool.length
                ? pool
                : themes.filter((t) => !t.hasEffects);
              if (!fallback.length) return;
              const candidates = fallback.filter(
                (t) => t.key !== state.settings.palette,
              );
              const chosen = (candidates.length ? candidates : fallback)[
                Math.floor(
                  Math.random() * (candidates.length || fallback.length),
                )
              ];
              if (chosen) await pick(chosen.key);
              updatePinFolderLabel(pinFolderBtn);
            },
          },
          "⏹️ Random Plain (⌥P)",
        ),
        telemetryStudioBtn,
        h(
          "button",
          {
            type: "button",
            class: "btn theme-compare-btn",
            "data-compare-themes": "true",
            title:
              "Compare any two themes side-by-side with a live interactive split-screen slider, spec table, and OKLab Theme Blender.",
            onclick: () => {
              const firstKey =
                previewKey ||
                state.settings.palette ||
                lastShown[0]?.key ||
                themes[0]?.key ||
                "";
              const secondCandidate = (
                lastShown.length > 1 ? lastShown : themes
              ).find((t) => t.key !== firstKey);
              void showThemeCompareDialog(
                themes,
                firstKey,
                secondCandidate?.key || firstKey,
              );
            },
          },
          "⚖️ Compare & Blend…",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-share-hub-btn",
            "data-share-hub": "true",
            title:
              "Export or Import themes (1-line Share Code, JSON, CSS, Save to File, Load File, or Bulk Import).",
            onclick: async () => {
              const activeKey =
                previewKey ||
                state.settings.palette ||
                lastShown[0]?.key ||
                themes[0]?.key ||
                "";
              await showThemeShareDialog(activeKey, themes);
              await reloadGalleryThemes();
            },
          },
          "📤 Share / Import…",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-paste-btn",
            "data-paste-theme-btn": "true",
            title:
              "Instant Paste Theme Import (⌘V / Ctrl+V or ⌘⇧V) — paste any CCFM-THEME-v1 code, CCFM-PACK-v1 bundle, or Theme JSON directly from your clipboard with automatic conflict resolution.",
            onclick: async () => {
              const out = await pasteImportThemesFromClipboard({
                applyFirst: true,
              });
              if (out?.completed) {
                await reloadGalleryThemes();
              }
            },
          },
          "📋 Paste Theme (⌘V)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn theme-show-launch-btn",
            "data-theme-show-btn": "true",
            title:
              "Launch the interactive Theme Show & Screensaver Studio — cycle themes, storms, 4D tesseracts, fire folders, and retro XScreenSaver OSDs with idle timer and cinema HUD.",
            onclick: () => {
              dialog.close();
              void showThemeShowDialog(themes);
            },
          },
          "🎬 Theme Show / Screensaver…",
        ),
        pinFolderBtn,
        h(
          "button",
          {
            type: "button",
            class: "btn",
            title:
              "Add weather, storm debris, or particle effects like EF5 Tornado, Hurricane, Slime, or Digital Rain — with Low, Medium, Modern ARM Ultra & M4 Max Extreme graphics profiles.",
            onclick: () => {
              emit("atmosphere-picker");
            },
          },
          "Atmosphere FX…",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            title:
              "Choose a Light theme for daytime, a Dark theme for nighttime, a 4-stage Solar Cycle schedule, or an Ambient Auto-Rotation Playlist.",
            onclick: () => {
              void showDayNightPairDialog(themes);
            },
          },
          "Day / Night & Playlist…",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            title:
              "Make your own theme, extract colors from an image/wallpaper, or hack any premade theme to death.",
            onclick: () => {
              dialog.close();
              emit("theme-editor", { from: state.settings.palette || "" });
            },
          },
          "Create or edit a theme…",
        ),
      ),
      navBar,
      telemetryCollapsibleTray,
      studioCollapsibleTray,
      sectionJumpBar,
      count,
      list,
      h(
        "p",
        { class: "hint" },
        "A theme applies as soon as you click it, and is remembered. Click ⏹️ Plain Themes at the top for zero-animation themes, or click ⏹️ on any FX card to use its colors without animations. Press ⌘V / Ctrl+V to import a shared theme code.",
      ),
    ],
    buttons: [{ label: "Done", primary: true, value: true }],
    initialFocus: search,
  });
  dialogRef = dialog;
  activePickerDialog = dialog;
  const dialogWrap = list.closest(".modal-backdrop") || list.parentElement;
  syncThemeHistoryButtons(dialogWrap || document);
  dialogWrap?.addEventListener("dragover", (e) => {
    const de = /** @type {DragEvent} */ (e);
    if (de.dataTransfer?.types?.includes?.("Files")) {
      de.preventDefault();
      de.dataTransfer.dropEffect = "copy";
    }
  });
  dialogWrap?.addEventListener("drop", async (e) => {
    const de = /** @type {DragEvent} */ (e);
    const files = [...(de.dataTransfer?.files ?? [])];
    if (!files.length) return;
    de.preventDefault();
    try {
      const texts = await Promise.all(files.map((f) => f.text()));
      const combined = texts
        .map((t) => t.trim())
        .filter(Boolean)
        .join("\n");
      if (combined) {
        await runBulkThemeImportFlow(combined, { applyFirst: true });
        await reloadGalleryThemes();
      }
    } catch {
      toast("Could not read dropped theme file.", { kind: "error" });
    }
  });
  dialogWrap?.addEventListener("keydown", (e) => {
    const ke = /** @type {KeyboardEvent} */ (e);
    if (ke.defaultPrevented) return;
    if (ke.key === "Escape") {
      ke.preventDefault();
      ke.stopPropagation();
      dialog.close(null);
      return;
    }
    if (ke.altKey || ke.ctrlKey || ke.metaKey) return;
    if (ke.target === search) return;
    if (ke.key === "[" || ke.key === "]") {
      ke.preventDefault();
      stepThemeByDelta(ke.key === "]" ? 1 : -1);
    }
  });
  dialog.result.then(async (value) => {
    if (activePickerDialog === dialog) activePickerDialog = null;
    if (getActivePickerRefresh() === reloadGalleryThemes)
      setActivePickerRefresh(null);
    const key = previewKey;
    previewKey = null;
    if (key === null) return;
    if (value === true)
      await choose(key, {
        preserveSuppressedFx: key === getThemeRuntimeFlags().suppressedFxForKey,
      });
    else await applyPalette(state.settings.palette || "");
  });
}

function buildComparePane(theme, sideLabel) {
  if (!theme)
    return h("div", { class: "theme-compare-card" }, "No theme selected");
  const [bg, panel, accent, text] = theme.swatch ?? [
    "#16191d",
    "#1e2329",
    "#6ea8ff",
    "#e8eaed",
  ];
  const tier = resolveTemplateTier(theme);
  const tierBadge =
    tier === "ultra"
      ? "🚀 Ultra Tier"
      : tier === "medium"
        ? "✨ Medium Tier"
        : "⚡ Low / Eco Tier";
  const animDesc =
    theme.atmosphere && theme.atmosphere !== "none"
      ? `🌌 Live FX (${theme.atmosphere})`
      : theme.hasEffects && theme.motion && theme.motion !== "none"
        ? `🌊 Motion (${theme.motion})`
        : "⏹️ Static";
  return h(
    "div",
    {
      class: "theme-compare-mockup",
      style: `background:${bg};color:${text};border-color:${accent}`,
    },
    h(
      "div",
      {
        class: "theme-compare-mockup-bar",
        style: `background:${panel};border-bottom:1px solid ${accent}44`,
      },
      h(
        "span",
        {
          class: "theme-compare-side-tag",
          style: `background:${accent};color:${bg}`,
        },
        sideLabel,
      ),
      h("strong", {}, theme.name),
      h("span", { class: "theme-compare-tier-tag" }, tierBadge),
    ),
    h(
      "div",
      { class: "theme-compare-mockup-body" },
      h(
        "div",
        { class: "theme-compare-mockup-sidebar", style: `background:${panel}` },
        h(
          "div",
          {
            class: "theme-compare-chip",
            style: `background:${accent}28;color:${accent};border:1px solid ${accent}66`,
          },
          "📁 Workspace",
        ),
        h("div", { class: "theme-compare-chip" }, "⚡ Shaders & FX"),
        h("div", { class: "theme-compare-chip" }, animDesc),
      ),
      h(
        "div",
        { class: "theme-compare-mockup-content" },
        h(
          "div",
          {
            class: "theme-compare-card-sample",
            style: `background:${panel};border:1px solid ${accent}55`,
          },
          h(
            "div",
            { style: `font-weight:600;color:${accent}` },
            `${theme.group} · ${theme.dark ? "Dark" : "Light"}`,
          ),
          h(
            "div",
            { style: "font-size:11px;opacity:0.86;margin-top:4px" },
            theme.description || "Custom color and surface shader profile.",
          ),
        ),
        h(
          "div",
          { class: "theme-compare-swatches" },
          ...[bg, panel, accent, text].map((hex) =>
            h(
              "span",
              {
                class: "theme-compare-hex-pill",
                style: `background:${hex};color:${hex === bg || hex === panel ? text : bg};border:1px solid ${text}33`,
              },
              hex,
            ),
          ),
        ),
      ),
    ),
  );
}

/** Side-by-Side Split-Screen Theme Comparator & Live OKLab Theme Blender dialog. */
export async function showThemeCompareDialog(
  existingThemes,
  initialA = "",
  initialB = "",
) {
  let themes = existingThemes;
  if (!themes) {
    try {
      themes = await themeList();
    } catch (err) {
      toast(err?.message || "The themes couldn't be loaded.", {
        kind: "error",
      });
      return;
    }
  }
  if (!themes?.length) return;
  const findOrFirst = (k, fallbackIdx = 0) =>
    themes.find((t) => t.key === k) ||
    themes[Math.min(fallbackIdx, themes.length - 1)];
  let themeA = findOrFirst(initialA || state.settings?.palette, 0);
  let themeB = findOrFirst(initialB, themes.length > 1 ? 1 : 0);
  if (themeB.key === themeA.key && themes.length > 1) {
    themeB = themes.find((t) => t.key !== themeA.key) || themeA;
  }

  const selectA = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Left theme (Theme A)",
      "data-compare-select": "a",
    },
    themes.map((t) =>
      h(
        "option",
        { value: t.key },
        `${t.name} (${resolveTemplateTier(t).toUpperCase()})`,
      ),
    ),
  );
  const selectB = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Right theme (Theme B)",
      "data-compare-select": "b",
    },
    themes.map((t) =>
      h(
        "option",
        { value: t.key },
        `${t.name} (${resolveTemplateTier(t).toUpperCase()})`,
      ),
    ),
  );
  selectA.value = themeA.key;
  selectB.value = themeB.key;

  const paneA = h("div", {
    class: "theme-compare-pane theme-compare-pane-a",
    "data-compare-pane": "a",
  });
  const paneB = h("div", {
    class: "theme-compare-pane theme-compare-pane-b",
    "data-compare-pane": "b",
  });
  const stage = h(
    "div",
    { class: "theme-compare-stage", style: "--compare-split: 50%" },
    paneA,
    paneB,
  );
  const splitSlider = h("input", {
    type: "range",
    class: "theme-compare-slider",
    "aria-label": "Split comparison wipe position",
    min: "10",
    max: "90",
    value: "50",
    oninput: () => {
      stage.style.setProperty("--compare-split", `${splitSlider.value}%`);
    },
  });
  const specTable = h("table", {
    class: "theme-compare-table",
    "aria-label": "Side-by-side theme specification table",
  });

  // Live OKLab Theme Blender controls
  const blendRatioLabel = h("span", { class: "hint" }, "50% A / 50% B");
  const blendSwatchPreview = h("div", {
    class: "theme-blender-swatches",
    "data-blend-swatches": "true",
  });
  const blendSlider = h("input", {
    type: "range",
    class: "prop-input",
    "data-blend-ratio": "true",
    "aria-label": "OKLab Theme Blend Ratio (0% = A, 100% = B)",
    min: "0",
    max: "100",
    step: "5",
    value: "50",
  });
  const blendNameInput = h("input", {
    type: "text",
    class: "prop-input",
    "data-blend-name": "true",
    "aria-label": "Blended custom theme name",
    maxlength: "40",
    placeholder: "Blended theme name…",
  });

  const refreshBlendSwatches = () => {
    const r = Number(blendSlider.value) / 100;
    const pctB = Math.round(r * 100);
    blendRatioLabel.textContent = `${100 - pctB}% A / ${pctB}% B`;
    const swA = themeA.swatch ?? ["#16191d", "#1e2329", "#6ea8ff", "#e8eaed"];
    const swB = themeB.swatch ?? ["#16191d", "#1e2329", "#6ea8ff", "#e8eaed"];
    const mixed = [0, 1, 2, 3].map((idx) => mixHexOklab(swA[idx], swB[idx], r));
    blendSwatchPreview.replaceChildren(
      ...mixed.map((hex, idx) =>
        h(
          "span",
          {
            class: "theme-compare-hex-pill",
            style: `background:${hex};color:${idx < 2 ? mixed[3] : mixed[0]};border:1px solid ${mixed[3]}44`,
          },
          hex,
        ),
      ),
    );
  };

  blendSlider.addEventListener("input", refreshBlendSwatches);

  const computeBlendedPayload = async () => {
    const [{ theme: fullA }, { theme: fullB }] = await Promise.all([
      call("themes/get", { key: selectA.value }),
      call("themes/get", { key: selectB.value }),
    ]);
    const ratio = Number(blendSlider.value) / 100;
    return blendThemePair(
      fullA.source,
      fullB.source,
      ratio,
      blendNameInput.value.trim(),
    );
  };

  const renderComparison = () => {
    themeA = findOrFirst(selectA.value, 0);
    themeB = findOrFirst(selectB.value, 1);
    paneA.replaceChildren(buildComparePane(themeA, "A · Left"));
    paneB.replaceChildren(buildComparePane(themeB, "B · Right"));
    if (
      !blendNameInput.value.trim() ||
      blendNameInput.dataset.autoName === "true"
    ) {
      blendNameInput.value = `${themeA.name} × ${themeB.name}`.slice(0, 40);
      blendNameInput.dataset.autoName = "true";
    }
    refreshBlendSwatches();
    const teleA = estimateThemeResourceTelemetry(themeA);
    const teleB = estimateThemeResourceTelemetry(themeB);
    const dnaA = inspectThemeDna(themeA);
    const dnaB = inspectThemeDna(themeB);
    const rows = [
      [
        "Template Tier",
        resolveTemplateTier(themeA).toUpperCase(),
        resolveTemplateTier(themeB).toUpperCase(),
      ],
      ["Category", themeA.group, themeB.group],
      [
        "Polarity",
        themeA.dark ? "🌙 Dark" : "☀️ Light",
        themeB.dark ? "🌙 Dark" : "☀️ Light",
      ],
      [
        "Surface Shader",
        themeA.backdropStyle ||
          themeA.preview?.backdrop ||
          (themeA.hasEffects ? "glass" : "solid"),
        themeB.backdropStyle ||
          themeB.preview?.backdrop ||
          (themeB.hasEffects ? "glass" : "solid"),
      ],
      [
        "Glow & Border",
        `${themeA.preview?.glow || "none"} / ${themeA.preview?.border || "solid"}`,
        `${themeB.preview?.glow || "none"} / ${themeB.preview?.border || "solid"}`,
      ],
      [
        "Live Canvas FX",
        themeA.atmosphere && themeA.atmosphere !== "none"
          ? `🌌 ${themeA.atmosphere}`
          : "None",
        themeB.atmosphere && themeB.atmosphere !== "none"
          ? `🌌 ${themeB.atmosphere}`
          : "None",
      ],
      [
        "Motion & UI FX",
        `${themeA.motion || (themeA.hasEffects ? "smooth" : "static")}${themeA.uiElementFx ? ` · ${themeA.uiElementFx}` : ""}`,
        `${themeB.motion || (themeB.hasEffects ? "smooth" : "static")}${themeB.uiElementFx ? ` · ${themeB.uiElementFx}` : ""}`,
      ],
    ];
    const telemetryFooterRows = [
      [
        "♿ WCAG Text & UI Contrast",
        `${dnaA.textContrast}:1 (${dnaA.wcagGrade}) · UI ${dnaA.uiContrast}:1 · ${dnaA.harmonyType}`,
        `${dnaB.textContrast}:1 (${dnaB.wcagGrade}) · UI ${dnaB.uiContrast}:1 · ${dnaB.harmonyType}`,
      ],
      [
        "📟 CPU / GPU Load",
        `CPU ${teleA.cpuPct.toFixed(1)}% · GPU ${teleA.gpuPct.toFixed(1)}% (${teleA.gradeLabel})`,
        `CPU ${teleB.cpuPct.toFixed(1)}% · GPU ${teleB.gpuPct.toFixed(1)}% (${teleB.gradeLabel})`,
      ],
      [
        "⚡ Power, VRAM & Pacing",
        `${teleA.watts.toFixed(1)} W · ${teleA.vramMb.toFixed(1)} MB · ${teleA.fps} FPS (${teleA.frameTimeMs}ms)`,
        `${teleB.watts.toFixed(1)} W · ${teleB.vramMb.toFixed(1)} MB · ${teleB.fps} FPS (${teleB.frameTimeMs}ms)`,
      ],
    ];
    specTable.replaceChildren(
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          h("th", {}, "Specification"),
          h("th", {}, `A: ${themeA.name}`),
          h("th", {}, `B: ${themeB.name}`),
        ),
      ),
      h(
        "tbody",
        {},
        ...rows.map(([label, valA, valB]) =>
          h(
            "tr",
            { class: valA !== valB ? "is-diff" : "" },
            h("td", { class: "spec-name" }, label),
            h("td", {}, valA),
            h("td", {}, valB),
          ),
        ),
      ),
      h(
        "tfoot",
        {},
        ...telemetryFooterRows.map(([label, valA, valB]) =>
          h(
            "tr",
            { class: valA !== valB ? "is-diff" : "" },
            h("td", { class: "spec-name" }, label),
            h("td", {}, valA),
            h("td", {}, valB),
          ),
        ),
      ),
    );
  };

  blendNameInput.addEventListener("input", () => {
    blendNameInput.dataset.autoName = "false";
  });
  selectA.addEventListener("change", renderComparison);
  selectB.addEventListener("change", renderComparison);
  renderComparison();

  const applySelected = async (key) => {
    await saveSettings({
      palette: key,
      recentPalettes: [
        key,
        ...(state.settings.recentPalettes ?? []).filter((k) => k !== key),
      ].slice(0, 12),
    });
    const name = await applyPalette(key);
    if (name) toast(`Theme: ${name}`);
  };

  const blenderSection = h(
    "div",
    {
      class: "theme-blender-bar",
      role: "region",
      "aria-label": "Live OKLab Theme Blender",
    },
    h(
      "div",
      { class: "theme-blender-head" },
      h("strong", {}, "🧬 Live OKLab Theme Blender (Crossfade A × B)"),
      blendRatioLabel,
    ),
    h(
      "div",
      { class: "theme-blender-controls" },
      blendSlider,
      blendSwatchPreview,
      blendNameInput,
      h(
        "button",
        {
          type: "button",
          class: "btn",
          "data-preview-blend": "true",
          title:
            "Live-preview the perceptually blended theme on the File Manager right now.",
          onclick: async () => {
            try {
              const payload = await computeBlendedPayload();
              const { theme } = await call("themes/preview", payload);
              paint(theme, "preview");
              toast(`Live previewing OKLab blend: ${payload.name}`, {
                kind: "info",
              });
            } catch (err) {
              toast(err?.message || "Could not preview blended theme.", {
                kind: "error",
              });
            }
          },
        },
        "👁️ Preview Blend",
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn primary",
          "data-save-blend": "true",
          title:
            "Save this OKLab blended hybrid as a new theme in My Themes and apply it.",
          onclick: async () => {
            try {
              const payload = await computeBlendedPayload();
              const { theme } = await call("themes/custom/save", payload);
              forgetThemeList();
              paint(theme, theme.key);
              await saveSettings({
                palette: theme.key,
                recentPalettes: [
                  theme.key,
                  ...(state.settings.recentPalettes ?? []).filter(
                    (k) => k !== theme.key,
                  ),
                ].slice(0, 12),
              });
              toast(`Saved blended theme "${theme.name}"!`, {
                kind: "success",
              });
              dlg.close("blend");
            } catch (err) {
              toast(err?.message || "Could not save blended theme.", {
                kind: "error",
              });
            }
          },
        },
        "💾 Save Blended Theme",
      ),
    ),
  );

  const grafterSection = h(
    "div",
    {
      class: "theme-blender-bar",
      "data-theme-dna-grafter": "true",
      role: "region",
      "aria-label": "Theme DNA & 1-Click Aspect Grafter",
    },
    h(
      "div",
      { class: "theme-blender-head" },
      h(
        "strong",
        {},
        "🧪 Theme DNA Aspect Grafter (Mix & Match Individual Layers from A or B)",
      ),
      h(
        "span",
        { class: "hint" },
        "Graft only Colors, 3D Folders, Icons, Atmosphere, or Typography without overwriting the rest of your look!",
      ),
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "◀ Graft from Left (A):"),
      ...THEME_GRAFT_ASPECTS.map((asp) =>
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-graft-a": asp.id,
            title: `${asp.desc} from Theme A`,
            onclick: async () => {
              await graftThemeAspect(selectA.value, asp.id);
            },
          },
          `${asp.label} (A)`,
        ),
      ),
    ),
    h(
      "div",
      { class: "theme-pill-row" },
      h("span", { class: "theme-pill-label" }, "▶ Graft from Right (B):"),
      ...THEME_GRAFT_ASPECTS.map((asp) =>
        h(
          "button",
          {
            type: "button",
            class: "theme-filter-pill",
            "data-graft-b": asp.id,
            title: `${asp.desc} from Theme B`,
            onclick: async () => {
              await graftThemeAspect(selectB.value, asp.id);
            },
          },
          `${asp.label} (B)`,
        ),
      ),
    ),
  );

  const dlg = openDialog({
    title: "Compare themes side-by-side",
    wide: true,
    body: [
      h(
        "div",
        { class: "theme-compare-controls" },
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "◀ Left Theme (A)"),
          selectA,
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            "data-swap-compare": "true",
            title: "Swap Left (A) and Right (B) themes",
            onclick: () => {
              const tmp = selectA.value;
              selectA.value = selectB.value;
              selectB.value = tmp;
              renderComparison();
            },
          },
          "⇄ Swap A / B",
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "Right Theme (B) ▶"),
          selectB,
        ),
      ),
      h(
        "div",
        { class: "theme-compare-stage-wrap" },
        stage,
        h(
          "label",
          { class: "theme-compare-slider-row" },
          h("span", { class: "hint" }, "Drag split-screen wipe slider:"),
          splitSlider,
        ),
      ),
      blenderSection,
      grafterSection,
      specTable,
      h(
        "div",
        { class: "theme-compare-actions" },
        h(
          "button",
          {
            type: "button",
            class: "btn",
            "data-apply-compare": "a",
            onclick: async () => {
              await applySelected(selectA.value);
              dlg.close("a");
            },
          },
          "Apply Left Theme (A)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            "data-apply-compare": "b",
            onclick: async () => {
              await applySelected(selectB.value);
              dlg.close("b");
            },
          },
          "Apply Right Theme (B)",
        ),
      ),
    ],
    buttons: [{ label: "Close", primary: true, value: "close" }],
    initialFocus: selectA,
  });
  return dlg.result;
}

/** Dialog to configure automatic Day (Light) and Night (Dark) themes, 4-Stage Solar Cycle Schedule, and Ambient Auto-Rotation Playlist. */
export async function showDayNightPairDialog(existingThemes) {
  let themes = existingThemes;
  if (!themes) {
    try {
      themes = await themeList();
    } catch (err) {
      toast(err?.message || "The themes couldn't be loaded.", {
        kind: "error",
      });
      return;
    }
  }
  const lightThemes = themes.filter((t) => !t.dark);
  const darkThemes = themes.filter((t) => t.dark);
  const lightSelect = h(
    "select",
    { class: "prop-input", "aria-label": "Daytime (Light) theme" },
    h("option", { value: "" }, "Standard light"),
    ...lightThemes.map((t) => h("option", { value: t.key }, t.name)),
  );
  const darkSelect = h(
    "select",
    { class: "prop-input", "aria-label": "Nighttime (Dark) theme" },
    h("option", { value: "" }, "Standard dark"),
    ...darkThemes.map((t) => h("option", { value: t.key }, t.name)),
  );
  lightSelect.value = state.settings?.preferredLightPalette || "";
  darkSelect.value = state.settings?.preferredDarkPalette || "";

  const makeSolarSelect = (stage, label, defaultLabel) => {
    const sel = h(
      "select",
      { class: "prop-input", "aria-label": label, "data-solar-stage": stage },
      h("option", { value: "" }, defaultLabel),
      ...themes.map((t) =>
        h(
          "option",
          { value: t.key },
          `${t.name} (${t.dark ? "Dark" : "Light"})`,
        ),
      ),
    );
    return sel;
  };
  const solarEnabled = h("input", {
    type: "checkbox",
    "data-solar-enabled": "true",
    "aria-label": "Enable 4-stage Solar Cycle clock schedule",
  });
  solarEnabled.checked = Boolean(state.settings?.solarScheduleEnabled);
  const dawnSelect = makeSolarSelect(
    "dawn",
    "Dawn (05:00 – 08:59) theme",
    "Follow Daytime (Light) theme",
  );
  const daySelect = makeSolarSelect(
    "day",
    "Solar Day (09:00 – 16:59) theme",
    "Follow Daytime (Light) theme",
  );
  const duskSelect = makeSolarSelect(
    "dusk",
    "Golden Dusk (17:00 – 20:59) theme",
    "Follow Nighttime (Dark) theme",
  );
  const nightSelect = makeSolarSelect(
    "night",
    "Deep Midnight (21:00 – 04:59) theme",
    "Follow Nighttime (Dark) theme",
  );
  dawnSelect.value = state.settings?.solarDawnPalette || "";
  daySelect.value = state.settings?.solarDayPalette || "";
  duskSelect.value = state.settings?.solarDuskPalette || "";
  nightSelect.value = state.settings?.solarNightPalette || "";

  const pickValidKey = (candidates, fallbackPool) => {
    for (const c of candidates) {
      if (themes.some((t) => t.key === c)) return c;
    }
    return fallbackPool[0]?.key || "";
  };

  const presetBtn = h(
    "button",
    {
      type: "button",
      class: "btn",
      "data-solar-preset": "scifi",
      title:
        "Automatically populate Dawn, Solar Day, Golden Dusk, and Deep Midnight with curated themes.",
      onclick: () => {
        solarEnabled.checked = true;
        dawnSelect.value = pickValidKey(
          [
            "van_de_graaff_day",
            "sakura_glass",
            "liquid_metal_light",
            "catppuccin_latte",
          ],
          lightThemes,
        );
        daySelect.value = pickValidKey(
          [
            "cern_control_day",
            "liquid_metal_light",
            "daylight_hud",
            "github_light",
          ],
          lightThemes,
        );
        duskSelect.value = pickValidKey(
          ["tokamak_fusion", "dyson_megastructure", "dracula", "nord"],
          darkThemes,
        );
        nightSelect.value = pickValidKey(
          ["tesla_coil_plasma", "hawking_horizon", "m4_space_black", "nord"],
          darkThemes,
        );
      },
    },
    "✨ Auto-Fill Sci-Fi Solar Cycle",
  );

  // Ambient Playlist & Auto-Rotation controls
  const playlistEnabled = h("input", {
    type: "checkbox",
    "data-playlist-enabled": "true",
    "aria-label": "Enable Ambient Playlist auto-rotation",
  });
  playlistEnabled.checked = Boolean(state.settings?.ambientPlaylistEnabled);
  const playlistInterval = h(
    "select",
    {
      class: "prop-input",
      "data-playlist-interval": "true",
      "aria-label": "Playlist rotation interval",
    },
    h("option", { value: "1" }, "Every 1 minute"),
    h("option", { value: "5" }, "Every 5 minutes"),
    h("option", { value: "15" }, "Every 15 minutes"),
    h("option", { value: "30" }, "Every 30 minutes"),
    h("option", { value: "60" }, "Every 60 minutes"),
  );
  playlistInterval.value = String(
    state.settings?.ambientPlaylistIntervalMin || 15,
  );
  const playlistTarget = h(
    "select",
    {
      class: "prop-input",
      "data-playlist-target": "true",
      "aria-label": "Playlist rotation target",
    },
    h("option", { value: "both" }, "Themes + Atmosphere FX"),
    h("option", { value: "themes" }, "Themes only"),
    h("option", { value: "atmosphere" }, "Atmosphere FX only"),
  );
  playlistTarget.value = state.settings?.ambientPlaylistTarget || "both";
  const playlistPool = h(
    "select",
    {
      class: "prop-input",
      "data-playlist-pool": "true",
      "aria-label": "Playlist rotation pool",
    },
    h("option", { value: "favorites" }, "★ Favorites & Saved Presets"),
    h("option", { value: "ultra" }, "🚀 Ultra & Storm Tier Showcase"),
    h("option", { value: "presets" }, "💾 Saved Atmosphere Presets"),
    h("option", { value: "all" }, "All Themes & Effects"),
  );
  playlistPool.value = state.settings?.ambientPlaylistPool || "favorites";

  const stepNowBtn = h(
    "button",
    {
      type: "button",
      class: "btn",
      "data-playlist-step-now": "true",
      title:
        "Advance the Ambient Playlist immediately to preview the next theme/effect in the rotation.",
      onclick: async () => {
        if (state.settings) {
          state.settings.ambientPlaylistTarget = playlistTarget.value;
          state.settings.ambientPlaylistPool = playlistPool.value;
        }
        await stepAmbientPlaylist();
        toast("Advanced Ambient Playlist to next item.", { kind: "info" });
      },
    },
    "⏭️ Step Playlist Now",
  );

  const body = [
    h(
      "p",
      { class: "hint" },
      'Pick a Light theme for daytime and a Dark theme for nighttime. When "Follow my computer" is active, the File Manager switches between your pair automatically.',
    ),
    h(
      "div",
      { class: "theme-daynight-grid" },
      h(
        "label",
        { class: "field" },
        h("span", { class: "field-label" }, "☀️ Daytime (Light) theme"),
        lightSelect,
      ),
      h(
        "label",
        { class: "field" },
        h("span", { class: "field-label" }, "🌙 Nighttime (Dark) theme"),
        darkSelect,
      ),
    ),
    h(
      "div",
      { class: "theme-solar-section" },
      h(
        "div",
        { class: "theme-solar-header" },
        h(
          "label",
          { class: "theme-solar-toggle" },
          solarEnabled,
          h(
            "span",
            {},
            "🕰️ Enable 4-Stage Solar Cycle Schedule (Dawn / Day / Dusk / Midnight)",
          ),
        ),
        presetBtn,
      ),
      h(
        "div",
        { class: "theme-solar-grid" },
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "🌅 Dawn (05:00 – 08:59)"),
          dawnSelect,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "☀️ Solar Day (09:00 – 16:59)"),
          daySelect,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "🌆 Golden Dusk (17:00 – 20:59)"),
          duskSelect,
        ),
        h(
          "label",
          { class: "field" },
          h(
            "span",
            { class: "field-label" },
            "🌌 Deep Midnight (21:00 – 04:59)",
          ),
          nightSelect,
        ),
      ),
    ),
    h(
      "div",
      { class: "theme-solar-section" },
      h(
        "div",
        { class: "theme-solar-header" },
        h(
          "label",
          { class: "theme-solar-toggle" },
          playlistEnabled,
          h("span", {}, "📻 Enable Ambient Playlist Auto-Rotation"),
        ),
        stepNowBtn,
      ),
      h(
        "div",
        { class: "theme-solar-grid" },
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "⏱️ Rotation Interval"),
          playlistInterval,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "🎯 Rotate Target"),
          playlistTarget,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "🎵 Playlist Pool"),
          playlistPool,
        ),
      ),
    ),
  ];
  const answer = await openDialog({
    title: "Day / Night, Solar Schedule & Ambient Playlist",
    body,
    buttons: [
      { label: "Cancel", value: "cancel" },
      { label: "Clear pair", value: "clear" },
      { label: "Save Schedule & Playlist", value: "save", primary: true },
    ],
    initialFocus: lightSelect,
  }).result;
  if (answer === "clear") {
    await saveSettings({
      preferredLightPalette: "",
      preferredDarkPalette: "",
      solarScheduleEnabled: false,
      solarDawnPalette: "",
      solarDayPalette: "",
      solarDuskPalette: "",
      solarNightPalette: "",
      ambientPlaylistEnabled: false,
    });
    syncAmbientPlaylistTimer();
    await applyPalette(state.settings?.palette || "");
    toast(
      "Day / Night theme pair, Solar Cycle, and Ambient Playlist cleared.",
      { kind: "info" },
    );
  } else if (answer === "save") {
    const light = lightSelect.value;
    const dark = darkSelect.value;
    await saveSettings({
      theme: "auto",
      palette: "",
      preferredLightPalette: light,
      preferredDarkPalette: dark,
      solarScheduleEnabled: Boolean(solarEnabled.checked),
      solarDawnPalette: dawnSelect.value,
      solarDayPalette: daySelect.value,
      solarDuskPalette: duskSelect.value,
      solarNightPalette: nightSelect.value,
      ambientPlaylistEnabled: Boolean(playlistEnabled.checked),
      ambientPlaylistIntervalMin: Number(playlistInterval.value) || 15,
      ambientPlaylistTarget: playlistTarget.value,
      ambientPlaylistPool: playlistPool.value,
    });
    syncAmbientPlaylistTimer();
    await applyPalette("");
    toast(
      playlistEnabled.checked
        ? "Ambient Playlist & Schedule active."
        : solarEnabled.checked
          ? "4-Stage Solar Cycle schedule active."
          : "Day / Night theme pair active — following your computer's light and dark schedule.",
      { kind: "success" },
    );
  }
}

/**
 * Helper to save any exported theme text or code directly as a file in the currently open folder
 * (with automatic fallback to the user's home directory and pane refresh).
 * @param {{ filename?: string, content?: string, folder?: string }} [opts]
 */
export async function saveThemeFileToFolder({
  filename,
  content,
  folder = "",
} = {}) {
  const targetFolder = folder || state.left?.path || state.home || "";
  try {
    const res = await call("themes/custom/save-file", {
      folder: targetFolder,
      filename,
      content,
    });
    void refresh();
    toast(`Saved theme file "${res.name}" to ${res.path}`, { kind: "success" });
    return res;
  } catch (err) {
    toast(err?.message || "Could not save theme file to folder.", {
      kind: "error",
    });
    return null;
  }
}

/**
 * Helper to trigger a browser file download of a theme file (.theme.json, .ccfm.txt, .theme.css).
 */

export async function showThemeShareDialog(initialKey = "", existingThemes) {
  let themes = existingThemes;
  if (!themes) {
    try {
      themes = await themeList();
    } catch (err) {
      toast(err?.message || "The themes couldn't be loaded.", {
        kind: "error",
      });
      return;
    }
  }
  if (!themes?.length) return;
  const startKey =
    initialKey && themes.some((t) => t.key === initialKey)
      ? initialKey
      : state.settings?.palette &&
          themes.some((t) => t.key === state.settings.palette)
        ? state.settings.palette
        : themes[0].key;

  const themeSelect = h(
    "select",
    {
      class: "prop-input",
      "aria-label": "Select premade or custom theme to share",
      "data-share-theme-select": "true",
    },
    ...GROUP_ORDER.map((grp) => {
      const inGrp = themes.filter((t) => t.group === grp);
      return inGrp.length
        ? h(
            "optgroup",
            { label: grp },
            ...inGrp.map((t) =>
              h("option", { value: t.key }, `${t.name} (${t.key})`),
            ),
          )
        : null;
    }).filter(Boolean),
  );
  themeSelect.value = startKey;

  const exportBox = h("textarea", {
    class: "prop-input theme-export",
    readonly: true,
    rows: "7",
    "data-share-export-box": "true",
    "aria-label": "Shareable theme code or JSON",
    onclick: () => exportBox.select?.(),
  });

  let activeFormat = "code"; // "code" | "json" | "css" | "pack-weather" | "pack-nostalgia" | "pack-favs"
  const formatButtons = [];
  const makeFmtBtn = (id, label, title) => {
    const b = h(
      "button",
      {
        type: "button",
        class: "btn theme-export-tab",
        "data-share-format": id,
        "aria-pressed": String(id === activeFormat),
        title,
        onclick: () => {
          activeFormat = id;
          for (const btn of formatButtons)
            btn.setAttribute("aria-pressed", String(btn === b));
          void refreshExport();
        },
      },
      label,
    );
    formatButtons.push(b);
    return b;
  };

  const tabs = h(
    "div",
    { class: "theme-export-tabs" },
    makeFmtBtn(
      "code",
      "🔑 1-Line Share Code (CCFM-THEME-v1)",
      "Compact 1-line share code for Discord, Slack, GitHub, or messages",
    ),
    makeFmtBtn(
      "json",
      "📄 Portable Theme JSON",
      "Full human-readable JSON that can be edited or hacked before importing",
    ),
    makeFmtBtn(
      "css",
      "🎨 Standalone CSS (:root)",
      "Ready-to-use CSS variables & custom shader rules (round-trip importable!)",
    ),
    makeFmtBtn(
      "pack-weather",
      "🌪️ Weather & Storm Pack",
      "Shareable bundle of extreme Weather, Tornado, Hurricane, Fire & Slime themes",
    ),
    makeFmtBtn(
      "pack-nostalgia",
      "🐧 Linux & Retro OS Pack",
      "Shareable bundle of nostalgic Linux, BeOS, Solaris CDE, Amiga, OS/2 & Win95 themes",
    ),
    makeFmtBtn(
      "pack-favs",
      "★ Favorites & Custom Pack",
      "Shareable bundle of all your pinned Favorite themes and My Themes",
    ),
  );

  function suggestedExportFilename() {
    const selectedKey = themeSelect.value || themes[0].key;
    const found = themes.find((t) => t.key === selectedKey);
    const slug =
      String(found?.name || selectedKey || "codecaine-theme")
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "codecaine-theme";
    if (activeFormat === "css") return `${slug}.theme.css`;
    if (activeFormat === "code") return `${slug}.ccfm.txt`;
    if (activeFormat.startsWith("pack-"))
      return `${activeFormat}.theme-pack.json`;
    return `${slug}.theme.json`;
  }

  async function refreshExport() {
    const selectedKey = themeSelect.value || themes[0].key;
    try {
      if (activeFormat === "code" || activeFormat === "json") {
        const res = await call("themes/custom/export", { key: selectedKey });
        exportBox.value = activeFormat === "code" ? res.shareCode : res.text;
      } else if (activeFormat === "css") {
        const res = await call("themes/custom/export-css", {
          key: selectedKey,
        });
        exportBox.value = res.css;
      } else if (activeFormat === "pack-weather") {
        const keys = [
          "ef5_debris_tornado",
          "inferno_fire_folders",
          "toxic_slime_ooze",
          "urban_street_cyclone",
          "autumn_noreaster_gale",
          "supercell_emerald_vortex",
          "category_5_eyewall",
          "cryo_icicle_blizzard",
        ].filter((k) => themes.some((t) => t.key === k));
        const res = await call("themes/custom/export-pack", { keys });
        exportBox.value = res.shareCode;
      } else if (activeFormat === "pack-nostalgia") {
        const keys = themes
          .filter(
            (t) =>
              t.group === "Linux" ||
              t.group === "Rare and beloved systems" ||
              t.key === "win95" ||
              t.key === "dracula",
          )
          .slice(0, 12)
          .map((t) => t.key);
        const res = await call("themes/custom/export-pack", { keys });
        exportBox.value = res.shareCode;
      } else if (activeFormat === "pack-favs") {
        const customKeys = themes
          .filter((t) => t.group === "My themes")
          .map((t) => t.key);
        const favs = favoriteKeys();
        const combined = [
          ...new Set([...customKeys, ...favs, selectedKey]),
        ].slice(0, 25);
        const res = await call("themes/custom/export-pack", { keys: combined });
        exportBox.value = res.shareCode;
      }
    } catch (err) {
      exportBox.value = err?.message || "Could not generate share code.";
    }
  }

  themeSelect.addEventListener("change", () => {
    void refreshExport();
  });
  await refreshExport();

  const importBox = h("textarea", {
    class: "prop-input theme-export",
    rows: "5",
    "data-share-import-box": "true",
    "aria-label":
      "Paste shared CCFM-THEME-v1 codes, CCFM-PACK-v1 codes, CSS, or theme JSON",
    placeholder:
      "Paste any CCFM-THEME-v1:... code, CCFM-PACK-v1:... pack, Theme JSON, or :root CSS here — or drop a .json/.ccfm/.css file anywhere on this window!",
  });

  const fileInput = h("input", {
    type: "file",
    multiple: true,
    accept: ".json,.txt,.ccfm,.css,application/json,text/plain,text/css",
    "data-share-import-file-input": "true",
    style: "display:none",
  });
  fileInput.addEventListener("change", async () => {
    const files = [...(fileInput.files ?? [])];
    if (!files.length) return;
    try {
      const contents = await Promise.all(files.map((f) => f.text()));
      const merged = [importBox.value.trim(), ...contents.map((c) => c.trim())]
        .filter(Boolean)
        .join("\n");
      importBox.value = merged;
      const out = await runBulkThemeImportFlow(merged, {
        applyFirst: true,
        forcePrompt: false,
      });
      if (out?.completed) dlg.close("imported");
    } catch {
      toast("Could not read one of the selected theme files.", {
        kind: "error",
      });
    }
  });

  const copyBtn = h(
    "button",
    {
      type: "button",
      class: "btn primary",
      "data-share-copy-btn": "true",
      onclick: async () => {
        const ok = await copyToClipboard(exportBox.value);
        if (ok) {
          flashCopied(copyBtn, "✓ Copied!");
          toast("Copied share code / theme text to clipboard!", {
            kind: "success",
          });
        } else {
          exportBox.focus();
          exportBox.select?.();
          toast("Select the text and copy it manually.", { kind: "info" });
        }
      },
    },
    "📋 Copy Share Code / Text",
  );

  const saveFolderBtn = h(
    "button",
    {
      type: "button",
      class: "btn",
      "data-share-save-folder-btn": "true",
      title:
        "Save this theme directly as a file in your currently open File Manager folder",
      onclick: async () => {
        let content = exportBox.value;
        let filename = suggestedExportFilename();
        if (activeFormat === "code") {
          try {
            const selectedKey = themeSelect.value || themes[0].key;
            const res = await call("themes/custom/export", {
              key: selectedKey,
            });
            content = res.text;
            filename = filename.replace(/\.ccfm\.txt$/, ".theme.json");
          } catch {
            /* keep share code */
          }
        }
        const saved = await saveThemeFileToFolder({ filename, content });
        if (saved) flashCopied(saveFolderBtn, "✓ Saved to Folder!");
      },
    },
    "💾 Save File to Folder",
  );

  const downloadBtn = h(
    "button",
    {
      type: "button",
      class: "btn",
      "data-share-download-btn": "true",
      title: "Download this theme as a standalone file",
      onclick: () => {
        downloadThemeFileInBrowser(suggestedExportFilename(), exportBox.value);
        flashCopied(downloadBtn, "✓ Downloaded!");
      },
    },
    "⬇️ Download File",
  );

  const geminiPromptInput = h("input", {
    type: "text",
    class: "prop-input",
    "data-gemini-theme-prompt": "true",
    "aria-label":
      "Describe the theme you want Google Gemini to create or customize",
    value:
      "Halloween Jack-O'-Lantern & Polar Aurora Borealis 6K XDR mashup with 120Hz 3D spinning folders",
    placeholder:
      "e.g., Halloween Jack-O'-Lantern & Polar Aurora mashup with 120Hz 3D spinning folders…",
  });
  const geminiTierSelect = h(
    "select",
    {
      class: "prop-input",
      "data-gemini-theme-tier": "true",
      "aria-label":
        "Target system hardware tier for Google Gemini theme generation",
      style: "max-width:250px",
    },
    h(
      "option",
      { value: "ultra" },
      "🔴 Ultra Flagship (120Hz 6K XDR · M4 Ultra)",
    ),
    h("option", { value: "high" }, "🟠 High-Spec (60–120Hz · Dual Shaders)"),
    h("option", { value: "medium" }, "🟡 Medium Balanced (60fps · 1-Layer FX)"),
    h(
      "option",
      { value: "low" },
      "🟢 Low-End Featherweight (0% GPU · Zero Blur)",
    ),
  );

  function synthesizeGeminiThemeFromPrompt(promptText, tierValue) {
    const p = String(promptText || "").toLowerCase();
    const isLight = /\b(light|daylight|paper|e-ink|glacier day|white)\b/.test(
      p,
    );
    const isHalloween =
      /\b(halloween|pumpkin|jack-o|october|spooky|witch|ember)\b/.test(p);
    const isPolar =
      /\b(polar|aurora|ice|glacier|cryo|arctic|frost|snow)\b/.test(p);
    const isFire = /\b(fire|hellfire|inferno|compiz|lava|flame)\b/.test(p);
    const isGold = /\b(gold|sapphire|luxury|rolex|swiss|24k)\b/.test(p);

    const colors = isLight
      ? {
          background: "#f2f8ff",
          text: "#071b2f",
          accent: isHalloween ? "#d95f02" : "#0066cc",
          secondary: "#0097a7",
          card: "#ffffff",
          border: "#b8d8f8",
          danger: "#c62828",
          warning: "#ef6c00",
          success: "#00796b",
          info: "#0277bd",
        }
      : isHalloween && isPolar
        ? {
            background: "#080b18",
            text: "#fff6ec",
            accent: "#ff7700",
            secondary: "#64ffda",
            card: "#11172b",
            border: "#2d3b66",
            danger: "#ff3d00",
            warning: "#ffab00",
            success: "#64ffda",
            info: "#80d8ff",
          }
        : isHalloween
          ? {
              background: "#0d0614",
              text: "#fff4e6",
              accent: "#ff6d00",
              secondary: "#b388ff",
              card: "#170b24",
              border: "#3b1d54",
              danger: "#ff3d00",
              warning: "#ffab00",
              success: "#00e676",
              info: "#b388ff",
            }
          : isPolar
            ? {
                background: "#050d17",
                text: "#eef9ff",
                accent: "#64ffda",
                secondary: "#80d8ff",
                card: "#0a1829",
                border: "#1c3b5e",
                danger: "#ff6e7f",
                warning: "#ffd740",
                success: "#64ffda",
                info: "#80d8ff",
              }
            : isFire
              ? {
                  background: "#120603",
                  text: "#fff5eb",
                  accent: "#ff5722",
                  secondary: "#ffd54f",
                  card: "#1f0b05",
                  border: "#5c220e",
                  danger: "#ff1744",
                  warning: "#ffd54f",
                  success: "#69f0ae",
                  info: "#ff9100",
                }
              : isGold
                ? {
                    background: "#070912",
                    text: "#fffbf0",
                    accent: "#ffd54f",
                    secondary: "#64b5f6",
                    card: "#0f1324",
                    border: "#3d351e",
                    danger: "#ff5252",
                    warning: "#ffd54f",
                    success: "#69f0ae",
                    info: "#64b5f6",
                  }
                : {
                    background: "#080c16",
                    text: "#f0f7ff",
                    accent: "#38bdf8",
                    secondary: "#a855f7",
                    card: "#11192c",
                    border: "#28395c",
                    danger: "#f43f5e",
                    warning: "#fbbf24",
                    success: "#10b981",
                    info: "#38bdf8",
                  };

    const tierCfg =
      tierValue === "low"
        ? {
            blur: 0,
            glass: 0,
            glowIntensity: 0.25,
            motion: "zero",
            atmo: "none",
            anim: "off",
          }
        : tierValue === "medium"
          ? {
              blur: 12,
              glass: 0.52,
              glowIntensity: 0.65,
              motion: "spring",
              atmo: isHalloween
                ? "autumn_leaves"
                : isPolar
                  ? "snow"
                  : "cinema_bokeh",
              anim: "spring_pop_3d",
            }
          : tierValue === "high"
            ? {
                blur: 22,
                glass: 0.66,
                glowIntensity: 0.85,
                motion: "spring",
                atmo: isHalloween
                  ? "autumn_leaves+embers"
                  : isPolar
                    ? "snow+aurora"
                    : "aurora+cinema_bokeh",
                anim: "orbital_halo_spin",
              }
            : {
                blur: 28,
                glass: 0.74,
                glowIntensity: 1,
                motion: "spring",
                atmo:
                  isHalloween && isPolar
                    ? "autumn_leaves+embers+aurora_australis"
                    : isHalloween
                      ? "autumn_leaves+embers+fireflies"
                      : isPolar
                        ? "blizzard+aurora_australis"
                        : isFire
                          ? "dragon_forge+embers+solar_flare"
                          : "m4_raytrace_prism+cinema_bokeh",
                anim: "folder_3d_spin_turntable",
              };

    const cleanTitle =
      String(promptText || "Gemini Custom Studio")
        .replace(/[^a-zA-Z0-9 '-]+/g, " ")
        .trim()
        .slice(0, 26)
        .trim() || "Gemini Custom";
    const tierSuffix =
      tierValue === "ultra"
        ? "6K Ultra"
        : tierValue === "high"
          ? "High"
          : tierValue === "medium"
            ? "60fps"
            : "Lite";
    const themeName = `${cleanTitle} ${tierSuffix}`.slice(0, 40);

    return {
      format: "bun-rad-studio-file-manager-theme",
      version: 1,
      name: themeName,
      dark: !isLight,
      base: "Google Gemini AI Studio",
      colors,
      fx: {
        glow: isHalloween || isFire ? "ember" : isPolar ? "aurora" : "bloom",
        glowColor: colors.accent,
        glowColor2: colors.secondary,
        blur: tierCfg.blur,
        glass: tierCfg.glass,
        glowIntensity: tierCfg.glowIntensity,
        borderOpacity: 0.34,
        grain: tierValue === "low" ? "none" : "subtle",
        scanlines: "none",
        radius: "squircle",
        border: tierValue === "low" ? "flat" : "iridescent",
        motion: tierCfg.motion,
        sheen: tierValue !== "low",
        noise: tierValue === "ultra",
        chromatic: false,
        ambient: tierValue !== "low",
        atmosphere: tierCfg.atmo,
        backdropStyle: tierValue === "low" ? "matte" : "liquid",
        cursorEffect: tierValue === "low" ? "none" : "spotlight",
        vignette: tierValue === "low" ? "none" : "cinema",
        saturation: tierValue === "low" ? 1.15 : 1.5,
        uiElementFx: isHalloween
          ? "holiday_festive_glow"
          : isPolar
            ? "cryo_frost"
            : isFire
              ? "fire_folders"
              : isGold
                ? "swiss_sapphire_chronograph"
                : "xdr_titanium_folders",
        iconPackStyle: isHalloween
          ? "us_holidays_festive"
          : isPolar
            ? "aurora_nordic_ice"
            : isFire
              ? "inferno_burn"
              : isGold
                ? "royal_24k_gold_obsidian"
                : "pro_studio_xdr",
        fontProfile: "humanist_hig",
        cornerProfile: "squircle_hig",
        iconGlow: tierValue === "low" ? "off" : "xdr_specular",
        iconAnimation: tierCfg.anim,
        prismEdge: tierValue !== "low",
        innerGlow: tierValue !== "low",
        frostedRim: tierValue !== "low",
      },
    };
  }

  function buildGeminiMasterPromptText() {
    const tierValue = geminiTierSelect.value || "ultra";
    const userGoal =
      geminiPromptInput.value.trim() ||
      "Create a high-contrast 6K XDR Ultra theme with 3D spinning folders";
    return [
      "You are a Master UI/UX Theme Architect for the Codecaine File Manager.",
      `Target Hardware Tier: ${tierValue.toUpperCase()} (${tierValue === "low" ? "blur: 0, glass: 0, atmosphere: 'none', iconAnimation: 'off'" : tierValue === "medium" ? "blur: 12, glass: 0.5, 1 atmosphere layer" : tierValue === "high" ? "blur: 22, glass: 0.66, 2 atmosphere layers" : "blur: 28-32, glass: 0.74, 3 atmosphere layers, 120Hz 3D iconAnimation"}).`,
      `User Request: "${userGoal}"`,
      "",
      "Return ONLY valid JSON matching this schema (name <= 40 chars, WCAG AA/AAA contrast >= 7:1 between background/card and text):",
      JSON.stringify(
        synthesizeGeminiThemeFromPrompt(userGoal, tierValue),
        null,
        2,
      ),
    ].join("\n");
  }

  const dlg = openDialog({
    title: "Share, Export & Import Themes (1-Click Copy, Save File, or Paste)",
    wide: true,
    body: [
      h(
        "p",
        { class: "hint" },
        "Share any premade theme, custom theme, or bundle pack in 1 click: copy the Share Code, save a `.theme.json` file straight to your current folder, or paste / drag-and-drop any theme code, JSON, or CSS below!",
      ),
      h(
        "div",
        {
          class: "theme-compare-controls",
          style: "flex-wrap:wrap;gap:0.45rem",
        },
        h(
          "label",
          { class: "field", style: "flex:1;min-width:220px" },
          h(
            "span",
            { class: "field-label" },
            "📤 Choose any Premade or Custom Theme to Share / Export",
          ),
          themeSelect,
        ),
        copyBtn,
        saveFolderBtn,
        downloadBtn,
        h(
          "button",
          {
            type: "button",
            class: "btn",
            "data-share-export-poster": "true",
            title:
              "Download a 1920×1080 vector SVG Theme Poster Card with 3D folder specimens, AAA Studio Score, and 1-line Share Code",
            onclick: async (e) => {
              const btn = e.currentTarget;
              const selectedKey = themeSelect.value || themes[0]?.key || "";
              const selectedTheme =
                themes.find((t) => t.key === selectedKey) || null;
              const out = await downloadThemePosterCard({
                key: selectedKey,
                theme: selectedTheme,
                shareCode: activeFormat === "code" ? exportBox.value : "",
              });
              flashCopied(btn, "✓ Poster Exported!");
              toast(
                `📸 Exported 1920×1080 Theme Poster Card: ${out.filename}`,
                { kind: "success" },
              );
            },
          },
          "📸 Download Theme Poster Card (.svg)",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            "data-share-hack-selected": "true",
            title:
              "Clone this premade or custom theme into the Theme Editor & Hacker Studio so you can personalize every color, shader, token, and CSS rule.",
            onclick: () => {
              const k = themeSelect.value;
              dlg.close("hack");
              activePickerDialog?.close();
              emit("theme-editor", { from: k });
            },
          },
          "🛠️ Clone & Hack This Theme…",
        ),
      ),
      tabs,
      exportBox,
      h("hr", {
        style: "border:0;border-top:1px solid var(--border);margin:0.75rem 0",
      }),
      h(
        "div",
        {
          class: "theme-compare-controls",
          style:
            "flex-wrap:wrap;gap:0.45rem;align-items:flex-end;margin-bottom:0.55rem",
        },
        h(
          "label",
          { class: "field", style: "flex:1;min-width:260px" },
          h(
            "span",
            { class: "field-label" },
            "🤖 Google Gemini AI Theme Customizer & Prompt Studio (Low · Medium · High · Ultra)",
          ),
          geminiPromptInput,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "System Hardware Tier"),
          geminiTierSelect,
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn primary",
            "data-gemini-generate-btn": "true",
            title:
              "Synthesize a custom theme from your prompt for the selected hardware tier (Low, Medium, High, Ultra) and load it into the import box",
            onclick: async (e) => {
              const btn = e.currentTarget;
              const generated = synthesizeGeminiThemeFromPrompt(
                geminiPromptInput.value,
                geminiTierSelect.value,
              );
              importBox.value = JSON.stringify(generated, null, 2);
              flashCopied(btn, "✨ Synthesized!");
              toast(
                `✨ Google Gemini synthesized "${generated.name}" (${geminiTierSelect.value.toUpperCase()} tier) — click Import or Inspect below!`,
                { kind: "success" },
              );
            },
          },
          "✨ Generate with Gemini AI",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            "data-gemini-copy-prompt-btn": "true",
            title:
              "Copy a complete schema-aware Google Gemini LLM prompt so you can customize this theme in gemini.google.com and paste the JSON reply back with ⌘V",
            onclick: async (e) => {
              const btn = e.currentTarget;
              const promptStr = buildGeminiMasterPromptText();
              await copyToClipboard(promptStr);
              importBox.value = JSON.stringify(
                synthesizeGeminiThemeFromPrompt(
                  geminiPromptInput.value,
                  geminiTierSelect.value,
                ),
                null,
                2,
              );
              flashCopied(btn, "✓ Gemini Prompt Copied!");
              toast(
                "📋 Copied Master Prompt for Google Gemini Chat (gemini.google.com) — paste Gemini's JSON response here!",
                { kind: "success" },
              );
            },
          },
          "📋 Copy Prompt for Gemini Chat",
        ),
      ),
      h(
        "div",
        {
          class: "theme-compare-controls",
          style:
            "justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.45rem",
        },
        h(
          "h3",
          { style: "margin:0;font-size:13px" },
          "📥 Import Theme Code, JSON, CSS, or Folder (Single & Bulk Import)",
        ),
        h(
          "div",
          {
            style: "display:flex;gap:0.4rem;align-items:center;flex-wrap:wrap",
          },
          fileInput,
          h(
            "button",
            {
              type: "button",
              class: "btn primary",
              "data-share-paste-clipboard-btn": "true",
              title:
                "Read theme share codes, JSON, or CSS directly from your system clipboard and import immediately.",
              onclick: async () => {
                const clip = (await readFromClipboard())?.trim();
                if (clip) {
                  importBox.value = clip;
                  const out = await runBulkThemeImportFlow(clip, {
                    applyFirst: true,
                    forcePrompt: false,
                  });
                  if (out?.completed) dlg.close("imported");
                  return;
                }
                importBox.focus();
                toast(
                  "Press ⌘V / Ctrl+V in the box below to paste your theme code.",
                  { kind: "info" },
                );
              },
            },
            "📋 Paste & Import from Clipboard",
          ),
          h(
            "button",
            {
              type: "button",
              class: "btn",
              "data-share-import-files-btn": "true",
              title:
                "Select one or more .json / .txt / .ccfm / .css theme files from your computer to import immediately.",
              onclick: () => fileInput.click(),
            },
            "📂 Load Theme File(s)…",
          ),
          h(
            "button",
            {
              type: "button",
              class: "btn",
              "data-share-import-current-folder-btn": "true",
              title:
                "Bulk-import all .json, .ccfm.txt, and .theme.css files from the currently open File Manager folder (e.g. custom_themes/).",
              onclick: async () => {
                let dir = currentPath();
                try {
                  let listed = await call("list", {
                    path: dir,
                    showHidden: false,
                  });
                  const isThemeEntry = (e) =>
                    !e.isDir &&
                    /\.(?:theme\.json|ccfm\.txt|theme\.css|json|ccfm)$/i.test(
                      e.name,
                    ) &&
                    !/^(?:readme|package|tsconfig|manifest)/i.test(e.name);
                  const entryRank = (e) => {
                    const n = String(e.name || "").toLowerCase();
                    if (/^(?:master|pack|us_holidays)/i.test(n)) return 2;
                    if (/\.json$/i.test(n)) return 0;
                    return 1;
                  };
                  const sortThemeEntries = (arr) =>
                    arr
                      .filter(isThemeEntry)
                      .sort(
                        (a, b) =>
                          entryRank(a) - entryRank(b) ||
                          String(a.name || "").localeCompare(
                            String(b.name || ""),
                          ),
                      );
                  let themeEntries = sortThemeEntries(listed?.entries || []);
                  if (!themeEntries.length) {
                    const subFolder = (listed?.entries || []).find(
                      (e) => e.isDir && /^custom[_-]?themes$/i.test(e.name),
                    );
                    if (subFolder?.path) {
                      dir = subFolder.path;
                      listed = await call("list", {
                        path: dir,
                        showHidden: false,
                      });
                      themeEntries = sortThemeEntries(listed?.entries || []);
                    }
                  }
                  if (!themeEntries.length) {
                    toast(
                      "No .json or .ccfm theme files found in the current folder.",
                      { kind: "info" },
                    );
                    return;
                  }
                  const collectedThemes = [];
                  const seenNames = new Set();
                  const rawTokens = [];
                  for (const entry of themeEntries.slice(0, 40)) {
                    if (
                      collectedThemes.length >= 20 &&
                      /^(?:master|pack|us_holidays)/i.test(
                        String(entry.name || ""),
                      )
                    )
                      continue;
                    try {
                      const r = await call("themes/custom/read-file", {
                        path: entry.path,
                      });
                      const raw =
                        typeof r?.text === "string"
                          ? r.text.trim()
                          : typeof r?.content === "string"
                            ? r.content.trim()
                            : "";
                      if (!raw) continue;
                      if (raw.startsWith("{") || raw.startsWith("[")) {
                        try {
                          const parsed = JSON.parse(raw);
                          const list = Array.isArray(parsed)
                            ? parsed
                            : parsed &&
                                typeof parsed === "object" &&
                                Array.isArray(parsed.themes)
                              ? parsed.themes
                              : [parsed];
                          for (const item of list) {
                            if (
                              item &&
                              typeof item === "object" &&
                              typeof item.name === "string" &&
                              item.colors
                            ) {
                              const key = item.name.trim().toLowerCase();
                              if (!seenNames.has(key)) {
                                seenNames.add(key);
                                const { shareCode: _sc, ...cleanItem } = item;
                                collectedThemes.push(cleanItem);
                              }
                            }
                          }
                          continue;
                        } catch {
                          /* fall through to rawTokens */
                        }
                      }
                      rawTokens.push(raw);
                    } catch {
                      /* skip unreadable file */
                    }
                  }
                  if (!collectedThemes.length && !rawTokens.length) {
                    toast(
                      "Could not read theme files from the current folder.",
                      { kind: "error" },
                    );
                    return;
                  }
                  const folderName =
                    baseName(dir, isWindowsPath(dir) ? "\\" : "/") || dir;
                  if (collectedThemes.length > 0) {
                    importBox.value = JSON.stringify(
                      {
                        format: "bun-rad-studio-file-manager-theme-pack",
                        version: 1,
                        themes: collectedThemes,
                      },
                      null,
                      2,
                    );
                    toast(
                      `Loaded ${collectedThemes.length} theme(s) from folder "${folderName}" into bulk import queue.`,
                      { kind: "success" },
                    );
                  } else {
                    importBox.value = rawTokens.join("\n");
                    toast(
                      `Loaded ${rawTokens.length} theme file(s) from folder "${folderName}" into bulk import queue.`,
                      { kind: "success" },
                    );
                  }
                } catch (err) {
                  toast(
                    err?.message || "Could not scan current folder for themes.",
                    { kind: "error" },
                  );
                }
              },
            },
            "📁 Load Current Folder Themes",
          ),
        ),
      ),
      importBox,
      h(
        "div",
        { class: "theme-compare-actions" },
        h(
          "button",
          {
            type: "button",
            class: "btn",
            "data-share-inspect-btn": "true",
            title:
              "Inspect all themes in the bulk import queue and choose per-theme actions before importing.",
            onclick: async () => {
              const raw = importBox.value.trim();
              if (!raw) {
                toast(
                  "Paste one or more CCFM-THEME-v1 / CCFM-PACK-v1 codes, CSS, or JSON first.",
                  { kind: "info" },
                );
                return;
              }
              const out = await runBulkThemeImportFlow(raw, {
                applyFirst: true,
                forcePrompt: true,
              });
              if (out?.completed) dlg.close("imported");
            },
          },
          "🔍 Inspect Batch & Resolve Conflicts…",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn primary",
            "data-share-import-apply": "true",
            onclick: async () => {
              const raw = importBox.value.trim();
              if (!raw) {
                toast(
                  "Paste a CCFM-THEME-v1 code, CCFM-PACK-v1 code, CSS, or JSON first.",
                  { kind: "info" },
                );
                return;
              }
              const out = await runBulkThemeImportFlow(raw, {
                applyFirst: true,
                forcePrompt: false,
              });
              if (out?.completed) dlg.close("imported");
            },
          },
          "📥 Import into My Themes & Apply",
        ),
      ),
    ],
    buttons: [{ label: "Close", primary: true, value: "close" }],
    initialFocus: themeSelect,
  });

  dlg.el?.addEventListener("dragover", (e) => {
    if (e.dataTransfer?.types?.includes?.("Files")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  });
  dlg.el?.addEventListener("drop", async (e) => {
    const files = [...(e.dataTransfer?.files ?? [])];
    if (!files.length) return;
    e.preventDefault();
    try {
      const contents = await Promise.all(files.map((f) => f.text()));
      const merged = contents
        .map((c) => c.trim())
        .filter(Boolean)
        .join("\n");
      if (merged) {
        importBox.value = merged;
        const out = await runBulkThemeImportFlow(merged, {
          applyFirst: true,
          forcePrompt: false,
        });
        if (out?.completed) dlg.close("imported");
      }
    } catch {
      toast("Could not read the dropped theme file.", { kind: "error" });
    }
  });

  return dlg.result;
}

function renderMiniThemeBadge(themeObj, roleLabel) {
  const c = themeObj?.colors ?? {};
  const dots = [c.background, c.card, c.text, c.accent]
    .filter(Boolean)
    .map((hexColor) => {
      const s = h("span", { class: "theme-conflict-dot", title: hexColor });
      s.style.background = hexColor;
      return s;
    });
  const fxParts = [];
  if (themeObj?.fx?.atmosphere && themeObj.fx.atmosphere !== "none")
    fxParts.push(`🌌 ${themeObj.fx.atmosphere}`);
  if (themeObj?.fx?.uiElementFx && themeObj.fx.uiElementFx !== "off")
    fxParts.push(`🔥 ${themeObj.fx.uiElementFx}`);
  if (themeObj?.fx?.iconPackStyle && themeObj.fx.iconPackStyle !== "default")
    fxParts.push(`🎨 ${themeObj.fx.iconPackStyle}`);
  return h(
    "div",
    { class: "theme-conflict-side" },
    h("span", { class: "theme-conflict-role" }, roleLabel),
    h("span", { class: "theme-conflict-dots" }, ...dots),
    h(
      "span",
      { class: "theme-conflict-meta" },
      themeObj?.dark ? "Dark" : "Light",
    ),
    fxParts.length
      ? h("span", { class: "theme-conflict-fx-tag" }, fxParts.join(" · "))
      : null,
  );
}

/**
 * Opens an interactive Bulk Import & Conflict Resolution modal when incoming themes collide with existing custom
 * themes (or duplicate names within the same batch), allowing per-theme or 1-click bulk resolution:
 * - `replace`: Overwrite existing custom theme in place (preserving its ID)
 * - `keep_both`: Keep existing and save incoming under a new or auto-incremented name
 * - `merge_fx`: Keep existing colors and merge incoming FX/shaders/icons
 * - `skip`: Skip importing the conflicting theme
 */
export async function openThemeConflictDialog(
  inspection,
  rawText,
  { applyFirst = true, onImported = null } = {},
) {
  const conflictItems = (inspection?.items ?? []).filter((i) => i.hasConflict);
  const cleanItems = (inspection?.items ?? []).filter((i) => !i.hasConflict);

  const actionSelects = new Map();
  const renameInputs = new Map();
  const cleanCheckboxes = new Map();

  const applyBulkPolicy = (policy) => {
    for (const item of conflictItems) {
      const sel = actionSelects.get(item.index);
      const ren = renameInputs.get(item.index);
      if (sel) {
        if (policy === "replace" && item.conflictKind === "batch_duplicate") {
          sel.value = "keep_both";
        } else {
          sel.value = policy;
        }
      }
      if (ren) {
        ren.disabled = sel?.value !== "keep_both";
      }
    }
  };

  const conflictRows = conflictItems.map((item) => {
    const initialAction = item.recommendedAction || "replace";
    const select = h(
      "select",
      {
        class: "prop-input theme-conflict-select",
        "data-conflict-action": String(item.index),
        "aria-label": `Conflict resolution for ${item.draft.name}`,
      },
      ...(item.conflictKind === "existing_custom"
        ? [
            h(
              "option",
              { value: "replace" },
              "🔄 Replace / Overwrite Existing Theme",
            ),
            h(
              "option",
              { value: "keep_both" },
              "➕ Keep Both (Save Under New Name)",
            ),
            h(
              "option",
              { value: "merge_fx" },
              "✨ Merge Incoming FX & Shaders into Existing Colors",
            ),
            h(
              "option",
              { value: "skip" },
              "⏭️ Skip Incoming Theme (Keep Existing)",
            ),
          ]
        : [
            h(
              "option",
              { value: "keep_both" },
              "➕ Keep Both (Auto-Rename Duplicate in Batch)",
            ),
            h("option", { value: "skip" }, "⏭️ Skip Duplicate in Batch"),
          ]),
    );
    select.value = initialAction;

    const renameInput = h("input", {
      type: "text",
      class: "prop-input theme-conflict-rename",
      "data-conflict-rename": String(item.index),
      "aria-label": `New name for ${item.draft.name}`,
      maxlength: "40",
      value: item.suggestedRename || `${item.draft.name} (2)`,
      disabled: select.value !== "keep_both",
      placeholder: "New theme name…",
    });

    select.addEventListener("change", () => {
      renameInput.disabled = select.value !== "keep_both";
    });

    actionSelects.set(item.index, select);
    renameInputs.set(item.index, renameInput);

    const diffLabel = item.identical
      ? "Identical to existing theme"
      : [
          item.changedColors?.length
            ? `Colors (${item.changedColors.join(", ")})`
            : "",
          item.changedFx ? "FX / Shaders" : "",
        ]
          .filter(Boolean)
          .join(" + ") || "Modified";

    return h(
      "div",
      {
        class: "theme-conflict-card",
        "data-conflict-row": String(item.index),
        "data-conflict-name": item.draft.name,
      },
      h(
        "div",
        { class: "theme-conflict-card-head" },
        h(
          "div",
          { class: "theme-conflict-title-wrap" },
          h("strong", { class: "theme-conflict-name" }, item.draft.name),
          h(
            "span",
            {
              class: `theme-conflict-badge ${item.identical ? "is-identical" : "is-diff"}`,
              "data-conflict-diff": String(item.index),
            },
            item.conflictKind === "batch_duplicate"
              ? `Duplicate in batch · ${diffLabel}`
              : `Conflicts with "${item.existingCustom?.name || item.draft.name}" · ${diffLabel}`,
          ),
        ),
      ),
      h(
        "div",
        { class: "theme-conflict-compare" },
        item.existingCustom
          ? renderMiniThemeBadge(item.existingCustom, "Existing in My Themes")
          : null,
        renderMiniThemeBadge(item.draft, "Incoming Theme"),
      ),
      h(
        "div",
        { class: "theme-conflict-controls" },
        h(
          "label",
          { class: "field", style: "flex:1.3" },
          h("span", { class: "field-label" }, "Resolution Action"),
          select,
        ),
        h(
          "label",
          { class: "field", style: "flex:1" },
          h("span", { class: "field-label" }, "Name When Keeping Both"),
          renameInput,
        ),
      ),
    );
  });

  const cleanRows = cleanItems.map((item) => {
    const cb = h("input", {
      type: "checkbox",
      checked: true,
      "data-clean-include": String(item.index),
    });
    cleanCheckboxes.set(item.index, cb);
    return h(
      "label",
      {
        class: "theme-conflict-clean-item",
        "data-clean-row": String(item.index),
      },
      cb,
      h("strong", {}, item.draft.name),
      renderMiniThemeBadge(item.draft, "New"),
    );
  });

  let outcome = { completed: false, result: null };

  const dlg = openDialog({
    title:
      conflictItems.length > 0
        ? `Resolve Theme Import Conflicts (${conflictItems.length} Conflict${conflictItems.length === 1 ? "" : "s"} Found)`
        : `Bulk Theme Import Inspector (${inspection?.totalCount || 0} Themes)`,
    wide: true,
    body: [
      h(
        "div",
        { class: "theme-conflict-summary", "data-conflict-summary": "true" },
        h(
          "span",
          { class: "theme-conflict-stat" },
          `📦 Total in Batch: ${inspection?.totalCount || 0}`,
        ),
        h(
          "span",
          { class: "theme-conflict-stat is-clean" },
          `✅ New (No Conflict): ${cleanItems.length}`,
        ),
        h(
          "span",
          {
            class: `theme-conflict-stat ${conflictItems.length ? "is-warn" : ""}`,
          },
          `⚠️ Conflicts Found: ${conflictItems.length}`,
        ),
      ),
      conflictItems.length > 0
        ? h(
            "div",
            {
              class: "theme-conflict-bulk-bar",
              role: "group",
              "aria-label": "Apply resolution to all conflicts",
            },
            h("span", { class: "theme-pill-label" }, "Apply to all conflicts:"),
            h(
              "button",
              {
                type: "button",
                class: "btn",
                "data-conflict-bulk": "replace",
                onclick: () => applyBulkPolicy("replace"),
              },
              "🔄 Replace All Existing",
            ),
            h(
              "button",
              {
                type: "button",
                class: "btn",
                "data-conflict-bulk": "keep_both",
                onclick: () => applyBulkPolicy("keep_both"),
              },
              "➕ Keep Both for All (Auto-Rename)",
            ),
            h(
              "button",
              {
                type: "button",
                class: "btn",
                "data-conflict-bulk": "merge_fx",
                onclick: () => applyBulkPolicy("merge_fx"),
              },
              "✨ Merge Incoming FX into All",
            ),
            h(
              "button",
              {
                type: "button",
                class: "btn",
                "data-conflict-bulk": "skip",
                onclick: () => applyBulkPolicy("skip"),
              },
              "⏭️ Skip All Conflicts",
            ),
          )
        : null,
      conflictItems.length > 0
        ? h(
            "div",
            { class: "theme-conflict-list", "data-conflict-list": "true" },
            ...conflictRows,
          )
        : null,
      cleanItems.length > 0
        ? h(
            "details",
            {
              class: "theme-conflict-clean-section",
              open: conflictItems.length === 0,
            },
            h(
              "summary",
              {},
              `✅ Ready to Import Without Conflicts (${cleanItems.length} theme${cleanItems.length === 1 ? "" : "s"})`,
            ),
            h("div", { class: "theme-conflict-clean-list" }, ...cleanRows),
          )
        : null,
    ].filter(Boolean),
    buttons: [
      { label: "Cancel", value: "cancel" },
      {
        label: "✅ Apply Resolutions & Import",
        value: "confirm",
        primary: true,
      },
    ],
  });

  const answer = await dlg.result;
  if (answer !== "confirm") return outcome;

  const resolutions = conflictItems.map((item) => {
    const action = actionSelects.get(item.index)?.value || "keep_both";
    const renameTo =
      (renameInputs.get(item.index)?.value || "").trim() ||
      item.suggestedRename;
    return {
      index: item.index,
      name: item.draft.name,
      action,
      ...(action === "keep_both" ? { renameTo } : {}),
      ...(item.existingCustom?.id ? { targetId: item.existingCustom.id } : {}),
    };
  });

  const includeIndices = [];
  for (const item of conflictItems) includeIndices.push(item.index);
  for (const item of cleanItems) {
    if (cleanCheckboxes.get(item.index)?.checked !== false)
      includeIndices.push(item.index);
  }

  try {
    const res = await call("themes/custom/import-pack", {
      text: rawText,
      resolutions,
      includeIndices,
    });
    forgetThemeList();
    if (applyFirst && res.first?.id) {
      await saveSettings({
        palette: res.first.id,
        recentPalettes: [
          res.first.id,
          ...(state.settings.recentPalettes ?? []).filter(
            (k) => k !== res.first.id,
          ),
        ].slice(0, 12),
      });
      await applyPalette(res.first.id);
    }
    await getActivePickerRefresh()?.();
    if (typeof onImported === "function") onImported(res);
    const parts = [];
    if (res.addedCount) parts.push(`${res.addedCount} added`);
    if (res.replacedCount) parts.push(`${res.replacedCount} replaced`);
    if (res.renamedCount) parts.push(`${res.renamedCount} renamed`);
    if (res.mergedCount) parts.push(`${res.mergedCount} FX-merged`);
    if (res.skippedCount) parts.push(`${res.skippedCount} skipped`);
    toast(
      `Bulk Import complete (${parts.join(", ") || `${res.count} processed`})!`,
      { kind: "success" },
    );
    outcome = { completed: true, result: res };
  } catch (err) {
    toast(err?.message || "Could not complete bulk theme import.", {
      kind: "error",
    });
  }
  return outcome;
}

/**
 * Inspects a bulk theme import payload first and automatically opens the Conflict Resolution Dialog
 * whenever conflicts are detected (or when `forcePrompt` is true); otherwise imports immediately.
 */
export async function runBulkThemeImportFlow(
  rawText,
  { applyFirst = true, forcePrompt = false, onImported = null } = {},
) {
  try {
    const inspection = await call("themes/custom/inspect-pack", {
      text: rawText,
    });
    if (inspection.conflictCount > 0 || forcePrompt) {
      return await openThemeConflictDialog(inspection, rawText, {
        applyFirst,
        onImported,
      });
    }
    const res = await call("themes/custom/import-pack", { text: rawText });
    forgetThemeList();
    if (applyFirst && res.first?.id) {
      await saveSettings({
        palette: res.first.id,
        recentPalettes: [
          res.first.id,
          ...(state.settings.recentPalettes ?? []).filter(
            (k) => k !== res.first.id,
          ),
        ].slice(0, 12),
      });
      await applyPalette(res.first.id);
    }
    await getActivePickerRefresh()?.();
    if (typeof onImported === "function") onImported(res);
    toast(
      `Imported ${res.count} shared theme${res.count === 1 ? "" : "s"} into My Themes${res.first?.name ? ` and applied "${res.first.name}"` : ""}!`,
      { kind: "success" },
    );
    return { completed: true, result: res };
  } catch (err) {
    toast(err?.message || "Could not import shared theme code.", {
      kind: "error",
    });
    return { completed: false, result: null };
  }
}

/**
 * Fast heuristic to detect whether clipboard text or a pasted string is a Codecaine Theme share payload:
 * - `CCFM-THEME-v1:...` single theme share code(s) (including line-wrapped or embedded in comments)
 * - `CCFM-PACK-v1:...` multi-theme bundle code(s)
 * - Portable theme JSON object (`bun-rad-studio-file-manager-theme`, `bun-rad-studio-file-manager-theme-pack`, or `{ name, colors: { background, accent } }`)
 * - JSON array of theme objects or Markdown code-fenced JSON
 * - Standalone CSS stylesheet containing `:root` with `--bg:` and `--accent:`
 */

export async function pasteImportThemesFromText(
  rawText,
  {
    applyFirst = true,
    forcePrompt = false,
    onImported = null,
    quietIfInvalid = false,
  } = {},
) {
  const text = String(rawText ?? "").trim();
  if (!text) {
    if (!quietIfInvalid)
      toast(
        "Clipboard is empty — copy a CCFM-THEME-v1 code, CCFM-PACK-v1 bundle, or Theme JSON first.",
        { kind: "info" },
      );
    return { completed: false, result: null };
  }
  if (!looksLikeThemeImportPayload(text)) {
    if (!quietIfInvalid) {
      toast(
        "Clipboard does not contain a valid CCFM-THEME-v1 / CCFM-PACK-v1 share code, CSS, or Theme JSON.",
        { kind: "info" },
      );
    }
    return { completed: false, result: null };
  }
  return await runBulkThemeImportFlow(text, {
    applyFirst,
    forcePrompt,
    onImported,
  });
}

/**
 * Reads the native OS / browser clipboard via `readFromClipboard()` (or opens the Share & Import Hub if empty)
 * and imports any single theme or bulk theme pack with automatic conflict resolution.
 */
export async function pasteImportThemesFromClipboard(opts = {}) {
  try {
    const clipText = await readFromClipboard();
    if (clipText && clipText.trim()) {
      if (looksLikeThemeImportPayload(clipText)) {
        return await pasteImportThemesFromText(clipText, opts);
      }
      toast(
        "Clipboard text doesn't look like a theme code or JSON — opening Share & Import Hub.",
        { kind: "info" },
      );
    }
  } catch {
    /* Fall through to Share & Import Hub */
  }
  await showThemeShareDialog(state.settings?.palette || "");
  return { completed: false, result: null };
}

/* ============================================================================
 * 🎬 Theme Show & Screensaver Studio
 * ============================================================================ */

let activeShowState = null;
/** @type {ReturnType<typeof setInterval> | number} */
let idleWatcherTimer = 0;
let idleListenersBound = false;
let lastUserActivityAt = Date.now();

/** Returns true if the Theme Show / Screensaver is currently active. */
export function isThemeShowActive() {
  return Boolean(activeShowState?.active);
}

function formatShowClock(now = new Date()) {
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");
  const dateStr = now.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  return { time: `${hh}:${mm}:${ss}`, date: dateStr };
}

/** Advances or steps backward in the active Theme Show / Screensaver by `delta` scenes (`1` or `-1`). */
export async function stepThemeShow(delta = 1) {
  if (!activeShowState?.active) return null;
  const st = activeShowState;
  st.sceneIndex =
    (st.sceneIndex + (delta >= 0 ? 1 : -1) + Math.max(1, st.scenes.length)) %
    Math.max(1, st.scenes.length);
  const scene = st.scenes[st.sceneIndex] || {
    themeKey: "ef5_debris_tornado",
    themeName: "EF5 Debris Tornado",
    atmo: "debris_tornado_ef5+urban_cyclone_debris",
    uiFx: "storm_wind",
    iconPack: "storm_tempest",
  };
  st.currentScene = scene;

  const root = document.documentElement;
  if (st.options.transition === "glitch_cut") {
    root.dataset.themeShowGlitch = "true";
    setTimeout(() => {
      delete root.dataset.themeShowGlitch;
    }, 360);
  }

  await applyPalette(scene.themeKey);
  if (scene.uiFx) {
    root.setAttribute("data-ui-fx", scene.uiFx);
  }
  if (scene.iconPack) {
    root.setAttribute("data-icon-pack", scene.iconPack);
    syncVisibleIcons(document);
  }

  try {
    const effectiveTier =
      st.options.boostTier === "keep"
        ? state.settings?.atmosphereTier || "ultra"
        : st.options.boostTier || "extreme";
    if (scene.atmo && scene.atmo !== "none") {
      applyAtmosphere(scene.atmo, 92, effectiveTier, "telemetry");
      if (st.options.transition === "arc_surge") {
        triggerReactiveImpulse?.(1.65);
      }
    }
  } catch {}

  st.updateHud?.();
  return scene;
}

/** Pauses or resumes automatic scene cycling in the active Theme Show. */
export function togglePauseThemeShow() {
  if (!activeShowState?.active) return false;
  activeShowState.paused = !activeShowState.paused;
  activeShowState.updateHud?.();
  return activeShowState.paused;
}

/** Stops the active Theme Show / Screensaver and restores the user's previous theme & FX unless `keepCurrent` is true. */
export async function stopThemeShow({ keepCurrent = false } = {}) {
  if (!activeShowState) return;
  const st = activeShowState;
  activeShowState = null;
  if (st.intervalId) clearInterval(st.intervalId);
  if (st.clockId) clearInterval(st.clockId);
  if (st.cleanupListeners) st.cleanupListeners();

  const root = document.documentElement;
  delete root.dataset.themeShow;
  delete root.dataset.themeShowTransition;
  delete root.dataset.themeShowGlitch;
  document.getElementById("fm-theme-show-overlay")?.remove();

  if (keepCurrent && st.currentScene) {
    const sc = st.currentScene;
    await saveSettings({
      palette: sc.themeKey,
      ...(sc.atmo ? { atmosphere: sc.atmo, atmosphereIntensity: 90 } : {}),
      ...(sc.uiFx ? { uiElementFx: sc.uiFx } : {}),
      ...(sc.iconPack ? { iconPackStyle: sc.iconPack } : {}),
    });
    toast(`Kept Theme Show scene: ${sc.themeName}!`, { kind: "success" });
    return;
  }

  // Restore pre-show user state
  if (state.settings && st.savedSnapshot) {
    Object.assign(state.settings, st.savedSnapshot);
  }
  await applyPalette(st.savedSnapshot?.palette || "");
  try {
    applyAtmosphere(
      st.savedSnapshot?.atmosphere || "none",
      st.savedSnapshot?.atmosphereIntensity ?? 60,
      st.savedSnapshot?.atmosphereTier || "auto",
      st.savedSnapshot?.atmosphereReactive || "off",
      st.savedSnapshot?.atmosphereLayerMods || {},
    );
  } catch {}
}

/** Starts the full-window Theme Show & Screensaver with the chosen presentation mode, channel, interval, and options. */
export async function startThemeShow(customOptions = {}) {
  if (activeShowState?.active) {
    await stopThemeShow();
  }
  /** @type {import("./types.js").FmSettings} */
  const s = state.settings ?? {};
  const options = {
    mode: customOptions.mode || s.themeShowMode || "cinema_hud",
    channel: customOptions.channel || s.themeShowChannel || "all_ultra",
    intervalSec: Math.max(
      5,
      Math.min(
        600,
        Number(customOptions.intervalSec ?? s.themeShowIntervalSec) || 15,
      ),
    ),
    transition:
      customOptions.transition || s.themeShowTransition || "oklab_morph",
    exitOnMove:
      customOptions.exitOnMove !== undefined
        ? Boolean(customOptions.exitOnMove)
        : Boolean(s.themeShowExitOnMove),
    showClock:
      customOptions.showClock !== undefined
        ? Boolean(customOptions.showClock)
        : s.themeShowClock !== false,
    boostTier: customOptions.boostTier || s.themeShowBoostTier || "extreme",
  };

  const allThemes = await themeList().catch(() => []);
  const chanMeta =
    THEME_SHOW_CHANNELS_META.find((c) => c.id === options.channel) ||
    THEME_SHOW_CHANNELS_META[0];

  let candidateKeys = [];
  if (options.channel === "favorites") {
    const favs = favoriteKeys();
    const customKeys = allThemes
      .filter((t) => t.group === "My themes")
      .map((t) => t.key);
    candidateKeys = [...new Set([...customKeys, ...favs])];
  } else {
    candidateKeys = (chanMeta.themes || []).filter((k) =>
      allThemes.some((t) => t.key === k),
    );
  }
  if (!candidateKeys.length) {
    candidateKeys = allThemes
      .filter((t) => resolveTemplateTier(t) === "ultra")
      .map((t) => t.key);
  }
  if (!candidateKeys.length) {
    candidateKeys = allThemes.slice(0, 12).map((t) => t.key);
  }

  const mixes = chanMeta.mixes?.length
    ? chanMeta.mixes
    : [
        "debris_tornado_ef5+urban_cyclone_debris",
        "tesseract_4d+calabi_yau+chronos_retrocausal",
        "plasma_storm+tesla_megacoil",
      ];

  const scenes = candidateKeys.map((themeKey, idx) => {
    const tObj = allThemes.find((t) => t.key === themeKey);
    const atmo =
      tObj?.atmosphere && tObj.atmosphere !== "none"
        ? tObj.atmosphere
        : mixes[idx % mixes.length];
    const uiFx = chanMeta.uiFxCycle
      ? chanMeta.uiFxCycle[idx % chanMeta.uiFxCycle.length]
      : tObj?.uiElementFx || "";
    const iconPack = chanMeta.iconPackCycle
      ? chanMeta.iconPackCycle[idx % chanMeta.iconPackCycle.length]
      : tObj?.iconPackStyle || "";
    return {
      themeKey,
      themeName: tObj?.name || themeKey,
      atmo,
      uiFx,
      iconPack,
    };
  });

  const savedSnapshot = {
    palette: s.palette || "",
    atmosphere: s.atmosphere || "none",
    atmosphereIntensity: s.atmosphereIntensity ?? 60,
    atmosphereTier: s.atmosphereTier || "auto",
    atmosphereReactive: s.atmosphereReactive || "off",
    atmosphereLayerMods: JSON.parse(
      JSON.stringify(s.atmosphereLayerMods || {}),
    ),
    uiElementFx: s.uiElementFx || "off",
    iconPackStyle: s.iconPackStyle || "default",
  };

  const root = document.documentElement;
  root.dataset.themeShow = options.mode;
  root.dataset.themeShowTransition = options.transition;

  const clockTimeEl = h("div", {
    class: "fm-theme-show-clock-time",
    "data-theme-show-clock": "true",
  });
  const clockDateEl = h("div", { class: "fm-theme-show-clock-date" });
  const nowPlayingTitle = h("div", {
    class: "fm-theme-show-scene-title",
    "data-theme-show-now-playing": "true",
  });
  const nowPlayingMeta = h("div", {
    class: "fm-theme-show-scene-meta",
    "data-theme-show-meta": "true",
  });
  const pauseBtn = h(
    "button",
    {
      type: "button",
      class: "btn fm-theme-show-btn",
      "data-theme-show-pause": "true",
      onclick: (e) => {
        e.stopPropagation();
        togglePauseThemeShow();
      },
    },
    "⏸ Pause",
  );

  const retroBadge =
    options.mode === "retro_afterdark"
      ? h(
          "div",
          {
            class: "fm-theme-show-retro-floater",
            "data-theme-show-retro-badge": "true",
          },
          h(
            "div",
            { class: "fm-theme-show-retro-title" },
            "🐧 XSCREENSAVER // CODECAINE RAD STUDIO",
          ),
          h(
            "div",
            {
              class: "fm-theme-show-retro-sub",
              "data-theme-show-retro-sub": "true",
            },
            "CHANNEL: READY · 120HZ GPU SHADER PIPELINE",
          ),
        )
      : null;

  const overlay = h(
    "div",
    {
      id: "fm-theme-show-overlay",
      class: `fm-theme-show-overlay is-mode-${options.mode}`,
      "data-theme-show-mode": options.mode,
      role: "region",
      "aria-label": "Theme Show and Screensaver overlay",
    },
    retroBadge,
    h(
      "div",
      { class: "fm-theme-show-hud" },
      options.showClock
        ? h(
            "div",
            { class: "fm-theme-show-clock-box" },
            clockTimeEl,
            clockDateEl,
          )
        : null,
      h(
        "div",
        { class: "fm-theme-show-info-box" },
        h(
          "div",
          { class: "fm-theme-show-channel-pill" },
          `${chanMeta.icon} ${chanMeta.label}`,
        ),
        nowPlayingTitle,
        nowPlayingMeta,
      ),
      h(
        "div",
        { class: "fm-theme-show-controls" },
        h(
          "button",
          {
            type: "button",
            class: "btn fm-theme-show-btn",
            "data-theme-show-prev": "true",
            title: "Previous Scene (Left Arrow or [)",
            onclick: (e) => {
              e.stopPropagation();
              void stepThemeShow(-1);
            },
          },
          "◀ Prev",
        ),
        pauseBtn,
        h(
          "button",
          {
            type: "button",
            class: "btn fm-theme-show-btn",
            "data-theme-show-next": "true",
            title: "Next Scene (Right Arrow or ])",
            onclick: (e) => {
              e.stopPropagation();
              void stepThemeShow(1);
            },
          },
          "Next ▶",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn fm-theme-show-btn",
            "data-theme-show-surge": "true",
            title: "Discharge an immediate High-Voltage / Debris Surge (S)",
            onclick: (e) => {
              e.stopPropagation();
              try {
                triggerReactiveImpulse?.(1.85);
              } catch {}
            },
          },
          "⚡ Surge",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn fm-theme-show-btn",
            "data-theme-show-keep": "true",
            title:
              "Exit the Theme Show and keep the currently playing theme & atmospheric FX on your workspace",
            onclick: (e) => {
              e.stopPropagation();
              void stopThemeShow({ keepCurrent: true });
            },
          },
          "📌 Keep This Scene",
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn primary fm-theme-show-btn",
            "data-theme-show-exit": "true",
            title:
              "Exit Theme Show and restore your previous workspace theme (Esc)",
            onclick: (e) => {
              e.stopPropagation();
              void stopThemeShow({ keepCurrent: false });
            },
          },
          "✕ Exit Show",
        ),
      ),
    ),
  );

  document.getElementById("fm-theme-show-overlay")?.remove();
  document.body.appendChild(overlay);

  const startedAt = Date.now();
  const onKeyDown = (e) => {
    if (!activeShowState?.active) return;
    if (e.key === "Escape") {
      e.preventDefault();
      void stopThemeShow({ keepCurrent: false });
      return;
    }
    if (e.key === "ArrowRight" || e.key === "]") {
      e.preventDefault();
      void stepThemeShow(1);
      return;
    }
    if (e.key === "ArrowLeft" || e.key === "[") {
      e.preventDefault();
      void stepThemeShow(-1);
      return;
    }
    if (e.key === " ") {
      e.preventDefault();
      togglePauseThemeShow();
      return;
    }
    if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      try {
        triggerReactiveImpulse?.(1.85);
      } catch {}
      return;
    }
    if (options.exitOnMove && Date.now() - startedAt > 1200) {
      void stopThemeShow({ keepCurrent: false });
    }
  };

  const onPointerMove = (e) => {
    if (!activeShowState?.active || !options.exitOnMove) return;
    if (Date.now() - startedAt < 1400) return;
    if (e.target?.closest?.(".fm-theme-show-hud")) return;
    void stopThemeShow({ keepCurrent: false });
  };

  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("mousemove", onPointerMove, { passive: true });

  const updateClock = () => {
    const { time, date } = formatShowClock();
    clockTimeEl.textContent = time;
    clockDateEl.textContent = date;
  };
  updateClock();

  activeShowState = /** @type {any} */ ({
    active: true,
    paused: false,
    options,
    scenes,
    sceneIndex: -1,
    currentScene: null,
    savedSnapshot,
    cleanupListeners: () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("mousemove", onPointerMove);
    },
    updateHud: () => {
      if (!activeShowState) return;
      const sc = activeShowState.currentScene;
      pauseBtn.textContent = activeShowState.paused ? "▶ Resume" : "⏸ Pause";
      pauseBtn.setAttribute("aria-pressed", String(activeShowState.paused));
      if (sc) {
        nowPlayingTitle.textContent = `${sc.themeName} (${activeShowState.sceneIndex + 1}/${scenes.length})`;
        const tierTxt = (
          options.boostTier === "keep"
            ? state.settings?.atmosphereTier || "ultra"
            : options.boostTier
        ).toUpperCase();
        nowPlayingMeta.textContent = `🌌 FX: ${sc.atmo || "none"}${sc.uiFx ? ` · 🔥 UI: ${sc.uiFx}` : ""}${sc.iconPack ? ` · 🎭 Icons: ${sc.iconPack}` : ""} · ⚡ Tier: ${tierTxt}`;
        const retroSub = overlay.querySelector("[data-theme-show-retro-sub]");
        if (retroSub) {
          retroSub.textContent = `THEME: ${sc.themeKey.toUpperCase()} // FX: ${(sc.atmo || "NONE").toUpperCase()} // TIER: ${tierTxt}`;
        }
      }
    },
  });

  await stepThemeShow(1);

  activeShowState.clockId = setInterval(updateClock, 1000);
  activeShowState.intervalId = setInterval(() => {
    if (activeShowState?.active && !activeShowState.paused) {
      void stepThemeShow(1);
    }
  }, options.intervalSec * 1000);

  return activeShowState;
}

/** Syncs the automatic idle screensaver timer (`themeShowIdleMinutes`). */
export function syncThemeShowIdleWatcher() {
  if (idleWatcherTimer) {
    clearInterval(idleWatcherTimer);
    idleWatcherTimer = 0;
  }
  const idleMin = Number(state.settings?.themeShowIdleMinutes) || 0;
  if (idleMin <= 0 || typeof window === "undefined") return;

  if (!idleListenersBound) {
    idleListenersBound = true;
    const markActive = () => {
      lastUserActivityAt = Date.now();
    };
    window.addEventListener("mousemove", markActive, { passive: true });
    window.addEventListener("keydown", markActive, { passive: true });
    window.addEventListener("mousedown", markActive, { passive: true });
  }

  lastUserActivityAt = Date.now();
  idleWatcherTimer = setInterval(() => {
    const mins = Number(state.settings?.themeShowIdleMinutes) || 0;
    if (mins <= 0 || isThemeShowActive()) return;
    if (Date.now() - lastUserActivityAt >= mins * 60 * 1000) {
      void startThemeShow();
    }
  }, 5000);
}

/** Opens the interactive 🎬 Theme Show & Screensaver Studio configuration and launcher dialog. */
export async function showThemeShowDialog(existingThemes) {
  let themes = existingThemes;
  if (!themes) {
    themes = await themeList().catch(() => []);
  }
  /** @type {import("./types.js").FmSettings} */
  const s = state.settings ?? {};
  let pickedMode = s.themeShowMode || "cinema_hud";
  let pickedChannel = s.themeShowChannel || "all_ultra";

  const modeCardsWrap = h("div", {
    class: "theme-show-mode-grid",
    role: "radiogroup",
    "aria-label": "Theme Show visual mode",
  });
  const renderModeCards = () => {
    modeCardsWrap.replaceChildren(
      ...THEME_SHOW_MODES_META.map((m) => {
        const active = pickedMode === m.id;
        return h(
          "button",
          {
            type: "button",
            class: `theme-show-card${active ? " is-active" : ""}`,
            "data-show-mode-card": m.id,
            "aria-pressed": String(active),
            onclick: () => {
              pickedMode = m.id;
              renderModeCards();
            },
          },
          h(
            "div",
            { class: "theme-show-card-head" },
            h("span", { class: "theme-show-card-icon" }, m.icon),
            h("strong", {}, m.label),
          ),
          h("div", { class: "theme-show-card-desc" }, m.desc),
        );
      }),
    );
  };
  renderModeCards();

  const channelCardsWrap = h("div", {
    class: "theme-show-channel-grid",
    role: "radiogroup",
    "aria-label": "Theme Show channel",
  });
  const renderChannelCards = () => {
    channelCardsWrap.replaceChildren(
      ...THEME_SHOW_CHANNELS_META.map((ch) => {
        const active = pickedChannel === ch.id;
        return h(
          "button",
          {
            type: "button",
            class: `theme-show-card${active ? " is-active" : ""}`,
            "data-show-channel-card": ch.id,
            "aria-pressed": String(active),
            onclick: () => {
              pickedChannel = ch.id;
              renderChannelCards();
            },
          },
          h(
            "div",
            { class: "theme-show-card-head" },
            h("span", { class: "theme-show-card-icon" }, ch.icon),
            h("strong", {}, ch.label),
          ),
          h("div", { class: "theme-show-card-desc" }, ch.desc),
        );
      }),
    );
  };
  renderChannelCards();

  const intervalSelect = h(
    "select",
    {
      class: "prop-input",
      "data-show-interval": "true",
      "aria-label": "Scene switch interval",
    },
    h("option", { value: "8" }, "Every 8 seconds (Fast Demo Showcase)"),
    h("option", { value: "15" }, "Every 15 seconds (Recommended)"),
    h("option", { value: "30" }, "Every 30 seconds"),
    h("option", { value: "60" }, "Every 60 seconds (1 minute)"),
    h("option", { value: "180" }, "Every 3 minutes"),
    h("option", { value: "300" }, "Every 5 minutes"),
  );
  intervalSelect.value = String(s.themeShowIntervalSec || 15);

  const transitionSelect = h(
    "select",
    {
      class: "prop-input",
      "data-show-transition": "true",
      "aria-label": "Scene transition style",
    },
    h("option", { value: "oklab_morph" }, "🌈 Smooth OKLab Color Morph"),
    h(
      "option",
      { value: "arc_surge" },
      "⚡ High-Voltage Arc & Debris Surge Cut",
    ),
    h("option", { value: "glitch_cut" }, "👾 Holographic Scanline Glitch Cut"),
  );
  transitionSelect.value = s.themeShowTransition || "oklab_morph";

  const boostTierSelect = h(
    "select",
    {
      class: "prop-input",
      "data-show-boost-tier": "true",
      "aria-label": "Screensaver GPU hardware tier boost",
    },
    h(
      "option",
      { value: "extreme" },
      "🔥 M4 Max / Extreme Uncapped (120Hz · 3.2x Density · 6 Layers)",
    ),
    h("option", { value: "ultra" }, "🚀 Modern ARM / Ultra Tier"),
    h("option", { value: "keep" }, "Keep Current Workspace Tier"),
  );
  boostTierSelect.value = s.themeShowBoostTier || "extreme";

  const idleSelect = h(
    "select",
    {
      class: "prop-input",
      "data-show-idle-minutes": "true",
      "aria-label": "Auto-launch screensaver after idle minutes",
    },
    h("option", { value: "0" }, "Off (Launch manually only)"),
    h("option", { value: "1" }, "After 1 minute of inactivity"),
    h("option", { value: "3" }, "After 3 minutes of inactivity"),
    h("option", { value: "5" }, "After 5 minutes of inactivity"),
    h("option", { value: "10" }, "After 10 minutes of inactivity"),
    h("option", { value: "15" }, "After 15 minutes of inactivity"),
    h("option", { value: "30" }, "After 30 minutes of inactivity"),
  );
  idleSelect.value = String(s.themeShowIdleMinutes || 0);

  const exitOnMoveCheck = h("input", {
    type: "checkbox",
    "data-show-exit-on-move": "true",
    "aria-label":
      "Wake / exit screensaver immediately on mouse move or keypress",
  });
  exitOnMoveCheck.checked = Boolean(s.themeShowExitOnMove);

  const showClockCheck = h("input", {
    type: "checkbox",
    "data-show-clock-toggle": "true",
    "aria-label": "Display ambient digital clock and now-playing telemetry HUD",
  });
  showClockCheck.checked = s.themeShowClock !== false;

  const persistOptions = async () => {
    const patch = {
      themeShowMode: pickedMode,
      themeShowChannel: pickedChannel,
      themeShowIntervalSec: Number(intervalSelect.value) || 15,
      themeShowTransition: transitionSelect.value,
      themeShowBoostTier: boostTierSelect.value,
      themeShowIdleMinutes: Number(idleSelect.value) || 0,
      themeShowExitOnMove: Boolean(exitOnMoveCheck.checked),
      themeShowClock: Boolean(showClockCheck.checked),
    };
    await saveSettings(patch);
    syncThemeShowIdleWatcher();
    return patch;
  };

  const dlg = openDialog({
    title: "Theme Show & Screensaver Studio",
    wide: true,
    body: [
      h(
        "p",
        { class: "hint" },
        "Turn your File Manager into a living DemoScene / XScreenSaver / M4 Max storm showcase. Choose a presentation mode, a curated theme + multi-layer FX channel, and modern screensaver options below.",
      ),
      h(
        "h3",
        { style: "margin:0.4rem 0 0.3rem;font-size:13px" },
        "1. Presentation Mode",
      ),
      modeCardsWrap,
      h(
        "h3",
        { style: "margin:0.65rem 0 0.3rem;font-size:13px" },
        "2. Curated Show Channel (Themes + Multi-Layer Atmosphere + Folder FX)",
      ),
      channelCardsWrap,
      h(
        "h3",
        { style: "margin:0.65rem 0 0.3rem;font-size:13px" },
        "3. Modern Screensaver & Hardware Options",
      ),
      h(
        "div",
        { class: "theme-solar-grid" },
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "⏱️ Scene Duration"),
          intervalSelect,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "✨ Transition FX"),
          transitionSelect,
        ),
        h(
          "label",
          { class: "field" },
          h("span", { class: "field-label" }, "🚀 GPU Tier During Show"),
          boostTierSelect,
        ),
        h(
          "label",
          { class: "field" },
          h(
            "span",
            { class: "field-label" },
            "💤 Auto-Start Screensaver When Idle",
          ),
          idleSelect,
        ),
      ),
      h(
        "div",
        { style: "display:flex;gap:1.2rem;flex-wrap:wrap;margin-top:0.55rem" },
        h(
          "label",
          { class: "theme-solar-toggle" },
          showClockCheck,
          h(
            "span",
            {},
            "🕰️ Show Ambient Digital Clock & Now-Playing Telemetry HUD",
          ),
        ),
        h(
          "label",
          { class: "theme-solar-toggle" },
          exitOnMoveCheck,
          h(
            "span",
            {},
            "🖱️ Classic Screensaver Wake (Exit immediately on mouse move)",
          ),
        ),
      ),
    ],
    buttons: [
      { label: "Cancel", value: "cancel" },
      { label: "Save Settings", value: "save" },
      { label: "🎬 Launch Theme Show Now", value: "launch", primary: true },
    ],
    initialFocus: intervalSelect,
  });

  const answer = await dlg.result;
  if (answer === "save") {
    await persistOptions();
    toast("Saved Theme Show & Screensaver preferences.", { kind: "success" });
  } else if (answer === "launch") {
    const saved = await persistOptions();
    await startThemeShow({
      mode: saved.themeShowMode,
      channel: saved.themeShowChannel,
      intervalSec: saved.themeShowIntervalSec,
      transition: saved.themeShowTransition,
      boostTier: saved.themeShowBoostTier,
      exitOnMove: saved.themeShowExitOnMove,
      showClock: saved.themeShowClock,
    });
  }
  return answer;
}

try {
  const mq =
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;
  mq?.addEventListener?.("change", () => {
    if (state.settings?.theme === "auto" && !state.settings?.palette)
      void applyPalette("");
  });
} catch {
  /* matchMedia unavailable */
}
