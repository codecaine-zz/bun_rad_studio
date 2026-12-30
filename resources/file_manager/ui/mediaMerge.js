// Media Merge Studio: combine audio tracks, mix/duck audio layers, join videos across mixed codecs/sizes/silent
// clips, build video collages/PiP, mux video + audio tracks, and create photo slideshow videos.
import { ApiError, call } from "./api.js";
import { clear, h } from "./dom.js";
import { toast } from "./menus.js";
import { refresh } from "./nav.js";
import { currentPath } from "./pane.js";
import { registerPowerTab } from "./power.js";
import { selectedEntries } from "./selection.js";
import { emit } from "./state.js";
import {
  baseName,
  extOf,
  group,
  select,
  slider,
  toggle,
} from "./studioCommon.js";

const VIDEO_EXTS = new Set([
  "mp4",
  "mov",
  "mkv",
  "avi",
  "webm",
  "m4v",
  "wmv",
  "flv",
  "mpg",
  "mpeg",
  "3gp",
  "ts",
]);
const AUDIO_EXTS = new Set([
  "mp3",
  "wav",
  "flac",
  "aac",
  "m4a",
  "ogg",
  "opus",
  "wma",
  "aiff",
  "aif",
]);
const IMAGE_EXTS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "bmp",
  "tif",
  "tiff",
]);

export const isMergeableMedia = (name) => {
  const e = extOf(name);
  return VIDEO_EXTS.has(e) || AUDIO_EXTS.has(e) || IMAGE_EXTS.has(e);
};

export function detectMergeMode(names) {
  const exts = names.map(extOf);
  const vCount = exts.filter((e) => VIDEO_EXTS.has(e)).length;
  const aCount = exts.filter((e) => AUDIO_EXTS.has(e)).length;
  const iCount = exts.filter((e) => IMAGE_EXTS.has(e)).length;
  if (vCount === 1 && aCount >= 1) return "video-mux";
  if (iCount >= 2 && vCount === 0) return "slideshow";
  if (aCount >= 2 && vCount === 0) return "audio-join";
  return "video-join";
}

const MODES = [
  { id: "video-join", label: "Join Video", icon: "🎬" },
  { id: "audio-join", label: "Join Audio", icon: "🎵" },
  { id: "audio-mix", label: "Mix Audio", icon: "🎚️" },
  { id: "video-layout", label: "Video Collage", icon: "🧩" },
  { id: "video-mux", label: "Mux Video + Audio", icon: "🔊" },
  { id: "slideshow", label: "Photo Slideshow", icon: "🖼️" },
];

const MODE_PRESETS = {
  "video-join": [
    [
      "Smart Auto Join",
      { method: "auto", transition: "none", normalize: false },
    ],
    ["Fast Lossless Copy", { method: "same", transition: "none" }],
    [
      "Smooth Crossfade",
      {
        method: "reencode",
        transition: "fade",
        transitionDuration: 0.75,
        normalize: true,
      },
    ],
    [
      "Reels 9:16 Blur-Fill",
      { method: "reencode", size: "1080x1920", fit: "blur", normalize: true },
    ],
    [
      "Chaptered Compilation",
      { method: "reencode", chapters: true, normalize: true },
    ],
  ],
  "audio-join": [
    [
      "Smart Auto Join",
      { method: "auto", crossfade: 0, gap: 0, normalize: false },
    ],
    [
      "Seamless Crossfade",
      { method: "reencode", crossfade: 2, fadeCurve: "qsin", normalize: true },
    ],
    [
      "Podcast Episode",
      {
        method: "reencode",
        gap: 1,
        normalize: true,
        trimSilence: true,
        chapters: true,
        format: "mp3",
      },
    ],
    [
      "Audiobook (M4B)",
      {
        method: "reencode",
        gap: 0.5,
        normalize: true,
        chapters: true,
        format: "m4b",
        quality: "compact",
      },
    ],
  ],
  "audio-mix": [
    [
      "Equal Layer Mix",
      { balance: "equal", duration: "longest", normalize: true },
    ],
    [
      "Voiceover + Auto-Duck",
      { balance: "duck", duration: "longest", normalize: true },
    ],
    [
      "Lead + Soft Backing",
      { balance: "lead", duration: "shortest", normalize: true },
    ],
  ],
  "video-layout": [
    [
      "Side-by-Side (16:9)",
      { layout: "hstack", size: "1280x720", audioMode: "first" },
    ],
    [
      "Top & Bottom (9:16)",
      { layout: "vstack", size: "1080x1920", audioMode: "first" },
    ],
    ["2×2 Quad Grid", { layout: "grid", size: "1920x1080", audioMode: "mix" }],
    [
      "Reaction PiP",
      {
        layout: "pip",
        pipCorner: "bottom-right",
        pipScale: 28,
        audioMode: "mix",
      },
    ],
  ],
  "video-mux": [
    ["Replace Audio (Fast)", { muxMode: "replace", loopAudio: true }],
    [
      "Auto-Duck Background Music",
      { muxMode: "duck", bgVolume: 35, loopAudio: true },
    ],
    ["Mix Equal + Loop", { muxMode: "mix", bgVolume: 50, loopAudio: true }],
    ["Multi-Track Selectable (MKV)", { muxMode: "multitrack", format: "mkv" }],
  ],
  slideshow: [
    [
      "Classic 16:9 Crossfade",
      {
        slideDuration: 3,
        transition: "fade",
        aspect: "16:9",
        fit: "blur",
        kenBurns: false,
      },
    ],
    [
      "Reels 9:16 Ken Burns",
      {
        slideDuration: 3,
        transition: "fade",
        aspect: "9:16",
        fit: "blur",
        kenBurns: true,
      },
    ],
    [
      "Square 1:1 Crisp",
      {
        slideDuration: 2.5,
        transition: "dissolve",
        aspect: "1:1",
        fit: "crop",
        kenBurns: false,
      },
    ],
  ],
};

