// Interactive Atmospheric Special Effects Studio dialog (lazy-loaded on demand from atmosphereFx.js).
import { openDialog } from "./dialogs.js";
import { h } from "./dom.js";
import { toast } from "./menus.js";
import { saveSettings } from "./nav.js";
import { state } from "./state.js";
import {
  ATMOSPHERE_BY_ID,
  ATMOSPHERE_CATEGORIES,
  ATMOSPHERE_MIX_PRESETS,
  ATMOSPHERE_OPTIONS,
  MAX_ATMOSPHERE_LAYERS,
  formatAtmosphereLabel,
  normalizeAtmosphereSpec,
  parseAtmosphereIds,
} from "./atmosphereCatalog.js";

/** @param {any} deps */
export async function openAtmosphereDialog(deps) {
  const {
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
  } = deps;
  const savedEffect = normalizeAtmosphereSpec(
    state.settings?.atmosphere || "none",
  );
  const savedIntensity = effectiveAtmosphereIntensity();
  const savedTier = VALID_TIERS.has(state.settings?.atmosphereTier)
    ? state.settings.atmosphereTier
    : "auto";
  const savedReactive = effectiveAtmosphereReactive();
  const savedLayerMods = JSON.parse(
    JSON.stringify(state.settings?.atmosphereLayerMods || {}),
  );
  const detectedTier = detectHardwareTier();
  let pickedEffect = savedEffect;
  let pickedIntensity = savedIntensity;
  let pickedTier = savedTier;
  let pickedReactive = savedReactive;
  let pickedLayerMods = JSON.parse(JSON.stringify(savedLayerMods));
  let mixMode = parseAtmosphereIds(savedEffect).length > 1;
  let activeCat = "all";
  let searchQuery = "";
  let showCodeBox = false;

  refreshThemeColors();

  const toggleLayerInMix = (id) => {
    if (id === "none") {
      pickedEffect = "none";
      return;
    }
    const current = parseAtmosphereIds(pickedEffect);
    const idx = current.indexOf(id);
    if (idx >= 0) {
      current.splice(idx, 1);
    } else if (current.length >= MAX_ATMOSPHERE_LAYERS) {
      current.shift();
      current.push(id);
    } else {
      current.push(id);
    }
    pickedEffect = current.length ? current.join("+") : "none";
  };

  const intensitySlider = h("input", {
    type: "range",
    min: "10",
    max: "100",
    step: "5",
    value: String(pickedIntensity),
    "aria-label": "Effect intensity",
  });
  const intensityOut = h(
    "output",
    { class: "fm-atmo-output" },
    `${pickedIntensity}%`,
  );
  intensitySlider.addEventListener("input", () => {
    pickedIntensity = Number(intensitySlider.value);
    intensityOut.textContent = `${pickedIntensity}%`;
    applyAtmosphere(
      pickedEffect,
      pickedIntensity,
      pickedTier,
      pickedReactive,
      pickedLayerMods,
    );
  });

  const tierBar = h("div", {
    class: "fm-atmo-tier-bar",
    role: "radiogroup",
    "aria-label": "Hardware graphics tier",
  });
  const tierHint = h("p", { class: "hint fm-atmo-tier-hint", role: "status" });

  const updateTierHint = () => {
    const chosen =
      HARDWARE_TIERS.find((t) => t.id === pickedTier) || HARDWARE_TIERS[0];
    const resolved = pickedTier === "auto" ? detectedTier : pickedTier;
    const resolvedLabel =
      HARDWARE_TIERS.find((t) => t.id === resolved)?.label || resolved;
    tierHint.textContent =
      pickedTier === "auto"
        ? `Auto-detected profile: ${resolvedLabel}. ${chosen.desc}`
        : `${chosen.label} (${chosen.badge}): ${chosen.desc}`;
  };

  const renderTiers = () => {
    tierBar.replaceChildren(
      ...HARDWARE_TIERS.map((tier) => {
        const active = pickedTier === tier.id;
        return h(
          "button",
          {
            type: "button",
            class: `fm-atmo-tier-btn${active ? " is-active" : ""}`,
            "data-tier": tier.id,
            "aria-pressed": String(active),
            onclick: () => {
              pickedTier = tier.id;
              renderTiers();
              updateTierHint();
              applyAtmosphere(
                pickedEffect,
                pickedIntensity,
                pickedTier,
                pickedReactive,
                pickedLayerMods,
              );
            },
          },
          h("span", { class: "fm-atmo-tier-name" }, tier.label),
          h(
            "span",
            { class: "fm-atmo-tier-badge" },
            tier.id === "auto"
              ? `Auto (${detectedTier.toUpperCase()})`
              : tier.badge,
          ),
        );
      }),
    );
  };

  // -- Reactive Physics & Telemetry Modulation Bar -------------------------------------------------------------------
  const reactiveBar = h("div", {
    class: "fm-atmo-tier-bar fm-atmo-reactive-bar",
    role: "radiogroup",
    "aria-label": "Reactive physics modulation",
  });
  const reactiveHint = h("p", {
    class: "hint fm-atmo-tier-hint",
    role: "status",
  });
  const surgeBtn = h(
    "button",
    {
      type: "button",
      class: "fm-atmo-random-mix fm-atmo-surge-btn",
      "data-surge-btn": "true",
      title:
        "Discharge an immediate high-voltage / relativistic energy impulse across active layers",
      onclick: () => {
        if (pickedEffect === "none") pickedEffect = "tesla_megacoil";
        applyAtmosphere(
          pickedEffect,
          pickedIntensity,
          pickedTier,
          pickedReactive,
          pickedLayerMods,
        );
        triggerReactiveImpulse(1.55);
        renderMixer();
        renderCards();
      },
    },
    "⚡ Trigger Arc Surge",
  );

  const updateReactiveHint = () => {
    const chosen =
      REACTIVE_MODES.find((m) => m.id === pickedReactive) || REACTIVE_MODES[0];
    reactiveHint.textContent = `${chosen.label} (${chosen.badge}): ${chosen.desc}`;
  };

  const renderReactiveBar = () => {
    reactiveBar.replaceChildren(
      ...REACTIVE_MODES.map((rm) => {
        const active = pickedReactive === rm.id;
        return h(
          "button",
          {
            type: "button",
            class: `fm-atmo-reactive-btn fm-atmo-cat-btn${active ? " is-active" : ""}`,
            "data-reactive-mode": rm.id,
            "aria-pressed": String(active),
            onclick: () => {
              pickedReactive = rm.id;
              renderReactiveBar();
              updateReactiveHint();
              applyAtmosphere(
                pickedEffect,
                pickedIntensity,
                pickedTier,
                pickedReactive,
                pickedLayerMods,
              );
            },
          },
          h("span", { class: "fm-atmo-tier-name" }, rm.label),
          h("span", { class: "fm-atmo-tier-badge" }, rm.badge),
        );
      }),
      surgeBtn,
    );
  };

  // -- Multi-Effect Layer Mixer Dock & User Custom Presets -----------------------------------------------------------
  const mixerDock = h("div", { class: "fm-atmo-mixer-dock" });
  const presetNameInput = h("input", {
    type: "text",
    class: "prop-input fm-atmo-preset-name-input",
    "data-user-preset-name": "true",
    maxlength: "48",
    placeholder:
      "Name your custom effect preset (e.g. EF5 Debris Tornado 2126)…",
    "aria-label": "Custom special effect preset name",
  });
  const presetCodeTextarea = h("textarea", {
    class: "prop-input fm-atmo-preset-code-box",
    "data-preset-code-box": "true",
    rows: "2",
    placeholder:
      "Paste a shareable preset JSON code here and click Apply Imported Code…",
    "aria-label": "Shareable preset code JSON",
  });

  const handleSaveUserPreset = async () => {
    const rawName = presetNameInput.value.trim();
    const defaultLabel = formatAtmosphereLabel(pickedEffect);
    const chosenName = (rawName || `My ${defaultLabel}`).slice(0, 48);
    await saveCustomAtmospherePreset({
      name: chosenName,
      effect: pickedEffect,
      intensity: pickedIntensity,
      tier: pickedTier,
      reactive: pickedReactive,
      layerMods: pickedLayerMods,
    });
    presetNameInput.value = "";
    renderMixer();
    toast(`Saved custom preset "${chosenName}".`, { kind: "info" });
  };

  presetNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      void handleSaveUserPreset();
    }
  });

  const updateLayerMod = (layerId, patch) => {
    const cur = { ...(pickedLayerMods[layerId] || {}), ...patch };
    if (cur.color === "") delete cur.color;
    pickedLayerMods[layerId] = cur;
    applyAtmosphere(
      pickedEffect,
      pickedIntensity,
      pickedTier,
      pickedReactive,
      pickedLayerMods,
    );
  };

  const renderMixer = () => {
    const activeIds = parseAtmosphereIds(pickedEffect);
    const mixToggleBtn = h(
      "button",
      {
        type: "button",
        class: `fm-atmo-mix-toggle${mixMode ? " is-active" : ""}`,
        "aria-pressed": String(mixMode),
        onclick: () => {
          mixMode = !mixMode;
          renderMixer();
          syncCardStates();
        },
      },
      mixMode
        ? `🔀 Mix Mode: ON (${activeIds.length}/${MAX_ATMOSPHERE_LAYERS} layers)`
        : `🔀 Mix Mode: Layer up to ${MAX_ATMOSPHERE_LAYERS} effects`,
    );

    const surpriseBtn = h(
      "button",
      {
        type: "button",
        class: "fm-atmo-random-mix",
        title: "Generate a creative 3-layer atmospheric combination",
        onclick: () => {
          const backdrops = ATMOSPHERE_OPTIONS.filter((o) =>
            [
              "grid",
              "nebula",
              "aurora",
              "waves",
              "beams",
              "portal",
              "radar",
              "physics",
              "future2126",
              "weather_storm",
            ].includes(o.engine),
          );
          const mids = ATMOSPHERE_OPTIONS.filter((o) =>
            [
              "stars",
              "mist",
              "network",
              "geometry",
              "dna",
              "circuit",
              "tesla",
              "future2126",
              "weather_storm",
            ].includes(o.engine),
          );
          const fronts = ATMOSPHERE_OPTIONS.filter((o) =>
            [
              "precip",
              "snow",
              "ember",
              "orbs",
              "glyph",
              "tesla",
              "weather_storm",
            ].includes(o.engine),
          );
          const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]?.id;
          const combo = [pick(backdrops), pick(mids), pick(fronts)].filter(
            Boolean,
          );
          mixMode = true;
          pickedEffect = combo.join("+");
          renderMixer();
          syncCardStates();
          applyAtmosphere(
            pickedEffect,
            pickedIntensity,
            pickedTier,
            pickedReactive,
            pickedLayerMods,
          );
        },
      },
      "🎲 Surprise Mix",
    );

    const activeLayersRow = h(
      "div",
      {
        class: "fm-atmo-active-layers",
        role: "region",
        "aria-label": "Active atmospheric layers",
      },
      activeIds.length === 0
        ? h(
            "span",
            { class: "fm-atmo-layer-empty" },
            "No active layers — pick any effect below, click + Mix on cards, or try a Signature Mix.",
          )
        : activeIds.map((id, idx) => {
            const opt = ATMOSPHERE_BY_ID.get(id);
            const mod = pickedLayerMods[id] || {};
            const curOpacity = mod.opacity ?? 100;
            const curSpeed = mod.speed ?? 1;
            const curColor = mod.color || "";
            return h(
              "div",
              { class: "fm-atmo-layer-item", "data-layer-row": id },
              h(
                "button",
                {
                  type: "button",
                  class: "fm-atmo-layer-chip",
                  "data-layer-id": id,
                  title: `Remove ${opt?.label || id} from mix`,
                  onclick: () => {
                    toggleLayerInMix(id);
                    renderMixer();
                    syncCardStates();
                    applyAtmosphere(
                      pickedEffect,
                      pickedIntensity,
                      pickedTier,
                      pickedReactive,
                      pickedLayerMods,
                    );
                  },
                },
                h("span", { class: "fm-atmo-layer-num" }, String(idx + 1)),
                h("span", {}, `${opt?.icon || "✨"} ${opt?.label || id}`),
                h(
                  "span",
                  { class: "fm-atmo-layer-remove", "aria-hidden": "true" },
                  "×",
                ),
              ),
              h(
                "span",
                {
                  class: "fm-atmo-layer-mods",
                  title: `Fine-tune opacity, speed, and color tint for ${opt?.label || id}`,
                },
                h("input", {
                  type: "range",
                  class: "fm-atmo-layer-opacity",
                  "data-layer-opacity": id,
                  min: "10",
                  max: "150",
                  step: "5",
                  value: String(curOpacity),
                  title: `Layer opacity (${curOpacity}%)`,
                  "aria-label": `${opt?.label || id} layer opacity`,
                  oninput: (e) => {
                    updateLayerMod(id, { opacity: Number(e.target.value) });
                  },
                }),
                h(
                  "select",
                  {
                    class: "prop-input fm-atmo-layer-speed",
                    "data-layer-speed": id,
                    title: "Layer animation speed multiplier",
                    "aria-label": `${opt?.label || id} layer speed`,
                    onchange: (e) => {
                      updateLayerMod(id, { speed: Number(e.target.value) });
                    },
                  },
                  ...[0.5, 0.75, 1, 1.5, 2, 3].map((spd) =>
                    h(
                      "option",
                      {
                        value: String(spd),
                        selected:
                          Math.abs(curSpeed - spd) < 0.05 ? "selected" : null,
                      },
                      `${spd}x`,
                    ),
                  ),
                ),
                h("input", {
                  type: "color",
                  class: "fm-atmo-layer-color",
                  "data-layer-color": id,
                  value: curColor || "#38bdf8",
                  title: curColor
                    ? `Custom tint ${curColor}`
                    : "Pick a custom color tint for this layer",
                  "aria-label": `${opt?.label || id} custom color tint`,
                  oninput: (e) => {
                    updateLayerMod(id, { color: e.target.value });
                  },
                }),
                curColor
                  ? h(
                      "button",
                      {
                        type: "button",
                        class: "fm-atmo-layer-color-reset",
                        "data-layer-color-reset": id,
                        title: "Reset layer color to theme palette",
                        onclick: () => {
                          updateLayerMod(id, { color: "" });
                          renderMixer();
                        },
                      },
                      "↺",
                    )
                  : null,
              ),
            );
          }),
    );

    const presetsRow = h(
      "div",
      {
        class: "fm-atmo-preset-row",
        role: "group",
        "aria-label": "Signature multi-effect mixes",
      },
      ...ATMOSPHERE_MIX_PRESETS.map((preset) => {
        const isCurrent = pickedEffect === preset.id;
        return h(
          "button",
          {
            type: "button",
            class: `fm-atmo-preset-btn${isCurrent ? " is-active" : ""}`,
            "data-mix": preset.id,
            title: preset.desc,
            "aria-pressed": String(isCurrent),
            onclick: () => {
              mixMode = true;
              pickedEffect = preset.id;
              renderMixer();
              syncCardStates();
              applyAtmosphere(
                pickedEffect,
                pickedIntensity,
                pickedTier,
                pickedReactive,
                pickedLayerMods,
              );
            },
          },
          h("span", { class: "fm-atmo-preset-icon" }, preset.icon),
          h("span", {}, preset.label),
        );
      }),
    );

    const userPresets = savedAtmospherePresets();
    const savePresetBtn = h(
      "button",
      {
        type: "button",
        class: "btn fm-atmo-save-preset-btn",
        "data-save-user-preset": "true",
        title:
          "Save current effect, layer mix, intensity, tier, reactive mode, and per-layer settings as a named preset",
        onclick: () => {
          void handleSaveUserPreset();
        },
      },
      "💾 Save Preset",
    );

    const exportPresetBtn = h(
      "button",
      {
        type: "button",
        class: "btn fm-atmo-save-preset-btn",
        "data-export-user-presets": "true",
        title: "Export current preset configuration as shareable JSON code",
        onclick: () => {
          showCodeBox = true;
          presetCodeTextarea.value = exportAtmospherePresetCode({
            name:
              presetNameInput.value.trim() ||
              formatAtmosphereLabel(pickedEffect),
            effect: pickedEffect,
            intensity: pickedIntensity,
            tier: pickedTier,
            reactive: pickedReactive,
            layerMods: pickedLayerMods,
          });
          renderMixer();
        },
      },
      "📤 Export Code",
    );

    const importPresetBtn = h(
      "button",
      {
        type: "button",
        class: "btn fm-atmo-save-preset-btn",
        "data-import-user-preset": "true",
        title: "Import a shareable preset JSON code",
        onclick: async () => {
          if (!showCodeBox || !presetCodeTextarea.value.trim()) {
            showCodeBox = true;
            renderMixer();
            presetCodeTextarea.focus();
            return;
          }
          try {
            const imported = await importAtmospherePresetCode(
              presetCodeTextarea.value,
            );
            pickedEffect = imported.effect;
            pickedIntensity = imported.intensity;
            pickedTier = imported.tier;
            pickedReactive = imported.reactive;
            pickedLayerMods = JSON.parse(
              JSON.stringify(imported.layerMods || {}),
            );
            mixMode = parseAtmosphereIds(pickedEffect).length > 1;
            intensitySlider.value = String(pickedIntensity);
            intensityOut.textContent = `${pickedIntensity}%`;
            renderTiers();
            updateTierHint();
            renderReactiveBar();
            updateReactiveHint();
            renderMixer();
            syncCardStates();
            applyAtmosphere(
              pickedEffect,
              pickedIntensity,
              pickedTier,
              pickedReactive,
              pickedLayerMods,
            );
            toast(`Imported preset "${imported.name}".`, { kind: "info" });
          } catch (err) {
            toast(err?.message || "Invalid preset code.", { kind: "error" });
          }
        },
      },
      "📥 Import Code",
    );

    const userPresetsList = h(
      "div",
      {
        class: "fm-atmo-user-presets-list",
        role: "group",
        "aria-label": "My saved special effects presets",
      },
      userPresets.length === 0
        ? h(
            "span",
            { class: "fm-atmo-layer-empty", "data-user-presets-empty": "true" },
            "No custom presets saved yet — name & save your favorite effect, layer mix, and intensity above for 1-click recall.",
          )
        : userPresets.map((up) => {
            const isCurrent =
              pickedEffect === up.effect && pickedIntensity === up.intensity;
            const summary = `${formatAtmosphereLabel(up.effect)} · ${up.intensity}%`;
            return h(
              "span",
              {
                class: `fm-atmo-user-preset-chip${isCurrent ? " is-active" : ""}`,
              },
              h(
                "button",
                {
                  type: "button",
                  class: `fm-atmo-user-preset-btn${isCurrent ? " is-active" : ""}`,
                  "data-user-preset": up.name,
                  "aria-pressed": String(isCurrent),
                  title: `Apply "${up.name}" (${summary})`,
                  onclick: () => {
                    pickedEffect = normalizeAtmosphereSpec(up.effect);
                    pickedIntensity = Math.max(
                      10,
                      Math.min(100, Number(up.intensity) || 60),
                    );
                    if (up.tier && VALID_TIERS.has(up.tier))
                      pickedTier = up.tier;
                    if (up.reactive && VALID_REACTIVE_MODES.has(up.reactive))
                      pickedReactive = up.reactive;
                    if (up.layerMods && typeof up.layerMods === "object") {
                      pickedLayerMods = JSON.parse(
                        JSON.stringify(up.layerMods),
                      );
                    }
                    mixMode = parseAtmosphereIds(pickedEffect).length > 1;
                    intensitySlider.value = String(pickedIntensity);
                    intensityOut.textContent = `${pickedIntensity}%`;
                    renderTiers();
                    updateTierHint();
                    renderReactiveBar();
                    updateReactiveHint();
                    renderMixer();
                    syncCardStates();
                    applyAtmosphere(
                      pickedEffect,
                      pickedIntensity,
                      pickedTier,
                      pickedReactive,
                      pickedLayerMods,
                    );
                  },
                },
                h("span", { class: "fm-atmo-user-preset-star" }, "⭐"),
                h("span", { class: "fm-atmo-user-preset-title" }, up.name),
                h(
                  "span",
                  { class: "fm-atmo-user-preset-meta" },
                  `${up.intensity}%`,
                ),
              ),
              h(
                "button",
                {
                  type: "button",
                  class: "fm-atmo-user-preset-del",
                  "data-delete-user-preset": up.name,
                  title: `Delete preset "${up.name}"`,
                  "aria-label": `Delete preset ${up.name}`,
                  onclick: async (e) => {
                    e.stopPropagation();
                    await deleteCustomAtmospherePreset(up.name);
                    renderMixer();
                    toast(`Deleted preset "${up.name}".`, { kind: "info" });
                  },
                },
                "×",
              ),
            );
          }),
    );

    const userPresetsBar = h(
      "div",
      { class: "fm-atmo-user-presets-bar" },
      h(
        "div",
        { class: "fm-atmo-user-presets-form" },
        h(
          "strong",
          { class: "fm-atmo-user-presets-label" },
          "💾 My Custom Presets:",
        ),
        presetNameInput,
        savePresetBtn,
        exportPresetBtn,
        importPresetBtn,
      ),
      showCodeBox ? presetCodeTextarea : null,
      userPresetsList,
    );

    mixerDock.replaceChildren(
      h(
        "div",
        { class: "fm-atmo-mixer-head" },
        h(
          "strong",
          {},
          `Multi-Effect Layer Mixer — Combine up to ${MAX_ATMOSPHERE_LAYERS} effects with per-layer speed, opacity & tint`,
        ),
        h("div", { class: "fm-atmo-mixer-actions" }, mixToggleBtn, surpriseBtn),
      ),
      activeLayersRow,
      presetsRow,
      userPresetsBar,
    );
  };

  // -- Search, Category, Tier & Animation Engine Filter Bar ----------------------------------------------------------
  let activeTierFilter = "all";
  let activeAnimFilter = "all";

  const ATMO_TIER_FILTERS = [
    { id: "all", label: "All Tiers (194)" },
    { id: "ultra", label: "🚀 Ultra / M4 Extreme Tier (99)" },
    { id: "medium", label: "✨ Medium / Balanced Tier (55)" },
    { id: "low", label: "⚡ Low / Eco Tier (40)" },
  ];

  const ATMO_ANIM_FILTERS = [
    { id: "all", label: "All Animations" },
    { id: "weather_storm", label: "🌪️ Supercells, Tornadoes & Debris Storms" },
    { id: "future2126", label: "🛸 Year 2126 Hyper-Dimensional" },
    { id: "tesla", label: "⚡ High-Voltage Arcs (Tesla)" },
    { id: "physics", label: "⚛️ Relativistic & Chaos Physics" },
    { id: "interactive", label: "🎯 Cursor-Interactive" },
    { id: "particles", label: "🌧️ Falling & Rising Particles" },
    { id: "waves", label: "🌌 Waves, Beams & Nebulae" },
    { id: "rings", label: "🌀 Grids, Portals & Helices" },
  ];

  const matchesAtmoAnim = (opt, anim) => {
    if (!anim || anim === "all" || opt.id === "none") return true;
    const e = opt.engine;
    if (anim === "weather_storm")
      return e === "weather_storm" || opt.cat === "weather";
    if (anim === "future2126") return e === "future2126";
    if (anim === "tesla") return e === "tesla";
    if (anim === "physics") return e === "physics";
    if (anim === "interactive")
      return [
        "tesla",
        "physics",
        "future2126",
        "weather_storm",
        "orbs",
        "network",
        "portal",
        "radar",
      ].includes(e);
    if (anim === "particles")
      return [
        "precip",
        "snow",
        "ember",
        "stars",
        "glyph",
        "weather_storm",
      ].includes(e);
    if (anim === "waves")
      return ["waves", "beams", "aurora", "nebula", "mist"].includes(e);
    if (anim === "rings")
      return ["grid", "portal", "radar", "dna", "circuit", "geometry"].includes(
        e,
      );
    return true;
  };

  const searchInput = h("input", {
    type: "search",
    class: "prop-input fm-atmo-search",
    placeholder:
      "Search 194 effects (e.g. tornado, hurricane, leaves, debris, red sprite, derecho, tesseract, tesla)…",
    "aria-label": "Search atmospheric effects",
  });
  const catBar = h("div", {
    class: "fm-atmo-cat-bar",
    role: "tablist",
    "aria-label": "Effect categories",
  });
  const tierFilterBar = h("div", {
    class: "fm-atmo-cat-bar fm-atmo-tier-filter-bar",
    role: "tablist",
    "aria-label": "Filter effects by tier",
  });
  const animFilterBar = h("div", {
    class: "fm-atmo-cat-bar fm-atmo-anim-filter-bar",
    role: "tablist",
    "aria-label": "Filter effects by animation style",
  });

  const renderCatBar = () => {
    catBar.replaceChildren(
      ...ATMOSPHERE_CATEGORIES.map((cat) => {
        const active = activeCat === cat.id;
        return h(
          "button",
          {
            type: "button",
            class: `fm-atmo-cat-btn${active ? " is-active" : ""}`,
            "data-cat": cat.id,
            "aria-pressed": String(active),
            onclick: () => {
              activeCat = cat.id;
              renderCatBar();
              renderCards();
            },
          },
          cat.label,
        );
      }),
    );
  };

  const renderTierFilterBar = () => {
    tierFilterBar.replaceChildren(
      ...ATMO_TIER_FILTERS.map((tf) => {
        const active = activeTierFilter === tf.id;
        return h(
          "button",
          {
            type: "button",
            class: `fm-atmo-cat-btn${active ? " is-active" : ""}`,
            "data-tier-filter": tf.id,
            "aria-pressed": String(active),
            onclick: () => {
              activeTierFilter = tf.id;
              renderTierFilterBar();
              renderCards();
            },
          },
          tf.label,
        );
      }),
    );
  };

  const renderAnimFilterBar = () => {
    animFilterBar.replaceChildren(
      ...ATMO_ANIM_FILTERS.map((af) => {
        const active = activeAnimFilter === af.id;
        return h(
          "button",
          {
            type: "button",
            class: `fm-atmo-cat-btn${active ? " is-active" : ""}`,
            "data-anim-filter": af.id,
            "aria-pressed": String(active),
            onclick: () => {
              activeAnimFilter = af.id;
              renderAnimFilterBar();
              renderCards();
            },
          },
          af.label,
        );
      }),
    );
  };

  searchInput.addEventListener("input", () => {
    searchQuery = searchInput.value.trim().toLowerCase();
    renderCards();
  });

  const sectionsContainer = h("div", { class: "fm-atmo-sections" });
  const kbStatusText = h("span", {
    class: "fm-atmo-kb-status",
    "data-atmo-kb-status": "true",
  });

  const allVisibleCards = () =>
    /** @type {HTMLElement[]} */ ([
      ...sectionsContainer.querySelectorAll(".fm-atmo-card"),
    ]);

  const updateKbStatus = () => {
    const cards = allVisibleCards();
    const activeIds = parseAtmosphereIds(pickedEffect);
    const primaryId = activeIds[0] || "none";
    const idx = cards.findIndex((c) => c.dataset.atmo === primaryId);
    const posLabel =
      idx >= 0 ? `${idx + 1} / ${cards.length}` : `${cards.length} shown`;
    kbStatusText.textContent = `⚡ Live Preview: ${formatAtmosphereLabel(pickedEffect)} (${posLabel}) · Keys: ← ↑ ↓ → · PgUp/PgDn (±8) · [ / ] step · + / - intensity · Shift+Space layer`;
  };

  const syncCardStates = () => {
    const activeIds = parseAtmosphereIds(pickedEffect);
    const cards = allVisibleCards();
    let anyTabZero = false;
    for (const card of cards) {
      const id = card.dataset.atmo || "none";
      const layerIdx = activeIds.indexOf(id);
      const active = id === "none" ? activeIds.length === 0 : layerIdx >= 0;
      card.classList.toggle("is-active", active);
      card.setAttribute("aria-pressed", String(active));
      const isPrimary =
        (id === "none" && activeIds.length === 0) || layerIdx === 0;
      if (isPrimary && !anyTabZero) {
        card.setAttribute("tabindex", "0");
        anyTabZero = true;
      } else {
        card.setAttribute("tabindex", "-1");
      }
      const chip = /** @type {HTMLElement | null} */ (
        card.querySelector(".fm-atmo-mix-chip")
      );
      if (chip) {
        chip.classList.toggle("is-layered", layerIdx >= 0);
        chip.textContent = layerIdx >= 0 ? `Layer ${layerIdx + 1}` : "+ Mix";
        chip.title =
          layerIdx >= 0
            ? `Layer ${layerIdx + 1} in mix (click to toggle)`
            : "Add/toggle this effect as a layer";
      }
    }
    if (!anyTabZero && cards[0]) cards[0].setAttribute("tabindex", "0");
    updateKbStatus();
  };

  const renderCards = () => {
    const activeIds = parseAtmosphereIds(pickedEffect);
    const visibleSections = ATMOSPHERE_SECTIONS.filter(
      (sec) => activeTierFilter === "all" || sec.tier === activeTierFilter,
    );
    sectionsContainer.replaceChildren(
      ...visibleSections.map((sec) => {
        const sectionOptions = ATMOSPHERE_OPTIONS.filter((opt) => {
          if (opt.section !== sec.tier) return false;
          if (activeCat !== "all" && opt.cat !== activeCat && opt.id !== "none")
            return false;
          if (!matchesAtmoAnim(opt, activeAnimFilter)) return false;
          if (searchQuery) {
            const hay =
              `${opt.id} ${opt.label} ${opt.badge} ${opt.desc} ${opt.cat} ${opt.engine} ${opt.section}`.toLowerCase();
            if (!hay.includes(searchQuery)) return false;
          }
          return true;
        });
        const grid = h(
          "div",
          { class: "fm-atmo-grid", role: "group", "aria-label": sec.title },
          ...sectionOptions.map((opt) => {
            const layerIdx = activeIds.indexOf(opt.id);
            const active =
              opt.id === "none" ? activeIds.length === 0 : layerIdx >= 0;
            const mixChip =
              opt.id !== "none"
                ? h(
                    "span",
                    {
                      class: `fm-atmo-mix-chip${layerIdx >= 0 ? " is-layered" : ""}`,
                      title:
                        layerIdx >= 0
                          ? `Layer ${layerIdx + 1} in mix (click to toggle)`
                          : "Add/toggle this effect as a layer",
                      onclick: (e) => {
                        e.stopPropagation();
                        toggleLayerInMix(opt.id);
                        if (parseAtmosphereIds(pickedEffect).length > 1)
                          mixMode = true;
                        renderMixer();
                        syncCardStates();
                        applyAtmosphere(
                          pickedEffect,
                          pickedIntensity,
                          pickedTier,
                          pickedReactive,
                          pickedLayerMods,
                        );
                      },
                    },
                    layerIdx >= 0 ? `Layer ${layerIdx + 1}` : "+ Mix",
                  )
                : null;
            return h(
              "button",
              {
                type: "button",
                class: `fm-atmo-card fm-atmo-card-${sec.tier}${active ? " is-active" : ""}`,
                "data-atmo": opt.id,
                "data-atmo-tier": sec.tier,
                "data-atmo-engine": opt.engine,
                "aria-pressed": String(active),
                onclick: (e) => {
                  if (opt.id === "none") {
                    pickedEffect = "none";
                  } else if (
                    mixMode ||
                    e?.shiftKey ||
                    e?.metaKey ||
                    e?.ctrlKey
                  ) {
                    toggleLayerInMix(opt.id);
                  } else {
                    pickedEffect = opt.id;
                  }
                  renderMixer();
                  syncCardStates();
                  applyAtmosphere(
                    pickedEffect,
                    pickedIntensity,
                    pickedTier,
                    pickedReactive,
                    pickedLayerMods,
                  );
                },
              },
              h(
                "div",
                {
                  class: "fm-atmo-preview",
                  "data-preview": opt.id,
                  "data-engine": opt.engine,
                  "aria-hidden": "true",
                },
                h("span", { class: "fm-atmo-preview-layer fm-atmo-preview-a" }),
                h("span", { class: "fm-atmo-preview-layer fm-atmo-preview-b" }),
                h("span", { class: "fm-atmo-icon" }, opt.icon),
                h("span", { class: "fm-atmo-chip" }, opt.badge),
                mixChip,
              ),
              h(
                "div",
                { class: "fm-atmo-card-body" },
                h("span", { class: "fm-atmo-label" }, opt.label),
                h("span", { class: "fm-atmo-desc" }, opt.desc),
              ),
            );
          }),
        );
        return h(
          "section",
          {
            class: `fm-atmo-section fm-atmo-section-${sec.tier}`,
            "data-tier-section": sec.tier,
          },
          h(
            "div",
            { class: "fm-atmo-section-head" },
            h("h3", {}, sec.title),
            h("span", { class: "fm-atmo-section-badge" }, sec.badge),
          ),
          h("p", { class: "hint fm-atmo-section-sub" }, sec.subtitle),
          grid,
        );
      }),
    );
    syncCardStates();
  };

  const previewCardElement = (card, focusIt = true) => {
    if (!card) return;
    const id = card.dataset.atmo || "none";
    pickedEffect = id;
    renderMixer();
    syncCardStates();
    applyAtmosphere(
      pickedEffect,
      pickedIntensity,
      pickedTier,
      pickedReactive,
      pickedLayerMods,
    );
    if (focusIt) {
      card.setAttribute("tabindex", "0");
      card.focus({ preventScroll: true });
      card.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
  };

  const stepCardFrom = (fromCard, key) => {
    const all = allVisibleCards();
    if (!all.length) return null;
    const i = Math.max(0, all.indexOf(fromCard));
    if (key === "Home") return all[0];
    if (key === "End") return all[all.length - 1];
    if (key === "ArrowLeft") return all[(i - 1 + all.length) % all.length];
    if (key === "ArrowRight") return all[(i + 1) % all.length];
    if (key === "PageUp") return all[Math.max(0, i - 8)];
    if (key === "PageDown") return all[Math.min(all.length - 1, i + 8)];
    const r = fromCard.getBoundingClientRect?.() ?? {
      left: 0,
      top: 0,
      width: 0,
      height: 0,
    };
    const down = key === "ArrowDown";
    if (r.width > 0 && r.height > 0) {
      const x = r.left + r.width / 2;
      const rows = /** @type {Array<[HTMLElement, DOMRect]>} */ (
        all.map((c) => [c, c.getBoundingClientRect()])
      ).filter(([, b]) => (down ? b.top > r.top + 4 : b.top < r.top - 4));
      if (rows.length) {
        const rowTop = down
          ? Math.min(...rows.map(([, b]) => b.top))
          : Math.max(...rows.map(([, b]) => b.top));
        const row = rows.filter(([, b]) => Math.abs(b.top - rowTop) < 8);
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

  const stepByDelta = (delta) => {
    const all = allVisibleCards();
    if (!all.length) return;
    const activeIds = parseAtmosphereIds(pickedEffect);
    const primaryId = activeIds[0] || "none";
    const curIdx = all.findIndex((c) => c.dataset.atmo === primaryId);
    const nextIdx =
      curIdx < 0
        ? delta > 0
          ? 0
          : all.length - 1
        : (curIdx + delta + all.length) % all.length;
    previewCardElement(all[nextIdx], true);
  };

  sectionsContainer.addEventListener("focusin", (e) => {
    const target = /** @type {Element | null} */ (e.target);
    const card = /** @type {HTMLElement | null} */ (
      target?.closest?.(".fm-atmo-card") ?? null
    );
    if (!card) return;
    const id = card.dataset.atmo || "none";
    if (!mixMode && pickedEffect !== id) {
      pickedEffect = id;
      renderMixer();
      syncCardStates();
      applyAtmosphere(
        pickedEffect,
        pickedIntensity,
        pickedTier,
        pickedReactive,
        pickedLayerMods,
      );
    }
  });

  sectionsContainer.addEventListener("keydown", (e) => {
    const target = /** @type {Element | null} */ (e.target);
    const card = /** @type {HTMLElement | null} */ (
      target?.closest?.(".fm-atmo-card") ?? null
    );
    if (!card || e.altKey || e.ctrlKey || e.metaKey) return;
    if (
      [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
        "PageUp",
        "PageDown",
      ].includes(e.key)
    ) {
      e.preventDefault();
      const target = stepCardFrom(card, e.key);
      if (target) previewCardElement(target, true);
      return;
    }
    if ((e.key === " " || e.key === "Enter") && e.shiftKey) {
      e.preventDefault();
      const id = card.dataset.atmo || "none";
      if (id !== "none") {
        toggleLayerInMix(id);
        if (parseAtmosphereIds(pickedEffect).length > 1) mixMode = true;
        renderMixer();
        syncCardStates();
        applyAtmosphere(
          pickedEffect,
          pickedIntensity,
          pickedTier,
          pickedReactive,
          pickedLayerMods,
        );
      }
      return;
    }
    if (e.key === "+" || e.key === "=" || e.key === "-" || e.key === "_") {
      e.preventDefault();
      const step = e.key === "+" || e.key === "=" ? 5 : -5;
      pickedIntensity = Math.max(10, Math.min(100, pickedIntensity + step));
      intensitySlider.value = String(pickedIntensity);
      intensityOut.textContent = `${pickedIntensity}%`;
      applyAtmosphere(
        pickedEffect,
        pickedIntensity,
        pickedTier,
        pickedReactive,
        pickedLayerMods,
      );
    }
  });

  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const all = allVisibleCards();
      const activeCard =
        sectionsContainer.querySelector(".fm-atmo-card.is-active") || all[0];
      if (activeCard) previewCardElement(activeCard, true);
    }
  });

  renderTiers();
  updateTierHint();
  renderReactiveBar();
  updateReactiveHint();
  renderMixer();
  renderCatBar();
  renderTierFilterBar();
  renderAnimFilterBar();
  renderCards();

  const kbScrubberBar = h(
    "div",
    { class: "fm-atmo-kb-bar" },
    h(
      "div",
      { class: "fm-atmo-kb-btns" },
      h(
        "button",
        {
          type: "button",
          class: "btn fm-atmo-step-btn",
          "data-atmo-step": "-1",
          title: "Preview previous effect ( [ or Left Arrow )",
          onclick: () => stepByDelta(-1),
        },
        "◀ Prev Effect",
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn fm-atmo-step-btn",
          "data-atmo-step": "1",
          title: "Preview next effect ( ] or Right Arrow )",
          onclick: () => stepByDelta(1),
        },
        "Next Effect ▶",
      ),
    ),
    kbStatusText,
  );

  const themeSyncBar = h(
    "div",
    { class: "fm-atmo-theme-sync" },
    h(
      "span",
      { class: "fm-atmo-sync-dots", "aria-hidden": "true" },
      h("span", { class: "fm-atmo-sync-dot fm-atmo-sync-dot-1" }),
      h("span", { class: "fm-atmo-sync-dot fm-atmo-sync-dot-2" }),
      h("span", { class: "fm-atmo-sync-dot fm-atmo-sync-dot-3" }),
    ),
    h(
      "span",
      { class: "fm-atmo-sync-text" },
      "194 Procedural Effects + 48 Signature Mixes · Harmonized with your active theme’s palette",
    ),
  );

  const filterBar = h(
    "div",
    { class: "fm-atmo-filter-bar" },
    searchInput,
    kbScrubberBar,
    catBar,
    tierFilterBar,
    animFilterBar,
  );

  const dlg = openDialog({
    title: "Atmospheric special effects",
    wide: true,
    body: [
      themeSyncBar,
      h(
        "div",
        { class: "fm-atmo-tier-box" },
        h("strong", {}, "Hardware graphics tier"),
        tierBar,
        tierHint,
      ),
      h(
        "div",
        { class: "fm-atmo-tier-box fm-atmo-reactive-box" },
        h("strong", {}, "Reactive physics & telemetry modulation"),
        reactiveBar,
        reactiveHint,
      ),
      mixerDock,
      filterBar,
      sectionsContainer,
      h(
        "label",
        { class: "fm-atmo-intensity" },
        h("span", {}, "Intensity & particle density"),
        intensitySlider,
        intensityOut,
      ),
    ],
    buttons: [
      { label: "Turn off", value: "off" },
      { label: "Cancel", value: null },
      { label: "Apply effect", value: "save", primary: true },
    ],
    initialFocus: searchInput,
  });

  // Allow [ and ] anywhere in the dialog (when not typing in search or preset name) to rapid-step through visible effects
  const dialogEl =
    sectionsContainer.closest(".modal-backdrop") ||
    sectionsContainer.parentElement;
  dialogEl?.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (
      e.target === searchInput ||
      e.target === presetNameInput ||
      e.target === presetCodeTextarea
    )
      return;
    if (e.key === "[" || e.key === "]") {
      e.preventDefault();
      stepByDelta(e.key === "]" ? 1 : -1);
    }
  });

  const choice = await dlg.result;
  if (choice === "save") {
    if (pickedEffect !== "none" && state.settings)
      state.settings.themeFxOff = false;
    await saveSettings({
      atmosphere: pickedEffect,
      atmosphereIntensity: pickedIntensity,
      atmosphereTier: pickedTier,
      atmosphereReactive: pickedReactive,
      atmosphereLayerMods: pickedLayerMods,
      ...(pickedEffect !== "none" ? { themeFxOff: false } : {}),
    });
    applyAtmosphere(
      pickedEffect,
      pickedIntensity,
      pickedTier,
      pickedReactive,
      pickedLayerMods,
    );
    const label = formatAtmosphereLabel(pickedEffect);
    const tierLabel =
      HARDWARE_TIERS.find(
        (t) => t.id === (pickedTier === "auto" ? detectedTier : pickedTier),
      )?.label || pickedTier;
    toast(
      pickedEffect === "none"
        ? "Atmospheric effects turned off."
        : `Atmosphere set to ${label} (${tierLabel}).`,
      { kind: "info" },
    );
  } else if (choice === "off") {
    await saveSettings({ atmosphere: "none" });
    applyAtmosphere(
      "none",
      pickedIntensity,
      pickedTier,
      pickedReactive,
      pickedLayerMods,
    );
    toast("Atmospheric effects turned off.", { kind: "info" });
  } else {
    applyAtmosphere(
      savedEffect,
      savedIntensity,
      savedTier,
      savedReactive,
      savedLayerMods,
    );
  }
}
