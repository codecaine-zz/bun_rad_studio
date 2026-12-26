// Lightweight registry of Power Tool stubs, lazy CSS/module loaders, and pure file-eligibility predicates.
// Keeps cold start in Files view fast by loading each tool's JS and stylesheet only when opened.
import { isKindleReaderSupported, isPhononSupported } from "./api.js";
import { registerOpener } from "./openwith.js";
import { ensureStylesheet, openPower, registerLazyPowerTab } from "./power.js";
import { emit, on } from "./state.js";
import { extensionOf, isDocumentPackageEntry } from "./util.js";

export { ensureStylesheet, isKindleReaderSupported, isPhononSupported };

// ---------------------------------------------------------------------------------------------------------------
// Lightweight tool predicates (mirrored from tool modules so core UI avoids eager imports)
// ---------------------------------------------------------------------------------------------------------------

const PHONON_READABLE_EXTS = new Set([
  "txt",
  "md",
  "markdown",
  "rst",
  "org",
  "adoc",
  "asciidoc",
  "tex",
  "textile",
  "wiki",
  "mediawiki",
  "log",
  "html",
  "htm",
  "xhtml",
  "svg",
  "xml",
  "json",
  "jsonl",
  "ndjson",
  "yaml",
  "yml",
  "toml",
  "ini",
  "cfg",
  "conf",
  "env",
  "properties",
  "plist",
  "csv",
  "tsv",
  "xlsx",
  "xlsm",
  "ods",
  "numbers",
  "docx",
  "odt",
  "rtf",
  "rtfd",
  "doc",
  "pages",
  "key",
  "epub",
  "ibooks",
  "fb2",
  "mobi",
  "azw",
  "azw3",
  "textbundle",
  "scriv",
  "ulysses",
  "oo3",
  "mindnode",
  "graffle",
  "playground",
  "playgroundbook",
  "pptx",
  "ppsx",
  "odp",
  "pdf",
  "ipynb",
  "srt",
  "vtt",
  "sbv",
  "ass",
  "ssa",
  "lrc",
  "ics",
  "vcs",
  "vcf",
  "vcard",
  "js",
  "mjs",
  "cjs",
  "ts",
  "tsx",
  "jsx",
  "py",
  "rs",
  "go",
  "java",
  "c",
  "cpp",
  "h",
  "hpp",
  "cs",
  "rb",
  "php",
  "sh",
  "bash",
  "zsh",
  "sql",
  "css",
]);

export function canReadWithPhonon(entry) {
  if (!isPhononSupported()) return false;
  if (!entry) return false;
  if (entry.isDir && !isDocumentPackageEntry(entry)) return false;
  const ext = extensionOf(entry.name || entry.path || "");
  if (PHONON_READABLE_EXTS.has(ext) || isDocumentPackageEntry(entry))
    return true;
  if (
    entry.kind === "text" ||
    entry.kind === "code" ||
    entry.kind === "document" ||
    entry.kind === "data"
  )
    return true;
  return false;
}

export const TRANSCRIBE_MEDIA_EXTS = new Set([
  "mp3",
  "wav",
  "m4a",
  "m4b",
  "aac",
  "flac",
  "ogg",
  "opus",
  "oga",
  "aiff",
  "aif",
  "wma",
  "webm",
  "amr",
  "caf",
  "mp4",
  "mov",
  "mkv",
  "avi",
  "m4v",
  "ts",
  "mts",
  "flv",
  "3gp",
]);

function mediaBaseName(p) {
  const s = String(p ?? "")
    .trim()
    .replace(/[\\/]+$/, "");
  if (!s) return "";
  const idx = Math.max(s.lastIndexOf("/"), s.lastIndexOf("\\"));
  return idx >= 0 ? s.slice(idx + 1) : s;
}

export function canTranscribeWithAi(entry) {
  if (!entry) return false;
  if (typeof entry === "string") {
    return TRANSCRIBE_MEDIA_EXTS.has(extensionOf(mediaBaseName(entry)));
  }
  if (entry.isDir) return false;
  if (entry.kind === "audio" || entry.kind === "video") return true;
  const nameOrPath = entry.name || entry.path || "";
  return TRANSCRIBE_MEDIA_EXTS.has(extensionOf(mediaBaseName(nameOrPath)));
}

const STUDIO_PICTURE_EXTS = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "bmp",
  "avif",
  "ico",
  "svg",
]);
export const isStudioPicture = (name) =>
  STUDIO_PICTURE_EXTS.has(extensionOf(name));