function fmtDur(sec) {
  if (typeof sec !== "number" || !Number.isFinite(sec) || sec < 0) return "";
  const total = Math.round(sec * 10) / 10;
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const rem = (total % 60).toFixed(1).replace(/\.0$/, "");
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(Math.floor(total % 60)).padStart(2, "0")}`;
  }
  return mins > 0
    ? `${mins}:${String(Math.floor(total % 60)).padStart(2, "0")}`
    : `${rem}s`;
}

function demoProbeFixture() {
  const clips = [
    {
      path: "/demo/media/intro_1080p.mp4",
      ext: "mp4",
      kind: "video",
      duration: 14.5,
      hasVideo: true,
      hasAudio: true,
      videoCodec: "h264",
      width: 1920,
      height: 1080,
      fps: 30,
      pixFmt: "yuv420p",
      sar: "1:1",
      rotation: 0,
      audioCodec: "aac",
      sampleRate: 48000,
      channels: 2,
      channelLayout: "stereo",
      sizeBytes: 4_200_000,
    },
    {
      path: "/demo/media/screen_capture_silent.mkv",
      ext: "mkv",
      kind: "video",
      duration: 28.0,
      hasVideo: true,
      hasAudio: false,
      videoCodec: "h264",
      width: 1280,
      height: 720,
      fps: 60,
      pixFmt: "yuv420p",
      sar: "1:1",
      rotation: 0,
      audioCodec: null,
      sampleRate: null,
      channels: null,
      channelLayout: null,
      sizeBytes: 6_100_000,
    },
    {
      path: "/demo/media/outro_vertical.mov",
      ext: "mov",
      kind: "video",
      duration: 9.2,
      hasVideo: true,
      hasAudio: true,
      videoCodec: "hevc",
      width: 1080,
      height: 1920,
      fps: 30,
      pixFmt: "yuv420p",
      sar: "1:1",
      rotation: 0,
      audioCodec: "aac",
      sampleRate: 44100,
      channels: 1,
      channelLayout: "mono",
      sizeBytes: 2_800_000,
    },
  ];
  return {
    clips,
    compatibility: {
      canStreamCopy: false,
      reasons: [
        "Mixed file formats (mp4, mkv, mov)",
        "Different resolutions (1920×1080 vs 1280×720 vs 1080×1920)",
        "Different frame rates (30 fps vs 60 fps)",
        "Some clips have audio and some are silent",
      ],
      recommendedMode: "reencode",
      anyHasVideo: true,
      allHaveVideo: true,
      anyHasAudio: true,
      allHaveAudio: false,
      totalDuration: 51.7,
    },
  };
}

async function waitForMergeJob(id) {
  for (;;) {
    await new Promise((r) => setTimeout(r, 400));
    const job = (await call("jobs/list")).jobs.find((j) => j.id === id);
    if (!job) return null;
    if (!["queued", "running", "pending"].includes(job.state)) return job;
  }
}

function mount(root) {
  let mode = "video-join";
  let queue = [];
  let volumes = [];
  let probeClips = [];
  let compat = null;
  let probing = false;
  let dragFrom = -1;

  const isDemo =
    typeof window !== "undefined" && window.location.search.includes("demo=1");

  const statusEl = h("p", {
    class: "pw-status",
    role: "status",
    "aria-live": "polite",
  });
  const savedLink = h("span", { class: "pw-mono mm-saved" });
  const queueList = h("div", {
    class: "mm-queue",
    role: "list",
    "aria-label": "Merge clip queue",
  });
  const compatBanner = h("div", { class: "mm-compat" });
  const presetsRow = h("div", { class: "pw-row st-presets mm-presets" });
  const customNameInput = h("input", {
    type: "text",
    class: "pw-mono mm-outname",
    id: "mm-output-name",
    placeholder: "Output filename (optional, e.g. Episode 04)",
    "aria-label": "Custom output filename",
    maxlength: "80",
  });
  const pathInput = h("input", {
    type: "text",
    class: "pw-mono st-path",
    id: "mm-path-input",
    placeholder: "Type or paste a media path to append to queue",
    "aria-label": "Media file path to add",
  });
  const mergeBtn = h(
    "button",
    {
      type: "button",
      class: "pw-btn primary",
      id: "mm-merge-btn",
      disabled: true,
    },
    "Merge & Save",
  );

  const tabButtons = new Map();
  const tablist = h(
    "div",
    {
      class: "mm-tablist",
      role: "tablist",
      "aria-label": "Media merge modes",
    },
    MODES.map((m) => {
      const btn = h(
        "button",
        {
          type: "button",
          role: "tab",
          class: "mm-tab",
          id: `mm-tab-${m.id}`,
          "aria-selected": m.id === mode ? "true" : "false",
          tabindex: m.id === mode ? "0" : "-1",
          onclick: () => setMode(m.id),
        },
        `${m.icon} ${m.label}`,
      );
      tabButtons.set(m.id, btn);
      return btn;
    }),
  );

  tablist.addEventListener("keydown", (e) => {
    const idx = MODES.findIndex((m) => m.id === mode);
    if (idx < 0) return;
    let next = -1;
    if (e.key === "ArrowRight") next = (idx + 1) % MODES.length;
    else if (e.key === "ArrowLeft")
      next = (idx - 1 + MODES.length) % MODES.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = MODES.length - 1;
    if (next >= 0) {
      e.preventDefault();
      const target = MODES[next];
      setMode(target.id);
      tabButtons.get(target.id)?.focus();
    }
  });

  const noop = () => syncOptionVisibility();
  const ctl = {
    method: select({
      id: "method",
      label: "Method",
      value: "auto",
      choices: [
        ["auto", "Smart Auto (copy if matching, else adapt)"],
        ["same", "Fast lossless copy (must match)"],
        ["reencode", "Always re-encode"],
      ],
      tip: "Smart Auto avoids quality loss whenever clips match.",
      onInput: noop,
    }),
    size: select({
      id: "size",
      label: "Canvas size",
      value: "auto-first",
      choices: [
        ["auto-first", "Match first clip"],
        ["auto-max", "Largest clip size"],
        ["1920x1080", "1920 × 1080 (1080p)"],
        ["1280x720", "1280 × 720 (720p)"],
        ["3840x2160", "3840 × 2160 (4K)"],
        ["1080x1920", "1080 × 1920 (9:16 Reels)"],
        ["1080x1080", "1080 × 1080 (1:1 Square)"],
        ["854x480", "854 × 480 (480p)"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    fit: select({
      id: "fit",
      label: "Aspect fit",
      value: "pad",
      choices: [
        ["pad", "Letterbox / black bars"],
        ["blur", "Blur-fill background"],
        ["crop", "Zoom & crop to fill"],
        ["stretch", "Stretch to fill"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    fps: select({
      id: "fps",
      label: "Frame rate",
      value: "auto",
      choices: [
        ["auto", "Auto (match first clip)"],
        ["24", "24 fps (cinema)"],
        ["30", "30 fps (standard)"],
        ["60", "60 fps (smooth)"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    transition: select({
      id: "transition",
      label: "Transition",
      value: "none",
      choices: [
        ["none", "None (direct cut)"],
        ["fade", "Crossfade (dissolve)"],
        ["fadeblack", "Fade through black"],
        ["dissolve", "Pixel dissolve"],
        ["wipeleft", "Wipe left"],
        ["wiperight", "Wipe right"],
        ["slideleft", "Slide left"],
        ["slideright", "Slide right"],
        ["circleopen", "Circle open"],
        ["smoothleft", "Smooth sweep left"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    transitionDuration: slider({
      id: "transitionDuration",
      label: "Transition length",
      min: 0.2,
      max: 3,
      step: 0.05,
      value: 0.75,
      format: (v) => `${v.toFixed(2)}s`,
      tip: undefined,
      onInput: noop,
    }),
    crossfade: slider({
      id: "crossfade",
      label: "Crossfade",
      min: 0,
      max: 15,
      step: 0.5,
      value: 0,
      format: (v) => (v === 0 ? "Off" : `${v}s`),
      tip: undefined,
      onInput: noop,
    }),
    fadeCurve: select({
      id: "fadeCurve",
      label: "Fade curve",
      value: "tri",
      choices: [
        ["tri", "Linear (smooth)"],
        ["qsin", "Quarter sine"],
        ["hsin", "Half sine"],
        ["exp", "Exponential"],
        ["log", "Logarithmic"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    gap: slider({
      id: "gap",
      label: "Silence gap",
      min: 0,
      max: 30,
      step: 0.5,
      value: 0,
      format: (v) => (v === 0 ? "None" : `${v}s`),
      tip: undefined,
      onInput: noop,
    }),
    normalize: toggle({
      id: "normalize",
      label: "Match loudness (EBU R128)",
      value: false,
      tip: undefined,
      onInput: noop,
    }),
    trimSilence: toggle({
      id: "trimSilence",
      label: "Trim leading & trailing silence",
      value: false,
      tip: undefined,
      onInput: noop,
    }),
    chapters: toggle({
      id: "chapters",
      label: "Embed chapter markers from filenames",
      value: false,
      tip: undefined,
      onInput: noop,
    }),
    balance: select({
      id: "balance",
      label: "Mix balance",
      value: "equal",
      choices: [
        ["equal", "Equal mix (uses per-track sliders)"],
        ["lead", "Lead louder (track 1 full, others 35%)"],
        ["duck", "Auto-duck music under track 1 speech"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    duration: select({
      id: "duration",
      label: "Length",
      value: "longest",
      choices: [
        ["longest", "Run until longest ends"],
        ["shortest", "Stop at shortest"],
        ["first", "Match first track"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    layout: select({
      id: "layout",
      label: "Collage layout",
      value: "hstack",
      choices: [
        ["hstack", "Side-by-side (horizontal)"],
        ["vstack", "Top & bottom (vertical)"],
        ["grid", "2×2 grid (up to 4 videos)"],
        ["pip", "Picture-in-Picture (2nd over 1st)"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    pipCorner: select({
      id: "pipCorner",
      label: "PiP corner",
      value: "bottom-right",
      choices: [
        ["bottom-right", "Bottom right"],
        ["bottom-left", "Bottom left"],
        ["top-right", "Top right"],
        ["top-left", "Top left"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    pipScale: slider({
      id: "pipScale",
      label: "PiP size",
      min: 15,
      max: 45,
      step: 1,
      value: 28,
      format: (v) => `${v}%`,
      tip: undefined,
      onInput: noop,
    }),
    audioMode: select({
      id: "audioMode",
      label: "Collage audio",
      value: "first",
      choices: [
        ["first", "Keep first video's sound"],
        ["mix", "Mix all sounds"],
        ["mute", "Mute (silent)"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    muxMode: select({
      id: "muxMode",
      label: "Audio combine",
      value: "replace",
      choices: [
        ["replace", "Replace video sound (fast copy)"],
        ["mix", "Mix with video sound"],
        ["duck", "Auto-duck added music under speech"],
        ["multitrack", "Keep selectable multi-track streams"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    bgVolume: slider({
      id: "bgVolume",
      label: "Added audio volume",
      min: 5,
      max: 200,
      step: 5,
      value: 35,
      format: (v) => `${v}%`,
      tip: undefined,
      onInput: noop,
    }),
    loopAudio: toggle({
      id: "loopAudio",
      label: "Loop added audio if shorter than video",
      value: true,
      tip: undefined,
      onInput: noop,
    }),
    slideDuration: slider({
      id: "slideDuration",
      label: "Seconds per photo",
      min: 1,
      max: 20,
      step: 0.5,
      value: 3,
      format: (v) => `${v}s`,
      tip: undefined,
      onInput: noop,
    }),
    kenBurns: toggle({
      id: "kenBurns",
      label: "Gentle Ken Burns zoom",
      value: false,
      tip: undefined,
      onInput: noop,
    }),
    aspect: select({
      id: "aspect",
      label: "Aspect ratio",
      value: "16:9",
      choices: [
        ["16:9", "16:9 Landscape"],
        ["9:16", "9:16 Vertical (Reels)"],
        ["1:1", "1:1 Square"],
        ["4:3", "4:3 Classic"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    format: select({
      id: "format",
      label: "Output format",
      value: "keep",
      choices: [
        ["keep", "Auto / Same as first"],
        ["mp4", "MP4 (H.264 / AAC)"],
        ["mkv", "MKV (Matroska)"],
        ["mov", "MOV (QuickTime)"],
        ["webm", "WebM (VP9 / Opus)"],
        ["mp3", "MP3"],
        ["m4a", "M4A (AAC)"],
        ["m4b", "M4B (Audiobook)"],
        ["wav", "WAV (Lossless)"],
        ["flac", "FLAC (Lossless)"],
        ["ogg", "OGG Vorbis"],
        ["opus", "Opus"],
      ],
      tip: undefined,
      onInput: noop,
    }),
    quality: select({
      id: "quality",
      label: "Quality",
      value: "balanced",
      choices: [
        ["high", "High"],
        ["balanced", "Balanced"],
        ["small", "Smaller file"],
        ["compact", "Compact audio (128k)"],
      ],
      tip: undefined,
      onInput: noop,
    }),
  };

  const joinVideoGroup = group(
    "Video join & transitions",
    ctl.method.el,
    ctl.size.el,
    ctl.fit.el,
    ctl.fps.el,
    ctl.transition.el,
    ctl.transitionDuration.el,
  );
  const audioJoinGroup = group(
    "Audio transitions & cleanup",
    ctl.method.el,
    ctl.crossfade.el,
    ctl.fadeCurve.el,
    ctl.gap.el,
    ctl.trimSilence.el,
  );
  const audioMixGroup = group(
    "Audio mixing & ducking",
    ctl.balance.el,
    ctl.duration.el,
  );
  const layoutGroup = group(
    "Collage / Split-screen / PiP",
    ctl.layout.el,
    ctl.pipCorner.el,
    ctl.pipScale.el,
    ctl.audioMode.el,
    ctl.duration.el,
    ctl.size.el,
    ctl.fit.el,
  );
  const muxGroup = group(
    "Video + Audio muxing",
    ctl.muxMode.el,
    ctl.bgVolume.el,
    ctl.loopAudio.el,
  );
  const slideGroup = group(
    "Slideshow timing & framing",
    ctl.slideDuration.el,
    ctl.transition.el,
    ctl.kenBurns.el,
    ctl.aspect.el,
    ctl.fit.el,
  );
  const masterGroup = group(
    "Mastering & output",
    ctl.normalize.el,
    ctl.chapters.el,
    ctl.format.el,
    ctl.quality.el,
  );

  function syncOptionVisibility() {
    const isVidJoin = mode === "video-join";
    const isAudJoin = mode === "audio-join";
    const isAudMix = mode === "audio-mix";
    const isLayout = mode === "video-layout";
    const isMux = mode === "video-mux";
    const isSlide = mode === "slideshow";

    joinVideoGroup.hidden = !isVidJoin;
    audioJoinGroup.hidden = !isAudJoin;
    audioMixGroup.hidden = !isAudMix;
    layoutGroup.hidden = !isLayout;
    muxGroup.hidden = !isMux;
    slideGroup.hidden = !isSlide;

    if (isVidJoin) {
      joinVideoGroup.querySelector(".st-controls").prepend(ctl.method.el);
      joinVideoGroup
        .querySelector(".st-controls")
        .append(
          ctl.size.el,
          ctl.fit.el,
          ctl.fps.el,
          ctl.transition.el,
          ctl.transitionDuration.el,
        );
      ctl.transitionDuration.el.hidden = ctl.transition.get() === "none";
    } else if (isAudJoin) {
      audioJoinGroup.querySelector(".st-controls").prepend(ctl.method.el);
      ctl.fadeCurve.el.hidden = ctl.crossfade.get() <= 0;
    } else if (isLayout) {
      layoutGroup.querySelector(".st-controls").append(ctl.size.el, ctl.fit.el);
      const isPip = ctl.layout.get() === "pip";
      ctl.pipCorner.el.hidden = !isPip;
      ctl.pipScale.el.hidden = !isPip;
    } else if (isSlide) {
      slideGroup
        .querySelector(".st-controls")
        .append(ctl.transition.el, ctl.fit.el);
    }

    ctl.normalize.el.hidden = isLayout || isMux || isSlide;
    ctl.chapters.el.hidden = !(isVidJoin || isAudJoin);
    ctl.bgVolume.el.hidden =
      ctl.muxMode.get() === "replace" || ctl.muxMode.get() === "multitrack";

    // Enable/disable format options cleanly based on mode.
    const audioOnly = isAudJoin || isAudMix;
    for (const opt of ctl.format.input.options) {
      if (opt.value === "keep") {
        opt.hidden = false;
      } else if (audioOnly) {
        opt.hidden = ["mp4", "mkv", "mov", "webm"].includes(opt.value);
      } else {
        opt.hidden = [
          "mp3",
          "m4a",
          "m4b",
          "wav",
          "flac",
          "ogg",
          "opus",
        ].includes(opt.value);
      }
    }
    const selOpt = ctl.format.input.selectedOptions[0];
    if (selOpt?.hidden) ctl.format.set("keep");

    mergeBtn.disabled = queue.length < 2;
  }

  function renderPresets() {
    clear(presetsRow);
    presetsRow.append(h("span", { class: "st-file-label" }, "Quick presets:"));
    const list = MODE_PRESETS[mode] ?? [];
    for (const [label, vals] of list) {
      presetsRow.append(
        h(
          "button",
          {
            type: "button",
            class: "pw-btn st-preset",
            onclick: () => {
              for (const [k, v] of Object.entries(vals)) {
                ctl[k]?.set(v);
              }
              syncOptionVisibility();
            },
          },
          label,
        ),
      );
    }
  }

  function renderCompat() {
    clear(compatBanner);
    if (probing) {
      compatBanner.className = "mm-compat mm-compat-probing";
      compatBanner.textContent =
        "Analyzing codecs, resolutions, frame rates & audio channels…";
      return;
    }
    if (queue.length === 0) {
      compatBanner.className = "mm-compat";
      compatBanner.textContent =
        "Add 2 or more audio, video, or photo files to begin merging.";
      return;
    }
    if (queue.length === 1) {
      compatBanner.className = "mm-compat";
      compatBanner.textContent = "Add at least 1 more file to merge.";
      return;
    }
    const durText =
      compat?.totalDuration != null
        ? `Total length: ${fmtDur(compat.totalDuration)}`
        : `${queue.length} clips queued`;

    if (
      (mode === "video-join" || mode === "audio-join") &&
      compat?.canStreamCopy
    ) {
      compatBanner.className = "mm-compat mm-compat-fast";
      compatBanner.append(
        h("strong", {}, "⚡ Fast lossless copy ready"),
        h(
          "span",
          { class: "mm-compat-sub" },
          ` · ${durText} · Matching formats & streams — joins instantaneously with zero quality loss.`,
        ),
      );
      return;
    }

    const reasons = compat?.reasons?.length
      ? compat.reasons.join(" · ")
      : "Combining via smart filter pipeline";
    compatBanner.className = "mm-compat mm-compat-adapt";
    compatBanner.append(
      h("strong", {}, "🎛️ Smart Auto Adapt"),
      h("span", { class: "mm-compat-sub" }, ` · ${durText} · ${reasons}`),
    );
  }

  function renderQueue() {
    clear(queueList);
    if (!queue.length) {
      queueList.append(
        h(
          "div",
          { class: "mm-empty" },
          "Queue is empty. Select files in the folder and click “Use selected”, or type a path above.",
        ),
      );
      renderCompat();
      syncOptionVisibility();
      return;
    }

    queue.forEach((path, idx) => {
      const probe = probeClips[idx];
      const ext = extOf(path);
      const icon = VIDEO_EXTS.has(ext)
        ? "🎬"
        : AUDIO_EXTS.has(ext)
          ? "🎵"
          : "🖼️";
      const badges = [];
      if (probe?.duration != null) {
        badges.push(h("span", { class: "mm-pill" }, fmtDur(probe.duration)));
      }
      if (probe?.hasVideo && probe.width && probe.height) {
        const fpsStr = probe.fps ? ` @ ${probe.fps}fps` : "";
        badges.push(
          h(
            "span",
            { class: "mm-pill" },
            `${probe.width}×${probe.height}${fpsStr}`,
          ),
        );
      }
      if (probe?.videoCodec) {
        badges.push(h("span", { class: "mm-pill" }, probe.videoCodec));
      }
      if (probe?.hasAudio) {
        const sr = probe.sampleRate
          ? `${Math.round(probe.sampleRate / 100) / 10}kHz`
          : "";
        const ch =
          probe.channels === 1
            ? "mono"
            : probe.channels
              ? `${probe.channels}ch`
              : "";
        badges.push(
          h(
            "span",
            { class: "mm-pill" },
            [probe.audioCodec, sr, ch].filter(Boolean).join(" "),
          ),
        );
      } else if (probe?.hasVideo) {
        badges.push(
          h(
            "span",
            {
              class: "mm-pill mm-pill-warn",
              title:
                "Silent video — Smart Auto synthesizes silence if merged with clips that have audio",
            },
            "🔇 Silent",
          ),
        );
      }

      const volCtl =
        mode === "audio-mix"
          ? h(
              "label",
              { class: "mm-vol", title: "Track mix volume" },
              h("span", { class: "mm-vol-lbl" }, `${volumes[idx] ?? 100}%`),
              h("input", {
                type: "range",
                min: "0",
                max: "200",
                step: "5",
                value: String(volumes[idx] ?? 100),
                "aria-label": `Volume for ${baseName(path)}`,
                oninput: (e) => {
                  volumes[idx] = Number(e.target.value);
                  e.target.previousSibling.textContent = `${volumes[idx]}%`;
                },
              }),
            )
          : null;

      const row = h(
        "div",
        {
          class: "mm-row",
          role: "listitem",
          draggable: "true",
          dataset: { idx: String(idx) },
        },
        h("span", { class: "mm-handle", title: "Drag to reorder" }, "⋮⋮"),
        h("span", { class: "mm-index" }, String(idx + 1)),
        h("span", { class: "mm-kind" }, icon),
        h(
          "div",
          { class: "mm-info" },
          h("div", { class: "mm-name", title: path }, baseName(path)),
          h("div", { class: "mm-badges" }, badges),
        ),
        volCtl,
        h(
          "div",
          { class: "mm-row-actions" },
          h(
            "button",
            {
              type: "button",
              class: "pw-btn mm-icon-btn",
              disabled: idx === 0,
              "aria-label": `Move ${baseName(path)} up`,
              title: "Move up",
              onclick: () => moveClip(idx, idx - 1),
            },
            "↑",
          ),
          h(
            "button",
            {
              type: "button",
              class: "pw-btn mm-icon-btn",
              disabled: idx === queue.length - 1,
              "aria-label": `Move ${baseName(path)} down`,
              title: "Move down",
              onclick: () => moveClip(idx, idx + 1),
            },
            "↓",
          ),
          h(
            "button",
            {
              type: "button",
              class: "pw-btn mm-icon-btn",
              "aria-label": `Remove ${baseName(path)}`,
              title: "Remove from queue",
              onclick: () => removeClip(idx),
            },
            "✕",
          ),
        ),
      );

      row.addEventListener("dragstart", (e) => {
        dragFrom = idx;
        row.classList.add("mm-dragging");
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(idx));
        }
      });
      row.addEventListener("dragend", () => {
        dragFrom = -1;
        row.classList.remove("mm-dragging");
        queueList
          .querySelectorAll(".mm-drag-over")
          .forEach((el) => el.classList.remove("mm-drag-over"));
      });
      row.addEventListener("dragover", (e) => {
        e.preventDefault();
        row.classList.add("mm-drag-over");
      });
      row.addEventListener("dragleave", () => {
        row.classList.remove("mm-drag-over");
      });
      row.addEventListener("drop", (e) => {
        e.preventDefault();
        row.classList.remove("mm-drag-over");
        if (dragFrom >= 0 && dragFrom !== idx) {
          moveClip(dragFrom, idx);
        }
      });

      queueList.append(row);
    });

    renderCompat();
    syncOptionVisibility();
  }

  function moveClip(from, to) {
    if (to < 0 || to >= queue.length || from === to) return;
    const [p] = queue.splice(from, 1);
    queue.splice(to, 0, p);
    const [v] = volumes.splice(from, 1);
    volumes.splice(to, 0, v);
    const [pr] = probeClips.splice(from, 1);
    probeClips.splice(to, 0, pr);
    renderQueue();
  }

  function removeClip(idx) {
    queue.splice(idx, 1);
    volumes.splice(idx, 1);
    probeClips.splice(idx, 1);
    void refreshProbe();
  }

  async function refreshProbe() {
    if (queue.length === 0) {
      probeClips = [];
      compat = null;
      probing = false;
      renderQueue();
      return;
    }
    if (isDemo && queue[0]?.startsWith("/demo/")) {
      const fx = demoProbeFixture();
      probeClips = fx.clips;
      compat = fx.compatibility;
      probing = false;
      renderQueue();
      return;
    }
    probing = true;
    renderQueue();
    try {
      const r = await call("media/probe", { paths: queue });
      probeClips = r.clips ?? [];
      compat = r.compatibility ?? null;
    } catch {
      probeClips = [];
      compat = null;
    } finally {
      probing = false;
      renderQueue();
    }
  }

  function setQueue(paths, autoDetectMode = true) {
    const clean = [...new Set(paths.filter(Boolean))];
    queue = clean;
    volumes = clean.map(() => 100);
    if (autoDetectMode && clean.length >= 2) {
      setMode(detectMergeMode(clean.map(baseName)), false);
    }
    void refreshProbe();
  }

  function appendQueue(paths) {
    const existing = new Set(queue);
    const added = paths.filter((p) => p && !existing.has(p));
    if (!added.length) return;
    queue.push(...added);
    volumes.push(...added.map(() => 100));
    void refreshProbe();
  }

  function setMode(nextMode, resetFormat = true) {
    mode = nextMode;
    for (const [id, btn] of tabButtons) {
      const active = id === mode;
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.tabIndex = active ? 0 : -1;
    }
    if (resetFormat) ctl.format.set("keep");
    renderPresets();
    syncOptionVisibility();
    renderCompat();
    if (mode === "audio-mix") renderQueue();
  }

  function useSelection(append = false) {
    const picked = selectedEntries()
      .filter((e) => !e.isDir && isMergeableMedia(e.name))
      .map((e) => e.path);
    if (!picked.length) {
      toast("Select audio, video, or image files in the file list first.", {
        kind: "info",
      });
      return;
    }
    if (append) appendQueue(picked);
    else setQueue(picked, true);
  }

  async function addTypedPath() {
    const text = pathInput.value.trim();
    if (!text) return;
    try {
      const r = await call("typedpath", { text, cwd: currentPath() });
      if (!r.exists || r.isDir || !isMergeableMedia(r.path)) {
        throw new Error(
          "That file is not a supported audio, video, or image file.",
        );
      }
      pathInput.value = "";
      appendQueue([r.path]);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : err.message, {
        kind: "error",
      });
    }
  }

  pathInput.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter") void addTypedPath();
  });

  function sortQueue(by) {
    if (queue.length < 2) return;
    const zipped = queue.map((p, i) => ({
      p,
      v: volumes[i] ?? 100,
      pr: probeClips[i],
    }));
    if (by === "reverse") zipped.reverse();
    else if (by === "duration") {
      zipped.sort((a, b) => (a.pr?.duration ?? 0) - (b.pr?.duration ?? 0));
    } else {
      const collator = new Intl.Collator(undefined, {
        numeric: true,
        sensitivity: "base",
      });
      zipped.sort((a, b) => collator.compare(baseName(a.p), baseName(b.p)));
    }
    queue = zipped.map((z) => z.p);
    volumes = zipped.map((z) => z.v);
    probeClips = zipped.map((z) => z.pr);
    renderQueue();
  }

  mergeBtn.addEventListener("click", async () => {
    if (queue.length < 2) return;
    mergeBtn.disabled = true;
    statusEl.className = "pw-status";
    statusEl.textContent = `Merging ${queue.length} files…`;
    savedLink.textContent = "";
    try {
      const options = {
        mode,
        order: "selected",
        customName: customNameInput.value.trim(),
        method: ctl.method.get(),
        format: ctl.format.get(),
        quality: ctl.quality.get(),
        size: ctl.size.get(),
        fit: ctl.fit.get(),
        fps: ctl.fps.get(),
        transition: ctl.transition.get(),
        transitionDuration: ctl.transitionDuration.get(),
        crossfade: ctl.crossfade.get(),
        fadeCurve: ctl.fadeCurve.get(),
        gap: ctl.gap.get(),
        normalize: ctl.normalize.get(),
        trimSilence: ctl.trimSilence.get(),
        chapters: ctl.chapters.get(),
        balance: ctl.balance.get(),
        duration: ctl.duration.get(),
        trackVolumes: mode === "audio-mix" ? JSON.stringify(volumes) : "",
        layout: ctl.layout.get(),
        pipCorner: ctl.pipCorner.get(),
        pipScale: ctl.pipScale.get(),
        audioMode: ctl.audioMode.get(),
        muxMode: ctl.muxMode.get(),
        bgVolume: ctl.bgVolume.get(),
        loopAudio: ctl.loopAudio.get(),
        slideDuration: ctl.slideDuration.get(),
        kenBurns: ctl.kenBurns.get(),
        aspect: ctl.aspect.get(),
      };
      const { job } = await call("tools/run", {
        action: "studio-media-merge",
        paths: queue,
        options,
      });
      emit("job-started", job);
      const done = await waitForMergeJob(job.id);
      const outs = done?.outputs ?? [];
      if (!done || done.state !== "done" || !outs.length) {
        const why =
          done?.steps?.find((s) => s.message)?.message ??
          "Merge failed — check the task list for details.";
        statusEl.className = "pw-status pw-bad";
        statusEl.textContent = why;
        return;
      }
      statusEl.className = "pw-status pw-ok";
      statusEl.textContent = `Merged ${queue.length} files into “${baseName(outs[0])}”. Originals unchanged.`;
      savedLink.textContent = outs[0];
      toast(`Saved “${baseName(outs[0])}”.`, { kind: "success" });
      await refresh();
    } catch (err) {
      statusEl.className = "pw-status pw-bad";
      statusEl.textContent =
        err instanceof ApiError ? err.message : String(err?.message ?? err);
    } finally {
      mergeBtn.disabled = queue.length < 2;
    }
  });

  const queueToolbar = h(
    "div",
    { class: "pw-row mm-toolbar" },
    h(
      "button",
      {
        type: "button",
        class: "pw-btn primary",
        id: "mm-use-selected",
        onclick: () => useSelection(false),
      },
      "Use selected",
    ),
    h(
      "button",
      {
        type: "button",
        class: "pw-btn",
        id: "mm-add-selected",
        onclick: () => useSelection(true),
      },
      "+ Add selected",
    ),
    pathInput,
    h(
      "button",
      {
        type: "button",
        class: "pw-btn",
        id: "mm-add-path",
        onclick: () => void addTypedPath(),
      },
      "Add",
    ),
    h(
      "button",
      {
        type: "button",
        class: "pw-btn",
        onclick: () => sortQueue("name"),
      },
      "Sort A–Z",
    ),
    h(
      "button",
      {
        type: "button",
        class: "pw-btn",
        onclick: () => sortQueue("duration"),
      },
      "Sort Length",
    ),
    h(
      "button",
      {
        type: "button",
        class: "pw-btn",
        onclick: () => sortQueue("reverse"),
      },
      "Reverse",
    ),
    h(
      "button",
      {
        type: "button",
        class: "pw-btn",
        onclick: () => setQueue([], false),
      },
      "Clear",
    ),
  );

  root.append(
    h(
      "div",
      { class: "st-wrap mm-wrap" },
      h(
        "div",
        { class: "st-head" },
        h("h2", { class: "st-title" }, "🎞️ Media Merge Studio"),
        h(
          "p",
          { class: "pw-hint" },
          "Join, crossfade, mix, auto-duck, collage, mux, or build photo slideshows across mixed formats, sizes, and silent clips — lossless copy whenever possible.",
        ),
      ),
      tablist,
      presetsRow,
      h(
        "div",
        { class: "st-body mm-body" },
        h(
          "div",
          { class: "st-preview mm-left" },
          h("div", { class: "pw-card" }, queueToolbar, compatBanner, queueList),
          h(
            "div",
            { class: "pw-card mm-savecard" },
            h("div", { class: "pw-row" }, customNameInput, mergeBtn, savedLink),
            statusEl,
          ),
        ),
        h(
          "div",
          { class: "st-panels" },
          joinVideoGroup,
          audioJoinGroup,
          audioMixGroup,
          layoutGroup,
          muxGroup,
          slideGroup,
          masterGroup,
        ),
      ),
    ),
  );

  setMode(mode, false);
  if (isDemo && queue.length === 0) {
    const fx = demoProbeFixture();
    queue = fx.clips.map((c) => c.path);
    volumes = queue.map(() => 100);
    probeClips = fx.clips;
    compat = fx.compatibility;
  }
  renderQueue();

  return {
    show(opts) {
      if (opts?.mode && MODES.some((m) => m.id === opts.mode)) {
        setMode(opts.mode, false);
      }
      if (Array.isArray(opts?.paths) && opts.paths.length > 0) {
        setQueue(opts.paths, !opts.mode);
      } else if (isDemo && queue.length === 0) {
        const fx = demoProbeFixture();
        queue = fx.clips.map((c) => c.path);
        volumes = queue.map(() => 100);
        probeClips = fx.clips;
        compat = fx.compatibility;
        renderQueue();
      }
    },
    hide() {},
  };
}

registerPowerTab({
  id: "mediamerge",
  label: "Media Merge",
  icon: "🎞️",
  tip: "Join, crossfade, mix, auto-duck, collage, mux, and slideshow audio, video, and photo files",
  group: "media",
  mount,
});