const STUDIO_VIDEO_EXTS = new Set([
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
const STUDIO_AUDIO_EXTS = new Set([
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
const MERGE_IMAGE_EXTS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "bmp",
  "tif",
  "tiff",
]);

export const isStudioMedia = (name) => {
  const e = extensionOf(name);
  return STUDIO_VIDEO_EXTS.has(e) || STUDIO_AUDIO_EXTS.has(e);
};

export const isMergeableMedia = (name) => {
  const e = extensionOf(name);
  return (
    STUDIO_VIDEO_EXTS.has(e) ||
    STUDIO_AUDIO_EXTS.has(e) ||
    MERGE_IMAGE_EXTS.has(e)
  );
};

export function detectMergeMode(names) {
  const exts = names.map(extensionOf);
  const vCount = exts.filter((e) => STUDIO_VIDEO_EXTS.has(e)).length;
  const aCount = exts.filter((e) => STUDIO_AUDIO_EXTS.has(e)).length;
  const iCount = exts.filter((e) => MERGE_IMAGE_EXTS.has(e)).length;
  if (vCount === 1 && aCount >= 1) return "video-mux";
  if (iCount >= 2 && vCount === 0) return "slideshow";
  if (aCount >= 2 && vCount === 0) return "audio-join";
  return "video-join";
}

// ---------------------------------------------------------------------------------------------------------------
// Code editor, Media Deck & Theme Editor lazy bridges
// ---------------------------------------------------------------------------------------------------------------

let codeDirtyChecker = () => false;

/** Registered by `code.js` when loaded so close checks never import the full editor eagerly. */
export function setCodeDirtyChecker(fn) {
  if (typeof fn === "function") codeDirtyChecker = fn;
}

/** True when any open file in the Code editor has unsaved changes. */
export const codeHasUnsaved = () => codeDirtyChecker();

/** Opens the Power tools panel on the Code tab and opens `path` in the editor. */
export function openInCode(path, opts) {
  openPower("code", { open: path, ...(opts || {}) });
}

/** Opens the Power tools panel on the Code tab with `path` (a folder) as the Explorer's workspace folder. */
export function openFolderInCode(path) {
  openPower("code", { folder: path });
}

/** Closes Quick Look (if open) and opens Media Deck. */
export function openInMediaDeck(opts = {}) {
  emit("close-quicklook");
  openPower("player", opts);
}

let themeEditorReady = false;
let themeEditorPromise = null;

/** Called by `themeEditor.js` once it has attached its own `"theme-editor"` listener. */
export function markThemeEditorLoaded() {
  themeEditorReady = true;
}

let catalogWired = false;

export function wireToolCatalog() {
  if (catalogWired) return;
  catalogWired = true;

  registerOpener("code", (path) => openInCode(path));
  on("code-open-at", (target) => {
    if (target?.path)
      openInCode(target.path, {
        line: target.line || 1,
        col: target.col || 1,
      });
  });
  on("open-in-network", (detail) => openPower("net", { host: detail?.host }));
  on("open-cliutils-tool", (opts) => openPower("cliutils", opts));
  on("player-deck-open", (payload) => openInMediaDeck(payload));
  on("theme-editor", (detail) => {
    if (themeEditorReady) return;
    if (!themeEditorPromise) {
      themeEditorPromise = import("./themeEditor.js")
        .then((m) => {
          themeEditorReady = true;
          return m;
        })
        .catch((err) => {
          themeEditorPromise = null;
          console.error("Theme editor failed to load", err);
          return null;
        });
    }
    themeEditorPromise.then((m) => {
      if (m) m.openEditor(detail ?? {});
    });
  });

  const loadHosted = () => import("./hostedStudios.js");

  const entries = [
    {
      id: "find",
      label: "Find",
      icon: "🔎",
      tip: "Advanced file search: patterns, filters, contents, duplicates, bulk actions",
      css: ["/ui/find.css"],
      load: () => import("./find.js"),
    },
    {
      id: "watch",
      label: "Watch",
      icon: "👀",
      tip: "Run a command whenever files change",
      css: ["/ui/watch.css"],
      load: () => import("./watch.js"),
    },
    {
      id: "serve",
      label: "Serve",
      icon: "🌐",
      tip: "Turn a live server or PHP's built-in server on and off for a folder",
      group: "automate",
      css: ["/ui/serve.css"],
      load: () => import("./serve.js"),
    },
    {
      id: "crypto",
      label: "Crypto",
      icon: "🔐",
      tip: "Hashes, encryption, tokens, passwords and encoders",
      css: ["/ui/crypto.css"],
      load: () => import("./crypto.js"),
    },
    {
      id: "ip",
      label: "IP info",
      icon: "🌍",
      tip: "Look up an IP address or domain, and subnet tools",
      css: ["/ui/ip.css"],
      load: () => import("./ip.js"),
    },
    {
      id: "net",
      label: "Network",
      icon: "📡",
      tip: "Ports, DNS, TLS certificates and connection checks",
      css: ["/ui/net.css"],
      load: () => import("./net.js"),
    },
    {
      id: "subs",
      label: "Subdomains",
      icon: "🔭",
      group: "network",
      tip: "Find the subdomains of a domain from public sources, with optional DNS, web and port checks",
      css: ["/ui/subs.css"],
      load: () => import("./subs.js"),
    },
    {
      id: "sd",
      label: "Replace",
      icon: "🔁",
      tip: "Find and replace text across many files, with a preview and undo",
      css: ["/ui/sd.css"],
      load: () => import("./sd.js"),
    },
    {
      id: "secrets",
      label: "Secrets",
      icon: "🗝️",
      group: "security",
      tip: "Passwords and secure notes in one encrypted vault",
      css: ["/ui/secrets.css"],
      load: () => import("./secrets.js"),
    },
    {
      id: "calc",
      label: "Calculator",
      icon: "🧮",
      tip: "Scientific, graphing, programmer and unit calculators, plus the maths and physics lab",
      css: [],
      load: () => import("./calc.js"),
    },
    {
      id: "qr",
      label: "QR",
      icon: "🔳",
      tip: "Make QR codes (text, links, Wi-Fi, contacts and more) and read them from pictures",
      css: [],
      load: () => import("./qr.js"),
    },
    {
      id: "imagestudio",
      label: "Image Studio",
      icon: "🎨",
      tip: "Edit a picture with sliders: light, color, effects, crop to a shape, circle, borders, size and format",
      group: "media",
      css: ["/ui/studio.css"],
      load: () => import("./imageStudio.js"),
    },
    {
      id: "paint",
      label: "Paint Studio",
      icon: "🖌️",
      tip: "Digital painting studio with 20 brushes and tools, multi-layer canvas, symmetry modes, image filters and a 106-page vector coloring book",
      group: "media",
      css: [],
      load: () => import("./paint.js"),
    },
    {
      id: "mediastudio",
      label: "Media Studio",
      icon: "🎬",
      tip: "Edit songs, voice recordings and videos: trim, speed, volume, fades, bass, noise, picture color, shape and format",
      group: "media",
      css: ["/ui/studio.css"],
      load: () => import("./mediaStudio.js"),
    },
    {
      id: "mediamerge",
      label: "Media Merge",
      icon: "🎞️",
      tip: "Join, crossfade, mix, auto-duck, collage, mux, and slideshow audio, video, and photo files",
      group: "media",
      css: ["/ui/studio.css"],
      load: () => import("./mediaMerge.js"),
    },
    {
      id: "player",
      label: "Media Deck",
      icon: "🎛️",
      tip: "Play music and videos in a modular rack with spectrum and oscilloscope visualizers, ten-band equalizer, playlists and synced lyrics",
      group: "media",
      css: [],
      load: () => import("./playerDeck.js"),
    },
    {
      id: "compare",
      label: "Compare",
      icon: "🆚",
      tip: "Compare two folders and copy the differences you choose, one way, with a preview first",
      css: [],
      load: () => import("./compare.js"),
    },
    {
      id: "projects",
      label: "Projects",
      icon: "📌",
      tip: "Save a project: its folders, view, search settings, favorite commands and database connections, and open it again in one click",
      css: [],
      load: () => import("./projects.js"),
    },
    {
      id: "actions",
      label: "Actions",
      icon: "⚙️",
      group: "automate",
      tip: "Saved recipes: run the same steps on the files you choose (like resize, then WebP, into ./optimized). Originals are never changed.",
      css: [],
      load: () => import("./actions.js"),
    },
    {
      id: "timer",
      label: "Timer",
      icon: "⏱️",
      tip: "Interval timer for workouts, study sprints and cooking, with sound cues and music",
      css: [],
      load: () => import("./timer.js"),
    },
    {
      id: "code",
      label: "Code",
      icon: "📝",
      tip: "A code editor: tabs, find and replace, formatting, Git changes, and Run and Build presets that use the Terminal",
      css: ["/ui/code.css", "/ui/ollama.css", "/ui/bionic.css"],
      load: () => import("./code.js"),
    },
    {
      id: "dev",
      label: "Dev",
      icon: "🧑‍💻",
      tip: "Developer information about a folder: lines of code (tokei studio), project, Git, disk, TODO markers",
      group: "files",
      css: ["/ui/dev.css"],
      load: () => import("./dev.js"),
    },
    {
      id: "grave",
      label: "Graveyard",
      icon: "🪦",
      tip: "A safe place for things you bury instead of deleting: see what is there, restore items, or delete them for good (shared with Rip Studio)",
      group: "files",
      css: ["/ui/grave.css"],
      load: () => import("./graveyard.js"),
    },
    {
      id: "databases",
      label: "Databases",
      icon: "🗄️",
      tip: "Saved connections for SQLite, MySQL, PostgreSQL and Redis, with each studio inside the tab. A saved connection replaces environment variables.",
      css: ["/ui/databases.css"],
      load: () => import("./databases.js"),
    },
    {
      id: "api",
      label: "API",
      icon: "🛰️",
      group: "network",
      tip: "API Studio: send HTTP and REST requests, import cURL commands, inspect and export responses",
      css: [],
      load: loadHosted,
    },
    {
      id: "bundler",
      label: "Bundler",
      icon: "📦",
      group: "files",
      tip: "App Bundler: turn a Bun project into one file, a standalone program or a macOS .app",
      css: [],
      load: loadHosted,
    },
    {
      id: "env",
      label: "Env",
      icon: "🔑",
      group: "security",
      tip: "Env Studio: edit .env files, find duplicates and mistakes, compare with an example file, keep secrets masked",
      css: [],
      load: loadHosted,
    },
    {
      id: "downloads",
      label: "Downloads",
      icon: "⬇️",
      group: "network",
      tip: "Fast downloads split over several connections, with pause, resume, a queue and a speed limit",
      css: ["/ui/downloads.css"],
      load: () => import("./downloads.js"),
    },
    {
      id: "cliutils",
      label: "CLI Utilities",
      icon: "🛠️",
      tip: "Built-in RAD Studio command-line utilities: open the CLI utilities folder, run inline with Quick Run, or launch ./tool-name in the terminal",
      group: "automate",
      css: [],
      load: () => import("./cliUtils.js"),
    },
    {
      id: "rad",
      label: "RAD Studio",
      icon: "⚡",
      tip: "Rapid Application Development hub: scaffold Bun 1.5 & SimpleGUI projects, explore 44 RAD modules + Bun 1.5 native recipes, and open directly in Code.",
      group: "automate",
      css: ["/ui/radStudio.css"],
      load: () => import("./radStudio.js"),
    },
    {
      id: "tasks",
      label: "Tasks",
      icon: "📊",
      group: "more",
      tip: "Inspect running processes, CPU and memory usage, listening TCP ports, and end or signal tasks on Windows, macOS and Linux.",
      css: ["/ui/dev.css", "/ui/tasks.css"],
      load: () => import("./tasks.js"),
    },
    {
      id: "sysinfo",
      label: "System",
      icon: "🖥️",
      group: "more",
      tip: "Hardware, CPU, RAM, storage, GPU, network, USB, battery and OS telemetry with deep system probes and report export.",
      css: ["/ui/dev.css", "/ui/sysinfo.css"],
      load: () => import("./sysinfo.js"),
    },
    ...(isPhononSupported()
      ? [
          {
            id: "phonon",
            label: "Voice Reader",
            icon: "🗣️",
            tip: "Read text and documents out loud with Ollama Phonon, follow along word-by-word, convert formats to plain text, and save as Audio or Read-Along Video.",
            group: "media",
            css: ["/ui/phonon.css"],
            load: () => import("./phonon.js"),
          },
        ]
      : []),
    {
      id: "transcribe",
      label: "Audio to Text",
      icon: "🎙️",
      group: "media",
      tip: "Transcribe audio & video files or live microphone speech to Markdown, TXT, SRT, VTT, LRC, or JSON with timestamps and AI summaries.",
      css: ["/ui/transcribe.css"],
      load: () => import("./transcribe.js"),
    },
    {
      id: "ollama",
      label: "Ollama AI",
      icon: "🤖",
      tip: "Conversational Ollama AI assistant and full capability router for chat, deep thinking, vision, SystemOne decision scoring, Phonon speech, meaning search, web search, and Apple Silicon MLX model management.",
      group: "automate",
      css: ["/ui/ollama.css", "/ui/bionic.css"],
      load: () => import("./ollama.js"),
    },
    {
      id: "bionic",
      label: "LM Studio Bionic",
      icon: "🧬",
      tip: "Built-In LM Studio Bionic AI Studio: Apple Silicon MLX/oMLX/Splash LLMs & VLMs, @Skill Agent Hub, Bionic Projects, Phonon 40M Multilingual 24kHz Metal TTS, ExecuTorch Whisper ASR, and Nomic Embeddings.",
      group: "automate",
      css: ["/ui/code.css", "/ui/ollama.css", "/ui/bionic.css"],
      load: () => import("./bionic.js"),
    },
    {
      id: "games",
      label: "Codecaine Games",
      icon: "🕹️",
      tip: "Play all 24 Codecaine arcade, puzzle, card, casino and word games right inside the File Manager, in a separate desktop window, or in your browser",
      group: "more",
      css: [],
      load: () => import("./games.js"),
    },
  ];

  for (const entry of entries) {
    registerLazyPowerTab(entry);
  }
}

wireToolCatalog();
